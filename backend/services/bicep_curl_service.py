import math
from collections import defaultdict
from pathlib import Path

import cv2
import mediapipe as mp

MODEL_PATH = (
    Path(__file__).resolve().parent.parent
    / "models"
    / "pose_landmarker_lite.task"
)

VISIBILITY_THRESHOLD = 0.5

LANDMARKS = {
    "left_shoulder": 11,
    "right_shoulder": 12,
    "left_elbow": 13,
    "right_elbow": 14,
    "left_wrist": 15,
    "right_wrist": 16,
    "left_hip": 23,
    "right_hip": 24,
}

STARTING_ELBOW_ANGLE = 150.0
CURL_START_ELBOW_ANGLE = 142.0
TOP_ELBOW_THRESHOLD = 62.0
SUFFICIENT_CURL_ELBOW_ANGLE = 68.0
VALID_REP_PEAK_ELBOW_ANGLE = 115.0
REVERSAL_DELTA_DEG = 6.0
LOWERING_START_DELTA_DEG = 7.0
MIN_TRANSITION_FRAMES = 2
MIN_REP_DURATION_MS = 350
BILATERAL_SYNC_WINDOW_MS = 500
MIN_REP_FRAMES = 4

MAX_UPPER_ARM_ANGLE = 35.0
MAX_ELBOW_DRIFT_RATIO = 0.36
MAX_TRUNK_LEAN_ANGLE = 20.0
MAX_TRUNK_SWING_DELTA = 10.0
MAX_UPRIGHT_TRUNK_LEAN_ANGLE = 40.0
MIN_CONTROLLED_LOWERING_MS = 450
MIN_ABRUPT_LOWERING_MS = 220
MAX_RAPID_DROP_DURATION_MS = 1200
MIN_RAPID_DROP_MEAN_SPEED_DEG_PER_SEC = 260.0
MIN_RAPID_DROP_FRAME_FRACTION = 0.35
RESTING_RETURN_ELBOW_ANGLE = 143.0
LOWERING_PAUSE_COMPLETE_MS = 600
LOWERING_STALL_RESET_MS = 1500
LOWERING_PAUSE_BAND_DEG = 4.0
RECURL_MIN_SPEED_DEG_PER_SEC = 25.0
RECURL_EXCURSION_DEG = 8.0
RECURL_FALLBACK_DELTA_DEG = 0.8
FRESH_RECURL_MIN_ELBOW_ANGLE = 95.0
MAX_LOWERING_SPEED_DEG_PER_SEC = 440.0
ABRUPT_LOWERING_PEAK_SPEED_DEG_PER_SEC = 340.0
ABRUPT_LOWERING_BURST_RATIO = 1.65
ABRUPT_LOWERING_SPEED_SPREAD = 180.0
ABRUPT_LOWERING_STEP_FRACTION = 0.42
MIN_PATTERN_FRAMES = 2
MAX_PLAUSIBLE_ELBOW_JUMP_DEG = 45.0
MAX_PLAUSIBLE_ELBOW_SPEED_DEG_PER_SEC = 1350.0
MAX_PLAUSIBLE_ELBOW_SINGLE_STEP_DEG = 85.0

DISCLAIMER = (
    "This movement screen provides educational form feedback "
    "and does not diagnose conditions or predict injuries."
)


def _in_frame(point):
    return 0.0 <= point.x <= 1.0 and 0.0 <= point.y <= 1.0


def get_landmark(landmarks, index, require_in_frame=True):
    if index >= len(landmarks):
        return None

    point = landmarks[index]
    if (
        point.visibility < VISIBILITY_THRESHOLD
        or not math.isfinite(point.x)
        or not math.isfinite(point.y)
    ):
        return None

    if require_in_frame and not _in_frame(point):
        return None

    return (point.x, point.y)


def calculate_angle(a, b, c):
    if a is None or b is None or c is None:
        return None
    ba = (a[0] - b[0], a[1] - b[1])
    bc = (c[0] - b[0], c[1] - b[1])

    mag_ba = math.hypot(*ba)
    mag_bc = math.hypot(*bc)
    if mag_ba < 1e-6 or mag_bc < 1e-6:
        return None

    dot = ba[0] * bc[0] + ba[1] * bc[1]
    cosine = max(-1.0, min(1.0, dot / (mag_ba * mag_bc)))
    return math.degrees(math.acos(cosine))


def calculate_trunk_lean(landmarks):
    l_shoulder = get_landmark(landmarks, LANDMARKS["left_shoulder"], require_in_frame=False)
    r_shoulder = get_landmark(landmarks, LANDMARKS["right_shoulder"], require_in_frame=False)
    l_hip = get_landmark(landmarks, LANDMARKS["left_hip"], require_in_frame=False)
    r_hip = get_landmark(landmarks, LANDMARKS["right_hip"], require_in_frame=False)

    if l_shoulder and r_shoulder and l_hip and r_hip:
        shoulder = ((l_shoulder[0] + r_shoulder[0]) / 2, (l_shoulder[1] + r_shoulder[1]) / 2)
        hip = ((l_hip[0] + r_hip[0]) / 2, (l_hip[1] + r_hip[1]) / 2)
    elif l_shoulder and l_hip:
        shoulder, hip = l_shoulder, l_hip
    elif r_shoulder and r_hip:
        shoulder, hip = r_shoulder, r_hip
    else:
        return None

    dx = shoulder[0] - hip[0]
    dy = hip[1] - shoulder[1]
    mag = math.hypot(dx, dy)
    if mag < 1e-6:
        return None

    return math.degrees(math.acos(max(-1.0, min(1.0, dy / mag))))


def extract_bicep_curl_frame_metrics(landmarks):
    l_shoulder = get_landmark(landmarks, LANDMARKS["left_shoulder"])
    l_elbow = get_landmark(landmarks, LANDMARKS["left_elbow"])
    l_wrist = get_landmark(landmarks, LANDMARKS["left_wrist"])
    l_hip = get_landmark(landmarks, LANDMARKS["left_hip"])

    r_shoulder = get_landmark(landmarks, LANDMARKS["right_shoulder"])
    r_elbow = get_landmark(landmarks, LANDMARKS["right_elbow"])
    r_wrist = get_landmark(landmarks, LANDMARKS["right_wrist"])
    r_hip = get_landmark(landmarks, LANDMARKS["right_hip"])

    left_arm_visible = all((l_shoulder, l_elbow, l_wrist, l_hip))
    right_arm_visible = all((r_shoulder, r_elbow, r_wrist, r_hip))
    both_arms_visible = left_arm_visible and right_arm_visible

    if not both_arms_visible:
        return {
            "is_reliable": False,
            "both_arms_visible": False,
            "elbow_angles": {},
            "upper_arm_angles": {},
            "drift_ratios": {},
            "max_drift_ratio": None,
            "trunk_lean": None,
        }

    left_elbow = calculate_angle(l_shoulder, l_elbow, l_wrist)
    right_elbow = calculate_angle(r_shoulder, r_elbow, r_wrist)
    left_upper_arm = calculate_angle(l_hip, l_shoulder, l_elbow)
    right_upper_arm = calculate_angle(r_hip, r_shoulder, r_elbow)

    if left_elbow is None or right_elbow is None:
        return {
            "is_reliable": False,
            "both_arms_visible": False,
            "elbow_angles": {},
            "upper_arm_angles": {},
            "drift_ratios": {},
            "max_drift_ratio": None,
            "trunk_lean": None,
        }

    mid_shoulder = ((l_shoulder[0] + r_shoulder[0]) / 2, (l_shoulder[1] + r_shoulder[1]) / 2)
    mid_hip = ((l_hip[0] + r_hip[0]) / 2, (l_hip[1] + r_hip[1]) / 2)
    torso_height = math.hypot(mid_shoulder[0] - mid_hip[0], mid_shoulder[1] - mid_hip[1])

    left_drift = None
    right_drift = None
    max_drift_ratio = None
    if torso_height > 0.05:
        left_drift = abs(l_elbow[0] - l_shoulder[0]) / torso_height
        right_drift = abs(r_elbow[0] - r_shoulder[0]) / torso_height
        max_drift_ratio = max(left_drift, right_drift)

    return {
        "is_reliable": True,
        "both_arms_visible": True,
        "elbow_angles": {"left": left_elbow, "right": right_elbow},
        "upper_arm_angles": {
            "left": left_upper_arm,
            "right": right_upper_arm,
        },
        "drift_ratios": {"left": left_drift, "right": right_drift},
        "max_drift_ratio": max_drift_ratio,
        "trunk_lean": calculate_trunk_lean(landmarks),
    }


def _average(values):
    valid = [v for v in values if v is not None]
    if not valid:
        return None
    return sum(valid) / len(valid)


def _metric(identifier, label, value, status, side="Bilateral", target_range=""):
    return {
        "id": identifier,
        "label": label,
        "angle": round(value, 1) if value is not None else None,
        "unit": "°",
        "targetRange": target_range,
        "status": status if value is not None else "pending",
        "side": side,
    }


def _make_recommendation(
    identifier,
    title,
    target_issue,
    explanation,
    body_region,
    dosage,
    description,
    instructions,
    cues,
    priority="primary",
):
    return {
        "id": identifier,
        "title": title,
        "targetIssue": target_issue,
        "issueExplanation": explanation,
        "bodyRegion": body_region,
        "dosage": dosage,
        "description": description,
        "instructions": instructions,
        "cues": cues,
        "priority": priority,
        "disclaimer": DISCLAIMER,
    }


def _make_initial_arm_state():
    return {
        "phase": "starting",
        "awaiting_curl_motion": False,
        "raw_elbow": None,
        "prev_raw_elbow": None,
        "smoothed_elbow": None,
        "prev_smoothed_elbow": None,
        "pending_glitch_raw": None,
        "pending_glitch_ts": None,
        "curl_streak": 0,
        "top_streak": 0,
        "lowering_streak": 0,
        "starting_streak": 0,
        "active_rep": None,
    }


class BicepCurlSequenceTracker:
    """Stateful, side-aware frame-by-frame Bicep Curl evaluator."""

    def __init__(self):
        self.valid_frames = 0
        self.rep_count = 0
        self.correct_rep_count = 0

        self.baseline_trunk_lean = None
        self.last_valid_ts = None
        self.last_rep_ts = -1e9
        self.last_incomplete_ts = -1e9
        self.consecutive_reliable = 0
        self.non_upright_streak = 0

        self.arms = {
            "left": _make_initial_arm_state(),
            "right": _make_initial_arm_state(),
        }

        self.last_completed_rep = None
        self.rep_history = []
        self.pattern_reps = defaultdict(int)

        self.left_elbows = []
        self.right_elbows = []
        self.upper_arm_angles = []
        self.trunk_leans = []
        self.lowest_elbow_angle = None
        self.highest_elbow_angle = None

        self.worst_upper_arm = None
        self.worst_trunk_swing = None
        self.shallowest_incomplete_elbow = None
        self.fastest_lowering_ms = None

    def _reset_arm_rep(self, side, awaiting_curl_motion=False):
        arm = self.arms[side]
        arm["active_rep"] = None
        arm["awaiting_curl_motion"] = awaiting_curl_motion
        arm["curl_streak"] = 0
        arm["top_streak"] = 0
        arm["lowering_streak"] = 0
        arm["starting_streak"] = 0

    def _is_upward_curl_motion(self, elbow_delta, dt_sec):
        if dt_sec > 0:
            return (elbow_delta / dt_sec) <= -RECURL_MIN_SPEED_DEG_PER_SEC
        return elbow_delta <= -RECURL_FALLBACK_DELTA_DEG

    def _is_implausible_elbow_jump(self, delta_deg, dt_sec):
        abs_delta = abs(delta_deg)
        if abs_delta >= MAX_PLAUSIBLE_ELBOW_SINGLE_STEP_DEG:
            return True
        return (
            dt_sec > 0.0
            and abs_delta >= MAX_PLAUSIBLE_ELBOW_JUMP_DEG
            and (abs_delta / dt_sec) >= MAX_PLAUSIBLE_ELBOW_SPEED_DEG_PER_SEC
        )

    def _reset_lowering_accumulators(self, rep):
        rep["pending_lowering_ts"] = None
        rep["pending_lowering_samples"] = []
        rep["lowering_start_ts"] = None
        rep["max_lowering_elbow"] = None
        rep["last_active_lowering_ts"] = None
        rep["lowering_pause_start_ts"] = None
        rep["lowering_pause_anchor_elbow"] = None
        rep["return_start_ts"] = None
        rep["max_lowering_speed"] = 0.0
        rep["lowering_speeds"] = []
        rep["lowering_total_delta"] = 0.0
        rep["max_lowering_step_delta"] = 0.0
        rep["lowering_discontinuities"] = 0
        rep["fast_lowering_frames"] = 0
        rep["fast_lowering_streak"] = 0
        rep["recurl_streak"] = 0

    def _start_arm_rep(self, side, timestamp_ms):
        self.arms[side]["active_rep"] = {
            "side": side,
            "start_ts": timestamp_ms,
            "frames": 0,
            "min_elbow": float("inf"),
            "max_upper_arm": float("-inf"),
            "baseline_trunk": self.baseline_trunk_lean,
            "min_trunk": float("inf"),
            "max_trunk": float("-inf"),
            "max_trunk_swing": 0.0,
            "pending_lowering_ts": None,
            "pending_lowering_samples": [],
            "lowering_start_ts": None,
            "max_lowering_elbow": None,
            "last_active_lowering_ts": None,
            "lowering_pause_start_ts": None,
            "lowering_pause_anchor_elbow": None,
            "return_start_ts": None,
            "max_lowering_speed": 0.0,
            "lowering_speeds": [],
            "lowering_total_delta": 0.0,
            "max_lowering_step_delta": 0.0,
            "lowering_discontinuities": 0,
            "recurl_streak": 0,
            "elbow_drift_frames": 0,
            "body_swing_frames": 0,
            "fast_lowering_frames": 0,
            "fast_lowering_streak": 0,
        }

    def _evaluate_arm_active_frame(
        self,
        side,
        arm,
        metrics,
        elbow_delta,
        dt_sec,
        skip_lowering_velocity=False,
    ):
        rep = arm["active_rep"]
        if rep is None:
            return

        # Apply elbow-drift checks only to the participating arm
        side_upper = metrics["upper_arm_angles"].get(side)
        side_drift = metrics["drift_ratios"].get(side)

        if side_upper is not None:
            rep["max_upper_arm"] = max(rep["max_upper_arm"], side_upper)

        if (side_upper is not None and side_upper > MAX_UPPER_ARM_ANGLE) or (
            side_drift is not None and side_drift > MAX_ELBOW_DRIFT_RATIO
        ):
            rep["elbow_drift_frames"] += 1

        trunk = metrics["trunk_lean"]
        if trunk is not None:
            rep["min_trunk"] = min(rep["min_trunk"], trunk)
            rep["max_trunk"] = max(rep["max_trunk"], trunk)
            baseline_diff = (
                abs(trunk - rep["baseline_trunk"])
                if rep["baseline_trunk"] is not None
                else 0.0
            )
            rep_range = rep["max_trunk"] - rep["min_trunk"]
            swing_delta = max(baseline_diff, rep_range)
            rep["max_trunk_swing"] = max(rep["max_trunk_swing"], swing_delta)

            if trunk > MAX_TRUNK_LEAN_ANGLE or swing_delta >= MAX_TRUNK_SWING_DELTA:
                rep["body_swing_frames"] += 1

        if arm["phase"] == "lowering" and dt_sec > 0:
            if skip_lowering_velocity:
                rep["fast_lowering_streak"] = 0
            elif elbow_delta > 0:
                speed = elbow_delta / dt_sec
                rep["lowering_speeds"].append(speed)
                rep["lowering_total_delta"] += elbow_delta
                rep["max_lowering_step_delta"] = max(rep["max_lowering_step_delta"], elbow_delta)
                rep["max_lowering_speed"] = max(rep["max_lowering_speed"], speed)
                if speed > MAX_LOWERING_SPEED_DEG_PER_SEC:
                    rep["fast_lowering_streak"] += 1
                    if rep["fast_lowering_streak"] >= MIN_PATTERN_FRAMES:
                        rep["fast_lowering_frames"] += 1
                else:
                    rep["fast_lowering_streak"] = 0
            else:
                rep["fast_lowering_streak"] = 0
                if elbow_delta < -2.5:
                    rep["lowering_discontinuities"] += 1

    def _extract_rep_evaluation(self, rep, timestamp_ms):
        min_elbow = rep["min_elbow"] if math.isfinite(rep["min_elbow"]) else None
        lowering_ms = (
            max(0, int(timestamp_ms - rep["lowering_start_ts"]))
            if rep["lowering_start_ts"] is not None
            else None
        )

        had_elbow_drift = rep["elbow_drift_frames"] >= MIN_PATTERN_FRAMES
        had_body_swing = rep["body_swing_frames"] >= MIN_PATTERN_FRAMES

        speed_count = len(rep["lowering_speeds"])
        sorted_speeds = sorted(rep["lowering_speeds"])
        if speed_count == 0:
            median_speed = None
        elif speed_count % 2 == 1:
            median_speed = sorted_speeds[speed_count // 2]
        else:
            mid = speed_count // 2
            median_speed = 0.5 * (sorted_speeds[mid - 1] + sorted_speeds[mid])
        mean_speed = (
            sum(rep["lowering_speeds"]) / speed_count if speed_count > 0 else None
        )
        min_speed = min(rep["lowering_speeds"]) if speed_count > 0 else 0.0
        max_speed = rep["max_lowering_speed"]
        burst_ratio = (
            max_speed / mean_speed if mean_speed is not None and mean_speed > 0 else 1.0
        )
        speed_spread = max_speed - min_speed
        max_step_fraction = (
            rep["max_lowering_step_delta"] / rep["lowering_total_delta"]
            if speed_count >= 4 and rep["lowering_total_delta"] > 0
            else 0.0
        )

        fast_lowering_fraction = (
            rep["fast_lowering_frames"] / speed_count if speed_count > 0 else 0.0
        )
        has_sustained_rapid_drop = (
            speed_count > 0
            and rep["fast_lowering_frames"] >= MIN_PATTERN_FRAMES
            and (
                lowering_ms is None
                or lowering_ms <= MAX_RAPID_DROP_DURATION_MS
            )
            and median_speed is not None
            and median_speed >= MIN_RAPID_DROP_MEAN_SPEED_DEG_PER_SEC
            and (
                (mean_speed is not None and mean_speed >= MIN_RAPID_DROP_MEAN_SPEED_DEG_PER_SEC)
                or fast_lowering_fraction >= MIN_RAPID_DROP_FRAME_FRACTION
            )
        )
        has_abrupt_short_snap = (
            speed_count > 0
            and lowering_ms is not None
            and 0 < lowering_ms < MIN_ABRUPT_LOWERING_MS
            and min_elbow is not None
            and min_elbow <= VALID_REP_PEAK_ELBOW_ANGLE
            and (
                max_speed >= 360.0
                or (median_speed is not None and median_speed >= 320.0)
            )
        )
        has_jerky_fast_drop = (
            speed_count > 0
            and lowering_ms is not None
            and 0 < lowering_ms < MIN_CONTROLLED_LOWERING_MS
            and min_elbow is not None
            and min_elbow <= VALID_REP_PEAK_ELBOW_ANGLE
            and max_speed >= ABRUPT_LOWERING_PEAK_SPEED_DEG_PER_SEC
            and (
                (
                    burst_ratio >= ABRUPT_LOWERING_BURST_RATIO
                    and speed_spread >= ABRUPT_LOWERING_SPEED_SPREAD
                )
                or max_step_fraction >= ABRUPT_LOWERING_STEP_FRACTION
                or rep["lowering_discontinuities"] >= 1
            )
        )
        had_uncontrolled_lowering = (
            has_sustained_rapid_drop or has_abrupt_short_snap or has_jerky_fast_drop
        )

        patterns = []
        if had_elbow_drift:
            patterns.append("elbow_drift")
        if had_body_swing:
            patterns.append("body_swing")
        if had_uncontrolled_lowering:
            patterns.append("uncontrolled_lowering")

        return {
            "min_elbow": min_elbow,
            "lowering_ms": lowering_ms,
            "had_elbow_drift": had_elbow_drift,
            "had_body_swing": had_body_swing,
            "had_uncontrolled_lowering": had_uncontrolled_lowering,
            "patterns": patterns,
            # TEMPORARY DIAGNOSTICS: inspect why uncontrolled_lowering triggers on uploaded videos
            "lowering_diagnostics": {
                "lowering_ms": lowering_ms,
                "max_speed": round(max_speed, 2) if math.isfinite(max_speed) else 0.0,
                "mean_speed": round(mean_speed, 2) if mean_speed is not None else None,
                "median_speed": round(median_speed, 2) if median_speed is not None else None,
                "fast_lowering_frames": rep["fast_lowering_frames"],
                "burst_ratio": round(burst_ratio, 3),
                "speed_spread": round(speed_spread, 2),
                "max_step_fraction": round(max_step_fraction, 3),
                "lowering_discontinuities": rep["lowering_discontinuities"],
                "has_sustained_rapid_drop": has_sustained_rapid_drop,
                "has_abrupt_short_snap": has_abrupt_short_snap,
                "has_jerky_fast_drop": has_jerky_fast_drop,
            },
        }

    def _record_completed_arm_rep(self, side, rep, timestamp_ms):
        eval_data = self._extract_rep_evaluation(rep, timestamp_ms)
        existing = self.last_completed_rep

        is_sync_bilateral = (
            existing is not None
            and existing["side"] != side
            and existing["side"] != "bilateral"
            and rep["start_ts"] is not None
            and existing["endTimestamp"] is not None
            and rep["start_ts"] <= existing["endTimestamp"]
            and (timestamp_ms - existing["endTimestamp"]) <= BILATERAL_SYNC_WINDOW_MS
        )

        if is_sync_bilateral:
            prev_drift = "elbow_drift" in existing["patterns"]
            prev_swing = "body_swing" in existing["patterns"]
            prev_fast = "uncontrolled_lowering" in existing["patterns"]

            if eval_data["had_elbow_drift"] and not prev_drift:
                self.pattern_reps["elbow_drift"] += 1
            if eval_data["had_body_swing"] and not prev_swing:
                self.pattern_reps["body_swing"] += 1
            if eval_data["had_uncontrolled_lowering"] and not prev_fast:
                self.pattern_reps["uncontrolled_lowering"] += 1

            if eval_data["had_elbow_drift"] and math.isfinite(rep["max_upper_arm"]):
                self.worst_upper_arm = (
                    rep["max_upper_arm"]
                    if self.worst_upper_arm is None
                    else max(self.worst_upper_arm, rep["max_upper_arm"])
                )
            if eval_data["had_body_swing"]:
                self.worst_trunk_swing = (
                    rep["max_trunk_swing"]
                    if self.worst_trunk_swing is None
                    else max(self.worst_trunk_swing, rep["max_trunk_swing"])
                )
            if eval_data["had_uncontrolled_lowering"] and eval_data["lowering_ms"] is not None:
                self.fastest_lowering_ms = (
                    eval_data["lowering_ms"]
                    if self.fastest_lowering_ms is None
                    else min(self.fastest_lowering_ms, eval_data["lowering_ms"])
                )

            merged_patterns = list(dict.fromkeys([*existing["patterns"], *eval_data["patterns"]]))
            was_correct = existing["isCorrect"]
            now_correct = len(merged_patterns) == 0
            if was_correct and not now_correct:
                self.correct_rep_count = max(0, self.correct_rep_count - 1)

            existing["side"] = "bilateral"
            existing["endTimestamp"] = max(existing["endTimestamp"], timestamp_ms)
            if eval_data["min_elbow"] is not None:
                prev_min = existing["minElbowAngle"]
                rounded_min = round(eval_data["min_elbow"], 1)
                existing["minElbowAngle"] = (
                    rounded_min if prev_min is None else min(prev_min, rounded_min)
                )
            existing["patterns"] = merged_patterns
            existing["isCorrect"] = now_correct
            existing["maxTrunkSwing"] = max(
                existing.get("maxTrunkSwing", 0.0),
                round(rep["max_trunk_swing"], 1),
            )
            if eval_data["had_uncontrolled_lowering"]:
                existing["loweringDiagnostics"] = eval_data["lowering_diagnostics"]
            return

        if (timestamp_ms - self.last_rep_ts) < MIN_REP_DURATION_MS:
            return

        self.rep_count += 1
        self.last_rep_ts = timestamp_ms

        if eval_data["had_elbow_drift"]:
            self.pattern_reps["elbow_drift"] += 1
            if math.isfinite(rep["max_upper_arm"]):
                self.worst_upper_arm = (
                    rep["max_upper_arm"]
                    if self.worst_upper_arm is None
                    else max(self.worst_upper_arm, rep["max_upper_arm"])
                )
        if eval_data["had_body_swing"]:
            self.pattern_reps["body_swing"] += 1
            self.worst_trunk_swing = (
                rep["max_trunk_swing"]
                if self.worst_trunk_swing is None
                else max(self.worst_trunk_swing, rep["max_trunk_swing"])
            )
        if eval_data["had_uncontrolled_lowering"]:
            self.pattern_reps["uncontrolled_lowering"] += 1
            if eval_data["lowering_ms"] is not None:
                self.fastest_lowering_ms = (
                    eval_data["lowering_ms"]
                    if self.fastest_lowering_ms is None
                    else min(self.fastest_lowering_ms, eval_data["lowering_ms"])
                )

        is_correct = len(eval_data["patterns"]) == 0
        if is_correct:
            self.correct_rep_count += 1

        rep_summary = {
            "repNumber": self.rep_count,
            "side": side,
            "startTimestamp": rep["start_ts"],
            "endTimestamp": timestamp_ms,
            "minElbowAngle": round(eval_data["min_elbow"], 1) if eval_data["min_elbow"] is not None else None,
            "loweringDurationMs": eval_data["lowering_ms"],
            "maxTrunkSwing": round(rep["max_trunk_swing"], 1),
            "patterns": eval_data["patterns"],
            "isCorrect": is_correct,
            "loweringDiagnostics": eval_data["lowering_diagnostics"],
        }
        print(f"[BICEP CURL DIAGNOSTIC] Rep {self.rep_count} ({side}): {eval_data['lowering_diagnostics']}")
        self.rep_history.append(rep_summary)
        self.last_completed_rep = rep_summary

    def _record_incomplete_attempt(self, min_elbow, timestamp_ms):
        within_sync = (timestamp_ms - self.last_incomplete_ts) <= BILATERAL_SYNC_WINDOW_MS
        self.last_incomplete_ts = timestamp_ms

        if min_elbow is not None:
            self.shallowest_incomplete_elbow = (
                min_elbow
                if self.shallowest_incomplete_elbow is None
                else max(self.shallowest_incomplete_elbow, min_elbow)
            )
        if not within_sync:
            self.pattern_reps["incomplete_curl"] += 1

    def _process_arm_frame(self, side, raw_elbow, metrics, timestamp_ms, dt_sec):
        arm = self.arms[side]
        is_post_dropout_transition = (
            self.consecutive_reliable == 1 and arm["smoothed_elbow"] is not None
        )
        reinit_smoothing = self.consecutive_reliable == 1 or arm["smoothed_elbow"] is None
        skip_lowering_velocity = is_post_dropout_transition

        if self.consecutive_reliable == 1:
            arm["pending_glitch_raw"] = None
            arm["pending_glitch_ts"] = None
        elif arm["smoothed_elbow"] is not None and arm["raw_elbow"] is not None:
            if arm["pending_glitch_raw"] is not None:
                returned_near_stable = (
                    abs(raw_elbow - arm["raw_elbow"]) < MAX_PLAUSIBLE_ELBOW_JUMP_DEG
                )
                if returned_near_stable:
                    arm["pending_glitch_raw"] = None
                    arm["pending_glitch_ts"] = None
                    skip_lowering_velocity = True
                else:
                    glitch_dt_sec = (
                        (timestamp_ms - arm["pending_glitch_ts"]) / 1000.0
                        if arm["pending_glitch_ts"] is not None
                        and timestamp_ms > arm["pending_glitch_ts"]
                        else dt_sec
                    )
                    consistent_new_pose = not self._is_implausible_elbow_jump(
                        raw_elbow - arm["pending_glitch_raw"], glitch_dt_sec
                    )
                    if consistent_new_pose:
                        arm["pending_glitch_raw"] = None
                        arm["pending_glitch_ts"] = None
                        reinit_smoothing = True
                        skip_lowering_velocity = True
                    else:
                        arm["pending_glitch_raw"] = raw_elbow
                        arm["pending_glitch_ts"] = timestamp_ms
                        if arm["active_rep"] is not None:
                            arm["active_rep"]["fast_lowering_streak"] = 0
                        return
            elif self._is_implausible_elbow_jump(raw_elbow - arm["raw_elbow"], dt_sec):
                arm["pending_glitch_raw"] = raw_elbow
                arm["pending_glitch_ts"] = timestamp_ms
                if arm["active_rep"] is not None:
                    arm["active_rep"]["fast_lowering_streak"] = 0
                return

        arm["prev_raw_elbow"] = arm["raw_elbow"]
        arm["raw_elbow"] = raw_elbow
        raw_elbow_delta = (
            raw_elbow - arm["prev_raw_elbow"]
            if arm["prev_raw_elbow"] is not None
            else 0.0
        )

        alpha = 1.0 if reinit_smoothing else 0.45
        arm["prev_smoothed_elbow"] = arm["smoothed_elbow"]
        arm["smoothed_elbow"] = (
            raw_elbow
            if arm["smoothed_elbow"] is None
            else alpha * raw_elbow + (1.0 - alpha) * arm["smoothed_elbow"]
        )
        elbow_delta = (
            arm["smoothed_elbow"] - arm["prev_smoothed_elbow"]
            if arm["prev_smoothed_elbow"] is not None
            else 0.0
        )

        if arm["phase"] == "return_to_start":
            if arm["smoothed_elbow"] <= CURL_START_ELBOW_ANGLE and elbow_delta <= -0.5:
                arm["phase"] = "curling"
                arm["awaiting_curl_motion"] = False
                self._start_arm_rep(side, timestamp_ms)
            else:
                arm["phase"] = "starting"
        elif arm["phase"] == "starting":
            if arm["awaiting_curl_motion"] and arm["smoothed_elbow"] >= STARTING_ELBOW_ANGLE:
                arm["awaiting_curl_motion"] = False
            can_enter_curl = (
                arm["smoothed_elbow"] <= CURL_START_ELBOW_ANGLE
                and self._is_upward_curl_motion(elbow_delta, dt_sec)
                if arm["awaiting_curl_motion"]
                else arm["smoothed_elbow"] <= CURL_START_ELBOW_ANGLE
            )
            if can_enter_curl:
                arm["curl_streak"] += 1
                if arm["curl_streak"] >= MIN_TRANSITION_FRAMES:
                    arm["phase"] = "curling"
                    arm["awaiting_curl_motion"] = False
                    self._start_arm_rep(side, timestamp_ms)
                    arm["curl_streak"] = 0
            else:
                arm["curl_streak"] = 0

        rep = arm["active_rep"]
        if rep is not None and arm["phase"] in ("curling", "top", "lowering"):
            rep["frames"] += 1
            rep["min_elbow"] = min(rep["min_elbow"], arm["smoothed_elbow"])
            self.lowest_elbow_angle = (
                rep["min_elbow"]
                if self.lowest_elbow_angle is None
                else min(self.lowest_elbow_angle, rep["min_elbow"])
            )
            self.highest_elbow_angle = (
                arm["smoothed_elbow"]
                if self.highest_elbow_angle is None
                else max(self.highest_elbow_angle, arm["smoothed_elbow"])
            )
            self._evaluate_arm_active_frame(
                side,
                arm,
                metrics,
                elbow_delta,
                dt_sec,
                skip_lowering_velocity=skip_lowering_velocity,
            )

            if arm["phase"] == "curling":
                is_top = arm["smoothed_elbow"] <= TOP_ELBOW_THRESHOLD and elbow_delta >= -2.0
                has_reversal = (
                    rep["min_elbow"] <= VALID_REP_PEAK_ELBOW_ANGLE
                    and arm["smoothed_elbow"] - rep["min_elbow"] >= REVERSAL_DELTA_DEG
                )
                if (
                    arm["smoothed_elbow"] >= STARTING_ELBOW_ANGLE
                    and rep["min_elbow"] > VALID_REP_PEAK_ELBOW_ANGLE
                ):
                    arm["phase"] = "starting"
                    self._reset_arm_rep(side)
                elif is_top or has_reversal:
                    arm["top_streak"] += 1
                    if arm["top_streak"] >= MIN_TRANSITION_FRAMES:
                        arm["phase"] = "top"
                        arm["top_streak"] = 0
                else:
                    arm["top_streak"] = 0

            elif arm["phase"] == "top":
                is_lowering = (
                    arm["smoothed_elbow"] - rep["min_elbow"] >= LOWERING_START_DELTA_DEG
                    and elbow_delta >= 0.5
                )
                jumped_start = arm["smoothed_elbow"] >= STARTING_ELBOW_ANGLE
                if is_lowering or jumped_start:
                    if rep["pending_lowering_ts"] is None:
                        rep["pending_lowering_ts"] = timestamp_ms
                    if not skip_lowering_velocity and dt_sec > 0 and elbow_delta > 0:
                        rep["pending_lowering_samples"].append(
                            (elbow_delta, elbow_delta / dt_sec)
                        )
                    arm["lowering_streak"] += 1
                    if arm["lowering_streak"] >= MIN_TRANSITION_FRAMES or jumped_start:
                        arm["phase"] = "lowering"
                        rep["lowering_start_ts"] = (
                            rep["pending_lowering_ts"]
                            if rep["pending_lowering_ts"] is not None
                            else timestamp_ms
                        )
                        rep["max_lowering_elbow"] = arm["smoothed_elbow"]
                        rep["last_active_lowering_ts"] = timestamp_ms
                        rep["lowering_pause_start_ts"] = None
                        rep["lowering_pause_anchor_elbow"] = arm["smoothed_elbow"]
                        for delta_val, speed_val in rep["pending_lowering_samples"]:
                            rep["lowering_speeds"].append(speed_val)
                            rep["lowering_total_delta"] += delta_val
                            rep["max_lowering_step_delta"] = max(
                                rep["max_lowering_step_delta"], delta_val
                            )
                            rep["max_lowering_speed"] = max(
                                rep["max_lowering_speed"], speed_val
                            )
                            if speed_val > MAX_LOWERING_SPEED_DEG_PER_SEC:
                                rep["fast_lowering_streak"] += 1
                                if rep["fast_lowering_streak"] >= MIN_PATTERN_FRAMES:
                                    rep["fast_lowering_frames"] += 1
                            else:
                                rep["fast_lowering_streak"] = 0
                        rep["pending_lowering_samples"] = []
                        arm["lowering_streak"] = 0
                else:
                    rep["pending_lowering_ts"] = None
                    rep["pending_lowering_samples"] = []
                    arm["lowering_streak"] = 0

            elif arm["phase"] == "lowering":
                rep["max_lowering_elbow"] = (
                    arm["smoothed_elbow"]
                    if rep["max_lowering_elbow"] is None
                    else max(rep["max_lowering_elbow"], arm["smoothed_elbow"])
                )

                if rep["lowering_pause_anchor_elbow"] is None:
                    rep["lowering_pause_anchor_elbow"] = arm["smoothed_elbow"]
                    rep["last_active_lowering_ts"] = timestamp_ms
                elif (
                    abs(arm["smoothed_elbow"] - rep["lowering_pause_anchor_elbow"])
                    > LOWERING_PAUSE_BAND_DEG
                ):
                    if arm["smoothed_elbow"] > rep["lowering_pause_anchor_elbow"]:
                        rep["last_active_lowering_ts"] = timestamp_ms
                    rep["lowering_pause_anchor_elbow"] = arm["smoothed_elbow"]
                    rep["lowering_pause_start_ts"] = None
                elif rep["lowering_pause_start_ts"] is None:
                    rep["lowering_pause_start_ts"] = timestamp_ms

                pause_duration_ms = (
                    timestamp_ms - rep["lowering_pause_start_ts"]
                    if rep["lowering_pause_start_ts"] is not None
                    else 0
                )

                is_near_top_bounce = (
                    elbow_delta <= -3.0 and arm["smoothed_elbow"] < TOP_ELBOW_THRESHOLD
                )
                upward_excursion = (
                    rep["max_lowering_elbow"] - arm["smoothed_elbow"]
                    if rep["max_lowering_elbow"] is not None
                    else 0.0
                )
                has_recurl_velocity = (
                    arm["smoothed_elbow"] <= CURL_START_ELBOW_ANGLE
                    and raw_elbow_delta <= 0.0
                    and self._is_upward_curl_motion(elbow_delta, dt_sec)
                )
                has_recurl_excursion = (
                    arm["smoothed_elbow"] < STARTING_ELBOW_ANGLE
                    and upward_excursion >= RECURL_EXCURSION_DEG
                    and raw_elbow_delta <= 0.0
                    and elbow_delta <= -0.5
                )

                if has_recurl_velocity or has_recurl_excursion:
                    rep["recurl_streak"] += 1
                else:
                    rep["recurl_streak"] = 0
                is_starting_new_curl = rep["recurl_streak"] >= MIN_TRANSITION_FRAMES

                if is_near_top_bounce or is_starting_new_curl:
                    started_fresh_attempt = (
                        not is_near_top_bounce
                        and arm["smoothed_elbow"] >= FRESH_RECURL_MIN_ELBOW_ANGLE
                        and rep["min_elbow"] <= VALID_REP_PEAK_ELBOW_ANGLE
                    )
                    arm["phase"] = "curling"
                    arm["starting_streak"] = 0
                    if started_fresh_attempt:
                        self._start_arm_rep(side, timestamp_ms)
                        fresh_rep = arm["active_rep"]
                        fresh_rep["frames"] = 1
                        fresh_rep["min_elbow"] = arm["smoothed_elbow"]
                        self._evaluate_arm_active_frame(
                            side, arm, metrics, elbow_delta, dt_sec
                        )
                    else:
                        self._reset_lowering_accumulators(rep)
                elif arm["smoothed_elbow"] >= STARTING_ELBOW_ANGLE:
                    if rep["return_start_ts"] is None:
                        rep["return_start_ts"] = timestamp_ms
                    arm["starting_streak"] += 1
                    rep_end_ts = (
                        rep["return_start_ts"]
                        if rep["return_start_ts"] is not None
                        else timestamp_ms
                    )
                    rep_duration_ok = (
                        rep["start_ts"] is not None
                        and (rep_end_ts - rep["start_ts"]) >= MIN_REP_DURATION_MS
                    )
                    enough_frames = rep["frames"] >= MIN_REP_FRAMES
                    settled_at_start = (
                        arm["starting_streak"] >= MIN_TRANSITION_FRAMES
                        or arm["smoothed_elbow"] >= STARTING_ELBOW_ANGLE + 4.0
                    )

                    if settled_at_start:
                        reached_full_curl = rep["min_elbow"] <= SUFFICIENT_CURL_ELBOW_ANGLE
                        reached_partial_curl = rep["min_elbow"] <= VALID_REP_PEAK_ELBOW_ANGLE

                        if rep_duration_ok and enough_frames and reached_full_curl:
                            self._record_completed_arm_rep(side, rep, timestamp_ms)
                            arm["phase"] = "return_to_start"
                            self._reset_arm_rep(side)
                        else:
                            if (
                                rep_duration_ok
                                and enough_frames
                                and reached_partial_curl
                                and not reached_full_curl
                            ):
                                self._record_incomplete_attempt(rep["min_elbow"], timestamp_ms)
                            arm["phase"] = "starting"
                            self._reset_arm_rep(side)
                elif (
                    arm["smoothed_elbow"] >= RESTING_RETURN_ELBOW_ANGLE
                    and pause_duration_ms >= LOWERING_PAUSE_COMPLETE_MS
                ):
                    effective_end_ts = (
                        rep["last_active_lowering_ts"]
                        if rep["last_active_lowering_ts"] is not None
                        else (
                            rep["lowering_pause_start_ts"]
                            if rep["lowering_pause_start_ts"] is not None
                            else timestamp_ms
                        )
                    )
                    rep_duration_ok = (
                        rep["start_ts"] is not None
                        and (effective_end_ts - rep["start_ts"]) >= MIN_REP_DURATION_MS
                    )
                    enough_frames = rep["frames"] >= MIN_REP_FRAMES
                    reached_full_curl = rep["min_elbow"] <= SUFFICIENT_CURL_ELBOW_ANGLE
                    reached_partial_curl = rep["min_elbow"] <= VALID_REP_PEAK_ELBOW_ANGLE

                    if rep_duration_ok and enough_frames and reached_full_curl:
                        self._record_completed_arm_rep(side, rep, effective_end_ts)
                        arm["phase"] = "return_to_start"
                        self._reset_arm_rep(side)
                    else:
                        if (
                            rep_duration_ok
                            and enough_frames
                            and reached_partial_curl
                            and not reached_full_curl
                        ):
                            self._record_incomplete_attempt(rep["min_elbow"], effective_end_ts)
                        arm["phase"] = "starting"
                        self._reset_arm_rep(side)
                elif pause_duration_ms >= LOWERING_STALL_RESET_MS:
                    arm["phase"] = "starting"
                    self._reset_arm_rep(side, awaiting_curl_motion=True)
                else:
                    arm["starting_streak"] = 0
                    rep["return_start_ts"] = None

    def process_landmarks(self, landmarks, timestamp_ms):
        metrics = extract_bicep_curl_frame_metrics(landmarks)
        if not metrics["is_reliable"]:
            self.consecutive_reliable = 0
            return

        self.valid_frames += 1

        is_upright_posture = (
            metrics["trunk_lean"] is not None
            and metrics["trunk_lean"] <= MAX_UPRIGHT_TRUNK_LEAN_ANGLE
        )
        if not is_upright_posture:
            self.non_upright_streak += 1
            self.consecutive_reliable = 0
            for side in ("left", "right"):
                arm = self.arms[side]
                arm["curl_streak"] = 0
                if arm["active_rep"] is None or self.non_upright_streak >= MIN_TRANSITION_FRAMES:
                    arm["phase"] = "starting"
                    self._reset_arm_rep(side)
            return

        self.non_upright_streak = 0
        self.consecutive_reliable += 1

        dt_sec = (
            (timestamp_ms - self.last_valid_ts) / 1000.0
            if self.last_valid_ts is not None and timestamp_ms > self.last_valid_ts
            else 0.0
        )
        self.last_valid_ts = timestamp_ms

        left_elbow = metrics["elbow_angles"]["left"]
        right_elbow = metrics["elbow_angles"]["right"]

        self.left_elbows.append(left_elbow)
        self.right_elbows.append(right_elbow)

        upper_avg = _average(list(metrics["upper_arm_angles"].values()))
        if upper_avg is not None:
            self.upper_arm_angles.append(upper_avg)
        if metrics["trunk_lean"] is not None:
            self.trunk_leans.append(metrics["trunk_lean"])

        if (
            self.arms["left"]["phase"] == "starting"
            and self.arms["right"]["phase"] == "starting"
            and self.arms["left"]["curl_streak"] == 0
            and self.arms["right"]["curl_streak"] == 0
            and (
                self.arms["left"]["smoothed_elbow"] is None
                or self.arms["left"]["smoothed_elbow"] >= STARTING_ELBOW_ANGLE
            )
            and (
                self.arms["right"]["smoothed_elbow"] is None
                or self.arms["right"]["smoothed_elbow"] >= STARTING_ELBOW_ANGLE
            )
            and metrics["trunk_lean"] is not None
            and metrics["trunk_lean"] <= MAX_TRUNK_LEAN_ANGLE
        ):
            self.baseline_trunk_lean = (
                metrics["trunk_lean"]
                if self.baseline_trunk_lean is None
                else 0.2 * metrics["trunk_lean"] + 0.8 * self.baseline_trunk_lean
            )

        self._process_arm_frame("left", left_elbow, metrics, timestamp_ms, dt_sec)
        self._process_arm_frame("right", right_elbow, metrics, timestamp_ms, dt_sec)

    def build_result(self):
        if self.valid_frames == 0:
            return {
                "exerciseId": "bicep_curl",
                "exerciseName": "Bicep Curl Assessment",
                "repCount": 0,
                "correctRepCount": 0,
                "overallScore": None,
                "summary": "Move into the camera view. No reliable upper-body landmarks were detected.",
                "observations": [],
                "jointAngles": [],
                "identifiedIssues": [],
                "recommendations": [],
                "isIncomplete": True,
                "incompleteReason": (
                    "Move into the camera view. Ensure both arms and upper body remain clearly visible."
                ),
            }

        avg_left = _average(self.left_elbows)
        avg_right = _average(self.right_elbows)
        avg_upper_arm = _average(self.upper_arm_angles)
        avg_trunk = _average(self.trunk_leans)

        identified_issues = []
        recommendations = []
        denom = max(self.rep_count, 1)

        if self.pattern_reps["elbow_drift"] > 0:
            count = self.pattern_reps["elbow_drift"]
            identified_issues.append(
                {
                    "id": "elbow_drift",
                    "title": "Keep your elbows close to your body.",
                    "description": (
                        "Upper arms drifted away from the torso during curling"
                        + (
                            f" (up to {self.worst_upper_arm:.1f}° upper-arm swing)."
                            if self.worst_upper_arm is not None
                            else "."
                        )
                    ),
                    "severity": (
                        "high"
                        if self.worst_upper_arm is not None and self.worst_upper_arm > 48
                        else "moderate"
                    ),
                    "bodyRegion": "Shoulders & Elbows",
                    "frequency": f"{count} incomplete attempt{'s' if count != 1 else ''} detected",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "wall-braced-strict-curl",
                    "Wall-Supported Strict Bicep Curl",
                    "Keep your elbows close to your body.",
                    "Your elbows drifted away from your sides while curling, shifting tension away from the biceps.",
                    "Shoulders & Elbows",
                    "3 sets × 10–12 reps",
                    "Uses light wall contact behind the upper arms to cue stationary elbow alignment.",
                    [
                        "Stand with your upper back and backs of your upper arms resting lightly against a flat wall.",
                        "Pin your elbows gently near your ribs and curl without letting elbows lift off the wall.",
                        "Lower smoothly back down while keeping your upper arms vertical.",
                    ],
                    [
                        "Keep upper arms perpendicular to the floor",
                        "Pin elbows softly alongside your ribcage",
                    ],
                )
            )

        if self.pattern_reps["body_swing"] > 0:
            count = self.pattern_reps["body_swing"]
            identified_issues.append(
                {
                    "id": "body_swing",
                    "title": "Avoid swinging your upper body.",
                    "description": (
                        "Upper-body rocking or torso momentum was detected during curling"
                        + (
                            f" ({self.worst_trunk_swing:.1f}° torso swing)."
                            if self.worst_trunk_swing is not None
                            else "."
                        )
                    ),
                    "severity": (
                        "high"
                        if self.worst_trunk_swing is not None and self.worst_trunk_swing >= 16
                        else "moderate"
                    ),
                    "bodyRegion": "Trunk & Core",
                    "frequency": f"{count} incomplete attempt{'s' if count != 1 else ''} detected",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "tall-kneeling-core-curl",
                    "Tall-Kneeling Core-Braced Curl",
                    "Avoid swinging your upper body.",
                    "Torso rocking adds momentum to lift the weight instead of isolating the biceps.",
                    "Trunk & Core",
                    "3 sets × 8–10 reps",
                    "Removes lower-body drive so your torso stays upright and braced.",
                    [
                        "Kneel upright on a mat with hips extended and ribs stacked over your pelvis.",
                        "Brace your core gently before initiating the curl and keep your shoulders still.",
                        "Curl smoothly without leaning backward, then lower with control.",
                    ],
                    [
                        "Keep chest stacked over hips",
                        "Use a lighter load if your torso begins to sway",
                    ],
                )
            )

        if self.pattern_reps["incomplete_curl"] > 0:
            count = self.pattern_reps["incomplete_curl"]
            identified_issues.append(
                {
                    "id": "incomplete_curl",
                    "title": "Complete the curling movement.",
                    "description": (
                        "Elbow flexion stopped short of a full curl"
                        + (
                            f" (minimum elbow angle {self.shallowest_incomplete_elbow:.1f}° vs target ≤ {int(SUFFICIENT_CURL_ELBOW_ANGLE)}°)."
                            if self.shallowest_incomplete_elbow is not None
                            else "."
                        )
                    ),
                    "severity": (
                        "high"
                        if self.shallowest_incomplete_elbow is not None
                        and self.shallowest_incomplete_elbow > 88
                        else "moderate"
                    ),
                    "bodyRegion": "Elbows",
                    "frequency": f"{count} incomplete attempt{'s' if count != 1 else ''} detected",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "full-rom-pause-curl",
                    "Full-Range Pause Bicep Curl",
                    "Complete the curling movement.",
                    "Stopping before full elbow flexion limits bicep recruitment in the top half of the curl.",
                    "Elbows",
                    "3 sets × 10 reps",
                    "Builds strength through the full flexion arc with a brief pause at the top.",
                    [
                        "Start with arms fully extended at your sides.",
                        "Curl both forearms smoothly until hands approach shoulder height.",
                        "Pause 1 second at the top, then extend fully back down.",
                    ],
                    [
                        "Start each rep from full arm extension",
                        "Pause gently at peak contraction",
                    ],
                )
            )

        if self.pattern_reps["uncontrolled_lowering"] > 0:
            count = self.pattern_reps["uncontrolled_lowering"]
            identified_issues.append(
                {
                    "id": "uncontrolled_lowering",
                    "title": "Lower your arms in a controlled manner.",
                    "description": (
                        "Arms dropped too rapidly during the lowering phase"
                        + (
                            f" ({self.fastest_lowering_ms} ms descent)."
                            if self.fastest_lowering_ms is not None
                            else "."
                        )
                    ),
                    "severity": (
                        "high"
                        if self.fastest_lowering_ms is not None and self.fastest_lowering_ms < 300
                        else "moderate"
                    ),
                    "bodyRegion": "Elbows & Forearms",
                    "frequency": f"{count} incomplete attempt{'s' if count != 1 else ''} detected",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "tempo-eccentric-curl",
                    "3-Second Eccentric Tempo Curl",
                    "Lower your arms in a controlled manner.",
                    "Dropping the weight quickly reduces eccentric control and adds stress at the elbow.",
                    "Elbows & Forearms",
                    "3 sets × 8–10 reps",
                    "Reinforces smooth muscular control using a deliberate 3-second lowering count.",
                    [
                        "Curl smoothly up over 1–2 seconds with elbows tucked near your sides.",
                        "Count 3 full seconds while lowering your forearms back to the start.",
                        "Stop smoothly at the bottom without bouncing.",
                    ],
                    [
                        "Take 3 full seconds to lower every repetition",
                        "Resist gravity smoothly all the way down",
                    ],
                )
            )

        if not identified_issues and self.rep_count > 0:
            recommendations.append(
                _make_recommendation(
                    "controlled-strict-curl-maintenance",
                    "Controlled Tempo Strict Bicep Curl",
                    "Upper-Body Form Maintenance",
                    "Your curls showed steady elbow stability, full flexion, and controlled lowering.",
                    "Upper Body",
                    "2–3 sets × 10–12 reps",
                    "Reinforces strict elbow alignment and smooth eccentric control.",
                    [
                        "Stand upright with elbows steady at your sides.",
                        "Curl smoothly through full range of motion and pause 1 second at the top.",
                        "Lower over 2–3 seconds back to the starting position.",
                    ],
                    [
                        "Keep upper arms stationary",
                        "Maintain smooth 2-1-2 curl tempo",
                    ],
                    priority="maintenance",
                )
            )

        observations = [
            {
                "id": "pose_detection",
                "title": "Pose Detection",
                "description": f"Both arms and upper body tracked in {self.valid_frames} video frames.",
                "severity": "optimal",
                "bodyRegion": "Upper Body",
            },
            {
                "id": "bicep_rep_summary",
                "title": f"{self.rep_count} Bicep Curl Repetition{'s' if self.rep_count != 1 else ''} Completed ({self.correct_rep_count} Correct)",
                "description": (
                    (
                        f"Elbow angle ranged from {self.highest_elbow_angle:.1f}° down to "
                        f"{self.lowest_elbow_angle:.1f}° across {self.rep_count} total rep(s) "
                        f"({self.correct_rep_count} with clean form)."
                    )
                    if self.lowest_elbow_angle is not None and self.highest_elbow_angle is not None
                    else f"Completed {self.rep_count} total rep(s) ({self.correct_rep_count} with clean form)."
                ),
                "severity": "optimal" if not identified_issues and self.rep_count > 0 else "moderate",
                "bodyRegion": "Elbows",
            },
        ]

        for issue in identified_issues:
            observations.append(
                {
                    "id": f"obs-{issue['id']}",
                    "title": issue["title"],
                    "description": issue["description"],
                    "severity": issue["severity"],
                    "bodyRegion": issue["bodyRegion"],
                }
            )

        joint_angles = [
            _metric("left_elbow", "Left Elbow Angle", avg_left, "optimal" if avg_left is not None else "pending", "Left", "35° – 175°"),
            _metric("right_elbow", "Right Elbow Angle", avg_right, "optimal" if avg_right is not None else "pending", "Right", "35° – 175°"),
            _metric(
                "min_elbow",
                "Peak Curl Elbow Angle",
                self.lowest_elbow_angle,
                (
                    "optimal"
                    if self.lowest_elbow_angle is not None
                    and self.lowest_elbow_angle <= SUFFICIENT_CURL_ELBOW_ANGLE
                    else "caution"
                ),
                "Bilateral",
                "≤ 68°",
            ),
            _metric(
                "upper_arm",
                "Average Upper-Arm Angle",
                avg_upper_arm,
                "optimal" if avg_upper_arm is not None and avg_upper_arm <= MAX_UPPER_ARM_ANGLE else "caution",
                "Bilateral",
                "≤ 35°",
            ),
            _metric(
                "trunk_lean",
                "Average Torso Lean",
                avg_trunk,
                "optimal" if avg_trunk is not None and avg_trunk <= MAX_TRUNK_LEAN_ANGLE else "caution",
                "Midline",
                "≤ 20°",
            ),
        ]

        overall_score = (
            round((self.correct_rep_count / self.rep_count) * 100)
            if self.rep_count > 0
            else None
        )

        if self.rep_count == 0:
            summary = (
                "No complete bicep curl repetitions were detected. "
                "Complete a controlled curl from the starting position "
                "and return to the starting position for assessment."
            )
        elif identified_issues:
            summary = (
                f"Detected {self.rep_count} bicep curl repetition(s) "
                f"({self.correct_rep_count} correct). "
                f"Identified {len(identified_issues)} form issue(s) for review."
            )
        else:
            summary = (
                f"Detected {self.rep_count} bicep curl repetition(s) "
                f"({self.correct_rep_count} correct). "
                "Good curl! No form issues flagged."
            )

        return {
            "exerciseId": "bicep_curl",
            "exerciseName": "Bicep Curl Assessment",
            "repCount": self.rep_count,
            "correctRepCount": self.correct_rep_count,
            "overallScore": overall_score,
            "summary": summary,
            "observations": observations,
            "jointAngles": joint_angles,
            "identifiedIssues": identified_issues,
            "recommendations": recommendations,
            "loweringDiagnostics": [
                {
                    "repNumber": rep_item["repNumber"],
                    "side": rep_item["side"],
                    "patterns": rep_item["patterns"],
                    **rep_item["loweringDiagnostics"],
                }
                for rep_item in self.rep_history
            ],
            "isIncomplete": False,
            "incompleteReason": None,
        }


def analyze_bicep_curl_video(video_path):
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Pose model not found: {MODEL_PATH}")

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise ValueError("Unable to open uploaded video.")

    base_options = mp.tasks.BaseOptions(model_asset_path=str(MODEL_PATH))
    options = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=base_options,
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        num_poses=1,
    )
    detector = mp.tasks.vision.PoseLandmarker.create_from_options(options)

    tracker = BicepCurlSequenceTracker()
    frame_count = 0

    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        fps = fps if fps and fps > 0 else 30.0

        while True:
            success, frame = cap.read()
            if not success:
                break

            timestamp_ms = int(frame_count * 1000 / fps)
            rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
            result = detector.detect_for_video(mp_image, timestamp_ms)

            if result.pose_landmarks:
                tracker.process_landmarks(result.pose_landmarks[0], timestamp_ms)
            else:
                tracker.process_landmarks([], timestamp_ms)

            frame_count += 1
    finally:
        detector.close()
        cap.release()

    return tracker.build_result()
