import { DEFAULT_VISIBILITY_THRESHOLD, POSE_LANDMARK_INDEX } from '../constants/poseLandmarks.js'
import {
  ASSESSMENT_MODE,
  createEmptyAssessmentResult,
} from '../contracts/integrationContracts.js'
import {
  averageFinite,
  calculateJointAngle,
  calculateMidpoint,
  getVisibleLandmark,
  isValidLandmark,
} from './poseGeometry.js'

export const PUSH_UP_PHASES = Object.freeze({
  STARTING: 'starting',
  DESCENDING: 'descending',
  BOTTOM: 'bottom',
  ASCENDING: 'ascending',
  RETURN_TO_START: 'return_to_start',
})

export const PUSH_UP_PHASE_LABELS = Object.freeze({
  [PUSH_UP_PHASES.STARTING]: 'High-Plank Start',
  [PUSH_UP_PHASES.DESCENDING]: 'Lowering Phase',
  [PUSH_UP_PHASES.BOTTOM]: 'Bottom Position',
  [PUSH_UP_PHASES.ASCENDING]: 'Pressing Phase',
  [PUSH_UP_PHASES.RETURN_TO_START]: 'Return to Lockout',
})

export const PUSH_UP_DISCLAIMER =
  'This movement screen highlights form patterns for educational exercise feedback and does not diagnose conditions or predict injuries.'

export const DEFAULT_PUSH_UP_OPTIONS = Object.freeze({
  exerciseId: 'push_up',
  exerciseName: 'Push-Up Assessment',
  minVisibility: DEFAULT_VISIBILITY_THRESHOLD,
  requireInFrame: true,
  use3D: false,
  aspectRatio: 1,
  smoothingAlpha: 0.45,
  startingElbowAngle: 152,
  descentStartElbowAngle: 145,
  bottomElbowThreshold: 108,
  validRepPeakElbowAngle: 125,
  sufficientDepthElbowAngle: 98,
  reversalDeltaDeg: 6,
  ascentStartDeltaDeg: 6,
  minTransitionFrames: 2,
  minLockoutExitFrames: 3,
  recoveryStableFrames: 3,
  minReliableBottomFramesForDepth: 2,
  minRepDurationMs: 450,
  minRepFrames: 5,
  maxPlankAngleFromHorizontal: 65,
  minStandingVerticalSpan: 0.35,
  minPlankHorizontalSpan: 0.18,
  hipSagMinAngle: 160,
  hipSagMinDropRatio: 0.065,
  hipPikeMinAngle: 158,
  hipPikeMinLiftRatio: -0.075,
  minFlareShoulderWidth: 0.08,
  maxUpperArmFlareAngle: 68,
  maxDescentSpeedDegPerSec: 240,
  minControlledDescentMs: 420,
  minRapidDescentMeanSpeedDegPerSec: 200,
  descentPauseDiscontinuityDeg: 8.0,
  minPatternFrames: 2,
  maxPlausibleElbowJumpDeg: 45,
  maxPlausibleElbowSpeedDegPerSec: 1200,
  maxPlausibleElbowSingleStepDeg: 85,
})

const LEFT_PUSH_UP_INDICES = Object.freeze([
  POSE_LANDMARK_INDEX.LEFT_SHOULDER,
  POSE_LANDMARK_INDEX.LEFT_ELBOW,
  POSE_LANDMARK_INDEX.LEFT_WRIST,
  POSE_LANDMARK_INDEX.LEFT_HIP,
  POSE_LANDMARK_INDEX.LEFT_ANKLE,
])

const RIGHT_PUSH_UP_INDICES = Object.freeze([
  POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
  POSE_LANDMARK_INDEX.RIGHT_ELBOW,
  POSE_LANDMARK_INDEX.RIGHT_WRIST,
  POSE_LANDMARK_INDEX.RIGHT_HIP,
  POSE_LANDMARK_INDEX.RIGHT_ANKLE,
])

const CORE_PUSH_UP_INDICES = Object.freeze([
  ...LEFT_PUSH_UP_INDICES,
  ...RIGHT_PUSH_UP_INDICES,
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
  if (absDelta >= options.maxPlausibleElbowSingleStepDeg) {
    return true
  }
  return (
    dtSec > 0 &&
    absDelta >= options.maxPlausibleElbowJumpDeg &&
    absDelta / dtSec >= options.maxPlausibleElbowSpeedDegPerSec
  )
}

/**
 * Evaluates landmark availability for Push-Ups.
 * Side-aware: requires at least one complete side (shoulder, elbow, wrist, hip, ankle)
 * so both side-on and 45°/front floor views are supported safely.
 */
export function evaluatePushUpVisibility(
  landmarks,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
  { requireInFrame = true } = {},
) {
  const requiredJoints = CORE_PUSH_UP_INDICES.length

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      status: 'no_person',
      score: 0,
      visibleJoints: 0,
      requiredJoints,
      leftSideVisible: false,
      rightSideVisible: false,
      bilateralVisible: false,
      isReliable: false,
      message: 'Move into the camera view so your full body plank is visible.',
    }
  }

  let visibleJoints = 0
  let visibilitySum = 0

  for (const index of CORE_PUSH_UP_INDICES) {
    const point = landmarks[index]
    const vis = point && typeof point.visibility === 'number' ? point.visibility : 0
    visibilitySum += Math.min(Math.max(vis, 0), 1)
    if (isValidLandmark(point, minVisibility) && (!requireInFrame || isInFrame(point))) {
      visibleJoints += 1
    }
  }

  const leftSideVisible = areLandmarksVisible(
    landmarks,
    LEFT_PUSH_UP_INDICES,
    minVisibility,
    requireInFrame,
  )
  const rightSideVisible = areLandmarksVisible(
    landmarks,
    RIGHT_PUSH_UP_INDICES,
    minVisibility,
    requireInFrame,
  )

  const bilateralVisible = leftSideVisible && rightSideVisible
  const isReliable = leftSideVisible || rightSideVisible
  const score = roundTo(visibilitySum / requiredJoints, 2) ?? 0

  let status = 'visible'
  let message = 'Plank posture and arm landmarks are clearly visible.'

  if (!isReliable) {
    status = 'low_visibility'
    message = 'Keep your shoulder, elbow, wrist, hip, and ankle in camera view.'
  } else if (!bilateralVisible) {
    status = 'side_view'
    message = 'Side-view plank tracking active.'
  }

  return {
    status,
    score,
    visibleJoints,
    requiredJoints,
    leftSideVisible,
    rightSideVisible,
    bilateralVisible,
    isReliable,
    message,
  }
}

/**
 * Extracts Push-Up elbow angles, perspective-tolerant plank orientation,
 * body-line hip alignment (sag/pike), and orientation-gated elbow flare.
 */
export function extractPushUpKinematics(
  landmarks,
  {
    minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
    requireInFrame = true,
    use3D = false,
    aspectRatio = 1,
    maxPlankAngleFromHorizontal = DEFAULT_PUSH_UP_OPTIONS.maxPlankAngleFromHorizontal,
    minStandingVerticalSpan = DEFAULT_PUSH_UP_OPTIONS.minStandingVerticalSpan,
    minPlankHorizontalSpan = DEFAULT_PUSH_UP_OPTIONS.minPlankHorizontalSpan,
    minFlareShoulderWidth = DEFAULT_PUSH_UP_OPTIONS.minFlareShoulderWidth,
  } = {},
) {
  const visibility = evaluatePushUpVisibility(landmarks, minVisibility, {
    requireInFrame,
  })

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      visibility,
      elbowAngles: { left: null, right: null, active: null },
      upperArmAngles: { left: null, right: null, max: null },
      bodyLineAngle: null,
      signedHipDropRatio: null,
      bodyAngleFromHorizontal: null,
      isPlankPosture: false,
      bodyAlignmentObservable: false,
      flareObservable: false,
    }
  }

  const angleOpts = { minVisibility, use3D, aspectRatio }

  const lShoulder = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_SHOULDER, minVisibility)
  const rShoulder = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_SHOULDER, minVisibility)
  const lElbow = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ELBOW, minVisibility)
  const rElbow = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ELBOW, minVisibility)
  const lWrist = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_WRIST, minVisibility)
  const rWrist = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_WRIST, minVisibility)
  const lHip = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP, minVisibility)
  const rHip = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP, minVisibility)
  const lAnkle = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE, minVisibility)
  const rAnkle = getVisibleLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, minVisibility)

  const leftElbowAngle = visibility.leftSideVisible
    ? calculateJointAngle(lShoulder, lElbow, lWrist, angleOpts)
    : null
  const rightElbowAngle = visibility.rightSideVisible
    ? calculateJointAngle(rShoulder, rElbow, rWrist, angleOpts)
    : null
  const activeElbowAngle = averageFinite([leftElbowAngle, rightElbowAngle])

  const leftUpperArmAngle = visibility.leftSideVisible
    ? calculateJointAngle(lHip, lShoulder, lElbow, angleOpts)
    : null
  const rightUpperArmAngle = visibility.rightSideVisible
    ? calculateJointAngle(rHip, rShoulder, rElbow, angleOpts)
    : null
  const finiteUpperArm = [leftUpperArmAngle, rightUpperArmAngle].filter(
    (v) => typeof v === 'number' && Number.isFinite(v),
  )
  const maxUpperArmAngle =
    finiteUpperArm.length > 0 ? roundTo(Math.max(...finiteUpperArm), 1) : null

  const shoulderPoint =
    visibility.bilateralVisible
      ? calculateMidpoint(lShoulder, rShoulder, minVisibility)
      : visibility.leftSideVisible
        ? lShoulder
        : visibility.rightSideVisible
          ? rShoulder
          : null
  const hipPoint =
    visibility.bilateralVisible
      ? calculateMidpoint(lHip, rHip, minVisibility)
      : visibility.leftSideVisible
        ? lHip
        : visibility.rightSideVisible
          ? rHip
          : null
  const anklePoint =
    visibility.bilateralVisible
      ? calculateMidpoint(lAnkle, rAnkle, minVisibility)
      : visibility.leftSideVisible
        ? lAnkle
        : visibility.rightSideVisible
          ? rAnkle
          : null

  let bodyLineAngle = null
  let signedHipDropRatio = null
  let bodyAngleFromHorizontal = null
  let isPlankPosture = false
  let bodyAlignmentObservable = false

  if (shoulderPoint && hipPoint && anklePoint) {
    const dx = (anklePoint.x - shoulderPoint.x) * aspectRatio
    const dy = anklePoint.y - shoulderPoint.y
    const bodyLength = Math.hypot(dx, dy)

    if (bodyLength >= 0.08) {
      bodyAngleFromHorizontal = roundTo(
        (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI,
        1,
      )
      // Reject clearly upright standing postures while allowing side, 45°, incline, and front floor views.
      const isStandingUpright =
        bodyAngleFromHorizontal > maxPlankAngleFromHorizontal &&
        Math.abs(dy) >= minStandingVerticalSpan
      isPlankPosture = bodyLength >= 0.1 && !isStandingUpright

      const horizontalSpan = Math.abs(anklePoint.x - shoulderPoint.x)
      if (horizontalSpan >= minPlankHorizontalSpan && bodyLength >= 0.18) {
        bodyLineAngle = calculateJointAngle(shoulderPoint, hipPoint, anklePoint, angleOpts)
        const rawT =
          (hipPoint.x - shoulderPoint.x) / (anklePoint.x - shoulderPoint.x)
        const t = Math.min(Math.max(rawT, 0), 1)
        const lineY = shoulderPoint.y + t * (anklePoint.y - shoulderPoint.y)
        signedHipDropRatio = roundTo((hipPoint.y - lineY) / bodyLength, 3)
        bodyAlignmentObservable = bodyLineAngle !== null && signedHipDropRatio !== null
      }
    }
  }

  let flareObservable = false
  if (lShoulder && rShoulder && shoulderPoint && anklePoint) {
    const shoulderWidth = Math.abs(lShoulder.x - rShoulder.x)
    const bodyLength = Math.hypot(
      (anklePoint.x - shoulderPoint.x) * aspectRatio,
      anklePoint.y - shoulderPoint.y,
    )
    flareObservable =
      visibility.bilateralVisible &&
      shoulderWidth >= minFlareShoulderWidth &&
      bodyLength >= 0.1 &&
      shoulderWidth / bodyLength >= 0.16
  }

  return {
    visibility,
    elbowAngles: {
      left: leftElbowAngle,
      right: rightElbowAngle,
      active: activeElbowAngle,
    },
    upperArmAngles: {
      left: leftUpperArmAngle,
      right: rightUpperArmAngle,
      max: maxUpperArmAngle,
    },
    bodyLineAngle,
    signedHipDropRatio,
    bodyAngleFromHorizontal,
    isPlankPosture,
    bodyAlignmentObservable,
    flareObservable,
  }
}

function createEmptyRepAccumulator(startTimestamp, startFrameIndex) {
  return {
    startTimestamp,
    startFrameIndex,
    frames: 0,
    reliableBottomFrames: 0,
    dropoutFrames: 0,
    dropoutFramesInDescentOrBottom: 0,
    minElbowAngle: Infinity,
    minLeftElbowAngle: Infinity,
    minRightElbowAngle: Infinity,
    minBodyLineAngle: Infinity,
    maxHipDropRatio: -Infinity,
    minHipLiftRatio: Infinity,
    maxUpperArmAngle: -Infinity,
    hipSagFrames: 0,
    hipSagStreak: 0,
    hipPikeFrames: 0,
    hipPikeStreak: 0,
    flareFrames: 0,
    flareStreak: 0,
    descentSpeeds: [],
    maxDescentSpeedDegPerSec: 0,
    fastDescentFrames: 0,
    fastDescentStreak: 0,
    descentDiscontinuities: 0,
    ascentDiscontinuities: 0,
    lastActiveDescentTimestamp: null,
    bottomEnteredTimestamp: null,
    descentDurationMs: null,
  }
}

function buildPatternDefinitions(stats, totalRepsCompleted, minPatternFrames) {
  const patterns = []
  const denom = Math.max(totalRepsCompleted, 1)

  if (stats.insufficientDepth.activeNow || stats.insufficientDepth.affectedReps > 0) {
    const count = stats.insufficientDepth.affectedReps
    const shallowest = stats.insufficientDepth.shallowestMinElbowAngle
    patterns.push({
      id: 'insufficient_depth',
      type: 'insufficient_depth',
      title: 'Lower your chest closer to the floor.',
      description: `Elbow flexion stopped short of full push-up depth${
        shallowest !== null
          ? ` (minimum elbow angle ${shallowest}° vs target ≤ ${stats.insufficientDepth.targetElbowAngle}°)`
          : ''
      }. Lower until your upper arms reach roughly parallel with your torso.`,
      severity: shallowest !== null && shallowest > 114 ? 'high' : 'moderate',
      bodyRegion: 'Chest & Elbows',
      side: 'Bilateral',
      activeNow: stats.insufficientDepth.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current push-up',
      metrics: {
        shallowestMinElbowAngle: shallowest,
        targetElbowAngle: stats.insufficientDepth.targetElbowAngle,
      },
    })
  }

  if (
    (stats.hipSag.activeNow && stats.hipSag.currentStreak >= minPatternFrames) ||
    stats.hipSag.affectedReps > 0
  ) {
    const count = stats.hipSag.affectedReps
    const minLine = stats.hipSag.worstBodyLineAngle
    patterns.push({
      id: 'hip_sag',
      type: 'hip_sag',
      title: 'Brace your core to keep your hips from sagging.',
      description: `Hips dropped below the shoulder-to-ankle line during the push-up${
        minLine !== null ? ` (body-line angle ${minLine}°)` : ''
      }. Engage your abdominals and glutes to hold a rigid plank.`,
      severity: minLine !== null && minLine < 148 ? 'high' : 'moderate',
      bodyRegion: 'Core & Pelvis',
      side: 'Midline',
      activeNow: stats.hipSag.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current push-up',
      metrics: {
        worstBodyLineAngle: minLine,
        maxHipDropRatio: stats.hipSag.maxDropRatio,
      },
    })
  }

  if (
    (stats.hipPike.activeNow && stats.hipPike.currentStreak >= minPatternFrames) ||
    stats.hipPike.affectedReps > 0
  ) {
    const count = stats.hipPike.affectedReps
    const minLine = stats.hipPike.worstBodyLineAngle
    patterns.push({
      id: 'hip_pike',
      type: 'hip_pike',
      title: 'Lower your hips in line with your shoulders and ankles.',
      description: `Hips lifted upward above the plank line during the push-up${
        minLine !== null ? ` (body-line angle ${minLine}°)` : ''
      }. Keep a straight head-to-heel plank as you press.`,
      severity: minLine !== null && minLine < 145 ? 'high' : 'moderate',
      bodyRegion: 'Core & Shoulders',
      side: 'Midline',
      activeNow: stats.hipPike.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current push-up',
      metrics: {
        worstBodyLineAngle: minLine,
        maxHipLiftRatio: stats.hipPike.maxLiftRatio,
      },
    })
  }

  if (
    (stats.uncontrolledDescent.activeNow &&
      stats.uncontrolledDescent.currentStreak >= minPatternFrames) ||
    stats.uncontrolledDescent.affectedReps > 0
  ) {
    const count = stats.uncontrolledDescent.affectedReps
    const maxSpeed = stats.uncontrolledDescent.maxDescentSpeedDegPerSec
    patterns.push({
      id: 'uncontrolled_descent',
      type: 'uncontrolled_descent',
      title: 'Lower with steady control instead of dropping.',
      description: `Detected a rapid or jerky lowering phase during the push-up${
        maxSpeed !== null ? ` (peak lowering speed ${maxSpeed}°/s)` : ''
      }. Aim for a smooth 2-second lowering tempo.`,
      severity: maxSpeed !== null && maxSpeed >= 330 ? 'high' : 'moderate',
      bodyRegion: 'Upper Body & Core',
      side: 'Bilateral',
      activeNow: stats.uncontrolledDescent.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current push-up',
      metrics: {
        maxDescentSpeedDegPerSec: maxSpeed,
      },
    })
  }

  if (
    (stats.elbowFlare.activeNow && stats.elbowFlare.currentStreak >= minPatternFrames) ||
    stats.elbowFlare.affectedReps > 0
  ) {
    const count = stats.elbowFlare.affectedReps
    const maxArm = stats.elbowFlare.maxUpperArmAngle
    patterns.push({
      id: 'elbow_flare',
      type: 'elbow_flare',
      title: 'Angle your elbows slightly back (~45°) rather than flaring wide.',
      description: `Upper arms flared outward away from the torso${
        maxArm !== null ? ` (up to ${maxArm}°)` : ''
      }. Guiding elbows slightly back toward 45° protects the shoulders.`,
      severity: maxArm !== null && maxArm >= 78 ? 'high' : 'moderate',
      bodyRegion: 'Shoulders & Elbows',
      side: 'Bilateral',
      activeNow: stats.elbowFlare.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current push-up',
      metrics: {
        maxUpperArmAngle: maxArm,
      },
    })
  }

  return patterns
}

/**
 * Creates a stateful Push-Up movement analyzer compatible with `{ timestamp, landmarks }`
 * payloads from both `PoseCamera` and `PoseVideo`.
 */
export function createPushUpAnalyzer(userOptions = {}) {
  const options = { ...DEFAULT_PUSH_UP_OPTIONS, ...userOptions }

  let frameIndex = 0
  let currentPhase = PUSH_UP_PHASES.STARTING
  let repCount = 0
  let correctRepCount = 0

  let lastValidTimestamp = null
  let lastRepCompletedTimestamp = -Infinity
  let consecutiveReliableFrames = 0
  let hasSeenReliableFrame = false
  let hadDropout = false
  let nonPlankStreak = 0

  let rawElbowAngle = null
  let smoothedElbowAngle = null
  let previousSmoothedElbowAngle = null
  let pendingGlitchRawAngle = null
  let pendingGlitchTs = null

  let descentConditionStreak = 0
  let pendingDescentStartTimestamp = null
  let pendingDescentSpeeds = []
  let bottomConditionStreak = 0
  let ascentConditionStreak = 0
  let lockoutConditionStreak = 0

  let activeRep = null
  let lastCompletedRep = null
  const repHistory = []

  let overallMinElbowAngle = null
  let latestKinematics = extractPushUpKinematics([], options)

  const patternStats = {
    insufficientDepth: {
      activeNow: false,
      affectedReps: 0,
      shallowestMinElbowAngle: null,
      targetElbowAngle: options.sufficientDepthElbowAngle,
    },
    hipSag: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      worstBodyLineAngle: null,
      maxDropRatio: null,
    },
    hipPike: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      worstBodyLineAngle: null,
      maxLiftRatio: null,
    },
    uncontrolledDescent: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxDescentSpeedDegPerSec: null,
    },
    elbowFlare: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxUpperArmAngle: null,
    },
  }

  function resetActiveRepAccumulators() {
    activeRep = null
    descentConditionStreak = 0
    pendingDescentStartTimestamp = null
    pendingDescentSpeeds = []
    bottomConditionStreak = 0
    ascentConditionStreak = 0
    lockoutConditionStreak = 0

    patternStats.insufficientDepth.activeNow = false
    patternStats.hipSag.activeNow = false
    patternStats.hipSag.currentStreak = 0
    patternStats.hipPike.activeNow = false
    patternStats.hipPike.currentStreak = 0
    patternStats.uncontrolledDescent.activeNow = false
    patternStats.uncontrolledDescent.currentStreak = 0
    patternStats.elbowFlare.activeNow = false
    patternStats.elbowFlare.currentStreak = 0
  }

  function reset() {
    frameIndex = 0
    currentPhase = PUSH_UP_PHASES.STARTING
    repCount = 0
    correctRepCount = 0
    lastValidTimestamp = null
    lastRepCompletedTimestamp = -Infinity
    consecutiveReliableFrames = 0
    hasSeenReliableFrame = false
    hadDropout = false
    nonPlankStreak = 0

    rawElbowAngle = null
    smoothedElbowAngle = null
    previousSmoothedElbowAngle = null
    pendingGlitchRawAngle = null
    pendingGlitchTs = null

    lastCompletedRep = null
    repHistory.length = 0
    overallMinElbowAngle = null
    latestKinematics = extractPushUpKinematics([], options)

    patternStats.insufficientDepth.affectedReps = 0
    patternStats.insufficientDepth.shallowestMinElbowAngle = null

    patternStats.hipSag.affectedReps = 0
    patternStats.hipSag.worstBodyLineAngle = null
    patternStats.hipSag.maxDropRatio = null

    patternStats.hipPike.affectedReps = 0
    patternStats.hipPike.worstBodyLineAngle = null
    patternStats.hipPike.maxLiftRatio = null

    patternStats.uncontrolledDescent.affectedReps = 0
    patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec = null

    patternStats.elbowFlare.affectedReps = 0
    patternStats.elbowFlare.maxUpperArmAngle = null

    resetActiveRepAccumulators()
  }

  function evaluateActiveFramePatterns(
    kinematics,
    elbowDelta,
    dtSec,
    skipVelocity,
    isTrackingStable,
    timestamp,
  ) {
    if (!activeRep) return

    const isUnderLoad = smoothedElbowAngle !== null && smoothedElbowAngle < 142
    if (!isUnderLoad || !isTrackingStable) {
      patternStats.hipSag.activeNow = false
      patternStats.hipSag.currentStreak = 0
      patternStats.hipPike.activeNow = false
      patternStats.hipPike.currentStreak = 0
      patternStats.elbowFlare.activeNow = false
      patternStats.elbowFlare.currentStreak = 0
      if (!isTrackingStable) {
        activeRep.hipSagStreak = 0
        activeRep.hipPikeStreak = 0
        activeRep.flareStreak = 0
        activeRep.fastDescentStreak = 0
        patternStats.uncontrolledDescent.activeNow = false
        patternStats.uncontrolledDescent.currentStreak = 0
      }
      if (!isUnderLoad) {
        return
      }
    }

    // 1. Plank hip sag & pike (gated on observable horizontal/diagonal body span & stable tracking)
    if (isTrackingStable && kinematics.bodyAlignmentObservable) {
      const lineAngle = kinematics.bodyLineAngle
      const dropRatio = kinematics.signedHipDropRatio

      activeRep.minBodyLineAngle = Math.min(activeRep.minBodyLineAngle, lineAngle)
      activeRep.maxHipDropRatio = Math.max(activeRep.maxHipDropRatio, dropRatio)
      activeRep.minHipLiftRatio = Math.min(activeRep.minHipLiftRatio, dropRatio)

      const sagTriggered =
        lineAngle < options.hipSagMinAngle && dropRatio > options.hipSagMinDropRatio
      if (sagTriggered) {
        activeRep.hipSagStreak += 1
        patternStats.hipSag.currentStreak = activeRep.hipSagStreak
        if (activeRep.hipSagStreak >= options.minPatternFrames) {
          activeRep.hipSagFrames += 1
          patternStats.hipSag.activeNow = true
          patternStats.hipSag.worstBodyLineAngle =
            patternStats.hipSag.worstBodyLineAngle === null
              ? lineAngle
              : Math.min(patternStats.hipSag.worstBodyLineAngle, lineAngle)
          patternStats.hipSag.maxDropRatio =
            patternStats.hipSag.maxDropRatio === null
              ? dropRatio
              : Math.max(patternStats.hipSag.maxDropRatio, dropRatio)
        }
      } else {
        activeRep.hipSagStreak = 0
        patternStats.hipSag.currentStreak = 0
        patternStats.hipSag.activeNow = false
      }

      const pikeTriggered =
        lineAngle < options.hipPikeMinAngle && dropRatio < options.hipPikeMinLiftRatio
      if (pikeTriggered) {
        activeRep.hipPikeStreak += 1
        patternStats.hipPike.currentStreak = activeRep.hipPikeStreak
        if (activeRep.hipPikeStreak >= options.minPatternFrames) {
          activeRep.hipPikeFrames += 1
          patternStats.hipPike.activeNow = true
          patternStats.hipPike.worstBodyLineAngle =
            patternStats.hipPike.worstBodyLineAngle === null
              ? lineAngle
              : Math.min(patternStats.hipPike.worstBodyLineAngle, lineAngle)
          patternStats.hipPike.maxLiftRatio =
            patternStats.hipPike.maxLiftRatio === null
              ? dropRatio
              : Math.min(patternStats.hipPike.maxLiftRatio, dropRatio)
        }
      } else {
        activeRep.hipPikeStreak = 0
        patternStats.hipPike.currentStreak = 0
        patternStats.hipPike.activeNow = false
      }
    } else {
      activeRep.hipSagStreak = 0
      activeRep.hipPikeStreak = 0
      patternStats.hipSag.currentStreak = 0
      patternStats.hipSag.activeNow = false
      patternStats.hipPike.currentStreak = 0
      patternStats.hipPike.activeNow = false
    }

    // 2. Orientation-gated elbow flare (suppressed in side-on views)
    if (isTrackingStable && kinematics.flareObservable && kinematics.upperArmAngles.max !== null) {
      const maxArm = kinematics.upperArmAngles.max
      activeRep.maxUpperArmAngle = Math.max(activeRep.maxUpperArmAngle, maxArm)
      if (maxArm > options.maxUpperArmFlareAngle) {
        activeRep.flareStreak += 1
        patternStats.elbowFlare.currentStreak = activeRep.flareStreak
        if (activeRep.flareStreak >= options.minPatternFrames) {
          activeRep.flareFrames += 1
          patternStats.elbowFlare.activeNow = true
          patternStats.elbowFlare.maxUpperArmAngle =
            patternStats.elbowFlare.maxUpperArmAngle === null
              ? maxArm
              : Math.max(patternStats.elbowFlare.maxUpperArmAngle, maxArm)
        }
      } else {
        activeRep.flareStreak = 0
        patternStats.elbowFlare.currentStreak = 0
        patternStats.elbowFlare.activeNow = false
      }
    } else {
      activeRep.flareStreak = 0
      patternStats.elbowFlare.currentStreak = 0
      patternStats.elbowFlare.activeNow = false
    }

    // 3. Movement control (evaluated only across continuous stable frames)
    if (!isTrackingStable || skipVelocity) {
      activeRep.fastDescentStreak = 0
      patternStats.uncontrolledDescent.currentStreak = 0
      patternStats.uncontrolledDescent.activeNow = false
    } else if (currentPhase === PUSH_UP_PHASES.DESCENDING && dtSec > 0) {
      if (elbowDelta < 0) {
        const descentSpeed = -elbowDelta / dtSec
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
          patternStats.uncontrolledDescent.currentStreak = activeRep.fastDescentStreak
          if (activeRep.fastDescentStreak >= options.minPatternFrames) {
            activeRep.fastDescentFrames += 1
            patternStats.uncontrolledDescent.activeNow = true
            const roundedSpeed = roundTo(descentSpeed, 1)
            patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec =
              patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec === null
                ? roundedSpeed
                : Math.max(
                    patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec,
                    roundedSpeed,
                  )
          }
        } else {
          activeRep.fastDescentStreak = 0
          patternStats.uncontrolledDescent.currentStreak = 0
          patternStats.uncontrolledDescent.activeNow = false
        }
      } else {
        activeRep.fastDescentStreak = 0
        if (elbowDelta >= options.descentPauseDiscontinuityDeg) {
          activeRep.descentDiscontinuities += 1
        }
      }
    } else if (currentPhase === PUSH_UP_PHASES.ASCENDING && dtSec > 0) {
      if (elbowDelta <= -options.descentPauseDiscontinuityDeg) {
        activeRep.ascentDiscontinuities += 1
      }
    }
  }

  function finalizeCompletedRep(timestamp) {
    if (!activeRep) return null

    const minElbow = Number.isFinite(activeRep.minElbowAngle)
      ? roundTo(activeRep.minElbowAngle, 1)
      : null
    if (minElbow !== null) {
      overallMinElbowAngle =
        overallMinElbowAngle === null ? minElbow : Math.min(overallMinElbowAngle, minElbow)
    }

    const canAssessDepth =
      activeRep.dropoutFrames === 0 &&
      activeRep.reliableBottomFrames >= options.minReliableBottomFramesForDepth
    const hasInsufficientDepth =
      canAssessDepth && minElbow !== null && minElbow > options.sufficientDepthElbowAngle
    const hadHipSag = activeRep.hipSagFrames >= options.minPatternFrames
    const hadHipPike = activeRep.hipPikeFrames >= options.minPatternFrames
    const hadElbowFlare = activeRep.flareFrames >= options.minPatternFrames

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

    const hasContinuousTracking = activeRep.dropoutFrames === 0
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
      hasContinuousTracking &&
      activeRep.descentDiscontinuities + activeRep.ascentDiscontinuities >= 2
    const hadUncontrolledDescent =
      hasSustainedRapidDrop || hasAbruptShortDrop || hasJerkyControl

    if (hadUncontrolledDescent && activeRep.maxDescentSpeedDegPerSec > 0) {
      const roundedPeak = roundTo(activeRep.maxDescentSpeedDegPerSec, 1)
      patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec =
        patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec === null
          ? roundedPeak
          : Math.max(patternStats.uncontrolledDescent.maxDescentSpeedDegPerSec, roundedPeak)
    }

    if (hasInsufficientDepth) {
      patternStats.insufficientDepth.affectedReps += 1
      patternStats.insufficientDepth.activeNow = true
      if (minElbow !== null) {
        patternStats.insufficientDepth.shallowestMinElbowAngle =
          patternStats.insufficientDepth.shallowestMinElbowAngle === null
            ? minElbow
            : Math.max(patternStats.insufficientDepth.shallowestMinElbowAngle, minElbow)
      }
    }
    if (hadHipSag) {
      patternStats.hipSag.affectedReps += 1
    }
    if (hadHipPike) {
      patternStats.hipPike.affectedReps += 1
    }
    if (hadUncontrolledDescent) {
      patternStats.uncontrolledDescent.affectedReps += 1
      patternStats.uncontrolledDescent.activeNow = true
    }
    if (hadElbowFlare) {
      patternStats.elbowFlare.affectedReps += 1
    }

    const patterns = [
      ...(hasInsufficientDepth ? ['insufficient_depth'] : []),
      ...(hadHipSag ? ['hip_sag'] : []),
      ...(hadHipPike ? ['hip_pike'] : []),
      ...(hadUncontrolledDescent ? ['uncontrolled_descent'] : []),
      ...(hadElbowFlare ? ['elbow_flare'] : []),
    ]

    const isCorrect = patterns.length === 0
    if (isCorrect) {
      correctRepCount += 1
    }

    const repSummary = {
      repNumber: repCount,
      startTimestamp: activeRep.startTimestamp,
      endTimestamp: timestamp,
      durationMs:
        typeof timestamp === 'number' && typeof activeRep.startTimestamp === 'number'
          ? Math.max(0, Math.round(timestamp - activeRep.startTimestamp))
          : null,
      descentDurationMs,
      minElbowAngle: minElbow,
      minLeftElbowAngle: Number.isFinite(activeRep.minLeftElbowAngle)
        ? roundTo(activeRep.minLeftElbowAngle, 1)
        : null,
      minRightElbowAngle: Number.isFinite(activeRep.minRightElbowAngle)
        ? roundTo(activeRep.minRightElbowAngle, 1)
        : null,
      minBodyLineAngle: Number.isFinite(activeRep.minBodyLineAngle)
        ? roundTo(activeRep.minBodyLineAngle, 1)
        : null,
      maxUpperArmAngle: Number.isFinite(activeRep.maxUpperArmAngle)
        ? roundTo(activeRep.maxUpperArmAngle, 1)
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
      phaseLabel: PUSH_UP_PHASE_LABELS[currentPhase] || 'Unknown Phase',
      elbowAngles: {
        left: latestKinematics.elbowAngles.left,
        right: latestKinematics.elbowAngles.right,
        active: latestKinematics.elbowAngles.active,
        smoothed: smoothedElbowAngle !== null ? roundTo(smoothedElbowAngle, 1) : null,
        minThisRep:
          activeRep && Number.isFinite(activeRep.minElbowAngle)
            ? roundTo(activeRep.minElbowAngle, 1)
            : null,
        minOverall: overallMinElbowAngle !== null ? roundTo(overallMinElbowAngle, 1) : null,
        unit: '°',
      },
      bodyLineAngle: latestKinematics.bodyLineAngle,
      signedHipDropRatio: latestKinematics.signedHipDropRatio,
      isPlankPosture: latestKinematics.isPlankPosture,
      bodyAlignmentObservable: latestKinematics.bodyAlignmentObservable,
      flareObservable: latestKinematics.flareObservable,
      repCount,
      correctRepCount,
      repCompletedThisFrame,
      lastCompletedRep,
      repHistory: [...repHistory],
      detectedPatterns,
      confidence: latestKinematics.visibility,
      disclaimer: PUSH_UP_DISCLAIMER,
    }
  }

  function processFrame(payload) {
    const timestamp =
      payload && typeof payload.timestamp === 'number' && Number.isFinite(payload.timestamp)
        ? payload.timestamp
        : frameIndex * 33.33
    const landmarks = payload?.landmarks

    frameIndex += 1
    const kinematics = extractPushUpKinematics(landmarks, {
      minVisibility: options.minVisibility,
      requireInFrame: options.requireInFrame,
      use3D: options.use3D,
      aspectRatio: options.aspectRatio,
      maxPlankAngleFromHorizontal: options.maxPlankAngleFromHorizontal,
      minStandingVerticalSpan: options.minStandingVerticalSpan,
      minPlankHorizontalSpan: options.minPlankHorizontalSpan,
      minFlareShoulderWidth: options.minFlareShoulderWidth,
    })

    const activeElbow = kinematics.elbowAngles.active

    // Pause cleanly when landmarks are missing or unreliable.
    if (!kinematics.visibility.isReliable || activeElbow === null) {
      latestKinematics = {
        ...latestKinematics,
        visibility: kinematics.visibility,
      }
      if (hasSeenReliableFrame) {
        hadDropout = true
      }
      consecutiveReliableFrames = 0
      nonPlankStreak = 0
      pendingGlitchRawAngle = null
      pendingGlitchTs = null
      descentConditionStreak = 0
      pendingDescentStartTimestamp = null
      pendingDescentSpeeds = []
      bottomConditionStreak = 0
      ascentConditionStreak = 0
      lockoutConditionStreak = 0
      if (activeRep) {
        activeRep.dropoutFrames += 1
        if (
          currentPhase === PUSH_UP_PHASES.DESCENDING ||
          currentPhase === PUSH_UP_PHASES.BOTTOM
        ) {
          activeRep.dropoutFramesInDescentOrBottom += 1
        }
        activeRep.hipSagStreak = 0
        activeRep.hipPikeStreak = 0
        activeRep.flareStreak = 0
        activeRep.fastDescentStreak = 0
      }
      patternStats.hipSag.activeNow = false
      patternStats.hipSag.currentStreak = 0
      patternStats.hipPike.activeNow = false
      patternStats.hipPike.currentStreak = 0
      patternStats.elbowFlare.activeNow = false
      patternStats.elbowFlare.currentStreak = 0
      patternStats.uncontrolledDescent.activeNow = false
      patternStats.uncontrolledDescent.currentStreak = 0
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
      consecutiveReliableFrames === 1 && smoothedElbowAngle !== null
    let reinitSmoothing = consecutiveReliableFrames === 1 || smoothedElbowAngle === null
    let skipVelocity = isPostDropoutTransition || !isTrackingStable

    if (consecutiveReliableFrames === 1) {
      pendingGlitchRawAngle = null
      pendingGlitchTs = null
    } else if (rawElbowAngle !== null) {
      if (pendingGlitchRawAngle !== null) {
        const returnedNearStable =
          Math.abs(activeElbow - rawElbowAngle) < options.maxPlausibleElbowJumpDeg
        if (returnedNearStable) {
          pendingGlitchRawAngle = null
          pendingGlitchTs = null
          skipVelocity = true
        } else {
          const glitchDtSec =
            pendingGlitchTs !== null && timestamp > pendingGlitchTs
              ? (timestamp - pendingGlitchTs) / 1000
              : dtSec
          const consistentNewPose = !isImplausibleAngleJump(
            activeElbow - pendingGlitchRawAngle,
            glitchDtSec,
            options,
          )
          if (consistentNewPose) {
            pendingGlitchRawAngle = null
            pendingGlitchTs = null
            reinitSmoothing = true
            skipVelocity = true
          } else {
            pendingGlitchRawAngle = activeElbow
            pendingGlitchTs = timestamp
            lastValidTimestamp = timestamp
            return buildOutput(timestamp, false)
          }
        }
      } else if (isImplausibleAngleJump(activeElbow - rawElbowAngle, dtSec, options)) {
        pendingGlitchRawAngle = activeElbow
        pendingGlitchTs = timestamp
        lastValidTimestamp = timestamp
        return buildOutput(timestamp, false)
      }
    }

    latestKinematics = kinematics
    lastValidTimestamp = timestamp
    rawElbowAngle = activeElbow

    const alpha = reinitSmoothing ? 1 : options.smoothingAlpha
    previousSmoothedElbowAngle = smoothedElbowAngle
    smoothedElbowAngle =
      smoothedElbowAngle === null
        ? activeElbow
        : alpha * activeElbow + (1 - alpha) * smoothedElbowAngle

    const elbowDelta =
      previousSmoothedElbowAngle !== null
        ? smoothedElbowAngle - previousSmoothedElbowAngle
        : 0

    // Perspective-tolerant plank posture check requiring consecutive reliable frames to reject reps.
    if (!kinematics.isPlankPosture) {
      nonPlankStreak += 1
      descentConditionStreak = 0
      pendingDescentStartTimestamp = null
      pendingDescentSpeeds = []
      if (activeRep && nonPlankStreak >= options.minTransitionFrames) {
        currentPhase = PUSH_UP_PHASES.STARTING
        resetActiveRepAccumulators()
      }
      return buildOutput(timestamp, false)
    }
    nonPlankStreak = 0

    let repCompletedThisFrame = false

    if (currentPhase === PUSH_UP_PHASES.RETURN_TO_START) {
      if (smoothedElbowAngle <= options.descentStartElbowAngle && elbowDelta <= -0.5) {
        currentPhase = PUSH_UP_PHASES.DESCENDING
        activeRep = createEmptyRepAccumulator(timestamp, frameIndex)
        patternStats.insufficientDepth.activeNow = false
      } else {
        currentPhase = PUSH_UP_PHASES.STARTING
      }
    } else if (currentPhase === PUSH_UP_PHASES.STARTING) {
      if (smoothedElbowAngle <= options.descentStartElbowAngle) {
        if (descentConditionStreak === 0) {
          pendingDescentStartTimestamp = timestamp
          pendingDescentSpeeds = []
        }
        descentConditionStreak += 1
        if (descentConditionStreak >= options.minTransitionFrames) {
          currentPhase = PUSH_UP_PHASES.DESCENDING
          activeRep = createEmptyRepAccumulator(
            pendingDescentStartTimestamp ?? timestamp,
            frameIndex,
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
        } else if (isTrackingStable && dtSec > 0 && !skipVelocity && elbowDelta < 0) {
          pendingDescentSpeeds.push({ speed: -elbowDelta / dtSec, timestamp })
        }
      } else {
        descentConditionStreak = 0
        pendingDescentStartTimestamp = null
        pendingDescentSpeeds = []
      }
    }

    if (
      activeRep &&
      (currentPhase === PUSH_UP_PHASES.DESCENDING ||
        currentPhase === PUSH_UP_PHASES.BOTTOM ||
        currentPhase === PUSH_UP_PHASES.ASCENDING)
    ) {
      activeRep.frames += 1
      activeRep.minElbowAngle = Math.min(activeRep.minElbowAngle, smoothedElbowAngle)
      if (kinematics.elbowAngles.left !== null) {
        activeRep.minLeftElbowAngle = Math.min(
          activeRep.minLeftElbowAngle,
          kinematics.elbowAngles.left,
        )
      }
      if (kinematics.elbowAngles.right !== null) {
        activeRep.minRightElbowAngle = Math.min(
          activeRep.minRightElbowAngle,
          kinematics.elbowAngles.right,
        )
      }

      evaluateActiveFramePatterns(
        kinematics,
        elbowDelta,
        dtSec,
        skipVelocity,
        isTrackingStable,
        timestamp,
      )

      if (currentPhase === PUSH_UP_PHASES.DESCENDING) {
        const isBottomPaused =
          smoothedElbowAngle <= options.bottomElbowThreshold && elbowDelta >= -1.5
        const hasShallowReversal =
          activeRep.minElbowAngle <= options.validRepPeakElbowAngle &&
          smoothedElbowAngle - activeRep.minElbowAngle >= options.reversalDeltaDeg

        if (
          smoothedElbowAngle >= options.startingElbowAngle &&
          activeRep.minElbowAngle > options.validRepPeakElbowAngle
        ) {
          currentPhase = PUSH_UP_PHASES.STARTING
          resetActiveRepAccumulators()
        } else if (isBottomPaused || hasShallowReversal) {
          bottomConditionStreak += 1
          if (bottomConditionStreak >= options.minTransitionFrames) {
            currentPhase = PUSH_UP_PHASES.BOTTOM
            activeRep.bottomEnteredTimestamp = timestamp
            if (typeof activeRep.startTimestamp === 'number') {
              activeRep.descentDurationMs = Math.max(
                0,
                Math.round(timestamp - activeRep.startTimestamp),
              )
            }
            bottomConditionStreak = 0
            if (
              activeRep.dropoutFrames === 0 &&
              activeRep.minElbowAngle > options.sufficientDepthElbowAngle &&
              activeRep.minElbowAngle <= options.validRepPeakElbowAngle &&
              hasShallowReversal
            ) {
              patternStats.insufficientDepth.activeNow = true
            }
          }
        } else {
          bottomConditionStreak = 0
        }
      } else if (currentPhase === PUSH_UP_PHASES.BOTTOM) {
        if (isTrackingStable) {
          activeRep.reliableBottomFrames += 1
        }
        if (
          isTrackingStable &&
          smoothedElbowAngle - activeRep.minElbowAngle >= options.ascentStartDeltaDeg &&
          elbowDelta > 0
        ) {
          ascentConditionStreak += 1
          if (ascentConditionStreak >= options.minTransitionFrames) {
            currentPhase = PUSH_UP_PHASES.ASCENDING
            ascentConditionStreak = 0
          }
        } else {
          ascentConditionStreak = 0
        }
      } else if (currentPhase === PUSH_UP_PHASES.ASCENDING) {
        if (isTrackingStable && smoothedElbowAngle >= options.startingElbowAngle) {
          lockoutConditionStreak += 1
          if (lockoutConditionStreak >= options.minLockoutExitFrames) {
            const repDuration =
              typeof activeRep.startTimestamp === 'number'
                ? timestamp - activeRep.startTimestamp
                : options.minRepDurationMs
            const cooldownElapsed =
              timestamp - lastRepCompletedTimestamp >= options.minRepDurationMs
            const reachedValidDepth =
              activeRep.minElbowAngle <= options.validRepPeakElbowAngle

            // Never count incomplete reps or reps interrupted by tracking dropouts.
            if (
              activeRep.dropoutFrames === 0 &&
              activeRep.reliableBottomFrames >= 1 &&
              reachedValidDepth &&
              repDuration >= options.minRepDurationMs &&
              activeRep.frames >= options.minRepFrames &&
              cooldownElapsed
            ) {
              repCount += 1
              lastRepCompletedTimestamp = timestamp
              finalizeCompletedRep(timestamp)
              repCompletedThisFrame = true
              currentPhase = PUSH_UP_PHASES.RETURN_TO_START
            } else {
              currentPhase = PUSH_UP_PHASES.STARTING
            }

            resetActiveRepAccumulators()
          }
        } else {
          lockoutConditionStreak = 0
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
export function analyzePushUpSequence(frames, options = {}) {
  const analyzer = createPushUpAnalyzer(options)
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
 * Maps Push-Up analysis output into MoveMate's canonical `AssessmentResult`
 * contract (`integrationContracts.js`).
 */
export function buildPushUpIntegrationResult(
  analysis,
  { mode = ASSESSMENT_MODE.LIVE_WEBCAM, id = null } = {},
) {
  const base = createEmptyAssessmentResult(
    analysis?.exerciseId || 'push_up',
    analysis?.exerciseName || 'Push-Up Assessment',
    mode,
  )

  if (!analysis) {
    return { ...base, correctRepCount: 0 }
  }

  const minElbow = Number.isFinite(analysis.elbowAngles?.minOverall)
    ? analysis.elbowAngles.minOverall
    : Number.isFinite(analysis.elbowAngles?.active)
      ? analysis.elbowAngles.active
      : null
  const leftElbow = analysis.elbowAngles?.left
  const rightElbow = analysis.elbowAngles?.right
  const bodyLineAngle = analysis.bodyLineAngle

  const jointAngles = [
    {
      id: 'left-elbow-angle',
      label: 'Left Elbow Angle',
      angle: leftElbow,
      unit: '°',
      targetRange: '≤ 98° at bottom',
      status:
        leftElbow === null
          ? 'pending'
          : leftElbow <= 98
            ? 'optimal'
            : leftElbow <= 125
              ? 'caution'
              : 'pending',
      side: 'Left',
    },
    {
      id: 'right-elbow-angle',
      label: 'Right Elbow Angle',
      angle: rightElbow,
      unit: '°',
      targetRange: '≤ 98° at bottom',
      status:
        rightElbow === null
          ? 'pending'
          : rightElbow <= 98
            ? 'optimal'
            : rightElbow <= 125
              ? 'caution'
              : 'pending',
      side: 'Right',
    },
    {
      id: 'min-elbow-flexion',
      label: 'Peak Push-Up Depth Angle',
      angle: minElbow,
      unit: '°',
      targetRange: '≤ 98°',
      status:
        minElbow === null
          ? 'pending'
          : minElbow <= 98
            ? 'optimal'
            : minElbow <= 114
              ? 'caution'
              : 'risk',
      side: 'Bilateral',
    },
    {
      id: 'plank-body-line',
      label: 'Plank Body-Line Angle',
      angle: bodyLineAngle,
      unit: '°',
      targetRange: '165° – 180°',
      status:
        bodyLineAngle === null
          ? 'pending'
          : bodyLineAngle >= 160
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
      id: 'pushup-rep-summary',
      title: `${repTotal} Push-Up Repetition${repTotal === 1 ? '' : 's'} Completed (${correctReps} Correct)`,
      description:
        minElbow !== null
          ? `Peak recorded elbow flexion reached ${minElbow}° across ${repTotal} total rep(s) (${correctReps} clean rep(s)).`
          : 'Awaiting reliable plank and arm landmark frames for full kinematic summary.',
      severity: repTotal > 0 && patterns.length === 0 ? 'optimal' : 'moderate',
      bodyRegion: 'Upper Body & Core',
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
    id: id || `push_up-${Date.now()}`,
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
        ? `Screened ${repTotal} push-up repetition(s) (${correctReps} with clean form) and flagged ${patterns.length} movement risk(s). ${PUSH_UP_DISCLAIMER}`
        : `Screened ${repTotal} push-up repetition(s) (${correctReps} with clean form) with solid plank alignment and control. ${PUSH_UP_DISCLAIMER}`,
    isIncomplete,
    incompleteReason: isIncomplete ? analysis.confidence?.message || '' : '',
    observations,
    jointAngles,
    identifiedIssues,
    recommendations: [],
  }
}

/**
 * Generates live UI feedback items for Push-Ups without emitting unreliable
 * cues when landmark visibility is insufficient.
 */
export function createLiveFeedbackFromPushUpAnalysis(analysis) {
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
        'Keep your shoulder, elbow, wrist, hip, and ankle in camera view.',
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
      insufficient_depth: 'Lower your chest closer to the floor.',
      hip_sag: 'Brace your core to keep your hips from sagging.',
      hip_pike: 'Lower your hips in line with your shoulders and ankles.',
      uncontrolled_descent: 'Lower with steady control instead of dropping.',
      elbow_flare: 'Angle your elbows slightly back (~45°) rather than flaring wide.',
    }
    const primaryIssue = rep.patterns[0]
    items.push({
      id: `pushup-rep-${rep.repNumber}`,
      severity: rep.isCorrect ? 'good' : 'warning',
      metric: `Rep ${rep.repNumber}`,
      message: rep.isCorrect
        ? `Good push-up! (Rep ${rep.repNumber}, min elbow ${rep.minElbowAngle}°)`
        : issueMessageMap[primaryIssue] ||
          `Rep ${rep.repNumber} completed with form adjustments needed.`,
      timestamp: timeLabel,
    })
  }

  return items
}
