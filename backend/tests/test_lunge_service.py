import asyncio
import io
import math
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import UploadFile  # noqa: E402
from routes.upload import upload_video  # noqa: E402
from services.lunge_service import (  # noqa: E402
    LungeSequenceTracker,
    analyze_lunge_video,
)


def make_lunge_pose(
    front_leg="left",
    front_knee_deg=170.0,
    back_knee_deg=170.0,
    view="frontal",
    medial_collapse_ratio=0.0,
    trunk_deg=6.0,
    visibility=0.95,
    out_of_frame_ankle=False,
):
    pts = [SimpleNamespace(x=0.5, y=0.5, z=0.0, visibility=visibility) for _ in range(33)]
    is_side = view == "side"
    hip_half = 0.005 if is_side else 0.08
    sh_half = 0.008 if is_side else 0.11
    torso_len, thigh_len, shin_len = 0.26, 0.20, 0.20

    depth_factor = max(0.0, min(1.0, (170.0 - front_knee_deg) / 80.0))
    hip_mid_x = 0.5
    hip_mid_y = 0.50 + 0.12 * depth_factor

    trunk_rad = math.radians(trunk_deg)
    sh_mid_x = hip_mid_x + torso_len * math.sin(trunk_rad)
    sh_mid_y = hip_mid_y - torso_len * math.cos(trunk_rad)

    l_hip = SimpleNamespace(x=hip_mid_x + hip_half, y=hip_mid_y, z=0.0, visibility=visibility)
    r_hip = SimpleNamespace(x=hip_mid_x - hip_half, y=hip_mid_y, z=0.0, visibility=visibility)
    l_sh = SimpleNamespace(x=sh_mid_x + sh_half, y=sh_mid_y, z=0.0, visibility=visibility)
    r_sh = SimpleNamespace(x=sh_mid_x - sh_half, y=sh_mid_y, z=0.0, visibility=visibility)

    def make_front(hip, side_sign, angle_deg):
        alpha = math.radians(180.0 - angle_deg)
        direction = 1.0 if is_side else side_sign
        base_knee_x = hip.x + direction * thigh_len * math.sin(alpha)
        knee_y = hip.y + thigh_len * math.cos(alpha)

        hip_width = hip_half * 2.0
        collapse_shift = 0.0 if is_side else medial_collapse_ratio * hip_width
        knee_x = hip.x - side_sign * collapse_shift if collapse_shift > 0 else base_knee_x
        ankle_x = hip.x + side_sign * 0.02 if collapse_shift > 0 else base_knee_x

        knee = SimpleNamespace(x=knee_x, y=knee_y, z=-0.12, visibility=visibility)
        ankle = SimpleNamespace(
            x=ankle_x,
            y=1.15 if out_of_frame_ankle else knee_y + shin_len,
            z=-0.12,
            visibility=visibility,
        )
        heel = SimpleNamespace(x=ankle.x - 0.02, y=ankle.y + 0.01, z=-0.12, visibility=visibility)
        foot = SimpleNamespace(x=ankle.x + 0.04, y=ankle.y + 0.01, z=-0.12, visibility=visibility)
        return knee, ankle, heel, foot

    def make_back(hip, side_sign, angle_deg):
        ux = -0.25 * depth_factor
        uy = math.sqrt(1.0 - ux * ux)
        knee = SimpleNamespace(
            x=hip.x + ux * thigh_len,
            y=hip.y + uy * thigh_len,
            z=0.12,
            visibility=visibility,
        )
        bax = (hip.x - knee.x) / thigh_len
        bay = (hip.y - knee.y) / thigh_len
        theta = math.radians(angle_deg)
        rot_sign = 1.0 if is_side else (-1.0 if side_sign > 0 else 1.0)
        bcx = bax * math.cos(theta) - rot_sign * bay * math.sin(theta)
        bcy = rot_sign * bax * math.sin(theta) + bay * math.cos(theta)
        ankle = SimpleNamespace(
            x=knee.x + shin_len * bcx,
            y=knee.y + shin_len * bcy,
            z=0.15,
            visibility=visibility,
        )
        heel = SimpleNamespace(x=ankle.x - 0.02, y=ankle.y + 0.01, z=0.15, visibility=visibility)
        foot = SimpleNamespace(x=ankle.x + 0.03, y=ankle.y + 0.01, z=0.15, visibility=visibility)
        return knee, ankle, heel, foot

    if front_leg == "left":
        l_knee, l_ankle, l_heel, l_foot = make_front(l_hip, 1.0, front_knee_deg)
        r_knee, r_ankle, r_heel, r_foot = make_back(r_hip, -1.0, back_knee_deg)
    else:
        l_knee, l_ankle, l_heel, l_foot = make_back(l_hip, 1.0, back_knee_deg)
        r_knee, r_ankle, r_heel, r_foot = make_front(r_hip, -1.0, front_knee_deg)

    pts[0] = SimpleNamespace(
        x=sh_mid_x + (0.05 if is_side else 0.0),
        y=sh_mid_y - 0.12,
        z=0.0,
        visibility=visibility,
    )
    pts[11], pts[12] = l_sh, r_sh
    pts[23], pts[24] = l_hip, r_hip
    pts[25], pts[26] = l_knee, r_knee
    pts[27], pts[28] = l_ankle, r_ankle
    pts[29], pts[30] = l_heel, r_heel
    pts[31], pts[32] = l_foot, r_foot
    return pts


def feed_lunge_rep(
    tracker,
    start_ts=0,
    step_ms=100,
    front_leg="left",
    peak_front_deg=92.0,
    peak_back_deg=96.0,
    descent_steps=8,
    hold_frames=3,
    ascent_steps=8,
    view="frontal",
    medial_collapse_ratio=0.0,
    trunk_deg=8.0,
):
    ts = start_ts

    def push(front_deg, back_deg, collapse=0.0):
        nonlocal ts
        tracker.process_landmarks(
            make_lunge_pose(
                front_leg=front_leg,
                front_knee_deg=front_deg,
                back_knee_deg=back_deg,
                view=view,
                medial_collapse_ratio=collapse,
                trunk_deg=trunk_deg,
            ),
            ts,
        )
        ts += step_ms

    for _ in range(4):
        push(170.0, 170.0, 0.0)

    for i in range(1, descent_steps + 1):
        t = i / descent_steps
        f_deg = 170.0 - (170.0 - peak_front_deg) * t
        b_deg = 170.0 - (170.0 - peak_back_deg) * t
        push(f_deg, b_deg, medial_collapse_ratio if f_deg < 140.0 else 0.0)

    for _ in range(hold_frames):
        push(peak_front_deg, peak_back_deg, medial_collapse_ratio)

    for i in range(1, ascent_steps + 1):
        t = i / ascent_steps
        f_deg = peak_front_deg + (170.0 - peak_front_deg) * t
        b_deg = peak_back_deg + (170.0 - peak_back_deg) * t
        push(f_deg, b_deg, medial_collapse_ratio if f_deg < 140.0 else 0.0)

    for _ in range(4):
        push(170.0, 170.0, 0.0)

    return ts


class LungeServiceTests(unittest.TestCase):
    def test_clean_alternating_lunges_return_perfect_score_and_maintenance(self):
        tracker = LungeSequenceTracker()
        ts = feed_lunge_rep(tracker, start_ts=0, front_leg="left", peak_front_deg=90.0)
        feed_lunge_rep(tracker, start_ts=ts, front_leg="right", peak_front_deg=94.0)

        res = tracker.build_result()
        self.assertEqual(res["exerciseId"], "lunge")
        self.assertEqual(res["repCount"], 2)
        self.assertEqual(res["correctRepCount"], 2)
        self.assertEqual(res["overallScore"], 100)
        self.assertEqual(res["identifiedIssues"], [])
        self.assertEqual(res["isIncomplete"], False)
        self.assertTrue(any(r["priority"] == "maintenance" for r in res["recommendations"]))

    def test_detects_inward_knee_forward_lean_shallow_depth_and_uncontrolled_descent(self):
        tracker = LungeSequenceTracker()
        # Rep 1: inward knee + forward lean
        ts = feed_lunge_rep(
            tracker,
            start_ts=0,
            front_leg="left",
            peak_front_deg=92.0,
            medial_collapse_ratio=0.36,
            trunk_deg=38.0,
        )
        # Rep 2: shallow depth
        ts = feed_lunge_rep(
            tracker,
            start_ts=ts,
            front_leg="right",
            peak_front_deg=120.0,
            peak_back_deg=124.0,
            trunk_deg=8.0,
        )
        # Rep 3: rapid uncontrolled drop
        feed_lunge_rep(
            tracker,
            start_ts=ts,
            step_ms=80,
            front_leg="left",
            peak_front_deg=90.0,
            descent_steps=2,
            hold_frames=2,
            ascent_steps=8,
            trunk_deg=8.0,
        )

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 3)
        self.assertEqual(res["correctRepCount"], 0)
        issue_ids = {item["id"] for item in res["identifiedIssues"]}
        self.assertIn("inward_knee_movement", issue_ids)
        self.assertIn("forward_torso_lean", issue_ids)
        self.assertIn("insufficient_depth", issue_ids)
        self.assertIn("uncontrolled_movement", issue_ids)
        self.assertGreaterEqual(len(res["recommendations"]), 4)

    def test_side_view_suppresses_inward_knee_false_positive(self):
        tracker = LungeSequenceTracker()
        feed_lunge_rep(tracker, view="side", peak_front_deg=92.0, trunk_deg=8.0)

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        issue_ids = {item["id"] for item in res["identifiedIssues"]}
        self.assertNotIn("inward_knee_movement", issue_ids)

    def test_unreliable_landmarks_return_incomplete_without_misleading_risks(self):
        tracker = LungeSequenceTracker()
        tracker.process_landmarks([], 0)
        tracker.process_landmarks(make_lunge_pose(front_knee_deg=90.0, visibility=0.2), 100)
        tracker.process_landmarks(
            make_lunge_pose(front_knee_deg=90.0, out_of_frame_ankle=True), 200
        )

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 0)
        self.assertEqual(res["identifiedIssues"], [])
        self.assertTrue(res["isIncomplete"])
        self.assertTrue(bool(res["incompleteReason"]))

    def test_analyze_lunge_video_pipeline_with_mocked_mediapipe_and_cv2(self):
        seq = []
        for i in range(4):
            seq.append(make_lunge_pose(front_knee_deg=170.0, back_knee_deg=170.0))
        for i in range(1, 9):
            deg = 170.0 - (170.0 - 92.0) * (i / 8)
            seq.append(make_lunge_pose(front_knee_deg=deg, back_knee_deg=deg))
        for _ in range(3):
            seq.append(make_lunge_pose(front_knee_deg=92.0, back_knee_deg=96.0))
        for i in range(1, 9):
            deg = 92.0 + (170.0 - 92.0) * (i / 8)
            seq.append(make_lunge_pose(front_knee_deg=deg, back_knee_deg=deg))
        for _ in range(4):
            seq.append(make_lunge_pose(front_knee_deg=170.0, back_knee_deg=170.0))

        fake_cap = MagicMock()
        fake_cap.isOpened.return_value = True
        fake_cap.get.return_value = 10.0  # 100 ms per frame
        fake_frame = MagicMock()
        fake_cap.read.side_effect = [(True, fake_frame)] * len(seq) + [(False, None)]

        fake_detector = MagicMock()
        fake_detector.detect_for_video.side_effect = [
            SimpleNamespace(pose_landmarks=[lm]) for lm in seq
        ]

        with (
            patch("services.lunge_service.cv2.VideoCapture", return_value=fake_cap),
            patch("services.lunge_service.cv2.cvtColor", return_value=fake_frame),
            patch("services.lunge_service.mp.Image", return_value=MagicMock()),
            patch(
                "services.lunge_service.mp.tasks.vision.PoseLandmarker.create_from_options",
                return_value=fake_detector,
            ),
        ):
            res = analyze_lunge_video(Path("dummy_lunge.mp4"))

        self.assertEqual(res["exerciseId"], "lunge")
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["isIncomplete"], False)

    def test_upload_route_dispatches_lunge_and_lunges_aliases(self):
        mock_result = {
            "exerciseId": "lunge",
            "exerciseName": "Lunge Assessment",
            "repCount": 2,
            "correctRepCount": 2,
            "overallScore": 100,
            "summary": "Detected 2 lunge repetition(s) (2 correct).",
            "observations": [],
            "jointAngles": [],
            "identifiedIssues": [],
            "recommendations": [],
            "isIncomplete": False,
            "incompleteReason": None,
        }

        for alias in ("lunge", "lunges"):
            upload = UploadFile(filename="test.mp4", file=io.BytesIO(b"fake-video-bytes"))
            with patch("routes.upload.analyze_lunge_video", return_value=dict(mock_result)) as mock_fn:
                body = asyncio.run(
                    upload_video(file=upload, exercise=alias, exerciseType=alias)
                )
            self.assertEqual(body["exerciseId"], "lunge")
            self.assertEqual(body["status"], "completed")
            mock_fn.assert_called_once()
            saved_path = mock_fn.call_args[0][0]
            if Path(saved_path).exists():
                Path(saved_path).unlink()

    def test_dropout_missing_bottom_frames_and_recovery_jump_suppress_false_warnings(self):
        tracker = LungeSequenceTracker()
        ts = 0
        for _ in range(4):
            tracker.process_landmarks(make_lunge_pose(front_knee_deg=170.0, back_knee_deg=170.0), ts)
            ts += 40

        for deg in (150.0, 140.0, 130.0, 124.0):
            tracker.process_landmarks(make_lunge_pose(front_knee_deg=deg, back_knee_deg=deg + 4.0), ts)
            ts += 40

        # Bottom occluded frames
        for _ in range(10):
            tracker.process_landmarks(make_lunge_pose(front_knee_deg=90.0, visibility=0.2), ts)
            ts += 40

        # Recovery angle jump back to standing
        for deg in (132.0, 145.0, 155.0, 165.0, 170.0, 170.0, 170.0, 170.0):
            tracker.process_landmarks(make_lunge_pose(front_knee_deg=deg, back_knee_deg=deg), ts)
            ts += 40

        res = tracker.build_result()
        issue_ids = {item["id"] for item in res["identifiedIssues"]}
        self.assertNotIn("insufficient_depth", issue_ids)
        self.assertNotIn("uncontrolled_movement", issue_ids)

    def test_stance_transition_and_transition_valgus_do_not_count_fake_rep_or_risks(self):
        tracker = LungeSequenceTracker()
        ts = 0
        for _ in range(4):
            tracker.process_landmarks(make_lunge_pose(front_knee_deg=170.0, back_knee_deg=170.0), ts)
            ts += 100

        for back_deg in (145.0, 125.0, 110.0, 128.0, 150.0, 165.0, 170.0, 170.0, 170.0):
            tracker.process_landmarks(
                make_lunge_pose(
                    front_leg="left",
                    front_knee_deg=162.0,
                    back_knee_deg=back_deg,
                    view="frontal",
                    medial_collapse_ratio=0.32,
                ),
                ts,
            )
            ts += 100

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 0)
        self.assertEqual(res["identifiedIssues"], [])


if __name__ == "__main__":
    unittest.main()
