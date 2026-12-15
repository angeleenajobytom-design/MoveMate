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
    "nose": 0,
    "left_shoulder": 11,
    "right_shoulder": 12,
    "left_hip": 23,
    "right_hip": 24,
    "left_knee": 25,
    "right_knee": 26,
    "left_ankle": 27,
    "right_ankle": 28,
    "left_heel": 29,
    "right_heel": 30,
    "left_foot_index": 31,
    "right_foot_index": 32,
}

SMOOTHING_ALPHA = 0.45
STANDING_KNEE_ANGLE = 155.0
DESCENT_START_KNEE_ANGLE = 148.0
BOTTOM_KNEE_THRESHOLD = 118.0
VALID_REP_PEAK_KNEE_ANGLE = 135.0
SUFFICIENT_DEPTH_KNEE_ANGLE = 108.0
REVERSAL_DELTA_DEG = 5.0
ASCENT_START_DELTA_DEG = 6.0
MIN_TRANSITION_FRAMES = 2
MIN_STANDING_EXIT_FRAMES = 3
RECOVERY_STABLE_FRAMES = 3
MIN_RELIABLE_BOTTOM_FRAMES_FOR_DEPTH = 2
MAX_NON_LEAD_KNEE_FOR_VALID_LUNGE = 152.0
MIN_REP_DURATION_MS = 400
MIN_REP_FRAMES = 4

MIN_FRONTAL_HIP_WIDTH = 0.055
MIN_FRONTAL_SHOULDER_WIDTH = 0.07
VALGUS_MEDIAL_OFFSET_THRESHOLD = 0.22
VALGUS_HIP_OFFSET_THRESHOLD = 0.14
VALGUS_MAX_FRONT_KNEE_ANGLE = 135.0

MAX_TRUNK_LEAN_ANGLE = 30.0
MAX_TRUNK_SWAY_DELTA = 16.0

MAX_DESCENT_SPEED_DEG_PER_SEC = 250.0
MIN_CONTROLLED_DESCENT_MS = 420
MIN_RAPID_DESCENT_MEAN_SPEED_DEG_PER_SEC = 210.0
DESCENT_PAUSE_DISCONTINUITY_DEG = 8.0
MIN_PATTERN_FRAMES = 2

MAX_PLAUSIBLE_KNEE_JUMP_DEG = 45.0
MAX_PLAUSIBLE_KNEE_SPEED_DEG_PER_SEC = 1200.0
MAX_PLAUSIBLE_KNEE_SINGLE_STEP_DEG = 85.0

DISCLAIMER = (
    "This movement screen highlights form patterns for educational exercise feedback "
    "and does not diagnose conditions or predict injuries."
)


def _in_frame(point):
    return 0.0 <= point.x <= 1.0 and 0.0 <= point.y <= 1.0


def get_landmark(landmarks, index, require_in_frame=True):
    if landmarks is None or index >= len(landmarks):
        return None

    point = landmarks[index]
    vis = getattr(point, "visibility", 0.0)
    if (
        vis < VISIBILITY_THRESHOLD
        or not math.isfinite(point.x)
        or not math.isfinite(point.y)
    ):
        return None

    if require_in_frame and not _in_frame(point):
        return None

    z_val = getattr(point, "z", 0.0)
    return (point.x, point.y, z_val if isinstance(z_val, (int, float)) and math.isfinite(z_val) else None)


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
        shoulder = ((l_shoulder[0] + r_shoulder[0]) / 2.0, (l_shoulder[1] + r_shoulder[1]) / 2.0)
        hip = ((l_hip[0] + r_hip[0]) / 2.0, (l_hip[1] + r_hip[1]) / 2.0)
    elif l_shoulder and l_hip:
        shoulder, hip = (l_shoulder[0], l_shoulder[1]), (l_hip[0], l_hip[1])
    elif r_shoulder and r_hip:
        shoulder, hip = (r_shoulder[0], r_shoulder[1]), (r_hip[0], r_hip[1])
    else:
        return None

    dx = shoulder[0] - hip[0]
    dy = hip[1] - shoulder[1]
    mag = math.hypot(dx, dy)
    if mag < 1e-6:
        return None

    return math.degrees(math.acos(max(-1.0, min(1.0, dy / mag))))


def _detect_front_leg(
    l_knee,
    r_knee,
    l_ankle,
    r_ankle,
    l_foot,
    r_foot,
    l_heel,
    r_heel,
    nose,
    mid_hip,
    left_knee_angle,
    right_knee_angle,
):
    if l_knee is None or r_knee is None or l_ankle is None or r_ankle is None:
        return None

    min_angle = min(
        left_knee_angle if left_knee_angle is not None else 180.0,
        right_knee_angle if right_knee_angle is not None else 180.0,
    )
    has_lunge_posture = (
        min_angle < 152.0
        or abs(l_knee[1] - r_knee[1]) >= 0.022
        or abs(l_ankle[0] - r_ankle[0]) >= 0.07
        or abs(l_ankle[1] - r_ankle[1]) >= 0.03
    )
    if not has_lunge_posture:
        return None

    knee_y_diff = r_knee[1] - l_knee[1]
    if abs(knee_y_diff) >= 0.022:
        return "left" if knee_y_diff > 0 else "right"

    ankle_x_diff = l_ankle[0] - r_ankle[0]
    if abs(ankle_x_diff) >= 0.07:
        facing_sign = 0.0
        if l_foot and l_heel and abs(l_foot[0] - l_heel[0]) >= 0.02:
            facing_sign = 1.0 if l_foot[0] > l_heel[0] else -1.0
        elif r_foot and r_heel and abs(r_foot[0] - r_heel[0]) >= 0.02:
            facing_sign = 1.0 if r_foot[0] > r_heel[0] else -1.0
        elif nose and mid_hip and abs(nose[0] - mid_hip[0]) >= 0.03:
            facing_sign = 1.0 if nose[0] > mid_hip[0] else -1.0

        if facing_sign != 0.0:
            return "left" if ankle_x_diff * facing_sign > 0 else "right"

    if (
        l_ankle[2] is not None
        and r_ankle[2] is not None
        and abs(l_ankle[2] - r_ankle[2]) >= 0.06
    ):
        return "left" if l_ankle[2] < r_ankle[2] else "right"

    if abs(l_ankle[1] - r_ankle[1]) >= 0.03:
        return "left" if l_ankle[1] > r_ankle[1] else "right"

    if (
        left_knee_angle is not None
        and right_knee_angle is not None
        and abs(left_knee_angle - right_knee_angle) >= 6.0
    ):
        return "left" if left_knee_angle < right_knee_angle else "right"

    return None


def extract_lunge_frame_metrics(landmarks):
    nose = get_landmark(landmarks, LANDMARKS["nose"], require_in_frame=False)
    l_shoulder = get_landmark(landmarks, LANDMARKS["left_shoulder"])
    r_shoulder = get_landmark(landmarks, LANDMARKS["right_shoulder"])
    l_hip = get_landmark(landmarks, LANDMARKS["left_hip"])
    r_hip = get_landmark(landmarks, LANDMARKS["right_hip"])
    l_knee = get_landmark(landmarks, LANDMARKS["left_knee"])
    r_knee = get_landmark(landmarks, LANDMARKS["right_knee"])
    l_ankle = get_landmark(landmarks, LANDMARKS["left_ankle"])
    r_ankle = get_landmark(landmarks, LANDMARKS["right_ankle"])
    l_heel = get_landmark(landmarks, LANDMARKS["left_heel"], require_in_frame=False)
    r_heel = get_landmark(landmarks, LANDMARKS["right_heel"], require_in_frame=False)
    l_foot = get_landmark(landmarks, LANDMARKS["left_foot_index"], require_in_frame=False)
    r_foot = get_landmark(landmarks, LANDMARKS["right_foot_index"], require_in_frame=False)

    left_leg_visible = all((l_hip, l_knee, l_ankle))
    right_leg_visible = all((r_hip, r_knee, r_ankle))
    torso_visible = (l_shoulder is not None and l_hip is not None) or (
        r_shoulder is not None and r_hip is not None
    )

    if not (left_leg_visible and right_leg_visible and torso_visible):
        return {
            "is_reliable": False,
            "front_leg": None,
            "knee_angles": {},
            "trunk_lean": None,
            "frontal_observable": False,
            "front_knee_medial_offset": None,
            "front_knee_hip_offset": None,
        }

    left_knee_angle = calculate_angle(l_hip, l_knee, l_ankle)
    right_knee_angle = calculate_angle(r_hip, r_knee, r_ankle)

    if left_knee_angle is None or right_knee_angle is None:
        return {
            "is_reliable": False,
            "front_leg": None,
            "knee_angles": {},
            "trunk_lean": None,
            "frontal_observable": False,
            "front_knee_medial_offset": None,
            "front_knee_hip_offset": None,
        }

    mid_hip = ((l_hip[0] + r_hip[0]) / 2.0, (l_hip[1] + r_hip[1]) / 2.0)
    front_leg = _detect_front_leg(
        l_knee,
        r_knee,
        l_ankle,
        r_ankle,
        l_foot,
        r_foot,
        l_heel,
        r_heel,
        nose,
        mid_hip,
        left_knee_angle,
        right_knee_angle,
    )

    front_knee_angle = (
        left_knee_angle
        if front_leg == "left"
        else right_knee_angle
        if front_leg == "right"
        else None
    )

    frontal_observable = False
    front_knee_medial_offset = None
    front_knee_hip_offset = None

    if l_shoulder is not None and r_shoulder is not None:
        hip_width = abs(l_hip[0] - r_hip[0])
        shoulder_width = abs(l_shoulder[0] - r_shoulder[0])
        if (
            hip_width >= MIN_FRONTAL_HIP_WIDTH
            and shoulder_width >= MIN_FRONTAL_SHOULDER_WIDTH
            and front_leg is not None
        ):
            hip_mid_x = (l_hip[0] + r_hip[0]) / 2.0
            front_hip = l_hip if front_leg == "left" else r_hip
            front_knee = l_knee if front_leg == "left" else r_knee
            front_ankle = l_ankle if front_leg == "left" else r_ankle
            diff_x = front_hip[0] - hip_mid_x
            if abs(diff_x) > 1e-6:
                outward_sign = 1.0 if diff_x > 0 else -1.0
                front_knee_medial_offset = (
                    (front_ankle[0] - front_knee[0]) * outward_sign
                ) / hip_width
                front_knee_hip_offset = (
                    (front_hip[0] - front_knee[0]) * outward_sign
                ) / hip_width
                frontal_observable = True

    return {
        "is_reliable": True,
        "front_leg": front_leg,
        "knee_angles": {
            "left": left_knee_angle,
            "right": right_knee_angle,
            "front": front_knee_angle,
        },
        "trunk_lean": calculate_trunk_lean(landmarks),
        "frontal_observable": frontal_observable,
        "front_knee_medial_offset": front_knee_medial_offset,
        "front_knee_hip_offset": front_knee_hip_offset,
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


class LungeSequenceTracker:
    """Stateful frame-by-frame Lunge evaluator matching frontend thresholds."""

    def __init__(self):
        self.valid_frames = 0
        self.phase = "standing"
        self.rep_count = 0
        self.correct_rep_count = 0

        self.baseline_trunk_lean = None
        self.last_valid_ts = None
        self.last_rep_ts = -1e9
        self.consecutive_reliable = 0
        self.has_seen_reliable = False
        self.had_dropout = False

        self.raw_left_knee = None
        self.raw_right_knee = None
        self.smoothed_left_knee = None
        self.smoothed_right_knee = None
        self.prev_driving_knee = None
        self.smoothed_driving_knee = None

        self.pending_glitch_left = None
        self.pending_glitch_right = None
        self.pending_glitch_ts = None

        self.descent_streak = 0
        self.pending_descent_start_ts = None
        self.pending_descent_speeds = []
        self.bottom_streak = 0
        self.ascent_streak = 0
        self.standing_streak = 0

        self.active_rep = None
        self.rep_history = []
        self.pattern_reps = defaultdict(int)

        self.left_knees = []
        self.right_knees = []
        self.trunk_leans = []
        self.lowest_front_knee_angle = None

        self.worst_medial_offset = None
        self.worst_trunk_lean = None
        self.worst_trunk_sway = None
        self.shallowest_incomplete_knee = None
        self.fastest_descent_speed = None

    def _is_implausible_jump(self, delta_deg, dt_sec):
        abs_delta = abs(delta_deg)
        if abs_delta >= MAX_PLAUSIBLE_KNEE_SINGLE_STEP_DEG:
            return True
        return (
            dt_sec > 0.0
            and abs_delta >= MAX_PLAUSIBLE_KNEE_JUMP_DEG
            and (abs_delta / dt_sec) >= MAX_PLAUSIBLE_KNEE_SPEED_DEG_PER_SEC
        )

    def _reset_active_rep(self):
        self.active_rep = None
        self.descent_streak = 0
        self.pending_descent_start_ts = None
        self.pending_descent_speeds = []
        self.bottom_streak = 0
        self.ascent_streak = 0
        self.standing_streak = 0

    def _start_rep(self, timestamp_ms):
        self.active_rep = {
            "start_ts": timestamp_ms,
            "frames": 0,
            "reliable_bottom_frames": 0,
            "dropout_frames": 0,
            "dropout_frames_descent_or_bottom": 0,
            "front_leg_votes": {"left": 0, "right": 0},
            "min_driving_knee": float("inf"),
            "min_front_knee": float("inf"),
            "min_left_knee": float("inf"),
            "min_right_knee": float("inf"),
            "baseline_trunk": self.baseline_trunk_lean,
            "min_trunk": float("inf"),
            "max_trunk": float("-inf"),
            "max_trunk_sway": 0.0,
            "max_medial_offset": float("-inf"),
            "valgus_frames": 0,
            "valgus_streak": 0,
            "torso_lean_frames": 0,
            "torso_lean_streak": 0,
            "descent_speeds": [],
            "max_descent_speed": 0.0,
            "fast_descent_frames": 0,
            "fast_descent_streak": 0,
            "descent_discontinuities": 0,
            "ascent_discontinuities": 0,
            "last_active_descent_ts": None,
            "bottom_entered_ts": None,
            "descent_duration_ms": None,
        }

    def _evaluate_active_frame(
        self, metrics, knee_delta, dt_sec, skip_velocity, is_tracking_stable, timestamp_ms
    ):
        rep = self.active_rep
        if rep is None:
            return

        if self.smoothed_driving_knee is None or self.smoothed_driving_knee >= 146.0:
            return

        # 1. Front-leg inward knee alignment (requires stable tracking, frontal view, and loaded front knee)
        front_knee_val = metrics["knee_angles"].get("front")
        if (
            is_tracking_stable
            and metrics["frontal_observable"]
            and metrics["front_leg"] is not None
            and front_knee_val is not None
            and front_knee_val < VALGUS_MAX_FRONT_KNEE_ANGLE
        ):
            medial = metrics["front_knee_medial_offset"]
            hip_off = metrics["front_knee_hip_offset"]
            if medial is not None:
                rep["max_medial_offset"] = max(rep["max_medial_offset"], medial)

            if (
                medial is not None
                and hip_off is not None
                and medial > VALGUS_MEDIAL_OFFSET_THRESHOLD
                and hip_off > VALGUS_HIP_OFFSET_THRESHOLD
            ):
                rep["valgus_streak"] += 1
                if rep["valgus_streak"] >= MIN_PATTERN_FRAMES:
                    rep["valgus_frames"] += 1
                    self.worst_medial_offset = (
                        medial
                        if self.worst_medial_offset is None
                        else max(self.worst_medial_offset, medial)
                    )
            else:
                rep["valgus_streak"] = 0
        else:
            rep["valgus_streak"] = 0

        # 2. Torso stability and forward lean
        trunk = metrics["trunk_lean"]
        if is_tracking_stable and trunk is not None:
            rep["min_trunk"] = min(rep["min_trunk"], trunk)
            rep["max_trunk"] = max(rep["max_trunk"], trunk)
            baseline_diff = (
                abs(trunk - rep["baseline_trunk"])
                if rep["baseline_trunk"] is not None
                else 0.0
            )
            rep_range = rep["max_trunk"] - rep["min_trunk"]
            sway_delta = max(baseline_diff, rep_range)
            rep["max_trunk_sway"] = max(rep["max_trunk_sway"], sway_delta)

            if trunk > MAX_TRUNK_LEAN_ANGLE or sway_delta >= MAX_TRUNK_SWAY_DELTA:
                rep["torso_lean_streak"] += 1
                if rep["torso_lean_streak"] >= MIN_PATTERN_FRAMES:
                    rep["torso_lean_frames"] += 1
                    self.worst_trunk_lean = (
                        trunk
                        if self.worst_trunk_lean is None
                        else max(self.worst_trunk_lean, trunk)
                    )
                    self.worst_trunk_sway = (
                        sway_delta
                        if self.worst_trunk_sway is None
                        else max(self.worst_trunk_sway, sway_delta)
                    )
            else:
                rep["torso_lean_streak"] = 0

        # 3. Movement control (evaluated only across continuous stable frames)
        if not is_tracking_stable or skip_velocity:
            rep["fast_descent_streak"] = 0
        elif self.phase == "descending" and dt_sec > 0:
            if knee_delta < 0:
                descent_speed = -knee_delta / dt_sec
                if descent_speed >= 40.0:
                    rep["descent_speeds"].append(descent_speed)
                    rep["last_active_descent_ts"] = timestamp_ms
                    rep["max_descent_speed"] = max(rep["max_descent_speed"], descent_speed)
                if descent_speed > MAX_DESCENT_SPEED_DEG_PER_SEC:
                    rep["fast_descent_streak"] += 1
                    if rep["fast_descent_streak"] >= MIN_PATTERN_FRAMES:
                        rep["fast_descent_frames"] += 1
                        self.fastest_descent_speed = (
                            descent_speed
                            if self.fastest_descent_speed is None
                            else max(self.fastest_descent_speed, descent_speed)
                        )
                else:
                    rep["fast_descent_streak"] = 0
            else:
                rep["fast_descent_streak"] = 0
                if knee_delta >= DESCENT_PAUSE_DISCONTINUITY_DEG:
                    rep["descent_discontinuities"] += 1
        elif self.phase == "ascending" and dt_sec > 0:
            if knee_delta <= -DESCENT_PAUSE_DISCONTINUITY_DEG:
                rep["ascent_discontinuities"] += 1

    def _finalize_rep(self, timestamp_ms):
        rep = self.active_rep
        if rep is None:
            return

        votes = rep["front_leg_votes"]
        front_leg = None
        if votes["left"] > 0 or votes["right"] > 0:
            front_leg = "left" if votes["left"] >= votes["right"] else "right"

        if front_leg == "left" and math.isfinite(rep["min_left_knee"]):
            min_front_knee = rep["min_left_knee"]
        elif front_leg == "right" and math.isfinite(rep["min_right_knee"]):
            min_front_knee = rep["min_right_knee"]
        elif math.isfinite(rep["min_front_knee"]):
            min_front_knee = rep["min_front_knee"]
        elif math.isfinite(rep["min_driving_knee"]):
            min_front_knee = rep["min_driving_knee"]
        else:
            min_front_knee = None

        if min_front_knee is not None:
            self.lowest_front_knee_angle = (
                min_front_knee
                if self.lowest_front_knee_angle is None
                else min(self.lowest_front_knee_angle, min_front_knee)
            )

        had_inward_knee = rep["valgus_frames"] >= MIN_PATTERN_FRAMES
        had_torso_lean = rep["torso_lean_frames"] >= MIN_PATTERN_FRAMES
        can_assess_depth = (
            rep["dropout_frames_descent_or_bottom"] == 0
            and rep["reliable_bottom_frames"] >= MIN_RELIABLE_BOTTOM_FRAMES_FOR_DEPTH
        )
        has_insufficient_depth = (
            can_assess_depth
            and min_front_knee is not None
            and min_front_knee > SUFFICIENT_DEPTH_KNEE_ANGLE
        )

        descent_count = len(rep["descent_speeds"])
        mean_descent_speed = (
            sum(rep["descent_speeds"]) / descent_count if descent_count > 0 else 0.0
        )
        descent_ms = (
            max(0, int(rep["last_active_descent_ts"] - rep["start_ts"]))
            if rep["last_active_descent_ts"] is not None
            else (
                max(0, int(rep["bottom_entered_ts"] - rep["start_ts"]))
                if rep["bottom_entered_ts"] is not None
                else rep["descent_duration_ms"]
            )
        )

        has_continuous_tracking = rep["dropout_frames_descent_or_bottom"] == 0
        has_sustained_rapid_drop = (
            has_continuous_tracking
            and rep["fast_descent_frames"] >= MIN_PATTERN_FRAMES
            and (
                (descent_ms is not None and descent_ms < MIN_CONTROLLED_DESCENT_MS)
                or mean_descent_speed >= MIN_RAPID_DESCENT_MEAN_SPEED_DEG_PER_SEC
            )
        )
        has_abrupt_short_drop = (
            has_continuous_tracking
            and descent_count > 0
            and descent_ms is not None
            and descent_ms < MIN_CONTROLLED_DESCENT_MS
            and rep["max_descent_speed"] >= MAX_DESCENT_SPEED_DEG_PER_SEC
            and mean_descent_speed >= MIN_RAPID_DESCENT_MEAN_SPEED_DEG_PER_SEC
        )
        has_jerky_control = (
            rep["dropout_frames"] == 0
            and (rep["descent_discontinuities"] + rep["ascent_discontinuities"]) >= 2
        )
        had_uncontrolled_movement = (
            has_sustained_rapid_drop or has_abrupt_short_drop or has_jerky_control
        )
        if had_uncontrolled_movement and rep["max_descent_speed"] > 0:
            self.fastest_descent_speed = (
                rep["max_descent_speed"]
                if self.fastest_descent_speed is None
                else max(self.fastest_descent_speed, rep["max_descent_speed"])
            )

        patterns = []
        if had_inward_knee:
            patterns.append("inward_knee_movement")
            self.pattern_reps["inward_knee_movement"] += 1
        if had_torso_lean:
            patterns.append("forward_torso_lean")
            self.pattern_reps["forward_torso_lean"] += 1
        if has_insufficient_depth:
            patterns.append("insufficient_depth")
            self.pattern_reps["insufficient_depth"] += 1
            self.shallowest_incomplete_knee = (
                min_front_knee
                if self.shallowest_incomplete_knee is None
                else max(self.shallowest_incomplete_knee, min_front_knee)
            )
        if had_uncontrolled_movement:
            patterns.append("uncontrolled_movement")
            self.pattern_reps["uncontrolled_movement"] += 1

        is_correct = len(patterns) == 0
        if is_correct:
            self.correct_rep_count += 1

        self.rep_history.append(
            {
                "repNumber": self.rep_count,
                "frontLeg": front_leg or "unknown",
                "minFrontKneeAngle": round(min_front_knee, 1) if min_front_knee is not None else None,
                "patterns": patterns,
                "isCorrect": is_correct,
            }
        )

    def process_landmarks(self, landmarks, timestamp_ms):
        metrics = extract_lunge_frame_metrics(landmarks)
        if not metrics["is_reliable"]:
            if self.has_seen_reliable:
                self.had_dropout = True
            self.consecutive_reliable = 0
            self.pending_glitch_left = None
            self.pending_glitch_right = None
            self.pending_glitch_ts = None
            self.descent_streak = 0
            self.pending_descent_start_ts = None
            self.pending_descent_speeds = []
            self.bottom_streak = 0
            self.ascent_streak = 0
            self.standing_streak = 0
            if self.active_rep is not None:
                self.active_rep["dropout_frames"] += 1
                if self.phase in ("descending", "bottom"):
                    self.active_rep["dropout_frames_descent_or_bottom"] += 1
                self.active_rep["valgus_streak"] = 0
                self.active_rep["torso_lean_streak"] = 0
                self.active_rep["fast_descent_streak"] = 0
            return

        l_knee = metrics["knee_angles"]["left"]
        r_knee = metrics["knee_angles"]["right"]
        dt_sec = (
            (timestamp_ms - self.last_valid_ts) / 1000.0
            if self.last_valid_ts is not None and timestamp_ms > self.last_valid_ts
            else 0.0
        )

        self.has_seen_reliable = True
        self.consecutive_reliable += 1
        if self.had_dropout and self.consecutive_reliable > RECOVERY_STABLE_FRAMES:
            self.had_dropout = False
        is_tracking_stable = not self.had_dropout

        is_post_dropout = (
            self.consecutive_reliable == 1
            and self.smoothed_left_knee is not None
            and self.smoothed_right_knee is not None
        )
        reinit_smoothing = (
            self.consecutive_reliable == 1
            or self.smoothed_left_knee is None
            or self.smoothed_right_knee is None
        )
        skip_velocity = is_post_dropout or (not is_tracking_stable)

        if self.consecutive_reliable == 1:
            self.pending_glitch_left = None
            self.pending_glitch_right = None
            self.pending_glitch_ts = None
        elif self.raw_left_knee is not None and self.raw_right_knee is not None:
            if self.pending_glitch_left is not None and self.pending_glitch_right is not None:
                returned_near_stable = (
                    abs(l_knee - self.raw_left_knee) < MAX_PLAUSIBLE_KNEE_JUMP_DEG
                    and abs(r_knee - self.raw_right_knee) < MAX_PLAUSIBLE_KNEE_JUMP_DEG
                )
                if returned_near_stable:
                    self.pending_glitch_left = None
                    self.pending_glitch_right = None
                    self.pending_glitch_ts = None
                    skip_velocity = True
                else:
                    glitch_dt = (
                        (timestamp_ms - self.pending_glitch_ts) / 1000.0
                        if self.pending_glitch_ts is not None
                        and timestamp_ms > self.pending_glitch_ts
                        else dt_sec
                    )
                    consistent_new = not self._is_implausible_jump(
                        l_knee - self.pending_glitch_left, glitch_dt
                    ) and not self._is_implausible_jump(
                        r_knee - self.pending_glitch_right, glitch_dt
                    )
                    if consistent_new:
                        self.pending_glitch_left = None
                        self.pending_glitch_right = None
                        self.pending_glitch_ts = None
                        reinit_smoothing = True
                        skip_velocity = True
                    else:
                        self.pending_glitch_left = l_knee
                        self.pending_glitch_right = r_knee
                        self.pending_glitch_ts = timestamp_ms
                        self.last_valid_ts = timestamp_ms
                        return
            elif self._is_implausible_jump(
                l_knee - self.raw_left_knee, dt_sec
            ) or self._is_implausible_jump(r_knee - self.raw_right_knee, dt_sec):
                self.pending_glitch_left = l_knee
                self.pending_glitch_right = r_knee
                self.pending_glitch_ts = timestamp_ms
                self.last_valid_ts = timestamp_ms
                return

        self.valid_frames += 1
        self.last_valid_ts = timestamp_ms
        self.raw_left_knee = l_knee
        self.raw_right_knee = r_knee

        self.left_knees.append(l_knee)
        self.right_knees.append(r_knee)
        if metrics["trunk_lean"] is not None:
            self.trunk_leans.append(metrics["trunk_lean"])

        alpha = 1.0 if reinit_smoothing else SMOOTHING_ALPHA
        self.smoothed_left_knee = (
            l_knee
            if self.smoothed_left_knee is None
            else alpha * l_knee + (1.0 - alpha) * self.smoothed_left_knee
        )
        self.smoothed_right_knee = (
            r_knee
            if self.smoothed_right_knee is None
            else alpha * r_knee + (1.0 - alpha) * self.smoothed_right_knee
        )

        self.prev_driving_knee = self.smoothed_driving_knee
        self.smoothed_driving_knee = min(self.smoothed_left_knee, self.smoothed_right_knee)
        knee_delta = (
            self.smoothed_driving_knee - self.prev_driving_knee
            if self.prev_driving_knee is not None
            else 0.0
        )

        if (
            self.phase == "standing"
            and self.descent_streak == 0
            and self.smoothed_driving_knee >= STANDING_KNEE_ANGLE
            and metrics["trunk_lean"] is not None
            and metrics["trunk_lean"] <= MAX_TRUNK_LEAN_ANGLE
        ):
            self.baseline_trunk_lean = (
                metrics["trunk_lean"]
                if self.baseline_trunk_lean is None
                else 0.2 * metrics["trunk_lean"] + 0.8 * self.baseline_trunk_lean
            )

        if self.phase == "return_to_standing":
            if self.smoothed_driving_knee <= DESCENT_START_KNEE_ANGLE and knee_delta <= -0.5:
                self.phase = "descending"
                self._start_rep(timestamp_ms)
            else:
                self.phase = "standing"
        elif self.phase == "standing":
            if self.smoothed_driving_knee <= DESCENT_START_KNEE_ANGLE:
                if self.descent_streak == 0:
                    self.pending_descent_start_ts = timestamp_ms
                    self.pending_descent_speeds = []
                self.descent_streak += 1
                if self.descent_streak >= MIN_TRANSITION_FRAMES:
                    self.phase = "descending"
                    self._start_rep(
                        self.pending_descent_start_ts
                        if self.pending_descent_start_ts is not None
                        else timestamp_ms
                    )
                    for spd, ts_val in self.pending_descent_speeds:
                        if spd >= 40.0:
                            self.active_rep["descent_speeds"].append(spd)
                            self.active_rep["last_active_descent_ts"] = ts_val
                            self.active_rep["max_descent_speed"] = max(
                                self.active_rep["max_descent_speed"], spd
                            )
                        if spd > MAX_DESCENT_SPEED_DEG_PER_SEC:
                            self.active_rep["fast_descent_streak"] += 1
                            if self.active_rep["fast_descent_streak"] >= MIN_PATTERN_FRAMES:
                                self.active_rep["fast_descent_frames"] += 1
                    self.descent_streak = 0
                    self.pending_descent_start_ts = None
                    self.pending_descent_speeds = []
                elif dt_sec > 0 and not skip_velocity and knee_delta < 0:
                    self.pending_descent_speeds.append((-knee_delta / dt_sec, timestamp_ms))
            else:
                self.descent_streak = 0
                self.pending_descent_start_ts = None
                self.pending_descent_speeds = []

        if self.active_rep is not None and self.phase in ("descending", "bottom", "ascending"):
            rep = self.active_rep
            rep["frames"] += 1
            if metrics["front_leg"] == "left":
                rep["front_leg_votes"]["left"] += 1
            elif metrics["front_leg"] == "right":
                rep["front_leg_votes"]["right"] += 1

            rep["min_driving_knee"] = min(rep["min_driving_knee"], self.smoothed_driving_knee)
            if metrics["knee_angles"]["front"] is not None:
                rep["min_front_knee"] = min(
                    rep["min_front_knee"], metrics["knee_angles"]["front"]
                )
            rep["min_left_knee"] = min(rep["min_left_knee"], self.smoothed_left_knee)
            rep["min_right_knee"] = min(rep["min_right_knee"], self.smoothed_right_knee)

            self._evaluate_active_frame(
                metrics, knee_delta, dt_sec, skip_velocity, is_tracking_stable, timestamp_ms
            )

            if self.phase == "descending":
                is_bottom_paused = (
                    self.smoothed_driving_knee <= BOTTOM_KNEE_THRESHOLD and knee_delta >= -1.5
                )
                has_shallow_reversal = (
                    rep["min_driving_knee"] <= VALID_REP_PEAK_KNEE_ANGLE
                    and self.smoothed_driving_knee - rep["min_driving_knee"] >= REVERSAL_DELTA_DEG
                )
                if (
                    self.smoothed_driving_knee >= STANDING_KNEE_ANGLE
                    and rep["min_driving_knee"] > VALID_REP_PEAK_KNEE_ANGLE
                ):
                    self.phase = "standing"
                    self._reset_active_rep()
                elif is_bottom_paused or has_shallow_reversal:
                    self.bottom_streak += 1
                    if self.bottom_streak >= MIN_TRANSITION_FRAMES:
                        self.phase = "bottom"
                        rep["bottom_entered_ts"] = timestamp_ms
                        rep["descent_duration_ms"] = max(0, int(timestamp_ms - rep["start_ts"]))
                        self.bottom_streak = 0
                else:
                    self.bottom_streak = 0
            elif self.phase == "bottom":
                if is_tracking_stable:
                    rep["reliable_bottom_frames"] += 1
                if (
                    is_tracking_stable
                    and self.smoothed_driving_knee - rep["min_driving_knee"] >= ASCENT_START_DELTA_DEG
                    and knee_delta > 0
                ):
                    self.ascent_streak += 1
                    if self.ascent_streak >= MIN_TRANSITION_FRAMES:
                        self.phase = "ascending"
                        self.ascent_streak = 0
                else:
                    self.ascent_streak = 0
            elif self.phase == "ascending":
                if is_tracking_stable and self.smoothed_driving_knee >= STANDING_KNEE_ANGLE:
                    self.standing_streak += 1
                    if self.standing_streak >= MIN_STANDING_EXIT_FRAMES:
                        rep_duration = timestamp_ms - rep["start_ts"]
                        cooldown_ok = (timestamp_ms - self.last_rep_ts) >= MIN_REP_DURATION_MS
                        votes = rep["front_leg_votes"]
                        rep_front_leg = (
                            ("left" if votes["left"] >= votes["right"] else "right")
                            if (votes["left"] > 0 or votes["right"] > 0)
                            else None
                        )
                        if rep_front_leg == "left" and math.isfinite(rep["min_left_knee"]):
                            rep_min_front = rep["min_left_knee"]
                        elif rep_front_leg == "right" and math.isfinite(rep["min_right_knee"]):
                            rep_min_front = rep["min_right_knee"]
                        elif math.isfinite(rep["min_front_knee"]):
                            rep_min_front = rep["min_front_knee"]
                        else:
                            rep_min_front = rep["min_driving_knee"]

                        non_lead_knee = max(rep["min_left_knee"], rep["min_right_knee"])
                        reached_valid_depth = (
                            rep_min_front <= VALID_REP_PEAK_KNEE_ANGLE
                            and non_lead_knee <= MAX_NON_LEAD_KNEE_FOR_VALID_LUNGE
                        )
                        if (
                            reached_valid_depth
                            and rep_duration >= MIN_REP_DURATION_MS
                            and rep["frames"] >= MIN_REP_FRAMES
                            and cooldown_ok
                        ):
                            self.rep_count += 1
                            self.last_rep_ts = timestamp_ms
                            self._finalize_rep(timestamp_ms)
                            self.phase = "return_to_standing"
                        else:
                            self.phase = "standing"
                        self._reset_active_rep()
                else:
                    self.standing_streak = 0

    def build_result(self):
        if self.valid_frames == 0:
            return {
                "exerciseId": "lunge",
                "exerciseName": "Lunge Assessment",
                "repCount": 0,
                "correctRepCount": 0,
                "overallScore": None,
                "summary": "No reliable full-body landmarks were detected for Lunge assessment.",
                "observations": [],
                "jointAngles": [],
                "identifiedIssues": [],
                "recommendations": [],
                "isIncomplete": True,
                "incompleteReason": (
                    "Move into the camera view so your shoulders, hips, knees, "
                    "and ankles stay clearly visible."
                ),
            }

        avg_left = _average(self.left_knees)
        avg_right = _average(self.right_knees)
        avg_trunk = _average(self.trunk_leans)

        identified_issues = []
        recommendations = []
        denom = max(self.rep_count, 1)

        if self.pattern_reps["inward_knee_movement"] > 0:
            count = self.pattern_reps["inward_knee_movement"]
            offset = round(self.worst_medial_offset, 3) if self.worst_medial_offset is not None else None
            identified_issues.append(
                {
                    "id": "inward_knee_movement",
                    "title": "Keep your front knee aligned over your toes.",
                    "description": (
                        "Front knee drifted inward toward the midline during lunge loading"
                        + (f" (medial drift ratio {offset})." if offset is not None else ".")
                    ),
                    "severity": "high" if offset is not None and offset >= 0.35 else "moderate",
                    "bodyRegion": "Front Knee",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "banded-split-squat-tracking",
                    "Wall-Press Hip & Knee Alignment Split Squat",
                    "Keep your front knee aligned over your toes.",
                    "Your front knee drifted inward while lowering. Strengthening outer hip muscles helps keep the knee tracking over your middle toes.",
                    "Knees & Hips",
                    "3 sets × 8–10 reps per leg",
                    "Builds glute medius engagement and front-leg tracking stability.",
                    [
                        "Set up in a comfortable staggered split stance next to a wall or with a light mini-band above your knees.",
                        "Keep your front foot flat and align your front kneecap over your middle toes.",
                        "Lower smoothly over 2–3 seconds while pressing your front knee gently outward into alignment.",
                    ],
                    [
                        "Keep front kneecap aligned with middle toes",
                        "Press evenly through the whole front foot",
                    ],
                )
            )

        if self.pattern_reps["forward_torso_lean"] > 0:
            count = self.pattern_reps["forward_torso_lean"]
            max_lean = round(self.worst_trunk_lean, 1) if self.worst_trunk_lean is not None else None
            identified_issues.append(
                {
                    "id": "forward_torso_lean",
                    "title": "Keep your torso upright and steady.",
                    "description": (
                        "Upper body leaned forward or swayed during the lunge"
                        + (f" (up to {max_lean}° trunk lean)." if max_lean is not None else ".")
                    ),
                    "severity": "high" if max_lean is not None and max_lean >= 38 else "moderate",
                    "bodyRegion": "Trunk & Core",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "tall-torso-split-squat",
                    "Assisted Upright-Torso Split Squat",
                    "Keep your torso upright and steady.",
                    "Your upper body leaned forward or swayed during the lunge. Bracing your core helps keep your torso balanced over your hips.",
                    "Trunk & Core",
                    "3 sets × 8 reps per leg",
                    "Trains vertical hip-and-knee lowering with light support so your chest stays tall.",
                    [
                        "Stand in a staggered split stance with fingertips lightly touching a chair back or wall.",
                        "Stack your ribs directly over your pelvis and brace your core lightly.",
                        "Lower your back knee straight down without pitching your chest forward.",
                    ],
                    [
                        "Drop straight down like an elevator",
                        "Keep shoulders stacked over hips",
                    ],
                )
            )

        if self.pattern_reps["insufficient_depth"] > 0:
            count = self.pattern_reps["insufficient_depth"]
            shallowest = (
                round(self.shallowest_incomplete_knee, 1)
                if self.shallowest_incomplete_knee is not None
                else None
            )
            identified_issues.append(
                {
                    "id": "insufficient_depth",
                    "title": "Lower a bit deeper into the lunge.",
                    "description": (
                        "Front knee flexion stopped short of target lunge depth"
                        + (
                            f" (minimum front knee angle {shallowest}° vs target ≤ {int(SUFFICIENT_DEPTH_KNEE_ANGLE)}°)."
                            if shallowest is not None
                            else "."
                        )
                    ),
                    "severity": "high" if shallowest is not None and shallowest > 122 else "moderate",
                    "bodyRegion": "Hips & Knees",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "pad-assisted-split-squat",
                    "Target-Pad Assisted Lunge",
                    "Lower a bit deeper into the lunge.",
                    "Lunge depth stopped short of a full comfortable bend. Using a folded pad under the back knee builds depth safely.",
                    "Hips & Knees",
                    "3 sets × 8 reps per leg",
                    "Uses a cushion target and light support to progressively deepen knee and hip flexion.",
                    [
                        "Place a folded mat or cushion where your back knee will lower.",
                        "Lower slowly until your back knee lightly taps the cushion and your front knee approaches 90°.",
                        "Press smoothly back up without bouncing.",
                    ],
                    [
                        "Use a balanced stride length",
                        "Stay within a pain-free range",
                    ],
                )
            )

        if self.pattern_reps["uncontrolled_movement"] > 0:
            count = self.pattern_reps["uncontrolled_movement"]
            max_speed = (
                round(self.fastest_descent_speed, 1)
                if self.fastest_descent_speed is not None
                else None
            )
            identified_issues.append(
                {
                    "id": "uncontrolled_movement",
                    "title": "Lower and rise with steady control.",
                    "description": (
                        "Detected a rapid drop or jerky bounce during the lunge"
                        + (f" (peak lowering speed {max_speed}°/s)." if max_speed is not None else ".")
                    ),
                    "severity": "high" if max_speed is not None and max_speed >= 340 else "moderate",
                    "bodyRegion": "Lower Body & Balance",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "tempo-eccentric-lunge",
                    "3-Second Tempo Split Squat",
                    "Lower and rise with steady control.",
                    "Lowering rapidly or bouncing reduces muscular control and balance stability.",
                    "Lower Body & Balance",
                    "3 sets × 6–8 reps per leg",
                    "Slows down the lowering phase with a 3-second count and brief bottom pause.",
                    [
                        "Set your feet hip-width apart laterally for a steady balance base.",
                        "Count 3 full seconds as you lower into the lunge.",
                        "Pause 1 second at the bottom, then press smoothly back up.",
                    ],
                    [
                        "Keep feet hip-width apart side-to-side",
                        "Count 3 seconds on every descent",
                    ],
                )
            )

        if not identified_issues and self.rep_count > 0:
            recommendations.append(
                _make_recommendation(
                    "controlled-lunge-maintenance",
                    "Controlled Tempo Bodyweight Lunge",
                    "Lunge Form Maintenance",
                    "Your lunges showed aligned front-knee tracking, steady upright torso posture, and controlled depth.",
                    "Lower Body & Core",
                    "2–3 sets × 8–10 reps per leg",
                    "Reinforces clean front-knee alignment, upright trunk posture, and smooth lowering tempo.",
                    [
                        "Stand tall with feet hip-width apart and core lightly braced.",
                        "Step smoothly into your lunge and lower over 2–3 seconds.",
                        "Press smoothly back to standing.",
                    ],
                    [
                        "Keep front knee aligned with toes",
                        "Maintain smooth 2-1-1 tempo",
                    ],
                    priority="maintenance",
                )
            )

        observations = [
            {
                "id": "pose_detection",
                "title": "Pose Detection",
                "description": f"Full-body lower-limb and torso landmarks tracked in {self.valid_frames} video frames.",
                "severity": "optimal",
                "bodyRegion": "Lower Body",
            },
            {
                "id": "lunge_rep_summary",
                "title": f"{self.rep_count} Lunge Repetition{'s' if self.rep_count != 1 else ''} Completed ({self.correct_rep_count} Correct)",
                "description": (
                    f"Peak front-knee flexion reached {self.lowest_front_knee_angle:.1f}° across {self.rep_count} total rep(s) ({self.correct_rep_count} with clean form)."
                    if self.lowest_front_knee_angle is not None
                    else f"Completed {self.rep_count} total rep(s) ({self.correct_rep_count} with clean form)."
                ),
                "severity": "optimal" if not identified_issues and self.rep_count > 0 else "moderate",
                "bodyRegion": "Lower Body",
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
            _metric("left_knee", "Left Knee Angle", avg_left, "optimal" if avg_left is not None else "pending", "Left", "85° – 175°"),
            _metric("right_knee", "Right Knee Angle", avg_right, "optimal" if avg_right is not None else "pending", "Right", "85° – 175°"),
            _metric(
                "min_front_knee",
                "Peak Front-Knee Depth",
                self.lowest_front_knee_angle,
                (
                    "optimal"
                    if self.lowest_front_knee_angle is not None
                    and self.lowest_front_knee_angle <= SUFFICIENT_DEPTH_KNEE_ANGLE
                    else "caution"
                ),
                "Front Leg",
                "≤ 108°",
            ),
            _metric(
                "trunk_lean",
                "Average Torso Lean",
                avg_trunk,
                "optimal" if avg_trunk is not None and avg_trunk <= MAX_TRUNK_LEAN_ANGLE else "caution",
                "Midline",
                "≤ 30°",
            ),
        ]

        overall_score = (
            round((self.correct_rep_count / self.rep_count) * 100)
            if self.rep_count > 0
            else None
        )

        if self.rep_count == 0:
            summary = (
                "No complete lunge repetitions were detected. "
                "Lower into a controlled lunge and return to standing for assessment."
            )
        elif identified_issues:
            summary = (
                f"Detected {self.rep_count} lunge repetition(s) "
                f"({self.correct_rep_count} correct). "
                f"Identified {len(identified_issues)} movement risk(s) for review."
            )
        else:
            summary = (
                f"Detected {self.rep_count} lunge repetition(s) "
                f"({self.correct_rep_count} correct). "
                "Good lunge form! No movement risks flagged."
            )

        return {
            "exerciseId": "lunge",
            "exerciseName": "Lunge Assessment",
            "repCount": self.rep_count,
            "correctRepCount": self.correct_rep_count,
            "overallScore": overall_score,
            "summary": summary,
            "observations": observations,
            "jointAngles": joint_angles,
            "identifiedIssues": identified_issues,
            "recommendations": recommendations,
            "isIncomplete": False,
            "incompleteReason": None,
        }


def analyze_lunge_video(video_path):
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

    tracker = LungeSequenceTracker()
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
