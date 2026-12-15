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
from services.push_up_service import (  # noqa: E402
    PushUpSequenceTracker,
    analyze_push_up_video,
)


def make_push_up_pose(
    elbow_deg=168.0,
    hip_offset_ratio=0.0,
    view="side",
    flare_deg=35.0,
    left_vis=0.95,
    right_vis=0.95,
    out_of_frame_wrist=False,
):
    pts = [SimpleNamespace(x=0.5, y=0.5, z=0.0, visibility=0.95) for _ in range(33)]
    arm_len = 0.14
    u = math.radians((180.0 - elbow_deg) / 2.0)

    if view == "standing":
        for side_sign, vis, idxs in (
            (1.0, left_vis, (11, 13, 15, 23, 27)),
            (-1.0, right_vis, (12, 14, 16, 24, 28)),
        ):
            sh = SimpleNamespace(x=0.5 + side_sign * 0.08, y=0.25, z=0.0, visibility=vis)
            hip = SimpleNamespace(x=0.5 + side_sign * 0.06, y=0.55, z=0.0, visibility=vis)
            ank = SimpleNamespace(x=0.5 + side_sign * 0.06, y=0.90, z=0.0, visibility=vis)
            el = SimpleNamespace(
                x=sh.x + side_sign * arm_len * math.sin(u),
                y=sh.y + arm_len * math.cos(u),
                z=0.0,
                visibility=vis,
            )
            wr = SimpleNamespace(
                x=el.x - side_sign * arm_len * math.sin(u),
                y=el.y + arm_len * math.cos(u),
                z=0.0,
                visibility=vis,
            )
            pts[idxs[0]], pts[idxs[1]], pts[idxs[2]], pts[idxs[3]], pts[idxs[4]] = (
                sh,
                el,
                wr,
                hip,
                ank,
            )
        return pts

    is_frontal = view == "frontal"
    is_incline = view == "incline"

    bench_y = 0.70 if is_incline else 0.80
    wrist_y = 1.15 if out_of_frame_wrist else bench_y
    sh_center_x = 0.50 if is_frontal else 0.28
    sh_y = bench_y - 2.0 * arm_len * math.cos(u)
    ank_center_x = 0.62 if is_frontal else 0.84
    ank_y = 0.56 if is_frontal else 0.80

    body_len = math.hypot(ank_center_x - sh_center_x, ank_y - sh_y)
    hip_mid_x = (sh_center_x + ank_center_x) / 2.0
    hip_mid_y = (sh_y + ank_y) / 2.0 + hip_offset_ratio * body_len

    sh_half = 0.11 if is_frontal else 0.015
    hip_half = 0.08 if is_frontal else 0.01
    ank_half = 0.06 if is_frontal else 0.01

    for side_sign, vis, idxs in (
        (1.0, left_vis, (11, 13, 15, 23, 27)),
        (-1.0, right_vis, (12, 14, 16, 24, 28)),
    ):
        sh = SimpleNamespace(x=sh_center_x - side_sign * sh_half, y=sh_y, z=0.0, visibility=vis)
        hip = SimpleNamespace(x=hip_mid_x - side_sign * hip_half, y=hip_mid_y, z=0.0, visibility=vis)
        ank = SimpleNamespace(x=ank_center_x - side_sign * ank_half, y=ank_y, z=0.0, visibility=vis)

        if is_frontal:
            trunk_angle = math.atan2(hip.y - sh.y, hip.x - sh.x)
            el_angle = trunk_angle - side_sign * math.radians(flare_deg)
            el = SimpleNamespace(
                x=sh.x + arm_len * math.cos(el_angle),
                y=sh.y + arm_len * math.sin(el_angle),
                z=0.0,
                visibility=vis,
            )
            bax = (sh.x - el.x) / arm_len
            bay = (sh.y - el.y) / arm_len
            theta = math.radians(elbow_deg)
            rot_sign = 1.0 if side_sign > 0 else -1.0
            wr = SimpleNamespace(
                x=el.x + arm_len * (bax * math.cos(theta) - rot_sign * bay * math.sin(theta)),
                y=1.15
                if out_of_frame_wrist
                else el.y + arm_len * (rot_sign * bax * math.sin(theta) + bay * math.cos(theta)),
                z=0.0,
                visibility=vis,
            )
        else:
            el = SimpleNamespace(
                x=sh.x + arm_len * math.sin(u),
                y=sh.y + arm_len * math.cos(u),
                z=0.0,
                visibility=vis,
            )
            wr = SimpleNamespace(
                x=sh.x,
                y=1.15 if out_of_frame_wrist else wrist_y,
                z=0.0,
                visibility=vis,
            )

        pts[idxs[0]], pts[idxs[1]], pts[idxs[2]], pts[idxs[3]], pts[idxs[4]] = (
            sh,
            el,
            wr,
            hip,
            ank,
        )

    return pts


def feed_push_up_rep(
    tracker,
    start_ts=0,
    step_ms=100,
    peak_deg=85.0,
    descent_steps=8,
    hold_frames=3,
    ascent_steps=8,
    view="side",
    hip_offset_ratio=0.0,
    flare_deg=35.0,
    left_vis=0.95,
    right_vis=0.95,
):
    ts = start_ts

    def push(deg, hip_off=0.0, flare=30.0):
        nonlocal ts
        tracker.process_landmarks(
            make_push_up_pose(
                elbow_deg=deg,
                hip_offset_ratio=hip_off,
                view=view,
                flare_deg=flare,
                left_vis=left_vis,
                right_vis=right_vis,
            ),
            ts,
        )
        ts += step_ms

    for _ in range(4):
        push(168.0, 0.0, 30.0)
    for i in range(1, descent_steps + 1):
        deg = 168.0 - ((168.0 - peak_deg) * i) / descent_steps
        push(deg, hip_offset_ratio if deg < 140.0 else 0.0, flare_deg)
    for _ in range(hold_frames):
        push(peak_deg, hip_offset_ratio, flare_deg)
    for i in range(1, ascent_steps + 1):
        deg = peak_deg + ((168.0 - peak_deg) * i) / ascent_steps
        push(deg, hip_offset_ratio if deg < 140.0 else 0.0, flare_deg)
    for _ in range(4):
        push(168.0, 0.0, 30.0)

    return ts


class PushUpServiceTests(unittest.TestCase):
    def test_clean_side_view_and_incline_push_ups_return_perfect_score(self):
        tracker = PushUpSequenceTracker()
        ts = feed_push_up_rep(tracker, start_ts=0, view="side", right_vis=0.1)
        feed_push_up_rep(tracker, start_ts=ts, view="incline")

        res = tracker.build_result()
        self.assertEqual(res["exerciseId"], "push_up")
        self.assertEqual(res["repCount"], 2)
        self.assertEqual(res["correctRepCount"], 2)
        self.assertEqual(res["overallScore"], 100)
        self.assertEqual(res["identifiedIssues"], [])
        self.assertEqual(res["isIncomplete"], False)
        self.assertTrue(any(r["priority"] == "maintenance" for r in res["recommendations"]))

    def test_detects_depth_sag_pike_uncontrolled_descent_and_elbow_flare(self):
        tracker = PushUpSequenceTracker()
        ts = feed_push_up_rep(tracker, start_ts=0, peak_deg=112.0)
        ts = feed_push_up_rep(tracker, start_ts=ts, peak_deg=86.0, hip_offset_ratio=0.12)
        ts = feed_push_up_rep(tracker, start_ts=ts, peak_deg=86.0, hip_offset_ratio=-0.14)
        ts = feed_push_up_rep(
            tracker,
            start_ts=ts,
            step_ms=80,
            peak_deg=85.0,
            descent_steps=2,
            hold_frames=2,
            ascent_steps=8,
        )
        feed_push_up_rep(tracker, start_ts=ts, peak_deg=86.0, view="frontal", flare_deg=82.0)

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 5)
        self.assertEqual(res["correctRepCount"], 0)
        issue_ids = {item["id"] for item in res["identifiedIssues"]}
        self.assertEqual(
            issue_ids,
            {"insufficient_depth", "hip_sag", "hip_pike", "uncontrolled_descent", "elbow_flare"},
        )
        self.assertGreaterEqual(len(res["recommendations"]), 5)

    def test_rejects_standing_posture_and_dropouts_never_count_interrupted_reps(self):
        tracker = PushUpSequenceTracker()
        # Standing arm bends should not count
        ts = feed_push_up_rep(tracker, start_ts=0, view="standing")
        self.assertEqual(tracker.rep_count, 0)

        # Interrupted rep with dropout mid-rep must not count or emit false risks
        for _ in range(4):
            tracker.process_landmarks(make_push_up_pose(elbow_deg=168.0), ts)
            ts += 100
        for deg in (140.0, 128.0, 120.0):
            tracker.process_landmarks(make_push_up_pose(elbow_deg=deg), ts)
            ts += 100
        for _ in range(6):
            tracker.process_landmarks(
                make_push_up_pose(elbow_deg=85.0, left_vis=0.1, right_vis=0.1), ts
            )
            ts += 100
        for deg in (130.0, 148.0, 162.0, 168.0, 168.0, 168.0, 168.0):
            tracker.process_landmarks(make_push_up_pose(elbow_deg=deg), ts)
            ts += 100

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 0)
        self.assertEqual(res["identifiedIssues"], [])

    def test_unreliable_landmarks_return_incomplete(self):
        tracker = PushUpSequenceTracker()
        tracker.process_landmarks([], 0)
        tracker.process_landmarks(make_push_up_pose(out_of_frame_wrist=True), 100)

        res = tracker.build_result()
        self.assertEqual(res["repCount"], 0)
        self.assertEqual(res["identifiedIssues"], [])
        self.assertTrue(res["isIncomplete"])

    def test_analyze_push_up_video_pipeline_with_mocked_mediapipe_and_cv2(self):
        seq = (
            [make_push_up_pose(elbow_deg=168.0) for _ in range(4)]
            + [make_push_up_pose(elbow_deg=168.0 - ((168.0 - 85.0) * i) / 8) for i in range(1, 9)]
            + [make_push_up_pose(elbow_deg=85.0) for _ in range(3)]
            + [make_push_up_pose(elbow_deg=85.0 + ((168.0 - 85.0) * i) / 8) for i in range(1, 9)]
            + [make_push_up_pose(elbow_deg=168.0) for _ in range(4)]
        )

        fake_cap = MagicMock()
        fake_cap.isOpened.return_value = True
        fake_cap.get.return_value = 10.0
        fake_frame = MagicMock()
        fake_cap.read.side_effect = [(True, fake_frame)] * len(seq) + [(False, None)]

        fake_detector = MagicMock()
        fake_detector.detect_for_video.side_effect = [
            SimpleNamespace(pose_landmarks=[lm]) for lm in seq
        ]

        with (
            patch("services.push_up_service.cv2.VideoCapture", return_value=fake_cap),
            patch("services.push_up_service.cv2.cvtColor", return_value=fake_frame),
            patch("services.push_up_service.mp.Image", return_value=MagicMock()),
            patch(
                "services.push_up_service.mp.tasks.vision.PoseLandmarker.create_from_options",
                return_value=fake_detector,
            ),
        ):
            res = analyze_push_up_video(Path("dummy_pushup.mp4"))

        self.assertEqual(res["exerciseId"], "push_up")
        self.assertEqual(res["repCount"], 1)
        self.assertEqual(res["correctRepCount"], 1)
        self.assertEqual(res["isIncomplete"], False)

    def test_upload_route_dispatches_push_up_aliases(self):
        mock_result = {
            "exerciseId": "push_up",
            "exerciseName": "Push-Up Assessment",
            "repCount": 2,
            "correctRepCount": 2,
            "overallScore": 100,
            "summary": "Detected 2 push-up repetition(s) (2 correct).",
            "observations": [],
            "jointAngles": [],
            "identifiedIssues": [],
            "recommendations": [],
            "isIncomplete": False,
            "incompleteReason": None,
        }

        for alias in ("push_up", "push-up", "pushups"):
            upload = UploadFile(filename="test.mp4", file=io.BytesIO(b"fake-video-bytes"))
            with patch(
                "routes.upload.analyze_push_up_video", return_value=dict(mock_result)
            ) as mock_fn:
                body = asyncio.run(
                    upload_video(file=upload, exercise=alias, exerciseType=alias)
                )
            self.assertEqual(body["exerciseId"], "push_up")
            self.assertEqual(body["status"], "completed")
            mock_fn.assert_called_once()
            saved_path = mock_fn.call_args[0][0]
            if Path(saved_path).exists():
                Path(saved_path).unlink()


if __name__ == "__main__":
    unittest.main()
