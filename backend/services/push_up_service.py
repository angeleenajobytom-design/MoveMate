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
    "left_ankle": 27,
    "right_ankle": 28,
}

SMOOTHING_ALPHA = 0.45
STARTING_ELBOW_ANGLE = 152.0
DESCENT_START_ELBOW_ANGLE = 145.0
BOTTOM_ELBOW_THRESHOLD = 108.0
VALID_REP_PEAK_ELBOW_ANGLE = 125.0
SUFFICIENT_DEPTH_ELBOW_ANGLE = 98.0
REVERSAL_DELTA_DEG = 6.0
ASCENT_START_DELTA_DEG = 6.0
MIN_TRANSITION_FRAMES = 2
MIN_LOCKOUT_EXIT_FRAMES = 3
RECOVERY_STABLE_FRAMES = 3
MIN_RELIABLE_BOTTOM_FRAMES_FOR_DEPTH = 2
MIN_REP_DURATION_MS = 450
MIN_REP_FRAMES = 5

MAX_PLANK_ANGLE_FROM_HORIZONTAL = 65.0
MIN_STANDING_VERTICAL_SPAN = 0.35
MIN_PLANK_HORIZONTAL_SPAN = 0.18
HIP_SAG_MIN_ANGLE = 160.0
HIP_SAG_MIN_DROP_RATIO = 0.065
HIP_PIKE_MIN_ANGLE = 158.0
HIP_PIKE_MIN_LIFT_RATIO = -0.075
MIN_FLARE_SHOULDER_WIDTH = 0.08
MAX_UPPER_ARM_FLARE_ANGLE = 68.0

MAX_DESCENT_SPEED_DEG_PER_SEC = 240.0
MIN_CONTROLLED_DESCENT_MS = 420
MIN_RAPID_DESCENT_MEAN_SPEED_DEG_PER_SEC = 200.0
DESCENT_PAUSE_DISCONTINUITY_DEG = 8.0
MIN_PATTERN_FRAMES = 2

MAX_PLAUSIBLE_ELBOW_JUMP_DEG = 45.0
MAX_PLAUSIBLE_ELBOW_SPEED_DEG_PER_SEC = 1200.0
MAX_PLAUSIBLE_ELBOW_SINGLE_STEP_DEG = 85.0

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


def _average(values):
    valid = [v for v in values if v is not None]
    if not valid:
        return None
    return sum(valid) / len(valid)


def extract_push_up_frame_metrics(landmarks):
    l_sh = get_landmark(landmarks, LANDMARKS["left_shoulder"])
    l_el = get_landmark(landmarks, LANDMARKS["left_elbow"])
    l_wr = get_landmark(landmarks, LANDMARKS["left_wrist"])
    l_hip = get_landmark(landmarks, LANDMARKS["left_hip"])
    l_ank = get_landmark(landmarks, LANDMARKS["left_ankle"])

    r_sh = get_landmark(landmarks, LANDMARKS["right_shoulder"])
    r_el = get_landmark(landmarks, LANDMARKS["right_elbow"])
    r_wr = get_landmark(landmarks, LANDMARKS["right_wrist"])
    r_hip = get_landmark(landmarks, LANDMARKS["right_hip"])
    r_ank = get_landmark(landmarks, LANDMARKS["right_ankle"])

    left_side_visible = all((l_sh, l_el, l_wr, l_hip, l_ank))
    right_side_visible = all((r_sh, r_el, r_wr, r_hip, r_ank))
    bilateral_visible = left_side_visible and right_side_visible

    if not (left_side_visible or right_side_visible):
        return {
            "is_reliable": False,
            "bilateral_visible": False,
            "elbow_angles": {"left": None, "right": None, "active": None},
            "upper_arm_max": None,
            "body_line_angle": None,
            "signed_hip_drop_ratio": None,
            "is_plank_posture": False,
            "body_alignment_observable": False,
            "flare_observable": False,
        }

    left_elbow = calculate_angle(l_sh, l_el, l_wr) if left_side_visible else None
    right_elbow = calculate_angle(r_sh, r_el, r_wr) if right_side_visible else None
    active_elbow = _average([left_elbow, right_elbow])

    if active_elbow is None:
        return {
            "is_reliable": False,
            "bilateral_visible": False,
            "elbow_angles": {"left": None, "right": None, "active": None},
            "upper_arm_max": None,
            "body_line_angle": None,
            "signed_hip_drop_ratio": None,
            "is_plank_posture": False,
            "body_alignment_observable": False,
            "flare_observable": False,
        }

    left_upper = calculate_angle(l_hip, l_sh, l_el) if left_side_visible else None
    right_upper = calculate_angle(r_hip, r_sh, r_el) if right_side_visible else None
    finite_upper = [v for v in (left_upper, right_upper) if v is not None]
    upper_arm_max = max(finite_upper) if finite_upper else None

    if bilateral_visible:
        sh_pt = ((l_sh[0] + r_sh[0]) / 2.0, (l_sh[1] + r_sh[1]) / 2.0)
        hip_pt = ((l_hip[0] + r_hip[0]) / 2.0, (l_hip[1] + r_hip[1]) / 2.0)
        ank_pt = ((l_ank[0] + r_ank[0]) / 2.0, (l_ank[1] + r_ank[1]) / 2.0)
    elif left_side_visible:
        sh_pt, hip_pt, ank_pt = l_sh, l_hip, l_ank
    else:
        sh_pt, hip_pt, ank_pt = r_sh, r_hip, r_ank

    dx = ank_pt[0] - sh_pt[0]
    dy = ank_pt[1] - sh_pt[1]
    body_len = math.hypot(dx, dy)

    body_line_angle = None
    signed_hip_drop_ratio = None
    is_plank_posture = False
    body_alignment_observable = False

    if body_len >= 0.08:
        angle_from_horizontal = math.degrees(math.atan2(abs(dy), abs(dx)))
        is_standing_upright = (
            angle_from_horizontal > MAX_PLANK_ANGLE_FROM_HORIZONTAL
            and abs(dy) >= MIN_STANDING_VERTICAL_SPAN
        )
        is_plank_posture = body_len >= 0.10 and not is_standing_upright

        horiz_span = abs(dx)
        if horiz_span >= MIN_PLANK_HORIZONTAL_SPAN and body_len >= 0.18:
            body_line_angle = calculate_angle(sh_pt, hip_pt, ank_pt)
            raw_t = (hip_pt[0] - sh_pt[0]) / dx
            t = max(0.0, min(1.0, raw_t))
            line_y = sh_pt[1] + t * dy
            signed_hip_drop_ratio = (hip_pt[1] - line_y) / body_len
            body_alignment_observable = (
                body_line_angle is not None and signed_hip_drop_ratio is not None
            )

    flare_observable = False
    if bilateral_visible and body_len >= 0.10:
        shoulder_width = abs(l_sh[0] - r_sh[0])
        flare_observable = (
            shoulder_width >= MIN_FLARE_SHOULDER_WIDTH
            and (shoulder_width / body_len) >= 0.16
        )

    return {
        "is_reliable": True,
        "bilateral_visible": bilateral_visible,
        "elbow_angles": {
            "left": left_elbow,
            "right": right_elbow,
            "active": active_elbow,
        },
        "upper_arm_max": upper_arm_max,
        "body_line_angle": body_line_angle,
        "signed_hip_drop_ratio": signed_hip_drop_ratio,
        "is_plank_posture": is_plank_posture,
        "body_alignment_observable": body_alignment_observable,
        "flare_observable": flare_observable,
    }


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


class PushUpSequenceTracker:
    """Stateful frame-by-frame Push-Up evaluator matching frontend safeguards."""

    def __init__(self):
        self.valid_frames = 0
        self.phase = "starting"
        self.rep_count = 0
        self.correct_rep_count = 0

        self.last_valid_ts = None
        self.last_rep_ts = -1e9
        self.consecutive_reliable = 0
        self.has_seen_reliable = False
        self.had_dropout = False
        self.non_plank_streak = 0

        self.raw_elbow = None
        self.smoothed_elbow = None
        self.prev_smoothed_elbow = None
        self.pending_glitch_raw = None
        self.pending_glitch_ts = None

        self.descent_streak = 0
        self.pending_descent_start_ts = None
        self.pending_descent_speeds = []
        self.bottom_streak = 0
        self.ascent_streak = 0
        self.lockout_streak = 0

        self.active_rep = None
        self.rep_history = []
        self.pattern_reps = defaultdict(int)

        self.left_elbows = []
        self.right_elbows = []
        self.body_line_angles = []
        self.lowest_elbow_angle = None

        self.shallowest_incomplete_elbow = None
        self.worst_sag_angle = None
        self.worst_pike_angle = None
        self.fastest_descent_speed = None
        self.worst_flare_angle = None

    def _is_implausible_jump(self, delta_deg, dt_sec):
        abs_delta = abs(delta_deg)
        if abs_delta >= MAX_PLAUSIBLE_ELBOW_SINGLE_STEP_DEG:
            return True
        return (
            dt_sec > 0.0
            and abs_delta >= MAX_PLAUSIBLE_ELBOW_JUMP_DEG
            and (abs_delta / dt_sec) >= MAX_PLAUSIBLE_ELBOW_SPEED_DEG_PER_SEC
        )

    def _reset_active_rep(self):
        self.active_rep = None
        self.descent_streak = 0
        self.pending_descent_start_ts = None
        self.pending_descent_speeds = []
        self.bottom_streak = 0
        self.ascent_streak = 0
        self.lockout_streak = 0

    def _start_rep(self, timestamp_ms):
        self.active_rep = {
            "start_ts": timestamp_ms,
            "frames": 0,
            "reliable_bottom_frames": 0,
            "dropout_frames": 0,
            "dropout_frames_descent_or_bottom": 0,
            "min_elbow": float("inf"),
            "hip_sag_frames": 0,
            "hip_sag_streak": 0,
            "hip_pike_frames": 0,
            "hip_pike_streak": 0,
            "flare_frames": 0,
            "flare_streak": 0,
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
        self, metrics, elbow_delta, dt_sec, skip_velocity, is_tracking_stable, timestamp_ms
    ):
        rep = self.active_rep
        if rep is None:
            return

        if not is_tracking_stable:
            rep["hip_sag_streak"] = 0
            rep["hip_pike_streak"] = 0
            rep["flare_streak"] = 0
            rep["fast_descent_streak"] = 0
            return

        if self.smoothed_elbow is None or self.smoothed_elbow >= 142.0:
            return

        # 1. Plank hip sag & pike (requires observable horizontal/diagonal body span)
        if metrics["body_alignment_observable"]:
            line_angle = metrics["body_line_angle"]
            drop_ratio = metrics["signed_hip_drop_ratio"]

            if line_angle < HIP_SAG_MIN_ANGLE and drop_ratio > HIP_SAG_MIN_DROP_RATIO:
                rep["hip_sag_streak"] += 1
                if rep["hip_sag_streak"] >= MIN_PATTERN_FRAMES:
                    rep["hip_sag_frames"] += 1
                    self.worst_sag_angle = (
                        line_angle
                        if self.worst_sag_angle is None
                        else min(self.worst_sag_angle, line_angle)
                    )
            else:
                rep["hip_sag_streak"] = 0

            if line_angle < HIP_PIKE_MIN_ANGLE and drop_ratio < HIP_PIKE_MIN_LIFT_RATIO:
                rep["hip_pike_streak"] += 1
                if rep["hip_pike_streak"] >= MIN_PATTERN_FRAMES:
                    rep["hip_pike_frames"] += 1
                    self.worst_pike_angle = (
                        line_angle
                        if self.worst_pike_angle is None
                        else min(self.worst_pike_angle, line_angle)
                    )
            else:
                rep["hip_pike_streak"] = 0
        else:
            rep["hip_sag_streak"] = 0
            rep["hip_pike_streak"] = 0

        # 2. Orientation-gated elbow flare
        if metrics["flare_observable"] and metrics["upper_arm_max"] is not None:
            max_arm = metrics["upper_arm_max"]
            if max_arm > MAX_UPPER_ARM_FLARE_ANGLE:
                rep["flare_streak"] += 1
                if rep["flare_streak"] >= MIN_PATTERN_FRAMES:
                    rep["flare_frames"] += 1
                    self.worst_flare_angle = (
                        max_arm
                        if self.worst_flare_angle is None
                        else max(self.worst_flare_angle, max_arm)
                    )
            else:
                rep["flare_streak"] = 0
        else:
            rep["flare_streak"] = 0

        # 3. Movement control across continuous stable frames
        if skip_velocity:
            rep["fast_descent_streak"] = 0
        elif self.phase == "descending" and dt_sec > 0:
            if elbow_delta < 0:
                descent_speed = -elbow_delta / dt_sec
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
                if elbow_delta >= DESCENT_PAUSE_DISCONTINUITY_DEG:
                    rep["descent_discontinuities"] += 1
        elif self.phase == "ascending" and dt_sec > 0:
            if elbow_delta <= -DESCENT_PAUSE_DISCONTINUITY_DEG:
                rep["ascent_discontinuities"] += 1

    def _finalize_rep(self):
        rep = self.active_rep
        if rep is None:
            return

        min_elbow = rep["min_elbow"] if math.isfinite(rep["min_elbow"]) else None
        if min_elbow is not None:
            self.lowest_elbow_angle = (
                min_elbow
                if self.lowest_elbow_angle is None
                else min(self.lowest_elbow_angle, min_elbow)
            )

        can_assess_depth = (
            rep["dropout_frames"] == 0
            and rep["reliable_bottom_frames"] >= MIN_RELIABLE_BOTTOM_FRAMES_FOR_DEPTH
        )
        has_insufficient_depth = (
            can_assess_depth
            and min_elbow is not None
            and min_elbow > SUFFICIENT_DEPTH_ELBOW_ANGLE
        )
        had_hip_sag = rep["hip_sag_frames"] >= MIN_PATTERN_FRAMES
        had_hip_pike = rep["hip_pike_frames"] >= MIN_PATTERN_FRAMES
        had_elbow_flare = rep["flare_frames"] >= MIN_PATTERN_FRAMES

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

        has_continuous_tracking = rep["dropout_frames"] == 0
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
            has_continuous_tracking
            and (rep["descent_discontinuities"] + rep["ascent_discontinuities"]) >= 2
        )
        had_uncontrolled_descent = (
            has_sustained_rapid_drop or has_abrupt_short_drop or has_jerky_control
        )
        if had_uncontrolled_descent and rep["max_descent_speed"] > 0:
            self.fastest_descent_speed = (
                rep["max_descent_speed"]
                if self.fastest_descent_speed is None
                else max(self.fastest_descent_speed, rep["max_descent_speed"])
            )

        patterns = []
        if has_insufficient_depth:
            patterns.append("insufficient_depth")
            self.pattern_reps["insufficient_depth"] += 1
            self.shallowest_incomplete_elbow = (
                min_elbow
                if self.shallowest_incomplete_elbow is None
                else max(self.shallowest_incomplete_elbow, min_elbow)
            )
        if had_hip_sag:
            patterns.append("hip_sag")
            self.pattern_reps["hip_sag"] += 1
        if had_hip_pike:
            patterns.append("hip_pike")
            self.pattern_reps["hip_pike"] += 1
        if had_uncontrolled_descent:
            patterns.append("uncontrolled_descent")
            self.pattern_reps["uncontrolled_descent"] += 1
        if had_elbow_flare:
            patterns.append("elbow_flare")
            self.pattern_reps["elbow_flare"] += 1

        is_correct = len(patterns) == 0
        if is_correct:
            self.correct_rep_count += 1

        self.rep_history.append(
            {
                "repNumber": self.rep_count,
                "minElbowAngle": round(min_elbow, 1) if min_elbow is not None else None,
                "patterns": patterns,
                "isCorrect": is_correct,
            }
        )

    def process_landmarks(self, landmarks, timestamp_ms):
        metrics = extract_push_up_frame_metrics(landmarks)
        if not metrics["is_reliable"]:
            if self.has_seen_reliable:
                self.had_dropout = True
            self.consecutive_reliable = 0
            self.non_plank_streak = 0
            self.pending_glitch_raw = None
            self.pending_glitch_ts = None
            self.descent_streak = 0
            self.pending_descent_start_ts = None
            self.pending_descent_speeds = []
            self.bottom_streak = 0
            self.ascent_streak = 0
            self.lockout_streak = 0
            if self.active_rep is not None:
                self.active_rep["dropout_frames"] += 1
                if self.phase in ("descending", "bottom"):
                    self.active_rep["dropout_frames_descent_or_bottom"] += 1
                self.active_rep["hip_sag_streak"] = 0
                self.active_rep["hip_pike_streak"] = 0
                self.active_rep["flare_streak"] = 0
                self.active_rep["fast_descent_streak"] = 0
            return

        active_elbow = metrics["elbow_angles"]["active"]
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
            self.consecutive_reliable == 1 and self.smoothed_elbow is not None
        )
        reinit_smoothing = (
            self.consecutive_reliable == 1 or self.smoothed_elbow is None
        )
        skip_velocity = is_post_dropout or (not is_tracking_stable)

        if self.consecutive_reliable == 1:
            self.pending_glitch_raw = None
            self.pending_glitch_ts = None
        elif self.raw_elbow is not None:
            if self.pending_glitch_raw is not None:
                returned_near_stable = (
                    abs(active_elbow - self.raw_elbow) < MAX_PLAUSIBLE_ELBOW_JUMP_DEG
                )
                if returned_near_stable:
                    self.pending_glitch_raw = None
                    self.pending_glitch_ts = None
                    skip_velocity = True
                else:
                    glitch_dt = (
                        (timestamp_ms - self.pending_glitch_ts) / 1000.0
                        if self.pending_glitch_ts is not None
                        and timestamp_ms > self.pending_glitch_ts
                        else dt_sec
                    )
                    if not self._is_implausible_jump(
                        active_elbow - self.pending_glitch_raw, glitch_dt
                    ):
                        self.pending_glitch_raw = None
                        self.pending_glitch_ts = None
                        reinit_smoothing = True
                        skip_velocity = True
                    else:
                        self.pending_glitch_raw = active_elbow
                        self.pending_glitch_ts = timestamp_ms
                        self.last_valid_ts = timestamp_ms
                        return
            elif self._is_implausible_jump(active_elbow - self.raw_elbow, dt_sec):
                self.pending_glitch_raw = active_elbow
                self.pending_glitch_ts = timestamp_ms
                self.last_valid_ts = timestamp_ms
                return

        self.valid_frames += 1
        self.last_valid_ts = timestamp_ms
        self.raw_elbow = active_elbow

        if metrics["elbow_angles"]["left"] is not None:
            self.left_elbows.append(metrics["elbow_angles"]["left"])
        if metrics["elbow_angles"]["right"] is not None:
            self.right_elbows.append(metrics["elbow_angles"]["right"])
        if metrics["body_line_angle"] is not None:
            self.body_line_angles.append(metrics["body_line_angle"])

        alpha = 1.0 if reinit_smoothing else SMOOTHING_ALPHA
        self.prev_smoothed_elbow = self.smoothed_elbow
        self.smoothed_elbow = (
            active_elbow
            if self.smoothed_elbow is None
            else alpha * active_elbow + (1.0 - alpha) * self.smoothed_elbow
        )
        elbow_delta = (
            self.smoothed_elbow - self.prev_smoothed_elbow
            if self.prev_smoothed_elbow is not None
            else 0.0
        )

        # Perspective-tolerant plank posture check requiring consecutive non-plank frames before rejecting.
        if not metrics["is_plank_posture"]:
            self.non_plank_streak += 1
            self.descent_streak = 0
            self.pending_descent_start_ts = None
            self.pending_descent_speeds = []
            if self.active_rep is not None and self.non_plank_streak >= MIN_TRANSITION_FRAMES:
                self.phase = "starting"
                self._reset_active_rep()
            return
        self.non_plank_streak = 0

        if self.phase == "return_to_start":
            if self.smoothed_elbow <= DESCENT_START_ELBOW_ANGLE and elbow_delta <= -0.5:
                self.phase = "descending"
                self._start_rep(timestamp_ms)
            else:
                self.phase = "starting"
        elif self.phase == "starting":
            if self.smoothed_elbow <= DESCENT_START_ELBOW_ANGLE:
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
                elif is_tracking_stable and dt_sec > 0 and not skip_velocity and elbow_delta < 0:
                    self.pending_descent_speeds.append((-elbow_delta / dt_sec, timestamp_ms))
            else:
                self.descent_streak = 0
                self.pending_descent_start_ts = None
                self.pending_descent_speeds = []

        if self.active_rep is not None and self.phase in ("descending", "bottom", "ascending"):
            rep = self.active_rep
            rep["frames"] += 1
            rep["min_elbow"] = min(rep["min_elbow"], self.smoothed_elbow)

            self._evaluate_active_frame(
                metrics, elbow_delta, dt_sec, skip_velocity, is_tracking_stable, timestamp_ms
            )

            if self.phase == "descending":
                is_bottom_paused = (
                    self.smoothed_elbow <= BOTTOM_ELBOW_THRESHOLD and elbow_delta >= -1.5
                )
                has_shallow_reversal = (
                    rep["min_elbow"] <= VALID_REP_PEAK_ELBOW_ANGLE
                    and self.smoothed_elbow - rep["min_elbow"] >= REVERSAL_DELTA_DEG
                )
                if (
                    self.smoothed_elbow >= STARTING_ELBOW_ANGLE
                    and rep["min_elbow"] > VALID_REP_PEAK_ELBOW_ANGLE
                ):
                    self.phase = "starting"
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
                    and self.smoothed_elbow - rep["min_elbow"] >= ASCENT_START_DELTA_DEG
                    and elbow_delta > 0
                ):
                    self.ascent_streak += 1
                    if self.ascent_streak >= MIN_TRANSITION_FRAMES:
                        self.phase = "ascending"
                        self.ascent_streak = 0
                else:
                    self.ascent_streak = 0
            elif self.phase == "ascending":
                if is_tracking_stable and self.smoothed_elbow >= STARTING_ELBOW_ANGLE:
                    self.lockout_streak += 1
                    if self.lockout_streak >= MIN_LOCKOUT_EXIT_FRAMES:
                        rep_duration = timestamp_ms - rep["start_ts"]
                        cooldown_ok = (timestamp_ms - self.last_rep_ts) >= MIN_REP_DURATION_MS
                        reached_valid_depth = rep["min_elbow"] <= VALID_REP_PEAK_ELBOW_ANGLE
                        if (
                            rep["dropout_frames"] == 0
                            and rep["reliable_bottom_frames"] >= 1
                            and reached_valid_depth
                            and rep_duration >= MIN_REP_DURATION_MS
                            and rep["frames"] >= MIN_REP_FRAMES
                            and cooldown_ok
                        ):
                            self.rep_count += 1
                            self.last_rep_ts = timestamp_ms
                            self._finalize_rep()
                            self.phase = "return_to_start"
                        else:
                            self.phase = "starting"
                        self._reset_active_rep()
                else:
                    self.lockout_streak = 0

    def build_result(self):
        if self.valid_frames == 0:
            return {
                "exerciseId": "push_up",
                "exerciseName": "Push-Up Assessment",
                "repCount": 0,
                "correctRepCount": 0,
                "overallScore": None,
                "summary": "No reliable full-body plank landmarks were detected for Push-Up assessment.",
                "observations": [],
                "jointAngles": [],
                "identifiedIssues": [],
                "recommendations": [],
                "isIncomplete": True,
                "incompleteReason": (
                    "Keep your shoulder, elbow, wrist, hip, and ankle clearly "
                    "visible in the camera frame."
                ),
            }

        avg_left = _average(self.left_elbows)
        avg_right = _average(self.right_elbows)
        avg_body_line = _average(self.body_line_angles)

        identified_issues = []
        recommendations = []
        denom = max(self.rep_count, 1)

        if self.pattern_reps["insufficient_depth"] > 0:
            count = self.pattern_reps["insufficient_depth"]
            shallowest = (
                round(self.shallowest_incomplete_elbow, 1)
                if self.shallowest_incomplete_elbow is not None
                else None
            )
            identified_issues.append(
                {
                    "id": "insufficient_depth",
                    "title": "Lower your chest closer to the floor.",
                    "description": (
                        "Elbow flexion stopped short of full push-up depth"
                        + (
                            f" (minimum elbow angle {shallowest}° vs target ≤ {int(SUFFICIENT_DEPTH_ELBOW_ANGLE)}°)."
                            if shallowest is not None
                            else "."
                        )
                    ),
                    "severity": "high" if shallowest is not None and shallowest > 114 else "moderate",
                    "bodyRegion": "Chest & Elbows",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "incline-tempo-pushup",
                    "Incline Full-Range Tempo Push-Up",
                    "Lower your chest closer to the floor.",
                    "Your elbows stopped short of full push-up depth. Elevating your hands lets you hit full range of motion cleanly.",
                    "Chest, Shoulders & Triceps",
                    "3 sets × 8–10 reps",
                    "Reduces bodyweight load slightly using an elevated surface to build full-range strength.",
                    [
                        "Place your hands shoulder-width apart on a sturdy bench or countertop.",
                        "Lower your chest smoothly until your elbows bend past 90°.",
                        "Pause briefly, then press back to straight arms.",
                    ],
                    [
                        "Lead with your chest, not your chin",
                        "Keep shoulders packed away from ears",
                    ],
                )
            )

        if self.pattern_reps["hip_sag"] > 0:
            count = self.pattern_reps["hip_sag"]
            min_line = round(self.worst_sag_angle, 1) if self.worst_sag_angle is not None else None
            identified_issues.append(
                {
                    "id": "hip_sag",
                    "title": "Brace your core to keep your hips from sagging.",
                    "description": (
                        "Hips dropped below the shoulder-to-ankle line during the push-up"
                        + (f" (body-line angle {min_line}°)." if min_line is not None else ".")
                    ),
                    "severity": "high" if min_line is not None and min_line < 148 else "moderate",
                    "bodyRegion": "Core & Pelvis",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "forearm-plank-brace",
                    "Forearm Plank Core & Glute Brace",
                    "Brace your core to keep your hips from sagging.",
                    "Your hips dipped below your shoulder-to-ankle line. Core and glute bracing restores a rigid plank.",
                    "Core & Pelvis",
                    "3 sets × 20–30s hold",
                    "Builds isometric abdominal and glute tension to hold a neutral pelvis.",
                    [
                        "Set up on your forearms with elbows directly beneath your shoulders.",
                        "Lightly squeeze your glutes and draw ribs toward your pelvis.",
                        "Hold a straight head-to-ankle line for 20–30 seconds.",
                    ],
                    [
                        "Tuck tailbone gently toward neutral",
                        "Stop before your lower back dips",
                    ],
                )
            )

        if self.pattern_reps["hip_pike"] > 0:
            count = self.pattern_reps["hip_pike"]
            min_line = round(self.worst_pike_angle, 1) if self.worst_pike_angle is not None else None
            identified_issues.append(
                {
                    "id": "hip_pike",
                    "title": "Lower your hips in line with your shoulders and ankles.",
                    "description": (
                        "Hips lifted upward above the plank line during the push-up"
                        + (f" (body-line angle {min_line}°)." if min_line is not None else ".")
                    ),
                    "severity": "high" if min_line is not None and min_line < 145 else "moderate",
                    "bodyRegion": "Core & Shoulders",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "high-plank-alignment-hold",
                    "High-Plank Shoulder-to-Ankle Alignment Hold",
                    "Lower your hips in line with your shoulders and ankles.",
                    "Your hips lifted above your plank line, shifting load off your chest and arms.",
                    "Core & Shoulders",
                    "3 sets × 20–30s hold",
                    "Reinforces neutral hip height and shoulder stacking over the hands.",
                    [
                        "Assume a straight-arm high plank with hands stacked under shoulders.",
                        "Lengthen from crown to heels so hips stay level with shoulders and ankles.",
                    ],
                    [
                        "Think 'long straight board from head to heels'",
                        "Elevate hands on a bench if needed",
                    ],
                )
            )

        if self.pattern_reps["uncontrolled_descent"] > 0:
            count = self.pattern_reps["uncontrolled_descent"]
            max_speed = (
                round(self.fastest_descent_speed, 1)
                if self.fastest_descent_speed is not None
                else None
            )
            identified_issues.append(
                {
                    "id": "uncontrolled_descent",
                    "title": "Lower with steady control instead of dropping.",
                    "description": (
                        "Detected a rapid or jerky lowering phase during the push-up"
                        + (f" (peak lowering speed {max_speed}°/s)." if max_speed is not None else ".")
                    ),
                    "severity": "high" if max_speed is not None and max_speed >= 330 else "moderate",
                    "bodyRegion": "Upper Body & Core",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "eccentric-tempo-pushup",
                    "3-Second Eccentric Tempo Push-Up",
                    "Lower with steady control instead of dropping.",
                    "Lowering rapidly reduces muscular control and stresses the front of the shoulders.",
                    "Upper Body & Core",
                    "3 sets × 6–8 reps",
                    "Uses a deliberate 3-second lowering count to build eccentric control.",
                    [
                        "Start in a steady high plank on the floor or an incline bench.",
                        "Count 3 full seconds while lowering your chest smoothly.",
                        "Pause 1 second near the bottom, then press back up.",
                    ],
                    [
                        "Take 3 full seconds to lower every rep",
                        "Maintain core tension at the bottom",
                    ],
                )
            )

        if self.pattern_reps["elbow_flare"] > 0:
            count = self.pattern_reps["elbow_flare"]
            max_arm = (
                round(self.worst_flare_angle, 1)
                if self.worst_flare_angle is not None
                else None
            )
            identified_issues.append(
                {
                    "id": "elbow_flare",
                    "title": "Angle your elbows slightly back (~45°) rather than flaring wide.",
                    "description": (
                        "Upper arms flared outward away from the torso"
                        + (f" (up to {max_arm}°)." if max_arm is not None else ".")
                    ),
                    "severity": "high" if max_arm is not None and max_arm >= 78 else "moderate",
                    "bodyRegion": "Shoulders & Elbows",
                    "frequency": f"Observed in {count} of {denom} rep{'s' if denom != 1 else ''}",
                }
            )
            recommendations.append(
                _make_recommendation(
                    "incline-tucked-elbow-pushup",
                    "45° Arrow-Path Incline Push-Up",
                    "Angle your elbows slightly back (~45°) rather than flaring wide.",
                    "Flaring elbows wide toward 90° can crowd the shoulder joint.",
                    "Shoulders & Elbows",
                    "3 sets × 8–10 reps",
                    "Trains an arrow-shaped upper-arm path (~45° from the ribs).",
                    [
                        "Place hands slightly wider than shoulder-width with fingers forward.",
                        "Guide your elbows back at ~45° from your sides as you lower.",
                    ],
                    [
                        "Form an arrow shape, not a 'T'",
                        "Keep shoulders away from your ears",
                    ],
                )
            )

        if not identified_issues and self.rep_count > 0:
            recommendations.append(
                _make_recommendation(
                    "controlled-tempo-pushup",
                    "Controlled Tempo Bodyweight Push-Up",
                    "Push-Up Form Maintenance",
                    "Your push-ups showed solid depth, steady plank alignment, and controlled lowering.",
                    "Upper Body & Core",
                    "2–3 sets × 8–10 reps",
                    "Reinforces rigid plank alignment and smooth 2-1-1 tempo.",
                    [
                        "Set up in a straight high plank with core and glutes lightly braced.",
                        "Lower smoothly over 2 seconds with elbows angled at ~45°.",
                        "Press evenly back to full arm extension.",
                    ],
                    [
                        "Keep ears, shoulders, hips, and ankles aligned",
                        "Maintain smooth tempo on every rep",
                    ],
                    priority="maintenance",
                )
            )

        observations = [
            {
                "id": "pose_detection",
                "title": "Pose Detection",
                "description": f"Plank and upper-limb landmarks tracked in {self.valid_frames} video frames.",
                "severity": "optimal",
                "bodyRegion": "Upper Body & Core",
            },
            {
                "id": "push_up_rep_summary",
                "title": f"{self.rep_count} Push-Up Repetition{'s' if self.rep_count != 1 else ''} Completed ({self.correct_rep_count} Correct)",
                "description": (
                    f"Peak recorded elbow flexion reached {self.lowest_elbow_angle:.1f}° across {self.rep_count} total rep(s) ({self.correct_rep_count} with clean form)."
                    if self.lowest_elbow_angle is not None
                    else f"Completed {self.rep_count} total rep(s) ({self.correct_rep_count} with clean form)."
                ),
                "severity": "optimal" if not identified_issues and self.rep_count > 0 else "moderate",
                "bodyRegion": "Upper Body",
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
            _metric("left_elbow", "Left Elbow Angle", avg_left, "optimal" if avg_left is not None else "pending", "Left", "75° – 170°"),
            _metric("right_elbow", "Right Elbow Angle", avg_right, "optimal" if avg_right is not None else "pending", "Right", "75° – 170°"),
            _metric(
                "min_elbow",
                "Peak Push-Up Depth Angle",
                self.lowest_elbow_angle,
                (
                    "optimal"
                    if self.lowest_elbow_angle is not None
                    and self.lowest_elbow_angle <= SUFFICIENT_DEPTH_ELBOW_ANGLE
                    else "caution"
                ),
                "Bilateral",
                "≤ 98°",
            ),
            _metric(
                "body_line",
                "Average Plank Body-Line Angle",
                avg_body_line,
                "optimal" if avg_body_line is not None and avg_body_line >= 160 else "caution",
                "Midline",
                "165° – 180°",
            ),
        ]

        overall_score = (
            round((self.correct_rep_count / self.rep_count) * 100)
            if self.rep_count > 0
            else None
        )

        if self.rep_count == 0:
            summary = (
                "No complete push-up repetitions were detected. "
                "Perform a controlled push-up from high plank to lockout for assessment."
            )
        elif identified_issues:
            summary = (
                f"Detected {self.rep_count} push-up repetition(s) "
                f"({self.correct_rep_count} correct). "
                f"Identified {len(identified_issues)} movement risk(s) for review."
            )
        else:
            summary = (
                f"Detected {self.rep_count} push-up repetition(s) "
                f"({self.correct_rep_count} correct). "
                "Good push-up form! No movement risks flagged."
            )

        return {
            "exerciseId": "push_up",
            "exerciseName": "Push-Up Assessment",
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


def analyze_push_up_video(video_path):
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

    tracker = PushUpSequenceTracker()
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
