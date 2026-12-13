import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import {
  CORE_BODY_LANDMARK_INDICES,
  DEFAULT_MEDIAPIPE_WASM_PATH,
  DEFAULT_POSE_MODEL_PATH,
  DEFAULT_VISIBILITY_THRESHOLD,
} from '../constants/poseLandmarks.js'

/**
 * Loads the MediaPipe Pose Landmarker in VIDEO mode.
 * Tries GPU acceleration first and falls back to CPU if WebGL/GPU initialization fails.
 */
export async function createPoseLandmarker({
  wasmPath = DEFAULT_MEDIAPIPE_WASM_PATH,
  modelAssetPath = DEFAULT_POSE_MODEL_PATH,
  minPoseDetectionConfidence = 0.5,
  minPosePresenceConfidence = 0.5,
  minTrackingConfidence = 0.5,
} = {}) {
  const vision = await FilesetResolver.forVisionTasks(wasmPath)

  const commonOptions = {
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence,
    minPosePresenceConfidence,
    minTrackingConfidence,
  }

  try {
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'GPU',
      },
      ...commonOptions,
    })
  } catch (gpuError) {
    // Some browsers or headless environments lack WebGL2/GPU delegate support.
    console.warn('GPU delegate unavailable, falling back to CPU delegate:', gpuError)
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'CPU',
      },
      ...commonOptions,
    })
  }
}

/**
 * Formats MediaPipe's raw NormalizedLandmark array into the shared MoveMate payload.
 * Preserves exact 33-landmark index ordering and actual x, y, z, visibility values.
 */
export function formatPoseLandmarksPayload(rawLandmarks, timestamp) {
  if (!Array.isArray(rawLandmarks) || rawLandmarks.length === 0) {
    return {
      timestamp,
      landmarks: [],
    }
  }

  return {
    timestamp,
    landmarks: rawLandmarks.map((landmark) => ({
      x: landmark.x,
      y: landmark.y,
      z: landmark.z,
      visibility: typeof landmark.visibility === 'number' ? landmark.visibility : 0,
    })),
  }
}

/**
 * Evaluates whether a person is present and clearly visible in the frame.
 * Returns one of: 'no_person', 'low_visibility', or 'visible'.
 */
export function evaluatePoseVisibility(
  landmarks,
  minVisibilityScore = DEFAULT_VISIBILITY_THRESHOLD,
) {
  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      status: 'no_person',
      visibleCoreJoints: 0,
      totalCoreJoints: CORE_BODY_LANDMARK_INDICES.length,
      message: 'No person detected. Step into the camera frame.',
    }
  }

  let visibleCoreJoints = 0
  let inFrameJoints = 0

  for (const index of CORE_BODY_LANDMARK_INDICES) {
    const landmark = landmarks[index]
    if (!landmark) continue

    const isVisible = landmark.visibility >= minVisibilityScore
    const isWithinFrame =
      landmark.x >= 0 && landmark.x <= 1 && landmark.y >= 0 && landmark.y <= 1

    if (isVisible) {
      visibleCoreJoints += 1
    }
    if (isVisible && isWithinFrame) {
      inFrameJoints += 1
    }
  }

  // Require at least half of core body joints visible and inside frame bounds
  // so partial/occluded poses trigger a clear user prompt.
  const minimumRequiredJoints = Math.ceil(CORE_BODY_LANDMARK_INDICES.length / 2)
  if (inFrameJoints < minimumRequiredJoints) {
    return {
      status: 'low_visibility',
      visibleCoreJoints,
      totalCoreJoints: CORE_BODY_LANDMARK_INDICES.length,
      message:
        'Person is only partially visible. Adjust your distance and lighting so your body fits in frame.',
    }
  }

  return {
    status: 'visible',
    visibleCoreJoints,
    totalCoreJoints: CORE_BODY_LANDMARK_INDICES.length,
    message: 'Pose detected clearly.',
  }
}

/**
 * Converts browser getUserMedia errors into clear, actionable messages.
 */
export function getCameraErrorMessage(error) {
  if (!error) {
    return 'Unable to access the webcam.'
  }

  switch (error.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Camera access was denied. Please allow camera permission in your browser settings and try again.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No webcam was found on this device. Connect a camera and try again.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your camera is currently in use by another application or could not be started.'
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return 'The camera does not support the requested video settings.'
    case 'SecurityError':
      return 'Camera access requires a secure connection (HTTPS or localhost).'
    default:
      return error.message || 'An unexpected camera error occurred.'
  }
}

/**
 * Converts MediaPipe initialization errors into clear messages.
 */
export function getModelErrorMessage(error) {
  if (!error) {
    return 'Failed to load the MediaPipe Pose Landmarker model.'
  }

  const detail = error.message ? ` (${error.message})` : ''
  return `Unable to load the pose detection model. Check your internet connection and retry${detail}.`
}
