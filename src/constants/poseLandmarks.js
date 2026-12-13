/**
 * Official MediaPipe Pose Landmarker 33-landmark index order.
 * Index positions match `result.landmarks[0][index]` from `@mediapipe/tasks-vision`.
 *
 * Movement analysis modules can import `POSE_LANDMARK_INDEX`, `POSE_LANDMARK_NAMES`,
 * or `getPoseLandmarkName(index)` to reference specific joints reliably without
 * modifying the pose detection implementation.
 */
export const POSE_LANDMARK_NAMES = Object.freeze([
  'nose', // 0
  'left_eye_inner', // 1
  'left_eye', // 2
  'left_eye_outer', // 3
  'right_eye_inner', // 4
  'right_eye', // 5
  'right_eye_outer', // 6
  'left_ear', // 7
  'right_ear', // 8
  'mouth_left', // 9
  'mouth_right', // 10
  'left_shoulder', // 11
  'right_shoulder', // 12
  'left_elbow', // 13
  'right_elbow', // 14
  'left_wrist', // 15
  'right_wrist', // 16
  'left_pinky', // 17
  'right_pinky', // 18
  'left_index', // 19
  'right_index', // 20
  'left_thumb', // 21
  'right_thumb', // 22
  'left_hip', // 23
  'right_hip', // 24
  'left_knee', // 25
  'right_knee', // 26
  'left_ankle', // 27
  'right_ankle', // 28
  'left_heel', // 29
  'right_heel', // 30
  'left_foot_index', // 31
  'right_foot_index', // 32
])

export const POSE_LANDMARK_COUNT = POSE_LANDMARK_NAMES.length

/**
 * Named index lookup matching the official 33 MediaPipe Pose Landmarker points.
 */
export const POSE_LANDMARK_INDEX = Object.freeze({
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
})

/**
 * Major upper- and lower-body joints checked to warn when the user is
 * only partially visible or poorly lit in the camera frame.
 */
export const CORE_BODY_LANDMARK_INDICES = Object.freeze([
  POSE_LANDMARK_INDEX.LEFT_SHOULDER,
  POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
  POSE_LANDMARK_INDEX.LEFT_ELBOW,
  POSE_LANDMARK_INDEX.RIGHT_ELBOW,
  POSE_LANDMARK_INDEX.LEFT_WRIST,
  POSE_LANDMARK_INDEX.RIGHT_WRIST,
  POSE_LANDMARK_INDEX.LEFT_HIP,
  POSE_LANDMARK_INDEX.RIGHT_HIP,
  POSE_LANDMARK_INDEX.LEFT_KNEE,
  POSE_LANDMARK_INDEX.RIGHT_KNEE,
  POSE_LANDMARK_INDEX.LEFT_ANKLE,
  POSE_LANDMARK_INDEX.RIGHT_ANKLE,
])

export const DEFAULT_MEDIAPIPE_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm'

export const DEFAULT_POSE_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

export const DEFAULT_VISIBILITY_THRESHOLD = 0.5

/**
 * Returns the official MediaPipe landmark name for a 0-32 landmark index.
 */
export function getPoseLandmarkName(index) {
  return POSE_LANDMARK_NAMES[index] ?? `unknown_${index}`
}
