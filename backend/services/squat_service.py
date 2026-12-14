
import cv2
import mediapipe as mp
import math
from pathlib import Path
from collections import defaultdict

MODEL_PATH = (
    Path(__file__).resolve().parent.parent
    / "models"
    / "pose_landmarker_lite.task"
)

VISIBILITY_THRESHOLD = 0.5

LANDMARKS = {
    "left_shoulder": 11,
    "right_shoulder": 12,
    "left_hip": 23,
    "right_hip": 24,
    "left_knee": 25,
    "right_knee": 26,
    "left_ankle": 27,
    "right_ankle": 28,
    "left_foot": 31,
    "right_foot": 32,
}

STANDING_ANGLE = 150
BOTTOM_ANGLE = 140
MIN_REP_DURATION_MS = 250

ASYMMETRY_THRESHOLD = 12
TRUNK_LEAN_THRESHOLD = 45
MEDIAL_DEVIATION_THRESHOLD = 0.12
SUFFICIENT_DEPTH_ANGLE = 105
MIN_PATTERN_OCCURRENCES = 2

DISCLAIMER = (
    "This movement screen provides educational form feedback "
    "and does not diagnose conditions or predict injuries."
)


def get_landmark(landmarks, index):
    if index >= len(landmarks):
        return None

    point = landmarks[index]

    if (
        point.visibility < VISIBILITY_THRESHOLD
        or not math.isfinite(point.x)
        or not math.isfinite(point.y)
    ):
        return None

    return (point.x, point.y)


def calculate_angle(a, b, c):
    if a is None or b is None or c is None:
        return None
    ba = (a[0] - b[0], a[1] - b[1])
    bc = (c[0] - b[0], c[1] - b[1])

    magnitude_ba = math.hypot(*ba)
    magnitude_bc = math.hypot(*bc)

    if magnitude_ba == 0 or magnitude_bc == 0:
        return None

    dot = ba[0] * bc[0] + ba[1] * bc[1]

    cosine = max(
        -1,
        min(1, dot / (magnitude_ba * magnitude_bc))
    )

    return math.degrees(math.acos(cosine))


def calculate_knee_angles(landmarks):
    angles = {}

    for side in ("left", "right"):
        hip = get_landmark(landmarks, LANDMARKS[f"{side}_hip"])
        knee = get_landmark(landmarks, LANDMARKS[f"{side}_knee"])
        ankle = get_landmark(landmarks, LANDMARKS[f"{side}_ankle"])

        if hip and knee and ankle:
            angle = calculate_angle(hip, knee, ankle)

            if angle is not None:
                angles[side] = angle

    return angles


def calculate_trunk_lean(landmarks):
    left_shoulder = get_landmark(
        landmarks, LANDMARKS["left_shoulder"]
    )
    right_shoulder = get_landmark(
        landmarks, LANDMARKS["right_shoulder"]
    )
    left_hip = get_landmark(
        landmarks, LANDMARKS["left_hip"]
    )
    right_hip = get_landmark(
        landmarks, LANDMARKS["right_hip"]
    )

    if left_shoulder and right_shoulder and left_hip and right_hip:
        shoulder = (
            (left_shoulder[0] + right_shoulder[0]) / 2,
            (left_shoulder[1] + right_shoulder[1]) / 2
        )

        hip = (
            (left_hip[0] + right_hip[0]) / 2,
            (left_hip[1] + right_hip[1]) / 2
        )

    elif left_shoulder and left_hip:
        shoulder = left_shoulder
        hip = left_hip

    elif right_shoulder and right_hip:
        shoulder = right_shoulder
        hip = right_hip

    else:
        return None

    dx = shoulder[0] - hip[0]
    dy = hip[1] - shoulder[1]

    magnitude = math.hypot(dx, dy)

    if magnitude == 0:
        return None

    return math.degrees(
        math.acos(max(-1, min(1, dy / magnitude)))
    )


def calculate_depth_delta(landmarks):
    left_hip = get_landmark(landmarks, LANDMARKS["left_hip"])
    right_hip = get_landmark(landmarks, LANDMARKS["right_hip"])
    left_knee = get_landmark(landmarks, LANDMARKS["left_knee"])
    right_knee = get_landmark(landmarks, LANDMARKS["right_knee"])

    hips = [p[1] for p in (left_hip, right_hip) if p]
    knees = [p[1] for p in (left_knee, right_knee) if p]

    if not hips or not knees:
        return None

    return sum(hips) / len(hips) - sum(knees) / len(knees)


def calculate_frontal_alignment(landmarks):
    left_hip = get_landmark(landmarks, LANDMARKS["left_hip"])
    right_hip = get_landmark(landmarks, LANDMARKS["right_hip"])
    left_knee = get_landmark(landmarks, LANDMARKS["left_knee"])
    right_knee = get_landmark(landmarks, LANDMARKS["right_knee"])
    left_ankle = get_landmark(landmarks, LANDMARKS["left_ankle"])
    right_ankle = get_landmark(landmarks, LANDMARKS["right_ankle"])

    if not all((
        left_hip, right_hip,
        left_knee, right_knee,
        left_ankle, right_ankle
    )):
        return None

    ankle_width = abs(left_ankle[0] - right_ankle[0])
    hip_width = abs(left_hip[0] - right_hip[0])

    if ankle_width < 0.045 or hip_width < 0.027:
        return None

    ankle_mid = (left_ankle[0] + right_ankle[0]) / 2

    left_sign = math.copysign(
        1, left_ankle[0] - ankle_mid
    )

    right_sign = math.copysign(
        1, right_ankle[0] - ankle_mid
    )

    left_deviation = (
        (left_ankle[0] - left_knee[0]) * left_sign
    ) / ankle_width

    right_deviation = (
        (right_ankle[0] - right_knee[0]) * right_sign
    ) / ankle_width

    return {
        "left": left_deviation,
        "right": right_deviation
    }


def average(values):
    valid = [v for v in values if v is not None]

    if not valid:
        return None

    return sum(valid) / len(valid)


def metric(identifier, label, value, status, side="Bilateral"):
    return {
        "id": identifier,
        "label": label,
        "angle": round(value, 2) if value is not None else None,
        "unit": "°",
        "status": status if value is not None else "pending",
        "side": side
    }


def make_recommendation(
    identifier,
    title,
    target_issue,
    explanation,
    body_region,
    dosage,
    description,
    instructions,
    cues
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
        "priority": "primary",
        "disclaimer": DISCLAIMER
    }


def analyze_squat_video(video_path):
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Pose model not found: {MODEL_PATH}"
        )

    cap = cv2.VideoCapture(str(video_path))

    if not cap.isOpened():
        raise ValueError("Unable to open uploaded video.")

    base_options = mp.tasks.BaseOptions(
        model_asset_path=str(MODEL_PATH)
    )

    options = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=base_options,
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        num_poses=1
    )

    detector = mp.tasks.vision.PoseLandmarker.create_from_options(
        options
    )

    frame_count = 0
    valid_frames = 0
    rep_count = 0

    knee_angles = []
    left_angles = []
    right_angles = []
    hip_angles = []
    ankle_angles = []
    trunk_angles = []
    depth_values = []

    pattern_frames = defaultdict(int)

    in_squat = False
    squat_start_time = None
    reached_bottom = False

    lowest_angle = 180
    highest_angle = 0

    print("\n========== SQUAT ANALYSIS ==========")

    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        fps = fps if fps and fps > 0 else 30

        while True:
            success, frame = cap.read()

            if not success:
                break

            timestamp_ms = int(frame_count * 1000 / fps)

            rgb_frame = cv2.cvtColor(
                frame, cv2.COLOR_BGR2RGB
            )

            mp_image = mp.Image(
                image_format=mp.ImageFormat.SRGB,
                data=rgb_frame
            )

            result = detector.detect_for_video(
                mp_image, timestamp_ms
            )

            if result.pose_landmarks:
                landmarks = result.pose_landmarks[0]

                angles = calculate_knee_angles(landmarks)

                if angles:
                    valid_frames += 1

                    average_angle = average(
                        list(angles.values())
                    )

                    knee_angles.append(average_angle)

                    if "left" in angles:
                        left_angles.append(angles["left"])

                    if "right" in angles:
                        right_angles.append(angles["right"])

                    lowest_angle = min(
                        lowest_angle, average_angle
                    )

                    highest_angle = max(
                        highest_angle, average_angle
                    )

                    if not in_squat:
                        if average_angle < STANDING_ANGLE:
                            in_squat = True
                            squat_start_time = timestamp_ms
                            reached_bottom = False

                    else:
                        if average_angle <= BOTTOM_ANGLE:
                            reached_bottom = True

                        if average_angle >= STANDING_ANGLE:
                            duration = (
                                timestamp_ms - squat_start_time
                            )

                            if (
                                reached_bottom
                                and duration >= MIN_REP_DURATION_MS
                            ):
                                rep_count += 1

                            in_squat = False
                            squat_start_time = None
                            reached_bottom = False

                    if in_squat:
                        trunk = calculate_trunk_lean(landmarks)
                        depth = calculate_depth_delta(landmarks)
                        alignment = calculate_frontal_alignment(
                            landmarks
                        )

                        if trunk is not None:
                            trunk_angles.append(trunk)

                            if trunk > TRUNK_LEAN_THRESHOLD:
                                pattern_frames["trunk_lean"] += 1

                        if depth is not None:
                            depth_values.append(depth)

                        if alignment is not None:
                            if max(
                                alignment["left"],
                                alignment["right"]
                            ) > MEDIAL_DEVIATION_THRESHOLD:
                                pattern_frames["knee_collapse"] += 1

                    if (
                        in_squat
                        and len(angles) == 2
                        and abs(
                            angles["left"] - angles["right"]
                        ) > ASYMMETRY_THRESHOLD
                    ):
                        pattern_frames["asymmetry"] += 1

                    hip_left = calculate_angle(
                        get_landmark(landmarks, 11),
                        get_landmark(landmarks, 23),
                        get_landmark(landmarks, 25)
                    )

                    hip_right = calculate_angle(
                        get_landmark(landmarks, 12),
                        get_landmark(landmarks, 24),
                        get_landmark(landmarks, 26)
                    )

                    ankle_left = calculate_angle(
                        get_landmark(landmarks, 25),
                        get_landmark(landmarks, 27),
                        get_landmark(landmarks, 31)
                    )

                    ankle_right = calculate_angle(
                        get_landmark(landmarks, 26),
                        get_landmark(landmarks, 28),
                        get_landmark(landmarks, 32)
                    )

                    hip_value = average([hip_left, hip_right])
                    ankle_value = average([
                        ankle_left, ankle_right
                    ])

                    if hip_value is not None:
                        hip_angles.append(hip_value)

                    if ankle_value is not None:
                        ankle_angles.append(ankle_value)

            frame_count += 1

    finally:
        detector.close()
        cap.release()

    print("\n========== ANALYSIS SUMMARY ==========")
    print(f"Valid frames: {valid_frames}")
    print(f"Repetitions: {rep_count}")
    print(f"Lowest knee angle: {lowest_angle:.2f}")
    print("======================================")

    if valid_frames == 0:
        return {
            "exerciseId": "squat",
            "exerciseName": "Squat Assessment",
            "repCount": 0,
            "overallScore": None,
            "summary": "No reliable body landmarks were detected.",
            "observations": [],
            "jointAngles": [],
            "identifiedIssues": [],
            "recommendations": [],
            "isIncomplete": True,
            "incompleteReason": (
                "Please ensure your full body is visible."
            )
        }

    average_knee = average(knee_angles)
    average_left = average(left_angles)
    average_right = average(right_angles)
    average_hip = average(hip_angles)
    average_ankle = average(ankle_angles)
    average_trunk = average(trunk_angles)

    observations = [
        {
            "id": "pose_detection",
            "title": "Pose Detection",
            "description": (
                f"Pose detected in {valid_frames} video frames."
            ),
            "severity": "optimal",
            "bodyRegion": "Full body"
        }
    ]

    observations.append({
        "id": "knee_range",
        "title": "Knee Movement Range",
        "description": (
            f"Highest knee angle: {highest_angle:.2f}°. "
            f"Lowest knee angle: {lowest_angle:.2f}°."
        ),
        "severity": "moderate",
        "bodyRegion": "Knees"
    })

    identified_issues = []
    recommendations = []

    def add_issue(
        identifier,
        title,
        description,
        severity,
        body_region,
        recommendation
    ):
        identified_issues.append({
            "id": identifier,
            "title": title,
            "description": description,
            "severity": severity,
            "bodyRegion": body_region,
            "frequency": (
                f"Observed in {pattern_frames[identifier]} "
                "frames during squat movement."
            )
        })

        recommendations.append(recommendation)

    if lowest_angle > SUFFICIENT_DEPTH_ANGLE:
        identified_issues.append({
            "id": "limited_depth",
            "title": "Limited Squat Depth",
            "description": (
                "The lowest measured knee angle remained above "
                f"{SUFFICIENT_DEPTH_ANGLE}°. Review squat depth "
                "and comfort before attempting a deeper movement."
            ),
            "severity": "moderate",
            "bodyRegion": "Hips and knees",
            "frequency": "Observed in the recorded movement."
        })

        recommendations.append(
            make_recommendation(
                "depth_drill",
                "Supported Bodyweight Squat",
                "Limited Squat Depth",
                "Practice a controlled squat within a comfortable range.",
                "Hips and knees",
                "2 sets × 8 reps",
                "A support surface can help you practise controlled movement.",
                [
                    "Stand in front of a stable chair.",
                    "Lower your hips slowly toward the chair.",
                    "Return to standing without rushing."
                ],
                [
                    "Keep your feet grounded.",
                    "Use a comfortable range of motion.",
                    "Avoid forcing depth."
                ]
            )
        )

    if pattern_frames["knee_collapse"] >= MIN_PATTERN_OCCURRENCES:
        add_issue(
            "knee_collapse",
            "Possible Medial Knee Movement",
            "The knees moved inward relative to the ankles in multiple "
            "frames where frontal alignment was observable.",
            "moderate",
            "Knees",
            make_recommendation(
                "knee_control_drill",
                "Resistance Band Squat",
                "Possible Medial Knee Movement",
                "Practise maintaining knee alignment during a controlled squat.",
                "Knees and hips",
                "2 sets × 10 reps",
                "A light resistance band provides feedback for knee positioning.",
                [
                    "Place a light resistance band above your knees.",
                    "Stand with feet shoulder-width apart.",
                    "Perform a slow, comfortable squat."
                ],
                [
                    "Keep knees tracking in line with toes.",
                    "Use light resistance.",
                    "Avoid pushing knees excessively outward."
                ]
            )
        )

    if pattern_frames["asymmetry"] >= MIN_PATTERN_OCCURRENCES:
        add_issue(
            "asymmetry",
            "Left-Right Knee Angle Asymmetry",
            "A difference greater than "
            f"{ASYMMETRY_THRESHOLD}° between knee angles "
            "was observed during multiple squat frames.",
            "moderate",
            "Knees",
            make_recommendation(
                "symmetry_drill",
                "Supported Weight-Shift Squat",
                "Left-Right Knee Angle Asymmetry",
                "Practise controlled and balanced weight distribution.",
                "Hips and knees",
                "2 sets × 8 reps",
                "Use a stable support to practise balanced squatting.",
                [
                    "Stand with feet shoulder-width apart.",
                    "Hold a stable support if needed.",
                    "Lower slowly while distributing weight evenly."
                ],
                [
                    "Avoid shifting to one side.",
                    "Keep movement controlled.",
                    "Stop if discomfort occurs."
                ]
            )
        )

    if pattern_frames["trunk_lean"] >= MIN_PATTERN_OCCURRENCES:
        add_issue(
            "trunk_lean",
            "Increased Forward Trunk Lean",
            "Trunk inclination exceeded "
            f"{TRUNK_LEAN_THRESHOLD}° in multiple squat frames.",
            "moderate",
            "Trunk",
            make_recommendation(
                "trunk_control_drill",
                "Wall-Supported Squat",
                "Increased Forward Trunk Lean",
                "Practise maintaining controlled torso positioning.",
                "Trunk and hips",
                "2 sets × 8 reps",
                "A wall provides a reference for controlled squat posture.",
                [
                    "Stand facing away from a wall.",
                    "Keep your torso comfortably upright.",
                    "Perform a slow, shallow squat."
                ],
                [
                    "Maintain a comfortable spine position.",
                    "Avoid forcing an upright posture.",
                    "Move within a pain-free range."
                ]
            )
        )

    if identified_issues:
        for issue in identified_issues:
            observations.append({
                "id": issue["id"],
                "title": issue["title"],
                "description": issue["description"],
                "severity": "moderate",
                "bodyRegion": issue["bodyRegion"]
            })

    joint_angles = [
    metric("average_knee", "Average Knee Angle", average_knee, "caution"),
    metric("lowest_knee", "Lowest Knee Angle", lowest_angle, "caution"),
    metric("left_knee", "Left Knee Angle", average_left, "caution", "Left"),
    metric("right_knee", "Right Knee Angle", average_right, "caution", "Right"),
    metric("average_hip", "Average Hip Angle", average_hip, "caution"),
    metric("average_ankle", "Average Ankle Angle", average_ankle, "caution"),
    metric("trunk_lean", "Average Trunk Lean", average_trunk, "caution")
]
    summary = f"Detected {rep_count} squat repetitions."

    if identified_issues:
        summary += (
            f" Identified {len(identified_issues)} "
            "movement patterns for review."
        )
    else:
        summary += (
            " No movement patterns crossed the configured "
            "screening thresholds."
        )

    return {
        "exerciseId": "squat",
        "exerciseName": "Squat Assessment",
        "repCount": rep_count,
        "overallScore": None,
        "summary": summary,
        "observations": observations,
        "jointAngles": joint_angles,
        "identifiedIssues": identified_issues,
        "recommendations": recommendations,
        "isIncomplete": False,
        "incompleteReason": None
    }
