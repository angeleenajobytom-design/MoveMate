import math
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from services.bicep_curl_service import (  # noqa: E402
    BicepCurlSequenceTracker,
    analyze_bicep_curl_video,
)


def make_pose(
    elbow_deg=168.0,
    left_elbow_deg=None,
    right_elbow_deg=None,
    swing_deg=8.0,
    left_swing_deg=None,
    right_swing_deg=None,
    trunk_deg=4.0,
    left_vis=0.95,
    right_vis=0.95,
):
    pts = [SimpleNamespace(x=0.5, y=0.5, z=0.0, visibility=0.95) for _ in range(33)]
    torso_len, upper_len, fore_len = 0.28, 0.17, 0.16
    trunk_rad = math.radians(trunk_deg)
    shoulder_mid_x = 0.5 + torso_len * math.sin(trunk_rad)
    shoulder_mid_y = 0.65 - torso_len * math.cos(trunk_rad)

    def make_arm(side_sign, vis, e_deg, s_deg):
        ur = math.radians(s_deg)
        hip = SimpleNamespace(x=0.5 + side_sign * 0.10, y=0.65, z=0.0, visibility=vis)
        shoulder = SimpleNamespace(
            x=shoulder_mid_x + side_sign * 0.13,
            y=shoulder_mid_y,
            z=0.0,
            visibility=vis,
        )
        elbow = SimpleNamespace(
            x=shoulder.x + side_sign * upper_len * math.sin(ur),
            y=shoulder.y + upper_len * math.cos(ur),
            z=0.0,
            visibility=vis,
        )
        ux = (shoulder.x - elbow.x) / upper_len
        uy = (shoulder.y - elbow.y) / upper_len
        th = math.radians(e_deg)
        fx = ux * math.cos(th) - side_sign * uy * math.sin(th)
        fy = side_sign * ux * math.sin(th) + uy * math.cos(th)
        wrist = SimpleNamespace(
            x=elbow.x + fore_len * fx,
            y=elbow.y + fore_len * fy,
            z=0.0,
            visibility=vis,
        )
        return hip, shoulder, elbow, wrist

    l_hip, l_sh, l_el, l_wr = make_arm(
        1,
        left_vis,
        left_elbow_deg if left_elbow_deg is not None else elbow_deg,
        left_swing_deg if left_swing_deg is not None else swing_deg,
    )
    r_hip, r_sh, r_el, r_wr = make_arm(
        -1,
        right_vis,
        right_elbow_deg if right_elbow_deg is not None else elbow_deg,
        right_swing_deg if right_swing_deg is not None else swing_deg,
    )

    pts[23], pts[11], pts[13], pts[15] = l_hip, l_sh, l_el, l_wr
    pts[24], pts[12], pts[14], pts[16] = r_hip, r_sh, r_el, r_wr
    return pts


def feed_rep(
    tracker,
    start_ts=0,
    step_ms=100,
    peak_deg=44.0,
    curl_steps=6,
    hold_frames=3,
    lower_steps=12,
    active_side="both",
    stationary_deg=168.0,
    **pose_kwargs,
):
    ts = start_ts
    seq = (
        [168.0] * 4
        + [168.0 - ((168.0 - peak_deg) * i) / curl_steps for i in range(1, curl_steps + 1)]
        + [peak_deg] * hold_frames
        + [peak_deg + ((168.0 - peak_deg) * i) / lower_steps for i in range(1, lower_steps + 1)]
        + [168.0] * 4
    )
    for ang in seq:
        l_ang = stationary_deg if active_side == "right" else ang
        r_ang = stationary_deg if active_side == "left" else ang
        tracker.process_landmarks(
            make_pose(left_elbow_deg=l_ang, right_elbow_deg=r_ang, **pose_kwargs),
            ts,
        )
        ts += step_ms
    return ts


class TestBicepCurlService(unittest.TestCase):
    def test_left_arm_only_clean_curl_counts_one_rep(self):
        tracker = BicepCurlSequenceTracker()
        feed_rep(tracker, active_side="left")
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["identifiedIssues"], [])

    def test_right_arm_only_clean_curl_counts_one_rep(self):
        tracker = BicepCurlSequenceTracker()
        feed_rep(tracker, active_side="right")
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["identifiedIssues"], [])

    def test_simultaneous_bilateral_curl_counts_one_rep_with_stagger(self):
        tracker = BicepCurlSequenceTracker()
        left_angles = [
            168, 168, 168, 168,
            140, 120, 95, 70, 50, 44,
            44, 44, 44,
            55, 68, 82, 96, 110, 124, 136, 148, 158, 168, 168, 168, 168,
        ]
        right_angles = [168, 168, *left_angles[:-2]]
        for idx, (l_ang, r_ang) in enumerate(zip(left_angles, right_angles)):
            tracker.process_landmarks(
                make_pose(left_elbow_deg=l_ang, right_elbow_deg=r_ang),
                idx * 100,
            )
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)

    def test_bilateral_multiple_reps(self):
        tracker = BicepCurlSequenceTracker()
        ts = feed_rep(tracker, start_ts=0, active_side="both")
        ts = feed_rep(tracker, start_ts=ts, active_side="both")
        feed_rep(tracker, start_ts=ts, active_side="both")
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 3)
        self.assertEqual(res["correctRepCount"], 3)

    def test_single_arm_multiple_reps_while_other_stationary(self):
        tracker = BicepCurlSequenceTracker()
        ts = feed_rep(tracker, start_ts=0, active_side="right")
        ts = feed_rep(tracker, start_ts=ts, active_side="right")
        feed_rep(tracker, start_ts=ts, active_side="right")
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 3)
        self.assertEqual(res["correctRepCount"], 3)

    def test_single_arm_incomplete_curl_not_counted(self):
        tracker = BicepCurlSequenceTracker()
        feed_rep(tracker, active_side="left", peak_deg=95.0)
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 0)
        self.assertEqual(res["correctRepCount"], 0)
        self.assertTrue(any(i["id"] == "incomplete_curl" for i in res["identifiedIssues"]))

    def test_single_arm_elbow_drift_scoped_to_participating_arm(self):
        # Drifting left arm -> flagged
        t_bad = BicepCurlSequenceTracker()
        feed_rep(t_bad, active_side="left", left_swing_deg=45.0, right_swing_deg=8.0)
        res_bad = t_bad.build_result()
        self.assertEqual(res_bad["repCount"], 1)
        self.assertEqual(res_bad["correctRepCount"], 0)
        self.assertTrue(any(i["id"] == "elbow_drift" for i in res_bad["identifiedIssues"]))

        # Clean left arm, wide stationary right arm -> NOT flagged
        t_ok = BicepCurlSequenceTracker()
        feed_rep(t_ok, active_side="left", left_swing_deg=8.0, right_swing_deg=45.0)
        res_ok = t_ok.build_result()
        self.assertEqual(res_ok["repCount"], 1)
        self.assertEqual(res_ok["correctRepCount"], 1)
        self.assertEqual(res_ok["identifiedIssues"], [])

    def test_controlled_fast_smooth_lowering_is_not_flagged(self):
        tracker = BicepCurlSequenceTracker()
        feed_rep(
            tracker,
            active_side="left",
            step_ms=40,
            curl_steps=10,
            hold_frames=3,
            lower_steps=9,
        )
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertLess(tracker.rep_history[0]["loweringDurationMs"], 450)
        self.assertEqual(res["identifiedIssues"], [])
        diag = res["loweringDiagnostics"][0]
        for key in (
            "lowering_ms",
            "max_speed",
            "mean_speed",
            "fast_lowering_frames",
            "burst_ratio",
            "speed_spread",
            "max_step_fraction",
            "lowering_discontinuities",
            "has_sustained_rapid_drop",
            "has_abrupt_short_snap",
            "has_jerky_fast_drop",
        ):
            self.assertIn(key, diag)

    def test_single_arm_uncontrolled_lowering(self):
        tracker = BicepCurlSequenceTracker()
        feed_rep(
            tracker,
            active_side="right",
            step_ms=50,
            curl_steps=10,
            lower_steps=3,
        )
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 0)
        self.assertTrue(any(i["id"] == "uncontrolled_lowering" for i in res["identifiedIssues"]))

    def test_abrupt_jerky_lowering_is_flagged(self):
        tracker = BicepCurlSequenceTracker()
        jerky_angles = [
            168, 168, 168, 168,
            145, 120, 95, 70, 50, 44,
            44, 44, 44,
            52, 56, 60, 64, 68, 118, 168, 168, 168,
        ]
        for idx, ang in enumerate(jerky_angles):
            tracker.process_landmarks(
                make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0),
                idx * 50,
            )
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 0)
        self.assertTrue(any(i["id"] == "uncontrolled_lowering" for i in res["identifiedIssues"]))

    def test_too_fast_rep_rejected_then_valid_rep_counted(self):
        tracker = BicepCurlSequenceTracker()
        end_ts = feed_rep(
            tracker,
            start_ts=0,
            step_ms=25,
            curl_steps=4,
            hold_frames=1,
            lower_steps=4,
            active_side="left",
        )
        self.assertEqual(tracker.build_result()["repCount"], 0)

        feed_rep(tracker, start_ts=end_ts + 200, step_ms=100, active_side="left")
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)

    def test_lowering_followed_by_pause_completes_without_inflating_duration(self):
        tracker = BicepCurlSequenceTracker()
        angles = [
            168, 168, 168, 168,
            140, 115, 90, 68, 50, 44,
            44, 44, 44,
            56, 70, 86, 102, 118, 132, 145,
            *([145] * 24),
        ]
        for idx, ang in enumerate(angles):
            tracker.process_landmarks(
                make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0),
                idx * 100,
            )
        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertLessEqual(res["loweringDiagnostics"][0]["lowering_ms"], 1000)
        self.assertEqual(tracker.arms["left"]["phase"], "starting")

    def test_lowering_followed_by_new_curl_resets_stale_measurements(self):
        tracker = BicepCurlSequenceTracker()
        ts = 0
        for ang in [168, 168, 168, 168, 140, 110, 80, 52, 44, 44, 44]:
            tracker.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 100
        # Rapid partial drop toward 122 deg
        for ang in [60, 92, 122]:
            tracker.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 50
        # Immediate new curl to 44 and controlled lowering to 168
        for ang in [105, 84, 64, 48, 44, 44, 44]:
            tracker.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 100
        for i in range(1, 13):
            tracker.process_landmarks(
                make_pose(left_elbow_deg=44.0 + (124.0 * i) / 12.0, right_elbow_deg=168.0),
                ts,
            )
            ts += 100
        for _ in range(4):
            tracker.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 100

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["identifiedIssues"], [])

    def test_long_lowering_with_isolated_tracking_spikes_is_not_flagged(self):
        tracker = BicepCurlSequenceTracker()
        ts = 0
        for ang in [168, 168, 168, 168, 140, 110, 80, 52, 44, 44, 44]:
            tracker.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 100
        slow_lowering = [
            50, 54, 58, 62, 66, 70, 74, 78, 82, 86, 90,
            122, 152, 98,
            102, 106, 110, 116, 122, 128, 134, 140, 146, 152, 158, 164, 168, 168, 168, 168,
        ]
        for ang in slow_lowering:
            tracker.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 100

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertFalse(res["loweringDiagnostics"][0]["has_sustained_rapid_drop"])

    def test_genuinely_rapid_lowering_is_flagged_and_consecutive_valid_reps_count(self):
        t_rapid = BicepCurlSequenceTracker()
        feed_rep(
            t_rapid,
            active_side="left",
            step_ms=50,
            curl_steps=10,
            hold_frames=3,
            lower_steps=5,
        )
        res_rapid = t_rapid.build_result()
        self.assertEqual(res_rapid["repCount"], 1)
        self.assertEqual(res_rapid["correctRepCount"], 0)
        self.assertTrue(any(i["id"] == "uncontrolled_lowering" for i in res_rapid["identifiedIssues"]))

        t_multi = BicepCurlSequenceTracker()
        ts = feed_rep(t_multi, start_ts=0, active_side="right")
        ts = feed_rep(t_multi, start_ts=ts + 300, active_side="right")
        feed_rep(t_multi, start_ts=ts + 300, active_side="right")
        res_multi = t_multi.build_result()
        self.assertEqual(res_multi["repCount"], 3)
        self.assertEqual(res_multi["correctRepCount"], 3)

    def test_mid_lowering_pause_followed_by_slow_recurl_at_30_and_60_fps(self):
        for fps in (30, 60):
            step_ms = 1000.0 / fps
            tracker = BicepCurlSequenceTracker()
            t = 0.0

            def push(ang):
                nonlocal t
                tracker.process_landmarks(
                    make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0),
                    int(round(t)),
                )
                t += step_ms

            for _ in range(6):
                push(168.0)
            curl_steps = max(4, round(0.6 * fps))
            for i in range(1, curl_steps + 1):
                push(168.0 - (124.0 * i) / curl_steps)
            for _ in range(4):
                push(44.0)

            half_steps = max(4, round(0.4 * fps))
            for i in range(1, half_steps + 1):
                push(44.0 + (60.0 * i) / half_steps)
            for _ in range(max(2, round(0.4 * fps))):
                push(104.0)

            for i in range(1, fps + 1):
                push(104.0 - (60.0 * i) / fps)
            for _ in range(4):
                push(44.0)

            for i in range(1, fps + 1):
                push(44.0 + (124.0 * i) / fps)
            for _ in range(6):
                push(168.0)

            res = tracker.build_result()
            self.assertEqual(res["repCount"], 1, f"Expected 1 rep at {fps} FPS")
            self.assertEqual(res["correctRepCount"], 1, f"Expected 1 clean rep at {fps} FPS")
            self.assertEqual(res["identifiedIssues"], [])

    def test_recurl_from_95_to_109_and_145_to_149_without_trunk_contamination(self):
        # 1. Pause at ~102 deg after trunk swing on aborted first attempt
        tracker_95 = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(5):
            tracker_95.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0, trunk_deg=4.0), ts)
            ts += 50
        for ang in [150, 125, 95, 65, 44, 44, 44]:
            tracker_95.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0, trunk_deg=28.0), ts)
            ts += 50
        for ang in [55, 70, 86, 102]:
            tracker_95.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0, trunk_deg=18.0), ts)
            ts += 50
        for _ in range(8):
            tracker_95.process_landmarks(make_pose(left_elbow_deg=102.0, right_elbow_deg=168.0, trunk_deg=4.0), ts)
            ts += 50
        for i in range(1, 15):
            tracker_95.process_landmarks(
                make_pose(left_elbow_deg=102.0 - (58.0 * i) / 14.0, right_elbow_deg=168.0, trunk_deg=4.0),
                ts,
            )
            ts += 50
        for _ in range(4):
            tracker_95.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0, trunk_deg=4.0), ts)
            ts += 50
        for i in range(1, 21):
            tracker_95.process_landmarks(
                make_pose(left_elbow_deg=44.0 + (124.0 * i) / 20.0, right_elbow_deg=168.0, trunk_deg=4.0),
                ts,
            )
            ts += 50
        for _ in range(6):
            tracker_95.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0, trunk_deg=4.0), ts)
            ts += 50

        res_95 = tracker_95.build_result()
        self.assertEqual(res_95["repCount"], 1)
        self.assertEqual(res_95["correctRepCount"], 1)
        self.assertEqual(res_95["identifiedIssues"], [])
        self.assertLess(tracker_95.rep_history[0]["maxTrunkSwing"], 10)

        # 2. Pause at ~146 deg (< 600 ms) followed by recurl
        tracker_146 = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(5):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 50
        for ang in [145, 115, 85, 55, 44, 44, 44]:
            tracker_146.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 50
        for i in range(1, 17):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=44.0 + (102.0 * i) / 16.0, right_elbow_deg=168.0), ts)
            ts += 50
        for _ in range(6):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=146.0, right_elbow_deg=168.0), ts)
            ts += 50
        for i in range(1, 17):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=146.0 - (102.0 * i) / 16.0, right_elbow_deg=168.0), ts)
            ts += 50
        for _ in range(4):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0), ts)
            ts += 50
        for i in range(1, 21):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=44.0 + (124.0 * i) / 20.0, right_elbow_deg=168.0), ts)
            ts += 50
        for _ in range(6):
            tracker_146.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 50

        res_146 = tracker_146.build_result()
        self.assertEqual(res_146["repCount"], 1)
        self.assertEqual(res_146["correctRepCount"], 1)

    def test_genuine_near_top_bounce_does_not_create_duplicate_rep(self):
        tracker = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(4):
            tracker.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 50
        for i in range(1, 11):
            tracker.process_landmarks(make_pose(left_elbow_deg=168.0 - (124.0 * i) / 10.0, right_elbow_deg=168.0), ts)
            ts += 50
        for _ in range(3):
            tracker.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0), ts)
            ts += 50
        for ang in [49, 54, 58, 52, 46, 44, 44]:
            tracker.process_landmarks(make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts)
            ts += 50
        for i in range(1, 21):
            tracker.process_landmarks(make_pose(left_elbow_deg=44.0 + (124.0 * i) / 20.0, right_elbow_deg=168.0), ts)
            ts += 50
        for _ in range(5):
            tracker.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 50

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)

    def test_post_dropout_angle_jump_excluded_while_rapid_and_normal_lowering_work(self):
        # 1. Tracking dropout followed by a large angle jump during controlled lowering
        tracker_dropout = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(5):
            tracker_dropout.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 30
        for i in range(1, 11):
            tracker_dropout.process_landmarks(
                make_pose(left_elbow_deg=168.0 - (124.0 * i) / 10.0, right_elbow_deg=168.0),
                ts,
            )
            ts += 30
        for _ in range(3):
            tracker_dropout.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0), ts)
            ts += 30
        for ang in [52, 58, 64, 70, 76]:
            tracker_dropout.process_landmarks(
                make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts
            )
            ts += 30
        # Visibility dropout frame
        tracker_dropout.process_landmarks([], ts)
        ts += 30
        # Large recovery angle jump followed by smooth controlled extension
        for ang in [132, 138, 144, 150, 158, 168, 168, 168]:
            tracker_dropout.process_landmarks(
                make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts
            )
            ts += 30

        res_dropout = tracker_dropout.build_result()
        self.assertEqual(res_dropout["repCount"], 1)
        self.assertEqual(res_dropout["correctRepCount"], 1)
        self.assertEqual(res_dropout["identifiedIssues"], [])
        diag_dropout = res_dropout["loweringDiagnostics"][0]
        self.assertFalse(diag_dropout["has_sustained_rapid_drop"])
        self.assertFalse(diag_dropout["has_abrupt_short_snap"])
        self.assertFalse(diag_dropout["has_jerky_fast_drop"])
        self.assertLess(diag_dropout["max_speed"], 340.0)

        # 2. Genuine rapid continuous lowering is still flagged
        tracker_rapid = BicepCurlSequenceTracker()
        feed_rep(
            tracker_rapid,
            active_side="left",
            step_ms=40,
            curl_steps=10,
            hold_frames=3,
            lower_steps=4,
        )
        res_rapid = tracker_rapid.build_result()
        self.assertEqual(res_rapid["repCount"], 1)
        self.assertEqual(res_rapid["correctRepCount"], 0)
        self.assertTrue(any(i["id"] == "uncontrolled_lowering" for i in res_rapid["identifiedIssues"]))

        # 3. Normal controlled lowering stays clean
        tracker_normal = BicepCurlSequenceTracker()
        feed_rep(
            tracker_normal,
            active_side="left",
            step_ms=80,
            curl_steps=10,
            hold_frames=3,
            lower_steps=12,
        )
        res_normal = tracker_normal.build_result()
        self.assertEqual(res_normal["repCount"], 1)
        self.assertEqual(res_normal["correctRepCount"], 1)
        self.assertEqual(res_normal["identifiedIssues"], [])

    def test_high_visibility_jump_and_mid_lowering_glitch_recovery(self):
        # 1. High-visibility single-frame landmark jump at top does not spoil lowering
        tracker_top = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(5):
            tracker_top.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 40
        for i in range(1, 11):
            tracker_top.process_landmarks(
                make_pose(left_elbow_deg=168.0 - (124.0 * i) / 10.0, right_elbow_deg=168.0), ts
            )
            ts += 40
        for _ in range(3):
            tracker_top.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0), ts)
            ts += 40
        # High-visibility single-frame spike at top (44 -> 174 -> 44)
        for ang in (174.0, 44.0):
            tracker_top.process_landmarks(make_pose(left_elbow_deg=ang, right_elbow_deg=168.0), ts)
            ts += 40
        for i in range(1, 13):
            tracker_top.process_landmarks(
                make_pose(left_elbow_deg=44.0 + (124.0 * i) / 12.0, right_elbow_deg=168.0), ts
            )
            ts += 40
        for _ in range(5):
            tracker_top.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 40

        res_top = tracker_top.build_result()
        self.assertEqual(res_top["repCount"], 1)
        self.assertEqual(res_top["correctRepCount"], 1)
        self.assertEqual(res_top["identifiedIssues"], [])
        self.assertGreaterEqual(res_top["loweringDiagnostics"][0]["lowering_ms"], 350)

        # 2. Mid-lowering high-visibility glitch does not cause EMA catch-up warnings
        tracker_mid = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(5):
            tracker_mid.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 40
        for i in range(1, 11):
            tracker_mid.process_landmarks(
                make_pose(left_elbow_deg=168.0 - (124.0 * i) / 10.0, right_elbow_deg=168.0), ts
            )
            ts += 40
        for _ in range(3):
            tracker_mid.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0), ts)
            ts += 40
        for ang in [54, 64, 74, 84, 94, 24, 104, 114, 126, 138, 150, 162, 168, 168, 168]:
            tracker_mid.process_landmarks(
                make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts
            )
            ts += 40

        res_mid = tracker_mid.build_result()
        self.assertEqual(res_mid["repCount"], 1)
        self.assertEqual(res_mid["correctRepCount"], 1)
        self.assertEqual(res_mid["identifiedIssues"], [])
        self.assertEqual(res_mid["loweringDiagnostics"][0]["lowering_discontinuities"], 0)

        # 3. Persistent pose shift recovers safely without flagging uncontrolled_lowering
        tracker_shift = BicepCurlSequenceTracker()
        ts = 0
        for _ in range(5):
            tracker_shift.process_landmarks(make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0), ts)
            ts += 40
        for i in range(1, 11):
            tracker_shift.process_landmarks(
                make_pose(left_elbow_deg=168.0 - (124.0 * i) / 10.0, right_elbow_deg=168.0), ts
            )
            ts += 40
        for _ in range(3):
            tracker_shift.process_landmarks(make_pose(left_elbow_deg=44.0, right_elbow_deg=168.0), ts)
            ts += 40
        for ang in [54, 64, 74, 138, 144, 150, 158, 168, 168, 168]:
            tracker_shift.process_landmarks(
                make_pose(left_elbow_deg=float(ang), right_elbow_deg=168.0), ts
            )
            ts += 40

        res_shift = tracker_shift.build_result()
        self.assertEqual(res_shift["repCount"], 1)
        self.assertEqual(res_shift["correctRepCount"], 1)
        self.assertEqual(res_shift["identifiedIssues"], [])

    def test_analyze_bicep_curl_video_resets_consecutive_reliable_on_empty_pose(self):
        seq = (
            [168.0] * 5
            + [168.0 - (124.0 * i) / 10.0 for i in range(1, 11)]
            + [44.0] * 3
            + [52.0, 58.0, 64.0, 70.0, 76.0]
            + [None]  # NO_POSE_LANDMARKS frame
            + [132.0, 138.0, 144.0, 150.0, 158.0, 168.0, 168.0, 168.0]
        )

        mock_cap = MagicMock()
        mock_cap.isOpened.return_value = True
        mock_cap.get.return_value = 33.33
        dummy_frame = [[[0, 0, 0]]]
        mock_cap.read.side_effect = [(True, dummy_frame) for _ in seq] + [(False, None)]

        detections = [
            SimpleNamespace(
                pose_landmarks=[]
                if ang is None
                else [make_pose(left_elbow_deg=ang, right_elbow_deg=168.0)]
            )
            for ang in seq
        ]
        mock_detector = MagicMock()
        mock_detector.detect_for_video.side_effect = detections

        with patch("services.bicep_curl_service.cv2.VideoCapture", return_value=mock_cap), patch(
            "services.bicep_curl_service.cv2.cvtColor", return_value=dummy_frame
        ), patch(
            "services.bicep_curl_service.mp.Image", side_effect=lambda **kwargs: kwargs
        ), patch(
            "services.bicep_curl_service.mp.tasks.vision.PoseLandmarker.create_from_options",
            return_value=mock_detector,
        ):
            res = analyze_bicep_curl_video("dummy.mp4")

        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["identifiedIssues"], [])

    def test_peak_elbow_ignores_raw_glitches_and_setup_frames_excluded(self):
        tracker = BicepCurlSequenceTracker()
        ts = 0
        # Non-upright setup frames with extreme torso lean & upper-arm angle
        for ang in [168.0, 130.0, 88.0, 44.0, 44.0, 85.0, 130.0, 168.0, 168.0]:
            tracker.process_landmarks(
                make_pose(
                    left_elbow_deg=ang,
                    right_elbow_deg=168.0,
                    trunk_deg=85.0,
                    left_swing_deg=120.0,
                ),
                ts,
            )
            ts += 50

        # Valid upright rep + a 1-frame raw glitch down to 3 deg (rejected by jump guard)
        ts += 100
        for _ in range(4):
            tracker.process_landmarks(
                make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0, trunk_deg=4.0, swing_deg=8.0),
                ts,
            )
            ts += 50
        # Inject raw 3-deg glitch during starting (must not contaminate Peak Curl Elbow Angle)
        tracker.process_landmarks(
            make_pose(left_elbow_deg=3.0, right_elbow_deg=168.0, trunk_deg=4.0, swing_deg=8.0),
            ts,
        )
        ts += 50
        tracker.process_landmarks(
            make_pose(left_elbow_deg=168.0, right_elbow_deg=168.0, trunk_deg=4.0, swing_deg=8.0),
            ts,
        )
        ts += 100

        ts = feed_rep(
            tracker,
            start_ts=ts,
            active_side="left",
            peak_deg=44.0,
            trunk_deg=4.0,
            swing_deg=8.0,
        )

        # Non-upright camera-stop frames after rep
        for ang in [160.0, 115.0, 82.0, 82.0, 125.0, 168.0, 168.0]:
            tracker.process_landmarks(
                make_pose(
                    left_elbow_deg=ang,
                    right_elbow_deg=168.0,
                    trunk_deg=58.0,
                    left_swing_deg=95.0,
                ),
                ts,
            )
            ts += 50

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["identifiedIssues"], [])
        angles_by_id = {m["id"]: m for m in res["jointAngles"]}
        self.assertGreater(angles_by_id["min_elbow"]["angle"], 30.0)
        self.assertLessEqual(angles_by_id["trunk_lean"]["angle"], 10.0)
        self.assertLessEqual(angles_by_id["upper_arm"]["angle"], 15.0)

    def test_incomplete_curl_frequency_reports_incomplete_attempts_separately(self):
        tracker = BicepCurlSequenceTracker()
        ts = feed_rep(tracker, start_ts=0, active_side="left", peak_deg=44.0)
        ts = feed_rep(tracker, start_ts=ts + 200, active_side="left", peak_deg=84.0)
        feed_rep(tracker, start_ts=ts + 700, active_side="right", peak_deg=88.0)

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        inc_issues = [i for i in res["identifiedIssues"] if i["id"] == "incomplete_curl"]
        self.assertEqual(len(inc_issues), 1)
        self.assertEqual(inc_issues[0]["frequency"], "2 incomplete attempts detected")


if __name__ == "__main__":
    unittest.main()
