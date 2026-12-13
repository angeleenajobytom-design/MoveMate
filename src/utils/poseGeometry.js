import {
  DEFAULT_VISIBILITY_THRESHOLD,
  POSE_LANDMARK_INDEX,
  getPoseLandmarkName,
} from '../constants/poseLandmarks.js'

const CORE_SQUAT_LANDMARK_INDICES = Object.freeze([
  POSE_LANDMARK_INDEX.LEFT_SHOULDER,
  POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
  POSE_LANDMARK_INDEX.LEFT_HIP,
  POSE_LANDMARK_INDEX.RIGHT_HIP,
  POSE_LANDMARK_INDEX.LEFT_KNEE,
  POSE_LANDMARK_INDEX.RIGHT_KNEE,
  POSE_LANDMARK_INDEX.LEFT_ANKLE,
  POSE_LANDMARK_INDEX.RIGHT_ANKLE,
])

const MIN_VECTOR_MAGNITUDE = 1e-6
const MIN_FRONTAL_STANCE_WIDTH = 0.045

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function roundTo(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Checks whether a single MediaPipe landmark object has finite coordinates
 * and satisfies the minimum visibility threshold.
 */
export function isValidLandmark(
  landmark,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
  { requireZ = false } = {},
) {
  if (!landmark || typeof landmark !== 'object') {
    return false
  }

  const hasValidXY = Number.isFinite(landmark.x) && Number.isFinite(landmark.y)
  if (!hasValidXY) {
    return false
  }

  if (requireZ && !Number.isFinite(landmark.z)) {
    return false
  }

  const visibility = typeof landmark.visibility === 'number' ? landmark.visibility : 0
  return visibility >= minVisibility
}

/**
 * Safely retrieves a landmark at `index` if present and above `minVisibility`.
 */
export function getVisibleLandmark(
  landmarks,
  index,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
  options = {},
) {
  if (!Array.isArray(landmarks) || index < 0 || index >= landmarks.length) {
    return null
  }
  const landmark = landmarks[index]
  return isValidLandmark(landmark, minVisibility, options) ? landmark : null
}

/**
 * Computes the interior angle (0-180 degrees) at vertex `pointB`
 * formed by segments BA and BC using the vector dot-product formula.
 *
 * Returns `null` if any landmark is missing, below visibility threshold,
 * or produces a degenerate zero-length vector.
 */
export function calculateJointAngle(
  pointA,
  pointB,
  pointC,
  {
    minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
    use3D = false,
    aspectRatio = 1,
    decimals = 1,
  } = {},
) {
  if (
    !isValidLandmark(pointA, minVisibility, { requireZ: use3D }) ||
    !isValidLandmark(pointB, minVisibility, { requireZ: use3D }) ||
    !isValidLandmark(pointC, minVisibility, { requireZ: use3D })
  ) {
    return null
  }

  const xScale = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1

  const bax = (pointA.x - pointB.x) * xScale
  const bay = pointA.y - pointB.y
  const baz = use3D ? pointA.z - pointB.z : 0

  const bcx = (pointC.x - pointB.x) * xScale
  const bcy = pointC.y - pointB.y
  const bcz = use3D ? pointC.z - pointB.z : 0

  const magBA = Math.hypot(bax, bay, baz)
  const magBC = Math.hypot(bcx, bcy, bcz)

  if (magBA < MIN_VECTOR_MAGNITUDE || magBC < MIN_VECTOR_MAGNITUDE) {
    return null
  }

  const dot = bax * bcx + bay * bcy + baz * bcz
  const cosTheta = clamp(dot / (magBA * magBC), -1, 1)
  const angleDegrees = (Math.acos(cosTheta) * 180) / Math.PI

  return roundTo(angleDegrees, decimals)
}

/**
 * Computes the tilt angle (0-180 degrees) of a segment from `lowerPoint` to
 * `upperPoint` relative to straight vertical upward `(0, -1)` in image space.
 * 0 deg = completely upright torso; ~45 deg = pronounced forward lean.
 */
export function calculateVerticalTiltAngle(
  lowerPoint,
  upperPoint,
  {
    minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
    aspectRatio = 1,
    decimals = 1,
  } = {},
) {
  if (
    !isValidLandmark(lowerPoint, minVisibility) ||
    !isValidLandmark(upperPoint, minVisibility)
  ) {
    return null
  }

  const xScale = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1
  const dx = (upperPoint.x - lowerPoint.x) * xScale
  const dy = upperPoint.y - lowerPoint.y
  const magnitude = Math.hypot(dx, dy)

  if (magnitude < MIN_VECTOR_MAGNITUDE) {
    return null
  }

  // Upward vertical unit vector in normalized image coordinates is (0, -1).
  const cosTheta = clamp(-dy / magnitude, -1, 1)
  const angleDegrees = (Math.acos(cosTheta) * 180) / Math.PI
  return roundTo(angleDegrees, decimals)
}

/**
 * Computes the midpoint between two valid landmarks.
 */
export function calculateMidpoint(
  pointA,
  pointB,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
) {
  if (!isValidLandmark(pointA, minVisibility) || !isValidLandmark(pointB, minVisibility)) {
    return null
  }

  return {
    x: (pointA.x + pointB.x) / 2,
    y: (pointA.y + pointB.y) / 2,
    z:
      Number.isFinite(pointA.z) && Number.isFinite(pointB.z)
        ? (pointA.z + pointB.z) / 2
        : 0,
    visibility: Math.min(pointA.visibility ?? 0, pointB.visibility ?? 0),
  }
}

/**
 * Computes the mean of finite numeric values, ignoring null/undefined entries.
 */
export function averageFinite(values, decimals = 1) {
  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v))
  if (valid.length === 0) return null
  const sum = valid.reduce((acc, v) => acc + v, 0)
  return roundTo(sum / valid.length, decimals)
}

/**
 * Evaluates landmark availability and visibility for squat screening.
 */
export function evaluateSquatVisibility(
  landmarks,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
) {
  const requiredJoints = CORE_SQUAT_LANDMARK_INDICES.length

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      status: 'no_person',
      score: 0,
      visibleJoints: 0,
      requiredJoints,
      missingJoints: CORE_SQUAT_LANDMARK_INDICES.map(getPoseLandmarkName),
      leftSideVisible: false,
      rightSideVisible: false,
      bilateralVisible: false,
      isReliable: false,
      message: 'No pose landmarks detected in frame.',
    }
  }

  let visibleJoints = 0
  let visibilitySum = 0
  const missingJoints = []

  for (const index of CORE_SQUAT_LANDMARK_INDICES) {
    const point = landmarks[index]
    const visibility = point && typeof point.visibility === 'number' ? point.visibility : 0
    visibilitySum += clamp(visibility, 0, 1)

    if (isValidLandmark(point, minVisibility)) {
      visibleJoints += 1
    } else {
      missingJoints.push(getPoseLandmarkName(index))
    }
  }

  const leftSideVisible =
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER], minVisibility) &&
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.LEFT_HIP], minVisibility) &&
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE], minVisibility) &&
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE], minVisibility)

  const rightSideVisible =
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER], minVisibility) &&
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP], minVisibility) &&
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE], minVisibility) &&
    isValidLandmark(landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE], minVisibility)

  const bilateralVisible = leftSideVisible && rightSideVisible
  const isReliable = leftSideVisible || rightSideVisible
  const score = roundTo(visibilitySum / requiredJoints, 2) ?? 0

  let status = 'visible'
  let message = 'Lower-body and torso landmarks are clearly visible.'

  if (!isReliable) {
    status = 'low_visibility'
    message =
      'Key hip, knee, ankle, or shoulder landmarks are occluded or low visibility.'
  } else if (!bilateralVisible) {
    status = 'partial_side'
    const visibleSide = leftSideVisible ? 'left' : 'right'
    message = `Only the ${visibleSide} side is clearly visible; bilateral symmetry and valgus checks require both sides.`
  }

  return {
    status,
    score,
    visibleJoints,
    requiredJoints,
    missingJoints,
    leftSideVisible,
    rightSideVisible,
    bilateralVisible,
    isReliable,
    message,
  }
}

/**
 * Extracts squat-relevant joint angles and mirror-invariant frontal alignment
 * metrics from a 33-landmark MediaPipe array.
 */
export function extractSquatKinematics(
  landmarks,
  {
    minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
    use3D = false,
    aspectRatio = 1,
  } = {},
) {
  const visibility = evaluateSquatVisibility(landmarks, minVisibility)
  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      visibility,
      kneeAngles: { left: null, right: null, average: null },
      hipAngles: { left: null, right: null, average: null },
      ankleAngles: { left: null, right: null, average: null },
      trunkLeanAngle: null,
      hipYAverage: null,
      kneeYAverage: null,
      hipKneeDepthDelta: null,
      frontalAlignment: {
        isObservable: false,
        kneeWidth: null,
        ankleWidth: null,
        hipWidth: null,
        kneeToAnkleRatio: null,
        kneeToHipRatio: null,
        leftMedialDeviation: null,
        rightMedialDeviation: null,
        pelvicShift: null,
      },
    }
  }

  const angleOpts = { minVisibility, use3D, aspectRatio }

  const lShoulder = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_SHOULDER, minVisibility)
  const rShoulder = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_SHOULDER, minVisibility)
  const lHip = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP, minVisibility)
  const rHip = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP, minVisibility)
  const lKnee = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_KNEE, minVisibility)
  const rKnee = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE, minVisibility)
  const lAnkle = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE, minVisibility)
  const rAnkle = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, minVisibility)
  const lFoot = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX, minVisibility)
  const rFoot = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX, minVisibility)

  // Knee angles (Hip - Knee - Ankle): ~175 deg standing, ~85-100 deg at squat bottom
  const leftKneeAngle = calculateJointAngle(lHip, lKnee, lAnkle, angleOpts)
  const rightKneeAngle = calculateJointAngle(rHip, rKnee, rAnkle, angleOpts)

  // Hip angles (Shoulder - Hip - Knee): ~175 deg standing, ~65-100 deg at squat bottom
  const leftHipAngle = calculateJointAngle(lShoulder, lHip, lKnee, angleOpts)
  const rightHipAngle = calculateJointAngle(rShoulder, rHip, rKnee, angleOpts)

  // Ankle angles (Knee - Ankle - Foot Index)
  const leftAnkleAngle = calculateJointAngle(lKnee, lAnkle, lFoot, angleOpts)
  const rightAnkleAngle = calculateJointAngle(rKnee, rAnkle, rFoot, angleOpts)

  // Trunk lean angle relative to upward vertical
  const midShoulder = calculateMidpoint(lShoulder, rShoulder, minVisibility)
  const midHip = calculateMidpoint(lHip, rHip, minVisibility)
  let trunkLeanAngle = calculateVerticalTiltAngle(midHip, midShoulder, {
    minVisibility,
    aspectRatio,
  })
  if (trunkLeanAngle === null) {
    const leftLean = calculateVerticalTiltAngle(lHip, lShoulder, {
      minVisibility,
      aspectRatio,
    })
    const rightLean = calculateVerticalTiltAngle(rHip, rShoulder, {
      minVisibility,
      aspectRatio,
    })
    trunkLeanAngle = averageFinite([leftLean, rightLean])
  }

  const hipYAverage = averageFinite([lHip?.y, rHip?.y], 4)
  const kneeYAverage = averageFinite([lKnee?.y, rKnee?.y], 4)
  // Positive when hip crease is at or below knee height (normalized y grows downward)
  const hipKneeDepthDelta =
    hipYAverage !== null && kneeYAverage !== null
      ? roundTo(hipYAverage - kneeYAverage, 4)
      : null

  // Frontal-plane alignment (only observable when both legs are visible and stance isn't side-on)
  let frontalAlignment = {
    isObservable: false,
    kneeWidth: null,
    ankleWidth: null,
    hipWidth: null,
    kneeToAnkleRatio: null,
    kneeToHipRatio: null,
    leftMedialDeviation: null,
    rightMedialDeviation: null,
    pelvicShift: null,
  }

  if (lHip && rHip && lKnee && rKnee && lAnkle && rAnkle) {
    const ankleWidth = Math.abs(lAnkle.x - rAnkle.x)
    const kneeWidth = Math.abs(lKnee.x - rKnee.x)
    const hipWidth = Math.abs(lHip.x - rHip.x)

    if (ankleWidth >= MIN_FRONTAL_STANCE_WIDTH && hipWidth >= MIN_FRONTAL_STANCE_WIDTH * 0.6) {
      const ankleMidX = (lAnkle.x + rAnkle.x) / 2
      const hipMidX = (lHip.x + rHip.x) / 2
      const leftOutwardSign = Math.sign(lAnkle.x - ankleMidX)
      const rightOutwardSign = Math.sign(rAnkle.x - ankleMidX)

      // Positive medial deviation means the knee has drifted inward past the ankle toward midline.
      const leftMedialDeviation =
        leftOutwardSign !== 0
          ? roundTo(((lAnkle.x - lKnee.x) * leftOutwardSign) / ankleWidth, 3)
          : null
      const rightMedialDeviation =
        rightOutwardSign !== 0
          ? roundTo(((rAnkle.x - rKnee.x) * rightOutwardSign) / ankleWidth, 3)
          : null

      const pelvicShift = roundTo(Math.abs(hipMidX - ankleMidX) / ankleWidth, 3)

      frontalAlignment = {
        isObservable: true,
        kneeWidth: roundTo(kneeWidth, 4),
        ankleWidth: roundTo(ankleWidth, 4),
        hipWidth: roundTo(hipWidth, 4),
        kneeToAnkleRatio: roundTo(kneeWidth / ankleWidth, 3),
        kneeToHipRatio: roundTo(kneeWidth / hipWidth, 3),
        leftMedialDeviation,
        rightMedialDeviation,
        pelvicShift,
      }
    }
  }

  return {
    visibility,
    kneeAngles: {
      left: leftKneeAngle,
      right: rightKneeAngle,
      average: averageFinite([leftKneeAngle, rightKneeAngle]),
    },
    hipAngles: {
      left: leftHipAngle,
      right: rightHipAngle,
      average: averageFinite([leftHipAngle, rightHipAngle]),
    },
    ankleAngles: {
      left: leftAnkleAngle,
      right: rightAnkleAngle,
      average: averageFinite([leftAnkleAngle, rightAnkleAngle]),
    },
    trunkLeanAngle,
    hipYAverage,
    kneeYAverage,
    hipKneeDepthDelta,
    frontalAlignment,
  }
}
