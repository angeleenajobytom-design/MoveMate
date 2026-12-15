import { DEFAULT_VISIBILITY_THRESHOLD, POSE_LANDMARK_INDEX } from '../constants/poseLandmarks.js'
import {
  ASSESSMENT_MODE,
  createEmptyAssessmentResult,
} from '../contracts/integrationContracts.js'
import {
  averageFinite,
  calculateJointAngle,
  calculateMidpoint,
  calculateVerticalTiltAngle,
  getVisibleLandmark,
  isValidLandmark,
} from './poseGeometry.js'

export const LUNGE_PHASES = Object.freeze({
  STANDING: 'standing',
  DESCENDING: 'descending',
  BOTTOM: 'bottom',
  ASCENDING: 'ascending',
  RETURN_TO_STANDING: 'return_to_standing',
})

export const LUNGE_PHASE_LABELS = Object.freeze({
  [LUNGE_PHASES.STANDING]: 'Standing Position',
  [LUNGE_PHASES.DESCENDING]: 'Lowering Phase',
  [LUNGE_PHASES.BOTTOM]: 'Bottom Lunge Position',
  [LUNGE_PHASES.ASCENDING]: 'Rising Phase',
  [LUNGE_PHASES.RETURN_TO_STANDING]: 'Return to Standing',
})

export const LUNGE_DISCLAIMER =
  'This movement screen highlights form patterns for educational exercise feedback and does not diagnose conditions or predict injuries.'

export const DEFAULT_LUNGE_OPTIONS = Object.freeze({
  exerciseId: 'lunge',
  exerciseName: 'Lunge Assessment',
  minVisibility: DEFAULT_VISIBILITY_THRESHOLD,
  requireInFrame: true,
  use3D: false,
  aspectRatio: 1,
  smoothingAlpha: 0.45,
  standingKneeAngle: 155,
  descentStartKneeAngle: 148,
  bottomKneeThreshold: 118,
  validRepPeakKneeAngle: 135,
  sufficientDepthKneeAngle: 108,
  reversalDeltaDeg: 5,
  ascentStartDeltaDeg: 6,
  minTransitionFrames: 2,
  minStandingExitFrames: 3,
  recoveryStableFrames: 3,
  minReliableBottomFramesForDepth: 2,
  maxNonLeadKneeForValidLunge: 152,
  minRepDurationMs: 400,
  minRepFrames: 4,
  minFrontalHipWidth: 0.055,
  minFrontalShoulderWidth: 0.07,
  valgusMedialOffsetThreshold: 0.22,
  valgusHipOffsetThreshold: 0.14,
  valgusMaxFrontKneeAngle: 135,
  maxTrunkLeanAngle: 30,
  maxTrunkSwayDelta: 16,
  maxDescentSpeedDegPerSec: 250,
  minControlledDescentMs: 420,
  minRapidDescentMeanSpeedDegPerSec: 210,
  descentPauseDiscontinuityDeg: 8.0,
  minPatternFrames: 2,
  maxPlausibleKneeJumpDeg: 45,
  maxPlausibleKneeSpeedDegPerSec: 1200,
  maxPlausibleKneeSingleStepDeg: 85,
})

const CORE_LUNGE_INDICES = Object.freeze([
  POSE_LANDMARK_INDEX.LEFT_SHOULDER,
  POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
  POSE_LANDMARK_INDEX.LEFT_HIP,
  POSE_LANDMARK_INDEX.RIGHT_HIP,
  POSE_LANDMARK_INDEX.LEFT_KNEE,
  POSE_LANDMARK_INDEX.RIGHT_KNEE,
  POSE_LANDMARK_INDEX.LEFT_ANKLE,
  POSE_LANDMARK_INDEX.RIGHT_ANKLE,
])

function roundTo(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function isInFrame(landmark) {
  if (!landmark) return false
  return landmark.x >= 0 && landmark.x <= 1 && landmark.y >= 0 && landmark.y <= 1
}

function areLandmarksVisible(landmarks, indices, minVisibility, requireInFrame) {
  return indices.every((index) => {
    const point = getVisibleLandmark(landmarks, index, minVisibility)
    if (!point) return false
    return requireInFrame ? isInFrame(point) : true
  })
}

function isImplausibleAngleJump(deltaDeg, dtSec, options) {
  const absDelta = Math.abs(deltaDeg)
  if (absDelta >= options.maxPlausibleKneeSingleStepDeg) {
    return true
  }
  return (
    dtSec > 0 &&
    absDelta >= options.maxPlausibleKneeJumpDeg &&
    absDelta / dtSec >= options.maxPlausibleKneeSpeedDegPerSec
  )
}

/**
 * Evaluates landmark availability for Lunges so missing, occluded, or
 * out-of-frame landmarks never produce misleading rep counts or risk flags.
 */
export function evaluateLungeVisibility(
  landmarks,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
  { requireInFrame = true } = {},
) {
  const requiredJoints = CORE_LUNGE_INDICES.length

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      status: 'no_person',
      score: 0,
      visibleJoints: 0,
      requiredJoints,
      leftLegVisible: false,
      rightLegVisible: false,
      torsoVisible: false,
      bilateralVisible: false,
      isReliable: false,
      message: 'Move into the camera view so your full body is visible.',
    }
  }

  let visibleJoints = 0
  let visibilitySum = 0

  for (const index of CORE_LUNGE_INDICES) {
    const point = landmarks[index]
    const vis = point && typeof point.visibility === 'number' ? point.visibility : 0
    visibilitySum += Math.min(Math.max(vis, 0), 1)
    if (isValidLandmark(point, minVisibility) && (!requireInFrame || isInFrame(point))) {
      visibleJoints += 1
    }
  }

  const leftLegVisible = areLandmarksVisible(
    landmarks,
    [
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.LEFT_KNEE,
      POSE_LANDMARK_INDEX.LEFT_ANKLE,
    ],
    minVisibility,
    requireInFrame,
  )

  const rightLegVisible = areLandmarksVisible(
    landmarks,
    [
      POSE_LANDMARK_INDEX.RIGHT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_KNEE,
      POSE_LANDMARK_INDEX.RIGHT_ANKLE,
    ],
    minVisibility,
    requireInFrame,
  )

  const leftTorsoVisible = areLandmarksVisible(
    landmarks,
    [POSE_LANDMARK_INDEX.LEFT_SHOULDER, POSE_LANDMARK_INDEX.LEFT_HIP],
    minVisibility,
    requireInFrame,
  )
  const rightTorsoVisible = areLandmarksVisible(
    landmarks,
    [POSE_LANDMARK_INDEX.RIGHT_SHOULDER, POSE_LANDMARK_INDEX.RIGHT_HIP],
    minVisibility,
    requireInFrame,
  )
  const torsoVisible = leftTorsoVisible || rightTorsoVisible
  const bilateralVisible = leftLegVisible && rightLegVisible
  const isReliable = bilateralVisible && torsoVisible
  const score = roundTo(visibilitySum / requiredJoints, 2) ?? 0

  let status = 'visible'
  let message = 'Full body and lower-limb landmarks are clearly visible.'

  if (!leftLegVisible && !rightLegVisible) {
    status = 'low_visibility'
    message = 'Move into the camera view so your full body is visible.'
  } else if (!isReliable) {
    status = 'partial_visibility'
    message = 'Keep both legs and your torso inside the camera frame.'
  }

  return {
    status,
    score,
    visibleJoints,
    requiredJoints,
    leftLegVisible,
    rightLegVisible,
    torsoVisible,
    bilateralVisible,
    isReliable,
    message,
  }
}

function detectFrontLeg({
  lKnee,
  rKnee,
  lAnkle,
  rAnkle,
  lFoot,
  rFoot,
  lHeel,
  rHeel,
  nose,
  midHip,
  leftKneeAngle,
  rightKneeAngle,
}) {
  if (!lKnee || !rKnee || !lAnkle || !rAnkle) return null

  const hasLungePosture =
    Math.min(leftKneeAngle ?? 180, rightKneeAngle ?? 180) < 152 ||
    Math.abs(lKnee.y - rKnee.y) >= 0.022 ||
    Math.abs(lAnkle.x - rAnkle.x) >= 0.07 ||
    Math.abs(lAnkle.y - rAnkle.y) >= 0.03

  if (!hasLungePosture) return null

  // 1. Rear knee drops closer to the ground (larger y) than front knee in front, 45°, and side views.
  const kneeYDiff = rKnee.y - lKnee.y
  if (Math.abs(kneeYDiff) >= 0.022) {
    return kneeYDiff > 0 ? 'left' : 'right'
  }

  // 2. Side-view horizontal ankle split combined with facing direction.
  const ankleXDiff = lAnkle.x - rAnkle.x
  if (Math.abs(ankleXDiff) >= 0.07) {
    let facingSign = 0
    if (lFoot && lHeel && Math.abs(lFoot.x - lHeel.x) >= 0.02) {
      facingSign = Math.sign(lFoot.x - lHeel.x)
    } else if (rFoot && rHeel && Math.abs(rFoot.x - rHeel.x) >= 0.02) {
      facingSign = Math.sign(rFoot.x - rHeel.x)
    } else if (nose && midHip && Math.abs(nose.x - midHip.x) >= 0.03) {
      facingSign = Math.sign(nose.x - midHip.x)
    }

    if (facingSign !== 0) {
      return ankleXDiff * facingSign > 0 ? 'left' : 'right'
    }
  }

  // 3. Depth (z) or perspective vertical ankle position in frontal view.
  if (
    Number.isFinite(lAnkle.z) &&
    Number.isFinite(rAnkle.z) &&
    Math.abs(lAnkle.z - rAnkle.z) >= 0.06
  ) {
    return lAnkle.z < rAnkle.z ? 'left' : 'right'
  }

  if (Math.abs(lAnkle.y - rAnkle.y) >= 0.03) {
    return lAnkle.y > rAnkle.y ? 'left' : 'right'
  }

  if (
    typeof leftKneeAngle === 'number' &&
    typeof rightKneeAngle === 'number' &&
    Math.abs(leftKneeAngle - rightKneeAngle) >= 6
  ) {
    return leftKneeAngle < rightKneeAngle ? 'left' : 'right'
  }

  return null
}

/**
 * Extracts Lunge joint angles, front-leg identification, torso lean, and
 * orientation-gated front-knee frontal alignment from 33 MediaPipe landmarks.
 */
export function extractLungeKinematics(
  landmarks,
  {
    minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
    requireInFrame = true,
    use3D = false,
    aspectRatio = 1,
    minFrontalHipWidth = DEFAULT_LUNGE_OPTIONS.minFrontalHipWidth,
    minFrontalShoulderWidth = DEFAULT_LUNGE_OPTIONS.minFrontalShoulderWidth,
  } = {},
) {
  const visibility = evaluateLungeVisibility(landmarks, minVisibility, {
    requireInFrame,
  })

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      visibility,
      frontLeg: null,
      kneeAngles: { left: null, right: null, front: null, back: null, min: null },
      hipAngles: { left: null, right: null, average: null },
      trunkLeanAngle: null,
      frontalAlignment: {
        isObservable: false,
        hipWidth: null,
        shoulderWidth: null,
        frontKneeMedialOffset: null,
        frontKneeHipOffset: null,
      },
    }
  }

  const angleOpts = { minVisibility, use3D, aspectRatio }

  const nose = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.NOSE, minVisibility)
  const lShoulder = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_SHOULDER, minVisibility)
  const rShoulder = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_SHOULDER, minVisibility)
  const lHip = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP, minVisibility)
  const rHip = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP, minVisibility)
  const lKnee = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_KNEE, minVisibility)
  const rKnee = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE, minVisibility)
  const lAnkle = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE, minVisibility)
  const rAnkle = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, minVisibility)
  const lHeel = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HEEL, minVisibility)
  const rHeel = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HEEL, minVisibility)
  const lFoot = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX, minVisibility)
  const rFoot = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX, minVisibility)

  const leftKneeAngle = calculateJointAngle(lHip, lKnee, lAnkle, angleOpts)
  const rightKneeAngle = calculateJointAngle(rHip, rKnee, rAnkle, angleOpts)

  const leftHipAngle = calculateJointAngle(lShoulder, lHip, lKnee, angleOpts)
  const rightHipAngle = calculateJointAngle(rShoulder, rHip, rKnee, angleOpts)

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

  const frontLeg = detectFrontLeg({
    lKnee,
    rKnee,
    lAnkle,
    rAnkle,
    lFoot,
    rFoot,
    lHeel,
    rHeel,
    nose,
    midHip,
    leftKneeAngle,
    rightKneeAngle,
  })

  const frontKneeAngle =
    frontLeg === 'left'
      ? leftKneeAngle
      : frontLeg === 'right'
        ? rightKneeAngle
        : null
  const backKneeAngle =
    frontLeg === 'left'
      ? rightKneeAngle
      : frontLeg === 'right'
        ? leftKneeAngle
        : null

  const finiteKnees = [leftKneeAngle, rightKneeAngle].filter(
    (v) => typeof v === 'number' && Number.isFinite(v),
  )
  const minKneeAngle = finiteKnees.length > 0 ? Math.min(...finiteKnees) : null

  let frontalAlignment = {
    isObservable: false,
    hipWidth: null,
    shoulderWidth: null,
    frontKneeMedialOffset: null,
    frontKneeHipOffset: null,
  }

  if (lHip && rHip && lShoulder && rShoulder) {
    const hipWidth = Math.abs(lHip.x - rHip.x)
    const shoulderWidth = Math.abs(lShoulder.x - rShoulder.x)
    const canObserveFrontal =
      hipWidth >= minFrontalHipWidth && shoulderWidth >= minFrontalShoulderWidth

    if (canObserveFrontal && frontLeg) {
      const hipMidX = (lHip.x + rHip.x) / 2
      const frontHip = frontLeg === 'left' ? lHip : rHip
      const frontKnee = frontLeg === 'left' ? lKnee : rKnee
      const frontAnkle = frontLeg === 'left' ? lAnkle : rAnkle
      const outwardSign = Math.sign(frontHip.x - hipMidX)

      if (frontKnee && frontAnkle && outwardSign !== 0) {
        const frontKneeMedialOffset = roundTo(
          ((frontAnkle.x - frontKnee.x) * outwardSign) / hipWidth,
          3,
        )
        const frontKneeHipOffset = roundTo(
          ((frontHip.x - frontKnee.x) * outwardSign) / hipWidth,
          3,
        )
        frontalAlignment = {
          isObservable: true,
          hipWidth: roundTo(hipWidth, 4),
          shoulderWidth: roundTo(shoulderWidth, 4),
          frontKneeMedialOffset,
          frontKneeHipOffset,
        }
      }
    }
  }

  return {
    visibility,
    frontLeg,
    kneeAngles: {
      left: leftKneeAngle,
      right: rightKneeAngle,
      front: frontKneeAngle,
      back: backKneeAngle,
      min: minKneeAngle,
    },
    hipAngles: {
      left: leftHipAngle,
      right: rightHipAngle,
      average: averageFinite([leftHipAngle, rightHipAngle]),
    },
    trunkLeanAngle,
    frontalAlignment,
  }
}

function createEmptyRepAccumulator(startTimestamp, startFrameIndex, baselineTrunkLean) {
  return {
    startTimestamp,
    startFrameIndex,
    frames: 0,
    reliableBottomFrames: 0,
    dropoutFrames: 0,
    dropoutFramesInDescentOrBottom: 0,
    frontLegVotes: { left: 0, right: 0 },
    minDrivingKneeAngle: Infinity,
    minFrontKneeAngle: Infinity,
    minLeftKneeAngle: Infinity,
    minRightKneeAngle: Infinity,
    baselineTrunkLean,
    minTrunkLeanAngle: Infinity,
    maxTrunkLeanAngle: -Infinity,
    maxTrunkSwayDelta: 0,
    maxFrontKneeMedialOffset: -Infinity,
    valgusFrames: 0,
    valgusStreak: 0,
    torsoLeanFrames: 0,
    torsoLeanStreak: 0,
    descentSpeeds: [],
    maxDescentSpeedDegPerSec: 0,
    fastDescentFrames: 0,
    fastDescentStreak: 0,
    descentDiscontinuities: 0,
    ascentDiscontinuities: 0,
    descentDurationMs: null,
    lastActiveDescentTimestamp: null,
    bottomEnteredTimestamp: null,
  }
}

function resolveRepFrontLeg(rep) {
  if (rep.frontLegVotes.left === 0 && rep.frontLegVotes.right === 0) return null
  return rep.frontLegVotes.left >= rep.frontLegVotes.right ? 'left' : 'right'
}

function buildPatternDefinitions(stats, totalRepsCompleted, minPatternFrames) {
  const patterns = []
  const denom = Math.max(totalRepsCompleted, 1)

  if (
    (stats.inwardKnee.activeNow && stats.inwardKnee.currentStreak >= minPatternFrames) ||
    stats.inwardKnee.affectedReps > 0
  ) {
    const count = stats.inwardKnee.affectedReps
    const side = stats.inwardKnee.lastSide || 'Front Leg'
    const offset = stats.inwardKnee.maxMedialOffset
    patterns.push({
      id: 'inward_knee_movement',
      type: 'inward_knee_movement',
      title: 'Keep your front knee aligned over your toes.',
      description: `Front knee drifted inward toward the midline during lunge loading${
        offset !== null ? ` (medial drift ratio ${offset})` : ''
      }. Guiding the knee in line with your middle toes reduces inward knee stress.`,
      severity: offset !== null && offset >= 0.35 ? 'high' : 'moderate',
      bodyRegion: 'Front Knee',
      side,
      activeNow: stats.inwardKnee.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current lunge',
      metrics: {
        maxMedialOffset: offset,
      },
    })
  }

  if (
    (stats.torsoLean.activeNow && stats.torsoLean.currentStreak >= minPatternFrames) ||
    stats.torsoLean.affectedReps > 0
  ) {
    const count = stats.torsoLean.affectedReps
    const maxLean = stats.torsoLean.maxTrunkLean
    const maxSway = stats.torsoLean.maxTrunkSwayDelta
    patterns.push({
      id: 'forward_torso_lean',
      type: 'forward_torso_lean',
      title: 'Keep your torso upright and steady.',
      description: `Upper body leaned forward or swayed during the lunge${
        maxLean !== null ? ` (up to ${maxLean}° trunk lean` : ''
      }${maxSway !== null && maxLean !== null ? `, ${maxSway}° sway)` : maxLean !== null ? ')' : ''}. Brace your core and lower your hips straight down.`,
      severity:
        (maxLean !== null && maxLean >= 38) || (maxSway !== null && maxSway >= 22)
          ? 'high'
          : 'moderate',
      bodyRegion: 'Trunk & Core',
      side: 'Midline',
      activeNow: stats.torsoLean.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current lunge',
      metrics: {
        maxTrunkLean: maxLean,
        maxTrunkSwayDelta: maxSway,
      },
    })
  }

  if (stats.insufficientDepth.activeNow || stats.insufficientDepth.affectedReps > 0) {
    const count = stats.insufficientDepth.affectedReps
    const shallowest = stats.insufficientDepth.shallowestMinKneeAngle
    patterns.push({
      id: 'insufficient_depth',
      type: 'insufficient_depth',
      title: 'Lower a bit deeper into the lunge.',
      description: `Front knee flexion stopped short of target lunge depth${
        shallowest !== null
          ? ` (minimum front knee angle ${shallowest}° vs target ≤ ${stats.insufficientDepth.targetKneeAngle}°)`
          : ''
      }. Lower smoothly within a comfortable range.`,
      severity: shallowest !== null && shallowest > 122 ? 'high' : 'moderate',
      bodyRegion: 'Hips & Knees',
      side: 'Front Leg',
      activeNow: stats.insufficientDepth.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current lunge',
      metrics: {
        shallowestMinKneeAngle: shallowest,
        targetKneeAngle: stats.insufficientDepth.targetKneeAngle,
      },
    })
  }

  if (
    (stats.uncontrolledMovement.activeNow &&
      stats.uncontrolledMovement.currentStreak >= minPatternFrames) ||
    stats.uncontrolledMovement.affectedReps > 0
  ) {
    const count = stats.uncontrolledMovement.affectedReps
    const maxSpeed = stats.uncontrolledMovement.maxDescentSpeedDegPerSec
    patterns.push({
      id: 'uncontrolled_movement',
      type: 'uncontrolled_movement',
      title: 'Lower and rise with steady control.',
      description: `Detected a rapid drop or jerky bounce during the lunge${
        maxSpeed !== null ? ` (peak lowering speed ${maxSpeed}°/s)` : ''
      }. Aim for a smooth, balanced 2-second descent.`,
      severity: maxSpeed !== null && maxSpeed >= 340 ? 'high' : 'moderate',
      bodyRegion: 'Lower Body & Balance',
      side: 'Bilateral',
      activeNow: stats.uncontrolledMovement.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current lunge',
      metrics: {
        maxDescentSpeedDegPerSec: maxSpeed,
      },
    })
  }

  return patterns
}

/**
 * Creates a stateful Lunge movement analyzer compatible with `{ timestamp, landmarks }`
 * payloads from both `PoseCamera` and `PoseVideo`.
 */
export function createLungeAnalyzer(userOptions = {}) {
  const options = { ...DEFAULT_LUNGE_OPTIONS, ...userOptions }

  let frameIndex = 0
  let currentPhase = LUNGE_PHASES.STANDING
  let repCount = 0
  let correctRepCount = 0

  let baselineTrunkLean = null
  let lastValidTimestamp = null
  let lastRepCompletedTimestamp = -Infinity
  let consecutiveReliableFrames = 0
  let hasSeenReliableFrame = false
  let hadDropout = false

  let rawLeftKnee = null
  let rawRightKnee = null
  let smoothedLeftKnee = null
  let smoothedRightKnee = null
  let previousDrivingKnee = null
  let smoothedDrivingKnee = null
  let pendingGlitchLeft = null
  let pendingGlitchRight = null
  let pendingGlitchTs = null

  let descentConditionStreak = 0
  let pendingDescentStartTimestamp = null
  let pendingDescentSpeeds = []
  let bottomConditionStreak = 0
  let ascentConditionStreak = 0
  let standingConditionStreak = 0

  let activeRep = null
  let lastCompletedRep = null
  const repHistory = []

  let overallMinFrontKneeAngle = null
  let latestKinematics = extractLungeKinematics([], options)

  const patternStats = {
    inwardKnee: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxMedialOffset: null,
      lastSide: null,
    },
    torsoLean: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxTrunkLean: null,
      maxTrunkSwayDelta: null,
    },
    insufficientDepth: {
      activeNow: false,
      affectedReps: 0,
      shallowestMinKneeAngle: null,
      targetKneeAngle: options.sufficientDepthKneeAngle,
    },
    uncontrolledMovement: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxDescentSpeedDegPerSec: null,
    },
  }

  function resetActiveRepAccumulators() {
    activeRep = null
    descentConditionStreak = 0
    pendingDescentStartTimestamp = null
    pendingDescentSpeeds = []
    bottomConditionStreak = 0
    ascentConditionStreak = 0
    standingConditionStreak = 0

    patternStats.inwardKnee.activeNow = false
    patternStats.inwardKnee.currentStreak = 0
    patternStats.torsoLean.activeNow = false
    patternStats.torsoLean.currentStreak = 0
    patternStats.insufficientDepth.activeNow = false
    patternStats.uncontrolledMovement.activeNow = false
    patternStats.uncontrolledMovement.currentStreak = 0
  }

  function reset() {
    frameIndex = 0
    currentPhase = LUNGE_PHASES.STANDING
    repCount = 0
    correctRepCount = 0
    baselineTrunkLean = null
    lastValidTimestamp = null
    lastRepCompletedTimestamp = -Infinity
    consecutiveReliableFrames = 0
    hasSeenReliableFrame = false
    hadDropout = false

    rawLeftKnee = null
    rawRightKnee = null
    smoothedLeftKnee = null
    smoothedRightKnee = null
    previousDrivingKnee = null
    smoothedDrivingKnee = null
    pendingGlitchLeft = null
    pendingGlitchRight = null
    pendingGlitchTs = null

    lastCompletedRep = null
    repHistory.length = 0
    overallMinFrontKneeAngle = null
    latestKinematics = extractLungeKinematics([], options)

    patternStats.inwardKnee.affectedReps = 0
    patternStats.inwardKnee.maxMedialOffset = null
    patternStats.inwardKnee.lastSide = null

    patternStats.torsoLean.affectedReps = 0
    patternStats.torsoLean.maxTrunkLean = null
    patternStats.torsoLean.maxTrunkSwayDelta = null

    patternStats.insufficientDepth.affectedReps = 0
    patternStats.insufficientDepth.shallowestMinKneeAngle = null

    patternStats.uncontrolledMovement.affectedReps = 0
    patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec = null

    resetActiveRepAccumulators()
  }

  function evaluateActiveFramePatterns(
    kinematics,
    kneeDelta,
    dtSec,
    skipVelocity,
    isTrackingStable,
    timestamp,
  ) {
    if (!activeRep) return

    const drivingKnee = smoothedDrivingKnee
    const isUnderLoad = drivingKnee !== null && drivingKnee < 146

    if (!isUnderLoad) {
      patternStats.inwardKnee.activeNow = false
      patternStats.inwardKnee.currentStreak = 0
      patternStats.torsoLean.activeNow = false
      patternStats.torsoLean.currentStreak = 0
      patternStats.uncontrolledMovement.activeNow = false
      patternStats.uncontrolledMovement.currentStreak = 0
      return
    }

    // 1. Front-leg inward knee alignment (only when frontal orientation, front-leg loading, and tracking are reliable)
    const frontKneeVal = kinematics.kneeAngles.front
    if (
      isTrackingStable &&
      kinematics.frontalAlignment.isObservable &&
      kinematics.frontLeg &&
      frontKneeVal !== null &&
      frontKneeVal < options.valgusMaxFrontKneeAngle
    ) {
      const { frontKneeMedialOffset, frontKneeHipOffset } = kinematics.frontalAlignment
      if (frontKneeMedialOffset !== null) {
        activeRep.maxFrontKneeMedialOffset = Math.max(
          activeRep.maxFrontKneeMedialOffset,
          frontKneeMedialOffset,
        )
      }

      const valgusTriggered =
        frontKneeMedialOffset !== null &&
        frontKneeHipOffset !== null &&
        frontKneeMedialOffset > options.valgusMedialOffsetThreshold &&
        frontKneeHipOffset > options.valgusHipOffsetThreshold

      if (valgusTriggered) {
        activeRep.valgusStreak += 1
        patternStats.inwardKnee.currentStreak = activeRep.valgusStreak
        if (activeRep.valgusStreak >= options.minPatternFrames) {
          activeRep.valgusFrames += 1
          patternStats.inwardKnee.activeNow = true
          const sideLabel =
            kinematics.frontLeg === 'left' ? 'Left Front Leg' : 'Right Front Leg'
          patternStats.inwardKnee.lastSide = sideLabel
          patternStats.inwardKnee.maxMedialOffset =
            patternStats.inwardKnee.maxMedialOffset === null
              ? frontKneeMedialOffset
              : Math.max(patternStats.inwardKnee.maxMedialOffset, frontKneeMedialOffset)
        }
      } else {
        activeRep.valgusStreak = 0
        patternStats.inwardKnee.currentStreak = 0
        patternStats.inwardKnee.activeNow = false
      }
    } else {
      activeRep.valgusStreak = 0
      patternStats.inwardKnee.currentStreak = 0
      patternStats.inwardKnee.activeNow = false
    }

    // 2. Torso stability and forward lean
    if (isTrackingStable && kinematics.trunkLeanAngle !== null) {
      activeRep.minTrunkLeanAngle = Math.min(
        activeRep.minTrunkLeanAngle,
        kinematics.trunkLeanAngle,
      )
      activeRep.maxTrunkLeanAngle = Math.max(
        activeRep.maxTrunkLeanAngle,
        kinematics.trunkLeanAngle,
      )

      const baselineDiff =
        activeRep.baselineTrunkLean !== null
          ? Math.abs(kinematics.trunkLeanAngle - activeRep.baselineTrunkLean)
          : 0
      const repRange =
        Number.isFinite(activeRep.maxTrunkLeanAngle) &&
        Number.isFinite(activeRep.minTrunkLeanAngle)
          ? activeRep.maxTrunkLeanAngle - activeRep.minTrunkLeanAngle
          : 0
      const swayDelta = roundTo(Math.max(baselineDiff, repRange), 1) ?? 0
      activeRep.maxTrunkSwayDelta = Math.max(activeRep.maxTrunkSwayDelta, swayDelta)

      const torsoTriggered =
        kinematics.trunkLeanAngle > options.maxTrunkLeanAngle ||
        swayDelta >= options.maxTrunkSwayDelta

      if (torsoTriggered) {
        activeRep.torsoLeanStreak += 1
        patternStats.torsoLean.currentStreak = activeRep.torsoLeanStreak
        if (activeRep.torsoLeanStreak >= options.minPatternFrames) {
          activeRep.torsoLeanFrames += 1
          patternStats.torsoLean.activeNow = true
          patternStats.torsoLean.maxTrunkLean =
            patternStats.torsoLean.maxTrunkLean === null
              ? kinematics.trunkLeanAngle
              : Math.max(patternStats.torsoLean.maxTrunkLean, kinematics.trunkLeanAngle)
          patternStats.torsoLean.maxTrunkSwayDelta =
            patternStats.torsoLean.maxTrunkSwayDelta === null
              ? swayDelta
              : Math.max(patternStats.torsoLean.maxTrunkSwayDelta, swayDelta)
        }
      } else {
        activeRep.torsoLeanStreak = 0
        patternStats.torsoLean.currentStreak = 0
        patternStats.torsoLean.activeNow = false
      }
    }

    // 3. Movement control (evaluated only across continuous stable frames)
    if (!isTrackingStable || skipVelocity) {
      activeRep.fastDescentStreak = 0
      patternStats.uncontrolledMovement.currentStreak = 0
      patternStats.uncontrolledMovement.activeNow = false
    } else if (currentPhase === LUNGE_PHASES.DESCENDING && dtSec > 0) {
      if (kneeDelta < 0) {
        const descentSpeed = -kneeDelta / dtSec
        if (descentSpeed >= 40) {
          activeRep.descentSpeeds.push(descentSpeed)
          activeRep.lastActiveDescentTimestamp = timestamp
          activeRep.maxDescentSpeedDegPerSec = Math.max(
            activeRep.maxDescentSpeedDegPerSec,
            descentSpeed,
          )
        }
        if (descentSpeed > options.maxDescentSpeedDegPerSec) {
          activeRep.fastDescentStreak += 1
          patternStats.uncontrolledMovement.currentStreak = activeRep.fastDescentStreak
          if (activeRep.fastDescentStreak >= options.minPatternFrames) {
            activeRep.fastDescentFrames += 1
            patternStats.uncontrolledMovement.activeNow = true
            const roundedSpeed = roundTo(descentSpeed, 1)
            patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec =
              patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec === null
                ? roundedSpeed
                : Math.max(
                    patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec,
                    roundedSpeed,
                  )
          }
        } else {
          activeRep.fastDescentStreak = 0
          patternStats.uncontrolledMovement.currentStreak = 0
          patternStats.uncontrolledMovement.activeNow = false
        }
      } else {
        activeRep.fastDescentStreak = 0
        if (kneeDelta >= options.descentPauseDiscontinuityDeg) {
          activeRep.descentDiscontinuities += 1
        }
      }
    } else if (currentPhase === LUNGE_PHASES.ASCENDING && dtSec > 0) {
      if (kneeDelta <= -options.descentPauseDiscontinuityDeg) {
        activeRep.ascentDiscontinuities += 1
      }
    }
  }

  function finalizeCompletedRep(timestamp) {
    if (!activeRep) return null

    const frontLeg = resolveRepFrontLeg(activeRep)
    const minFrontKnee =
      frontLeg === 'left' && Number.isFinite(activeRep.minLeftKneeAngle)
        ? roundTo(activeRep.minLeftKneeAngle, 1)
        : frontLeg === 'right' && Number.isFinite(activeRep.minRightKneeAngle)
          ? roundTo(activeRep.minRightKneeAngle, 1)
          : Number.isFinite(activeRep.minFrontKneeAngle)
            ? roundTo(activeRep.minFrontKneeAngle, 1)
            : Number.isFinite(activeRep.minDrivingKneeAngle)
              ? roundTo(activeRep.minDrivingKneeAngle, 1)
              : null

    if (minFrontKnee !== null) {
      overallMinFrontKneeAngle =
        overallMinFrontKneeAngle === null
          ? minFrontKnee
          : Math.min(overallMinFrontKneeAngle, minFrontKnee)
    }

    const hadInwardKnee = activeRep.valgusFrames >= options.minPatternFrames
    const hadTorsoLean = activeRep.torsoLeanFrames >= options.minPatternFrames
    const canAssessDepth =
      activeRep.dropoutFramesInDescentOrBottom === 0 &&
      activeRep.reliableBottomFrames >= options.minReliableBottomFramesForDepth
    const hasInsufficientDepth =
      canAssessDepth &&
      minFrontKnee !== null &&
      minFrontKnee > options.sufficientDepthKneeAngle

    const descentCount = activeRep.descentSpeeds.length
    const meanDescentSpeed =
      descentCount > 0
        ? activeRep.descentSpeeds.reduce((acc, v) => acc + v, 0) / descentCount
        : 0
    const descentDurationMs =
      activeRep.lastActiveDescentTimestamp !== null &&
      typeof activeRep.startTimestamp === 'number'
        ? Math.max(
            0,
            Math.round(activeRep.lastActiveDescentTimestamp - activeRep.startTimestamp),
          )
        : activeRep.bottomEnteredTimestamp !== null &&
            typeof activeRep.startTimestamp === 'number'
          ? Math.max(
              0,
              Math.round(activeRep.bottomEnteredTimestamp - activeRep.startTimestamp),
            )
          : activeRep.descentDurationMs

    const hasContinuousTracking = activeRep.dropoutFramesInDescentOrBottom === 0
    const hasSustainedRapidDrop =
      hasContinuousTracking &&
      activeRep.fastDescentFrames >= options.minPatternFrames &&
      ((descentDurationMs !== null && descentDurationMs < options.minControlledDescentMs) ||
        meanDescentSpeed >= options.minRapidDescentMeanSpeedDegPerSec)
    const hasAbruptShortDrop =
      hasContinuousTracking &&
      descentCount > 0 &&
      descentDurationMs !== null &&
      descentDurationMs < options.minControlledDescentMs &&
      activeRep.maxDescentSpeedDegPerSec >= options.maxDescentSpeedDegPerSec &&
      meanDescentSpeed >= options.minRapidDescentMeanSpeedDegPerSec
    const hasJerkyControl =
      activeRep.dropoutFrames === 0 &&
      activeRep.descentDiscontinuities + activeRep.ascentDiscontinuities >= 2
    const hadUncontrolledMovement =
      hasSustainedRapidDrop || hasAbruptShortDrop || hasJerkyControl

    if (hadUncontrolledMovement && activeRep.maxDescentSpeedDegPerSec > 0) {
      const roundedPeak = roundTo(activeRep.maxDescentSpeedDegPerSec, 1)
      patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec =
        patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec === null
          ? roundedPeak
          : Math.max(patternStats.uncontrolledMovement.maxDescentSpeedDegPerSec, roundedPeak)
    }

    if (hadInwardKnee) {
      patternStats.inwardKnee.affectedReps += 1
    }
    if (hadTorsoLean) {
      patternStats.torsoLean.affectedReps += 1
    }
    if (hasInsufficientDepth) {
      patternStats.insufficientDepth.affectedReps += 1
      patternStats.insufficientDepth.activeNow = true
      patternStats.insufficientDepth.shallowestMinKneeAngle =
        patternStats.insufficientDepth.shallowestMinKneeAngle === null
          ? minFrontKnee
          : Math.max(patternStats.insufficientDepth.shallowestMinKneeAngle, minFrontKnee)
    }
    if (hadUncontrolledMovement) {
      patternStats.uncontrolledMovement.affectedReps += 1
      patternStats.uncontrolledMovement.activeNow = true
    }

    const patterns = [
      ...(hadInwardKnee ? ['inward_knee_movement'] : []),
      ...(hadTorsoLean ? ['forward_torso_lean'] : []),
      ...(hasInsufficientDepth ? ['insufficient_depth'] : []),
      ...(hadUncontrolledMovement ? ['uncontrolled_movement'] : []),
    ]

    const isCorrect = patterns.length === 0
    if (isCorrect) {
      correctRepCount += 1
    }

    const repSummary = {
      repNumber: repCount,
      frontLeg: frontLeg || 'unknown',
      startTimestamp: activeRep.startTimestamp,
      endTimestamp: timestamp,
      durationMs:
        typeof timestamp === 'number' && typeof activeRep.startTimestamp === 'number'
          ? Math.max(0, Math.round(timestamp - activeRep.startTimestamp))
          : null,
      descentDurationMs,
      minFrontKneeAngle: minFrontKnee,
      minLeftKneeAngle: Number.isFinite(activeRep.minLeftKneeAngle)
        ? roundTo(activeRep.minLeftKneeAngle, 1)
        : null,
      minRightKneeAngle: Number.isFinite(activeRep.minRightKneeAngle)
        ? roundTo(activeRep.minRightKneeAngle, 1)
        : null,
      maxTrunkLeanAngle: Number.isFinite(activeRep.maxTrunkLeanAngle)
        ? roundTo(activeRep.maxTrunkLeanAngle, 1)
        : null,
      maxTrunkSwayDelta: roundTo(activeRep.maxTrunkSwayDelta, 1),
      maxFrontKneeMedialOffset: Number.isFinite(activeRep.maxFrontKneeMedialOffset)
        ? roundTo(activeRep.maxFrontKneeMedialOffset, 3)
        : null,
      patterns,
      isCorrect,
      depthAchieved: !hasInsufficientDepth,
    }

    repHistory.push(repSummary)
    lastCompletedRep = repSummary
    return repSummary
  }

  function buildOutput(timestamp, repCompletedThisFrame = false) {
    const detectedPatterns = buildPatternDefinitions(
      patternStats,
      repCount,
      options.minPatternFrames,
    )

    return {
      exerciseId: options.exerciseId,
      exerciseName: options.exerciseName,
      timestamp: typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : null,
      currentPhase,
      phaseLabel: LUNGE_PHASE_LABELS[currentPhase] || 'Unknown Phase',
      frontLeg: activeRep
        ? resolveRepFrontLeg(activeRep) || latestKinematics.frontLeg
        : latestKinematics.frontLeg || lastCompletedRep?.frontLeg || null,
      kneeAngles: {
        left: latestKinematics.kneeAngles.left,
        right: latestKinematics.kneeAngles.right,
        front: latestKinematics.kneeAngles.front,
        back: latestKinematics.kneeAngles.back,
        smoothed: smoothedDrivingKnee !== null ? roundTo(smoothedDrivingKnee, 1) : null,
        minThisRep:
          activeRep && Number.isFinite(activeRep.minFrontKneeAngle)
            ? roundTo(activeRep.minFrontKneeAngle, 1)
            : activeRep && Number.isFinite(activeRep.minDrivingKneeAngle)
              ? roundTo(activeRep.minDrivingKneeAngle, 1)
              : null,
        minOverall:
          overallMinFrontKneeAngle !== null ? roundTo(overallMinFrontKneeAngle, 1) : null,
        unit: '°',
      },
      hipAngles: latestKinematics.hipAngles,
      trunkLeanAngle: latestKinematics.trunkLeanAngle,
      frontalAlignment: latestKinematics.frontalAlignment,
      repCount,
      correctRepCount,
      repCompletedThisFrame,
      lastCompletedRep,
      repHistory: [...repHistory],
      detectedPatterns,
      confidence: latestKinematics.visibility,
      disclaimer: LUNGE_DISCLAIMER,
    }
  }

  function processFrame(payload) {
    const timestamp =
      payload && typeof payload.timestamp === 'number' && Number.isFinite(payload.timestamp)
        ? payload.timestamp
        : frameIndex * 33.33
    const landmarks = payload?.landmarks

    frameIndex += 1
    const kinematics = extractLungeKinematics(landmarks, {
      minVisibility: options.minVisibility,
      requireInFrame: options.requireInFrame,
      use3D: options.use3D,
      aspectRatio: options.aspectRatio,
      minFrontalHipWidth: options.minFrontalHipWidth,
      minFrontalShoulderWidth: options.minFrontalShoulderWidth,
    })

    const lKnee = kinematics.kneeAngles.left
    const rKnee = kinematics.kneeAngles.right

    // Pause phase progression cleanly when landmarks are missing or unreliable.
    if (!kinematics.visibility.isReliable || lKnee === null || rKnee === null) {
      latestKinematics = {
        ...latestKinematics,
        visibility: kinematics.visibility,
      }
      if (hasSeenReliableFrame) {
        hadDropout = true
      }
      consecutiveReliableFrames = 0
      pendingGlitchLeft = null
      pendingGlitchRight = null
      pendingGlitchTs = null
      descentConditionStreak = 0
      pendingDescentStartTimestamp = null
      pendingDescentSpeeds = []
      bottomConditionStreak = 0
      ascentConditionStreak = 0
      standingConditionStreak = 0
      if (activeRep) {
        activeRep.dropoutFrames += 1
        if (
          currentPhase === LUNGE_PHASES.DESCENDING ||
          currentPhase === LUNGE_PHASES.BOTTOM
        ) {
          activeRep.dropoutFramesInDescentOrBottom += 1
        }
        activeRep.valgusStreak = 0
        activeRep.torsoLeanStreak = 0
        activeRep.fastDescentStreak = 0
      }
      patternStats.inwardKnee.activeNow = false
      patternStats.inwardKnee.currentStreak = 0
      patternStats.torsoLean.activeNow = false
      patternStats.torsoLean.currentStreak = 0
      patternStats.uncontrolledMovement.activeNow = false
      patternStats.uncontrolledMovement.currentStreak = 0
      return buildOutput(timestamp, false)
    }

    const dtSec =
      lastValidTimestamp !== null && timestamp > lastValidTimestamp
        ? (timestamp - lastValidTimestamp) / 1000
        : 0

    hasSeenReliableFrame = true
    consecutiveReliableFrames += 1
    if (hadDropout && consecutiveReliableFrames > options.recoveryStableFrames) {
      hadDropout = false
    }
    const isTrackingStable = !hadDropout

    const isPostDropoutTransition =
      consecutiveReliableFrames === 1 && smoothedLeftKnee !== null && smoothedRightKnee !== null
    let reinitSmoothing =
      consecutiveReliableFrames === 1 || smoothedLeftKnee === null || smoothedRightKnee === null
    let skipVelocity = isPostDropoutTransition || !isTrackingStable

    if (consecutiveReliableFrames === 1) {
      pendingGlitchLeft = null
      pendingGlitchRight = null
      pendingGlitchTs = null
    } else if (rawLeftKnee !== null && rawRightKnee !== null) {
      if (pendingGlitchLeft !== null && pendingGlitchRight !== null) {
        const returnedNearStable =
          Math.abs(lKnee - rawLeftKnee) < options.maxPlausibleKneeJumpDeg &&
          Math.abs(rKnee - rawRightKnee) < options.maxPlausibleKneeJumpDeg
        if (returnedNearStable) {
          pendingGlitchLeft = null
          pendingGlitchRight = null
          pendingGlitchTs = null
          skipVelocity = true
        } else {
          const glitchDtSec =
            pendingGlitchTs !== null && timestamp > pendingGlitchTs
              ? (timestamp - pendingGlitchTs) / 1000
              : dtSec
          const consistentNewPose =
            !isImplausibleAngleJump(lKnee - pendingGlitchLeft, glitchDtSec, options) &&
            !isImplausibleAngleJump(rKnee - pendingGlitchRight, glitchDtSec, options)
          if (consistentNewPose) {
            pendingGlitchLeft = null
            pendingGlitchRight = null
            pendingGlitchTs = null
            reinitSmoothing = true
            skipVelocity = true
          } else {
            pendingGlitchLeft = lKnee
            pendingGlitchRight = rKnee
            pendingGlitchTs = timestamp
            lastValidTimestamp = timestamp
            return buildOutput(timestamp, false)
          }
        }
      } else if (
        isImplausibleAngleJump(lKnee - rawLeftKnee, dtSec, options) ||
        isImplausibleAngleJump(rKnee - rawRightKnee, dtSec, options)
      ) {
        pendingGlitchLeft = lKnee
        pendingGlitchRight = rKnee
        pendingGlitchTs = timestamp
        lastValidTimestamp = timestamp
        return buildOutput(timestamp, false)
      }
    }

    latestKinematics = kinematics
    lastValidTimestamp = timestamp
    rawLeftKnee = lKnee
    rawRightKnee = rKnee

    const alpha = reinitSmoothing ? 1 : options.smoothingAlpha
    smoothedLeftKnee =
      smoothedLeftKnee === null ? lKnee : alpha * lKnee + (1 - alpha) * smoothedLeftKnee
    smoothedRightKnee =
      smoothedRightKnee === null ? rKnee : alpha * rKnee + (1 - alpha) * smoothedRightKnee

    previousDrivingKnee = smoothedDrivingKnee
    smoothedDrivingKnee = Math.min(smoothedLeftKnee, smoothedRightKnee)

    const kneeDelta =
      previousDrivingKnee !== null ? smoothedDrivingKnee - previousDrivingKnee : 0

    // Track standing torso lean baseline when comfortably upright.
    if (
      currentPhase === LUNGE_PHASES.STANDING &&
      descentConditionStreak === 0 &&
      smoothedDrivingKnee >= options.standingKneeAngle &&
      kinematics.trunkLeanAngle !== null &&
      kinematics.trunkLeanAngle <= options.maxTrunkLeanAngle
    ) {
      baselineTrunkLean =
        baselineTrunkLean === null
          ? kinematics.trunkLeanAngle
          : 0.2 * kinematics.trunkLeanAngle + 0.8 * baselineTrunkLean
    }

    let repCompletedThisFrame = false

    if (currentPhase === LUNGE_PHASES.RETURN_TO_STANDING) {
      if (smoothedDrivingKnee <= options.descentStartKneeAngle && kneeDelta <= -0.5) {
        currentPhase = LUNGE_PHASES.DESCENDING
        activeRep = createEmptyRepAccumulator(timestamp, frameIndex, baselineTrunkLean)
        patternStats.insufficientDepth.activeNow = false
      } else {
        currentPhase = LUNGE_PHASES.STANDING
      }
    } else if (currentPhase === LUNGE_PHASES.STANDING) {
      if (smoothedDrivingKnee <= options.descentStartKneeAngle) {
        if (descentConditionStreak === 0) {
          pendingDescentStartTimestamp = timestamp
          pendingDescentSpeeds = []
        }
        descentConditionStreak += 1
        if (descentConditionStreak >= options.minTransitionFrames) {
          currentPhase = LUNGE_PHASES.DESCENDING
          activeRep = createEmptyRepAccumulator(
            pendingDescentStartTimestamp ?? timestamp,
            frameIndex,
            baselineTrunkLean,
          )
          for (const entry of pendingDescentSpeeds) {
            if (entry.speed >= 40) {
              activeRep.descentSpeeds.push(entry.speed)
              activeRep.lastActiveDescentTimestamp = entry.timestamp
              activeRep.maxDescentSpeedDegPerSec = Math.max(
                activeRep.maxDescentSpeedDegPerSec,
                entry.speed,
              )
            }
            if (entry.speed > options.maxDescentSpeedDegPerSec) {
              activeRep.fastDescentStreak += 1
              if (activeRep.fastDescentStreak >= options.minPatternFrames) {
                activeRep.fastDescentFrames += 1
              }
            }
          }
          patternStats.insufficientDepth.activeNow = false
          descentConditionStreak = 0
          pendingDescentStartTimestamp = null
          pendingDescentSpeeds = []
        } else if (dtSec > 0 && !skipVelocity && kneeDelta < 0) {
          pendingDescentSpeeds.push({ speed: -kneeDelta / dtSec, timestamp })
        }
      } else {
        descentConditionStreak = 0
        pendingDescentStartTimestamp = null
        pendingDescentSpeeds = []
      }
    }

    if (
      activeRep &&
      (currentPhase === LUNGE_PHASES.DESCENDING ||
        currentPhase === LUNGE_PHASES.BOTTOM ||
        currentPhase === LUNGE_PHASES.ASCENDING)
    ) {
      activeRep.frames += 1
      if (kinematics.frontLeg === 'left') {
        activeRep.frontLegVotes.left += 1
      } else if (kinematics.frontLeg === 'right') {
        activeRep.frontLegVotes.right += 1
      }

      activeRep.minDrivingKneeAngle = Math.min(
        activeRep.minDrivingKneeAngle,
        smoothedDrivingKnee,
      )
      if (kinematics.kneeAngles.front !== null) {
        activeRep.minFrontKneeAngle = Math.min(
          activeRep.minFrontKneeAngle,
          kinematics.kneeAngles.front,
        )
      }
      activeRep.minLeftKneeAngle = Math.min(activeRep.minLeftKneeAngle, smoothedLeftKnee)
      activeRep.minRightKneeAngle = Math.min(activeRep.minRightKneeAngle, smoothedRightKnee)

      evaluateActiveFramePatterns(
        kinematics,
        kneeDelta,
        dtSec,
        skipVelocity,
        isTrackingStable,
        timestamp,
      )

      if (currentPhase === LUNGE_PHASES.DESCENDING) {
        const isBottomPaused =
          smoothedDrivingKnee <= options.bottomKneeThreshold && kneeDelta >= -1.5
        const hasShallowReversal =
          activeRep.minDrivingKneeAngle <= options.validRepPeakKneeAngle &&
          smoothedDrivingKnee - activeRep.minDrivingKneeAngle >= options.reversalDeltaDeg

        // Aborted micro-bend: user stood back up without descending into a lunge.
        if (
          smoothedDrivingKnee >= options.standingKneeAngle &&
          activeRep.minDrivingKneeAngle > options.validRepPeakKneeAngle
        ) {
          currentPhase = LUNGE_PHASES.STANDING
          resetActiveRepAccumulators()
        } else if (isBottomPaused || hasShallowReversal) {
          bottomConditionStreak += 1
          if (bottomConditionStreak >= options.minTransitionFrames) {
            currentPhase = LUNGE_PHASES.BOTTOM
            activeRep.bottomEnteredTimestamp = timestamp
            if (typeof activeRep.startTimestamp === 'number') {
              activeRep.descentDurationMs = Math.max(
                0,
                Math.round(timestamp - activeRep.startTimestamp),
              )
            }
            bottomConditionStreak = 0
            const bestFront = Number.isFinite(activeRep.minFrontKneeAngle)
              ? activeRep.minFrontKneeAngle
              : activeRep.minDrivingKneeAngle
            if (
              activeRep.dropoutFramesInDescentOrBottom === 0 &&
              bestFront > options.sufficientDepthKneeAngle &&
              bestFront <= options.validRepPeakKneeAngle &&
              hasShallowReversal
            ) {
              patternStats.insufficientDepth.activeNow = true
            }
          }
        } else {
          bottomConditionStreak = 0
        }
      } else if (currentPhase === LUNGE_PHASES.BOTTOM) {
        if (isTrackingStable) {
          activeRep.reliableBottomFrames += 1
        }
        if (
          isTrackingStable &&
          smoothedDrivingKnee - activeRep.minDrivingKneeAngle >= options.ascentStartDeltaDeg &&
          kneeDelta > 0
        ) {
          ascentConditionStreak += 1
          if (ascentConditionStreak >= options.minTransitionFrames) {
            currentPhase = LUNGE_PHASES.ASCENDING
            ascentConditionStreak = 0
          }
        } else {
          ascentConditionStreak = 0
        }
      } else if (currentPhase === LUNGE_PHASES.ASCENDING) {
        if (isTrackingStable && smoothedDrivingKnee >= options.standingKneeAngle) {
          standingConditionStreak += 1
          if (standingConditionStreak >= options.minStandingExitFrames) {
            const repDuration =
              typeof activeRep.startTimestamp === 'number'
                ? timestamp - activeRep.startTimestamp
                : options.minRepDurationMs
            const cooldownElapsed =
              timestamp - lastRepCompletedTimestamp >= options.minRepDurationMs
            const repFrontLeg = resolveRepFrontLeg(activeRep)
            const repMinFrontKnee =
              repFrontLeg === 'left' && Number.isFinite(activeRep.minLeftKneeAngle)
                ? activeRep.minLeftKneeAngle
                : repFrontLeg === 'right' && Number.isFinite(activeRep.minRightKneeAngle)
                  ? activeRep.minRightKneeAngle
                  : Number.isFinite(activeRep.minFrontKneeAngle)
                    ? activeRep.minFrontKneeAngle
                    : activeRep.minDrivingKneeAngle
            const nonLeadKnee = Math.max(
              activeRep.minLeftKneeAngle,
              activeRep.minRightKneeAngle,
            )
            const reachedValidDepth =
              repMinFrontKnee <= options.validRepPeakKneeAngle &&
              nonLeadKnee <= options.maxNonLeadKneeForValidLunge

            if (
              reachedValidDepth &&
              repDuration >= options.minRepDurationMs &&
              activeRep.frames >= options.minRepFrames &&
              cooldownElapsed
            ) {
              repCount += 1
              lastRepCompletedTimestamp = timestamp
              finalizeCompletedRep(timestamp)
              repCompletedThisFrame = true
              currentPhase = LUNGE_PHASES.RETURN_TO_STANDING
            } else {
              currentPhase = LUNGE_PHASES.STANDING
            }

            resetActiveRepAccumulators()
          }
        } else {
          standingConditionStreak = 0
        }
      }
    }

    return buildOutput(timestamp, repCompletedThisFrame)
  }

  function getSummary() {
    return buildOutput(lastValidTimestamp, false)
  }

  return {
    processFrame,
    getSummary,
    reset,
  }
}

/**
 * Batch-analyzes a sequence of `{ timestamp, landmarks }` frames.
 */
export function analyzeLungeSequence(frames, options = {}) {
  const analyzer = createLungeAnalyzer(options)
  const frameResults = []

  if (Array.isArray(frames)) {
    for (const frame of frames) {
      frameResults.push(analyzer.processFrame(frame))
    }
  }

  return {
    summary: analyzer.getSummary(),
    frames: frameResults,
  }
}

/**
 * Maps Lunge analysis output into MoveMate's canonical `AssessmentResult`
 * contract (`integrationContracts.js`).
 */
export function buildLungeIntegrationResult(
  analysis,
  { mode = ASSESSMENT_MODE.LIVE_WEBCAM, id = null } = {},
) {
  const base = createEmptyAssessmentResult(
    analysis?.exerciseId || 'lunge',
    analysis?.exerciseName || 'Lunge Assessment',
    mode,
  )

  if (!analysis) {
    return { ...base, correctRepCount: 0 }
  }

  const minFrontKnee = Number.isFinite(analysis.kneeAngles?.minOverall)
    ? analysis.kneeAngles.minOverall
    : Number.isFinite(analysis.kneeAngles?.front)
      ? analysis.kneeAngles.front
      : null
  const leftKnee = analysis.kneeAngles?.left
  const rightKnee = analysis.kneeAngles?.right
  const trunkLean = analysis.trunkLeanAngle

  const jointAngles = [
    {
      id: 'left-knee-angle',
      label: 'Left Knee Angle',
      angle: leftKnee,
      unit: '°',
      targetRange: '≤ 108° when lead',
      status:
        leftKnee === null
          ? 'pending'
          : leftKnee <= 108
            ? 'optimal'
            : leftKnee <= 135
              ? 'caution'
              : 'pending',
      side: 'Left',
    },
    {
      id: 'right-knee-angle',
      label: 'Right Knee Angle',
      angle: rightKnee,
      unit: '°',
      targetRange: '≤ 108° when lead',
      status:
        rightKnee === null
          ? 'pending'
          : rightKnee <= 108
            ? 'optimal'
            : rightKnee <= 135
              ? 'caution'
              : 'pending',
      side: 'Right',
    },
    {
      id: 'min-front-knee-angle',
      label: 'Peak Front-Knee Depth',
      angle: minFrontKnee,
      unit: '°',
      targetRange: '≤ 108°',
      status:
        minFrontKnee === null
          ? 'pending'
          : minFrontKnee <= 108
            ? 'optimal'
            : minFrontKnee <= 122
              ? 'caution'
              : 'risk',
      side: 'Front Leg',
    },
    {
      id: 'trunk-lean-angle',
      label: 'Torso Forward Lean',
      angle: trunkLean,
      unit: '°',
      targetRange: '≤ 30°',
      status:
        trunkLean === null
          ? 'pending'
          : trunkLean <= 30
            ? 'optimal'
            : 'caution',
      side: 'Midline',
    },
  ]

  const patterns = Array.isArray(analysis.detectedPatterns)
    ? analysis.detectedPatterns
    : []

  const identifiedIssues = patterns.map((pattern) => ({
    id: pattern.id,
    title: pattern.title,
    description: pattern.description,
    severity: pattern.severity,
    bodyRegion: pattern.bodyRegion,
    frequency: pattern.frequency,
  }))

  const repTotal = analysis.repCount ?? 0
  const correctReps = analysis.correctRepCount ?? 0

  const observations = [
    {
      id: 'lunge-rep-summary',
      title: `${repTotal} Lunge Repetition${repTotal === 1 ? '' : 's'} Completed (${correctReps} Correct)`,
      description:
        minFrontKnee !== null
          ? `Peak recorded front-knee flexion reached ${minFrontKnee}° across ${repTotal} total rep(s) (${correctReps} clean rep(s)).`
          : 'Awaiting reliable lower-body landmark frames for full kinematic summary.',
      severity: repTotal > 0 && patterns.length === 0 ? 'optimal' : 'moderate',
      bodyRegion: 'Lower Body',
    },
    ...patterns.map((pattern) => ({
      id: `obs-${pattern.id}`,
      title: pattern.title,
      description: pattern.description,
      severity: pattern.severity === 'high' ? 'high' : 'moderate',
      bodyRegion: pattern.bodyRegion,
    })),
  ]

  const isIncomplete = !analysis.confidence?.isReliable && repTotal === 0

  return {
    ...base,
    id: id || `lunge-${Date.now()}`,
    completedAt: new Date().toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    repCount: repTotal,
    correctRepCount: correctReps,
    overallScore:
      repTotal > 0 ? Math.round((correctReps / repTotal) * 100) : null,
    summary:
      patterns.length > 0
        ? `Screened ${repTotal} lunge repetition(s) (${correctReps} with clean form) and flagged ${patterns.length} movement risk(s). ${LUNGE_DISCLAIMER}`
        : `Screened ${repTotal} lunge repetition(s) (${correctReps} with clean form) with solid knee alignment and torso control. ${LUNGE_DISCLAIMER}`,
    isIncomplete,
    incompleteReason: isIncomplete ? analysis.confidence?.message || '' : '',
    observations,
    jointAngles,
    identifiedIssues,
    recommendations: [],
  }
}

/**
 * Generates live UI feedback items for Lunges without emitting unreliable
 * cues when landmark visibility is insufficient.
 */
export function createLiveFeedbackFromLungeAnalysis(analysis) {
  if (!analysis) return []
  const items = []
  const timeLabel =
    typeof analysis.timestamp === 'number'
      ? `${(analysis.timestamp / 1000).toFixed(1)}s`
      : undefined

  if (!analysis.confidence?.isReliable) {
    items.push({
      id: `visibility-${Math.round(analysis.timestamp ?? Date.now())}`,
      severity: 'warning',
      metric: 'Visibility',
      message:
        analysis.confidence?.message ||
        'Move into the camera view so your full body is visible.',
      timestamp: timeLabel,
    })
    return items
  }

  for (const pattern of analysis.detectedPatterns || []) {
    if (pattern.activeNow) {
      items.push({
        id: `${pattern.id}-${Math.round(analysis.timestamp ?? Date.now())}`,
        severity: pattern.severity === 'high' ? 'risk' : 'warning',
        metric: pattern.bodyRegion,
        message: pattern.title,
        timestamp: timeLabel,
      })
    }
  }

  if (analysis.repCompletedThisFrame && analysis.lastCompletedRep) {
    const rep = analysis.lastCompletedRep
    const issueMessageMap = {
      inward_knee_movement: 'Keep your front knee aligned over your toes.',
      forward_torso_lean: 'Keep your torso upright and steady.',
      insufficient_depth: 'Lower a bit deeper into the lunge.',
      uncontrolled_movement: 'Lower and rise with steady control.',
    }
    const primaryIssue = rep.patterns[0]
    items.push({
      id: `lunge-rep-${rep.repNumber}`,
      severity: rep.isCorrect ? 'good' : 'warning',
      metric: `Rep ${rep.repNumber}`,
      message: rep.isCorrect
        ? `Good lunge! (Rep ${rep.repNumber}, front knee ${rep.minFrontKneeAngle}°)`
        : issueMessageMap[primaryIssue] ||
          `Rep ${rep.repNumber} completed with form adjustments needed.`,
      timestamp: timeLabel,
    })
  }

  return items
}
