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

export const BICEP_CURL_PHASES = Object.freeze({
  STARTING: 'starting',
  CURLING: 'curling',
  TOP: 'top',
  LOWERING: 'lowering',
  RETURN_TO_START: 'return_to_start',
})

export const BICEP_CURL_PHASE_LABELS = Object.freeze({
  [BICEP_CURL_PHASES.STARTING]: 'Starting Position',
  [BICEP_CURL_PHASES.CURLING]: 'Curling Phase',
  [BICEP_CURL_PHASES.TOP]: 'Top Contraction',
  [BICEP_CURL_PHASES.LOWERING]: 'Lowering Phase',
  [BICEP_CURL_PHASES.RETURN_TO_START]: 'Return to Starting Position',
})

export const BICEP_CURL_DISCLAIMER =
  'This movement screen highlights form patterns for educational exercise feedback and does not diagnose conditions or predict injuries.'

export const DEFAULT_BICEP_CURL_OPTIONS = Object.freeze({
  exerciseId: 'bicep_curl',
  exerciseName: 'Bicep Curl Assessment',
  minVisibility: DEFAULT_VISIBILITY_THRESHOLD,
  requireBothArms: true,
  requireInFrame: true,
  use3D: false,
  aspectRatio: 1,
  smoothingAlpha: 0.45,
  startingElbowAngle: 150,
  curlStartElbowAngle: 142,
  topElbowThreshold: 62,
  sufficientCurlElbowAngle: 68,
  validRepPeakElbowAngle: 115,
  reversalDeltaDeg: 6,
  loweringStartDeltaDeg: 7,
  minTransitionFrames: 2,
  minRepDurationMs: 350,
  bilateralSyncWindowMs: 500,
  minRepFrames: 4,
  maxUpperArmAngle: 35,
  maxElbowDriftRatio: 0.36,
  maxTrunkLeanAngle: 20,
  maxTrunkSwingDelta: 10,
  maxUprightTrunkLeanAngle: 40,
  minControlledLoweringMs: 450,
  minAbruptLoweringMs: 220,
  maxRapidDropDurationMs: 1200,
  minRapidDropMeanSpeedDegPerSec: 260,
  minRapidDropFrameFraction: 0.35,
  restingReturnElbowAngle: 143,
  loweringPauseCompleteMs: 600,
  loweringStallResetMs: 1500,
  loweringPauseBandDeg: 4,
  recurlMinSpeedDegPerSec: 25,
  recurlExcursionDeg: 8,
  recurlFallbackDeltaDeg: 0.8,
  freshRecurlMinElbowAngle: 95,
  maxLoweringSpeedDegPerSec: 440,
  abruptLoweringPeakSpeedDegPerSec: 340,
  abruptLoweringBurstRatio: 1.65,
  abruptLoweringSpeedSpread: 180,
  abruptLoweringStepFraction: 0.42,
  minPatternFrames: 2,
  maxPlausibleElbowJumpDeg: 45,
  maxPlausibleElbowSpeedDegPerSec: 1350,
  maxPlausibleElbowSingleStepDeg: 85,
})

const ARM_SIDES = ['left', 'right']

const PHASE_DISPLAY_PRIORITY = {
  [BICEP_CURL_PHASES.TOP]: 5,
  [BICEP_CURL_PHASES.CURLING]: 4,
  [BICEP_CURL_PHASES.LOWERING]: 3,
  [BICEP_CURL_PHASES.RETURN_TO_START]: 2,
  [BICEP_CURL_PHASES.STARTING]: 1,
}

function roundTo(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function isInFrame(landmark) {
  if (!landmark) return false
  return landmark.x >= 0 && landmark.x <= 1 && landmark.y >= 0 && landmark.y <= 1
}

function isArmLandmarkSetVisible(landmarks, indices, minVisibility, requireInFrame) {
  return indices.every((index) => {
    const point = getVisibleLandmark(landmarks, index, minVisibility)
    if (!point) return false
    return requireInFrame ? isInFrame(point) : true
  })
}

/**
 * Evaluates landmark availability for Bicep Curls, verifying upper-body and
 * bilateral arm visibility so unreliable frames do not trigger false feedback.
 */
export function evaluateBicepCurlVisibility(
  landmarks,
  minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
  { requireBothArms = true, requireInFrame = true } = {},
) {
  const leftIndices = [
    POSE_LANDMARK_INDEX.LEFT_SHOULDER,
    POSE_LANDMARK_INDEX.LEFT_ELBOW,
    POSE_LANDMARK_INDEX.LEFT_WRIST,
    POSE_LANDMARK_INDEX.LEFT_HIP,
  ]
  const rightIndices = [
    POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
    POSE_LANDMARK_INDEX.RIGHT_ELBOW,
    POSE_LANDMARK_INDEX.RIGHT_WRIST,
    POSE_LANDMARK_INDEX.RIGHT_HIP,
  ]
  const allIndices = [...leftIndices, ...rightIndices]
  const requiredJoints = allIndices.length

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      status: 'no_person',
      score: 0,
      visibleJoints: 0,
      requiredJoints,
      leftArmVisible: false,
      rightArmVisible: false,
      bothArmsVisible: false,
      bilateralVisible: false,
      isReliable: false,
      message: 'Move into the camera view.',
    }
  }

  let visibleJoints = 0
  let visibilitySum = 0

  for (const index of allIndices) {
    const point = landmarks[index]
    const vis = point && typeof point.visibility === 'number' ? point.visibility : 0
    visibilitySum += Math.min(Math.max(vis, 0), 1)
    if (isValidLandmark(point, minVisibility) && (!requireInFrame || isInFrame(point))) {
      visibleJoints += 1
    }
  }

  const leftArmVisible = isArmLandmarkSetVisible(
    landmarks,
    leftIndices,
    minVisibility,
    requireInFrame,
  )
  const rightArmVisible = isArmLandmarkSetVisible(
    landmarks,
    rightIndices,
    minVisibility,
    requireInFrame,
  )

  const bothArmsVisible = leftArmVisible && rightArmVisible
  const isReliable = requireBothArms ? bothArmsVisible : leftArmVisible || rightArmVisible
  const score = roundTo(visibilitySum / requiredJoints, 2) ?? 0

  let status = 'visible'
  let message = 'Both arms and upper body are clearly visible.'

  if (!leftArmVisible && !rightArmVisible) {
    status = 'low_visibility'
    message = 'Move into the camera view.'
  } else if (!bothArmsVisible) {
    status = 'partial_visibility'
    message = 'Move into the camera view.'
  }

  return {
    status,
    score,
    visibleJoints,
    requiredJoints,
    leftArmVisible,
    rightArmVisible,
    bothArmsVisible,
    bilateralVisible: bothArmsVisible,
    isReliable,
    message,
  }
}

/**
 * Extracts Bicep Curl joint angles and stability metrics from a 33-landmark array.
 */
export function extractBicepCurlKinematics(
  landmarks,
  {
    minVisibility = DEFAULT_VISIBILITY_THRESHOLD,
    requireBothArms = true,
    requireInFrame = true,
    use3D = false,
    aspectRatio = 1,
  } = {},
) {
  const visibility = evaluateBicepCurlVisibility(landmarks, minVisibility, {
    requireBothArms,
    requireInFrame,
  })

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return {
      visibility,
      elbowAngles: { left: null, right: null, average: null },
      upperArmAngles: { left: null, right: null, average: null },
      elbowDriftRatios: { left: null, right: null, max: null },
      trunkLeanAngle: null,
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

  const leftElbowAngle = calculateJointAngle(lShoulder, lElbow, lWrist, angleOpts)
  const rightElbowAngle = calculateJointAngle(rShoulder, rElbow, rWrist, angleOpts)

  // Upper-arm elevation/swing relative to torso line (Hip - Shoulder - Elbow)
  const leftUpperArmAngle = calculateJointAngle(lHip, lShoulder, lElbow, angleOpts)
  const rightUpperArmAngle = calculateJointAngle(rHip, rShoulder, rElbow, angleOpts)

  const midShoulder = calculateMidpoint(lShoulder, rShoulder, minVisibility)
  const midHip = calculateMidpoint(lHip, rHip, minVisibility)

  const trunkLeanAngle = calculateVerticalTiltAngle(midHip, midShoulder, {
    minVisibility,
    aspectRatio,
  })

  // Torso-normalized horizontal elbow drift relative to shoulder
  const torsoHeight =
    midShoulder && midHip
      ? Math.hypot((midShoulder.x - midHip.x) * aspectRatio, midShoulder.y - midHip.y)
      : null

  const leftDriftRatio =
    torsoHeight && torsoHeight > 0.05 && lShoulder && lElbow
      ? roundTo((Math.abs(lElbow.x - lShoulder.x) * aspectRatio) / torsoHeight, 3)
      : null
  const rightDriftRatio =
    torsoHeight && torsoHeight > 0.05 && rShoulder && rElbow
      ? roundTo((Math.abs(rElbow.x - rShoulder.x) * aspectRatio) / torsoHeight, 3)
      : null

  const finiteDrifts = [leftDriftRatio, rightDriftRatio].filter(
    (v) => typeof v === 'number' && Number.isFinite(v),
  )

  return {
    visibility,
    elbowAngles: {
      left: leftElbowAngle,
      right: rightElbowAngle,
      average: averageFinite([leftElbowAngle, rightElbowAngle]),
    },
    upperArmAngles: {
      left: leftUpperArmAngle,
      right: rightUpperArmAngle,
      average: averageFinite([leftUpperArmAngle, rightUpperArmAngle]),
    },
    elbowDriftRatios: {
      left: leftDriftRatio,
      right: rightDriftRatio,
      max: finiteDrifts.length > 0 ? Math.max(...finiteDrifts) : null,
    },
    trunkLeanAngle,
  }
}

function createEmptyRepAccumulator(side, startTimestamp, startFrameIndex, baselineTrunkLean) {
  return {
    side,
    startTimestamp,
    startFrameIndex,
    frames: 0,
    minElbowAngle: Infinity,
    minLeftElbowAngle: Infinity,
    minRightElbowAngle: Infinity,
    maxUpperArmAngle: -Infinity,
    maxElbowDriftRatio: -Infinity,
    baselineTrunkLean,
    minTrunkLeanAngle: Infinity,
    maxTrunkLeanAngle: -Infinity,
    maxTrunkSwingDelta: 0,
    pendingLoweringTimestamp: null,
    pendingLoweringSamples: [],
    loweringStartTimestamp: null,
    loweringStartElbowAngle: null,
    maxLoweringElbowAngle: null,
    lastActiveLoweringTimestamp: null,
    loweringPauseStartTimestamp: null,
    loweringPauseAnchorElbow: null,
    returnStartTimestamp: null,
    maxLoweringSpeedDegPerSec: 0,
    loweringSpeeds: [],
    loweringTotalDelta: 0,
    maxLoweringStepDelta: 0,
    loweringDiscontinuities: 0,
    recurlStreak: 0,
    elbowDriftFrames: 0,
    elbowDriftStreak: 0,
    bodySwingFrames: 0,
    bodySwingStreak: 0,
    fastLoweringFrames: 0,
    fastLoweringStreak: 0,
  }
}

function createInitialArmState() {
  return {
    phase: BICEP_CURL_PHASES.STARTING,
    awaitingCurlMotion: false,
    rawElbowAngle: null,
    previousRawElbowAngle: null,
    smoothedElbowAngle: null,
    previousSmoothedElbowAngle: null,
    pendingGlitchRawAngle: null,
    pendingGlitchTimestamp: null,
    curlConditionStreak: 0,
    topConditionStreak: 0,
    loweringConditionStreak: 0,
    startingConditionStreak: 0,
    activeRep: null,
  }
}

function buildPatternDefinitions(stats, totalRepsCompleted, minPatternFrames) {
  const patterns = []
  const denom = Math.max(totalRepsCompleted, 1)

  if (
    (stats.elbowDrift.activeNow && stats.elbowDrift.currentStreak >= minPatternFrames) ||
    stats.elbowDrift.affectedReps > 0
  ) {
    const count = stats.elbowDrift.affectedReps
    const maxAngle = stats.elbowDrift.maxUpperArmAngle
    patterns.push({
      id: 'elbow_drift',
      type: 'elbow_drift',
      title: 'Keep your elbows close to your body.',
      description: `Upper arms drifted away from the torso during the curl${
        maxAngle !== null ? ` (up to ${maxAngle}° upper-arm swing)` : ''
      }. Pinning elbows gently at your sides keeps tension on the biceps.`,
      severity: maxAngle !== null && maxAngle > 48 ? 'high' : 'moderate',
      bodyRegion: 'Shoulders & Elbows',
      side: 'Bilateral',
      activeNow: stats.elbowDrift.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current curl',
      metrics: {
        maxUpperArmAngle: maxAngle,
        maxDriftRatio: stats.elbowDrift.maxDriftRatio,
      },
    })
  }

  if (
    (stats.bodySwing.activeNow && stats.bodySwing.currentStreak >= minPatternFrames) ||
    stats.bodySwing.affectedReps > 0
  ) {
    const count = stats.bodySwing.affectedReps
    const maxSwing = stats.bodySwing.maxTrunkSwingDelta
    patterns.push({
      id: 'body_swing',
      type: 'body_swing',
      title: 'Avoid swinging your upper body.',
      description: `Detected upper-body rocking or backward torso momentum during curling${
        maxSwing !== null ? ` (${maxSwing}° torso swing)` : ''
      }. Brace your core and keep your torso upright.`,
      severity: maxSwing !== null && maxSwing >= 16 ? 'high' : 'moderate',
      bodyRegion: 'Trunk & Core',
      side: 'Midline',
      activeNow: stats.bodySwing.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current curl',
      metrics: {
        maxTrunkSwingDelta: maxSwing,
        maxTrunkLean: stats.bodySwing.maxTrunkLean,
      },
    })
  }

  if (stats.incompleteCurl.activeNow || stats.incompleteCurl.affectedReps > 0) {
    const count = stats.incompleteCurl.affectedReps
    const shallowest = stats.incompleteCurl.shallowestMinElbowAngle
    patterns.push({
      id: 'incomplete_curl',
      type: 'incomplete_curl',
      title: 'Complete the curling movement.',
      description: `Elbow flexion stopped short of a full curl${
        shallowest !== null
          ? ` (minimum elbow angle ${shallowest}° vs target ≤ ${stats.incompleteCurl.targetElbowAngle}°)`
          : ''
      }. Curl smoothly through your full comfortable range of motion.`,
      severity: shallowest !== null && shallowest > 88 ? 'high' : 'moderate',
      bodyRegion: 'Elbows',
      side: 'Bilateral',
      activeNow: stats.incompleteCurl.activeNow,
      affectedReps: count,
      frequency: `${count} incomplete attempt${count === 1 ? '' : 's'} detected`,
      metrics: {
        shallowestMinElbowAngle: shallowest,
        targetElbowAngle: stats.incompleteCurl.targetElbowAngle,
      },
    })
  }

  if (
    (stats.uncontrolledLowering.activeNow &&
      stats.uncontrolledLowering.currentStreak >= minPatternFrames) ||
    stats.uncontrolledLowering.affectedReps > 0
  ) {
    const count = stats.uncontrolledLowering.affectedReps
    const fastestMs = stats.uncontrolledLowering.fastestLoweringMs
    patterns.push({
      id: 'uncontrolled_lowering',
      type: 'uncontrolled_lowering',
      title: 'Lower your arms in a controlled manner.',
      description: `Arms dropped too quickly during the lowering phase${
        fastestMs !== null ? ` (${fastestMs} ms descent)` : ''
      }. Aim for a steady 2-second lowering tempo back to the start.`,
      severity: fastestMs !== null && fastestMs < 300 ? 'high' : 'moderate',
      bodyRegion: 'Elbows & Forearms',
      side: 'Bilateral',
      activeNow: stats.uncontrolledLowering.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current curl',
      metrics: {
        fastestLoweringMs: fastestMs,
        maxLoweringSpeedDegPerSec: stats.uncontrolledLowering.maxLoweringSpeedDegPerSec,
      },
    })
  }

  return patterns
}

/**
 * Creates a stateful, side-aware Bicep Curl analyzer compatible with `{ timestamp, landmarks }`
 * payloads from `PoseCamera` and `PoseVideo`.
 *
 * Tracks left and right arms independently so left-only, right-only, and simultaneous
 * bilateral curls are detected accurately without double-counting synchronized curls.
 */
export function createBicepCurlAnalyzer(userOptions = {}) {
  const options = { ...DEFAULT_BICEP_CURL_OPTIONS, ...userOptions }

  let frameIndex = 0
  let repCount = 0
  let correctRepCount = 0

  let baselineTrunkLean = null
  let lastValidTimestamp = null
  let lastRepCompletedTimestamp = -Infinity
  let lastIncompleteAttemptTimestamp = -Infinity
  let consecutiveReliableFrames = 0
  let nonUprightFrames = 0

  let lastCompletedRep = null
  const repHistory = []

  let overallMinElbowAngle = null
  let latestKinematics = extractBicepCurlKinematics([], options)

  const arms = {
    left: createInitialArmState(),
    right: createInitialArmState(),
  }

  const patternStats = {
    elbowDrift: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxUpperArmAngle: null,
      maxDriftRatio: null,
    },
    bodySwing: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxTrunkSwingDelta: null,
      maxTrunkLean: null,
    },
    incompleteCurl: {
      activeNow: false,
      affectedReps: 0,
      shallowestMinElbowAngle: null,
      targetElbowAngle: options.sufficientCurlElbowAngle,
    },
    uncontrolledLowering: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      fastestLoweringMs: null,
      maxLoweringSpeedDegPerSec: null,
    },
  }

  function resetArmState(side, { awaitingCurlMotion = false } = {}) {
    const arm = arms[side]
    arm.activeRep = null
    arm.awaitingCurlMotion = awaitingCurlMotion
    arm.curlConditionStreak = 0
    arm.topConditionStreak = 0
    arm.loweringConditionStreak = 0
    arm.startingConditionStreak = 0
  }

  function isUpwardCurlMotion(elbowDelta, dtSec) {
    if (dtSec > 0) {
      return elbowDelta / dtSec <= -options.recurlMinSpeedDegPerSec
    }
    return elbowDelta <= -options.recurlFallbackDeltaDeg
  }

  function isImplausibleElbowJump(deltaDeg, dtSec) {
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

  function resetLoweringAccumulators(rep) {
    rep.pendingLoweringTimestamp = null
    rep.pendingLoweringSamples = []
    rep.loweringStartTimestamp = null
    rep.loweringStartElbowAngle = null
    rep.maxLoweringElbowAngle = null
    rep.lastActiveLoweringTimestamp = null
    rep.loweringPauseStartTimestamp = null
    rep.loweringPauseAnchorElbow = null
    rep.returnStartTimestamp = null
    rep.maxLoweringSpeedDegPerSec = 0
    rep.loweringSpeeds = []
    rep.loweringTotalDelta = 0
    rep.maxLoweringStepDelta = 0
    rep.loweringDiscontinuities = 0
    rep.fastLoweringFrames = 0
    rep.fastLoweringStreak = 0
    rep.recurlStreak = 0
    patternStats.uncontrolledLowering.currentStreak = 0
    patternStats.uncontrolledLowering.activeNow = false
  }

  function refreshActivePatternFlags() {
    const activeArms = ARM_SIDES.map((s) => arms[s]).filter((a) => a.activeRep !== null)

    const maxDriftStreak = activeArms.reduce(
      (max, a) => Math.max(max, a.activeRep.elbowDriftStreak),
      0,
    )
    patternStats.elbowDrift.currentStreak = maxDriftStreak
    patternStats.elbowDrift.activeNow = maxDriftStreak >= options.minPatternFrames

    const maxSwingStreak = activeArms.reduce(
      (max, a) => Math.max(max, a.activeRep.bodySwingStreak),
      0,
    )
    patternStats.bodySwing.currentStreak = maxSwingStreak
    patternStats.bodySwing.activeNow = maxSwingStreak >= options.minPatternFrames

    const maxLoweringStreak = activeArms.reduce(
      (max, a) => Math.max(max, a.activeRep.fastLoweringStreak),
      0,
    )
    patternStats.uncontrolledLowering.currentStreak = maxLoweringStreak
    patternStats.uncontrolledLowering.activeNow =
      maxLoweringStreak >= options.minPatternFrames
  }

  function reset() {
    frameIndex = 0
    repCount = 0
    correctRepCount = 0
    baselineTrunkLean = null
    lastValidTimestamp = null
    lastRepCompletedTimestamp = -Infinity
    lastIncompleteAttemptTimestamp = -Infinity
    consecutiveReliableFrames = 0
    nonUprightFrames = 0
    lastCompletedRep = null
    repHistory.length = 0
    overallMinElbowAngle = null
    latestKinematics = extractBicepCurlKinematics([], options)

    arms.left = createInitialArmState()
    arms.right = createInitialArmState()

    patternStats.elbowDrift.activeNow = false
    patternStats.elbowDrift.currentStreak = 0
    patternStats.elbowDrift.affectedReps = 0
    patternStats.elbowDrift.maxUpperArmAngle = null
    patternStats.elbowDrift.maxDriftRatio = null

    patternStats.bodySwing.activeNow = false
    patternStats.bodySwing.currentStreak = 0
    patternStats.bodySwing.affectedReps = 0
    patternStats.bodySwing.maxTrunkSwingDelta = null
    patternStats.bodySwing.maxTrunkLean = null

    patternStats.incompleteCurl.activeNow = false
    patternStats.incompleteCurl.affectedReps = 0
    patternStats.incompleteCurl.shallowestMinElbowAngle = null

    patternStats.uncontrolledLowering.activeNow = false
    patternStats.uncontrolledLowering.currentStreak = 0
    patternStats.uncontrolledLowering.affectedReps = 0
    patternStats.uncontrolledLowering.fastestLoweringMs = null
    patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec = null
  }

  function evaluateArmActiveFramePatterns(
    side,
    arm,
    kinematics,
    elbowDelta,
    dtSec,
    skipLoweringVelocity = false,
  ) {
    const rep = arm.activeRep
    if (!rep) return

    // 1. Elbow drift evaluated ONLY for the participating arm
    const sideUpperArm = kinematics.upperArmAngles[side]
    const sideDriftRatio = kinematics.elbowDriftRatios[side]

    if (typeof sideUpperArm === 'number' && Number.isFinite(sideUpperArm)) {
      rep.maxUpperArmAngle = Math.max(rep.maxUpperArmAngle, sideUpperArm)
    }
    if (typeof sideDriftRatio === 'number' && Number.isFinite(sideDriftRatio)) {
      rep.maxElbowDriftRatio = Math.max(rep.maxElbowDriftRatio, sideDriftRatio)
    }

    const upperArmTriggered =
      (typeof sideUpperArm === 'number' &&
        Number.isFinite(sideUpperArm) &&
        sideUpperArm > options.maxUpperArmAngle) ||
      (typeof sideDriftRatio === 'number' &&
        Number.isFinite(sideDriftRatio) &&
        sideDriftRatio > options.maxElbowDriftRatio)

    if (upperArmTriggered) {
      rep.elbowDriftStreak += 1
      if (rep.elbowDriftStreak >= options.minPatternFrames) {
        rep.elbowDriftFrames += 1
        if (typeof sideUpperArm === 'number' && Number.isFinite(sideUpperArm)) {
          const roundedArm = roundTo(sideUpperArm, 1)
          patternStats.elbowDrift.maxUpperArmAngle =
            patternStats.elbowDrift.maxUpperArmAngle === null
              ? roundedArm
              : Math.max(patternStats.elbowDrift.maxUpperArmAngle, roundedArm)
        }
        if (typeof sideDriftRatio === 'number' && Number.isFinite(sideDriftRatio)) {
          patternStats.elbowDrift.maxDriftRatio =
            patternStats.elbowDrift.maxDriftRatio === null
              ? sideDriftRatio
              : Math.max(patternStats.elbowDrift.maxDriftRatio, sideDriftRatio)
        }
      }
    } else {
      rep.elbowDriftStreak = 0
    }

    // 2. Shared torso lean / body swing check
    if (kinematics.trunkLeanAngle !== null) {
      rep.minTrunkLeanAngle = Math.min(rep.minTrunkLeanAngle, kinematics.trunkLeanAngle)
      rep.maxTrunkLeanAngle = Math.max(rep.maxTrunkLeanAngle, kinematics.trunkLeanAngle)

      const baselineDiff =
        rep.baselineTrunkLean !== null
          ? Math.abs(kinematics.trunkLeanAngle - rep.baselineTrunkLean)
          : 0
      const repRangeSwing =
        Number.isFinite(rep.maxTrunkLeanAngle) && Number.isFinite(rep.minTrunkLeanAngle)
          ? rep.maxTrunkLeanAngle - rep.minTrunkLeanAngle
          : 0
      const swingDelta = roundTo(Math.max(baselineDiff, repRangeSwing), 1) ?? 0
      rep.maxTrunkSwingDelta = Math.max(rep.maxTrunkSwingDelta, swingDelta)

      const swingTriggered =
        kinematics.trunkLeanAngle > options.maxTrunkLeanAngle ||
        swingDelta >= options.maxTrunkSwingDelta

      if (swingTriggered) {
        rep.bodySwingStreak += 1
        if (rep.bodySwingStreak >= options.minPatternFrames) {
          rep.bodySwingFrames += 1
          patternStats.bodySwing.maxTrunkSwingDelta =
            patternStats.bodySwing.maxTrunkSwingDelta === null
              ? swingDelta
              : Math.max(patternStats.bodySwing.maxTrunkSwingDelta, swingDelta)
          patternStats.bodySwing.maxTrunkLean =
            patternStats.bodySwing.maxTrunkLean === null
              ? kinematics.trunkLeanAngle
              : Math.max(patternStats.bodySwing.maxTrunkLean, kinematics.trunkLeanAngle)
        }
      } else {
        rep.bodySwingStreak = 0
      }
    }

    // 3. Controlled lowering speed & smoothness for this arm
    if (arm.phase === BICEP_CURL_PHASES.LOWERING && dtSec > 0) {
      if (skipLoweringVelocity) {
        rep.fastLoweringStreak = 0
      } else if (elbowDelta > 0) {
        const speedDegPerSec = elbowDelta / dtSec
        rep.loweringSpeeds.push(speedDegPerSec)
        rep.loweringTotalDelta += elbowDelta
        rep.maxLoweringStepDelta = Math.max(rep.maxLoweringStepDelta, elbowDelta)
        rep.maxLoweringSpeedDegPerSec = Math.max(
          rep.maxLoweringSpeedDegPerSec,
          speedDegPerSec,
        )
        if (speedDegPerSec > options.maxLoweringSpeedDegPerSec) {
          rep.fastLoweringStreak += 1
          if (rep.fastLoweringStreak >= options.minPatternFrames) {
            rep.fastLoweringFrames += 1
            const roundedSpeed = roundTo(speedDegPerSec, 1)
            patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec =
              patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec === null
                ? roundedSpeed
                : Math.max(
                    patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec,
                    roundedSpeed,
                  )
          }
        } else {
          rep.fastLoweringStreak = 0
        }
      } else {
        rep.fastLoweringStreak = 0
        if (elbowDelta < -2.5) {
          rep.loweringDiscontinuities += 1
        }
      }
    }
  }

  function extractRepEvaluation(side, rep, timestamp) {
    const minElbow = Number.isFinite(rep.minElbowAngle)
      ? roundTo(rep.minElbowAngle, 1)
      : null
    const maxUpperArm = Number.isFinite(rep.maxUpperArmAngle)
      ? roundTo(rep.maxUpperArmAngle, 1)
      : null
    const loweringDurationMs =
      rep.loweringStartTimestamp !== null && typeof timestamp === 'number'
        ? Math.max(0, Math.round(timestamp - rep.loweringStartTimestamp))
        : null

    const hadElbowDrift = rep.elbowDriftFrames >= options.minPatternFrames
    const hadBodySwing = rep.bodySwingFrames >= options.minPatternFrames

    const loweringSpeedCount = rep.loweringSpeeds.length
    const sortedLoweringSpeeds = [...rep.loweringSpeeds].sort((a, b) => a - b)
    let medianLoweringSpeed = null
    if (loweringSpeedCount > 0) {
      const mid = Math.floor(loweringSpeedCount / 2)
      medianLoweringSpeed =
        loweringSpeedCount % 2 === 1
          ? sortedLoweringSpeeds[mid]
          : 0.5 * (sortedLoweringSpeeds[mid - 1] + sortedLoweringSpeeds[mid])
    }
    const meanLoweringSpeed =
      loweringSpeedCount > 0
        ? rep.loweringSpeeds.reduce((sum, v) => sum + v, 0) / loweringSpeedCount
        : null
    const minLoweringSpeed =
      loweringSpeedCount > 0 ? Math.min(...rep.loweringSpeeds) : 0
    const maxLoweringSpeed = rep.maxLoweringSpeedDegPerSec
    const speedBurstRatio =
      meanLoweringSpeed !== null && meanLoweringSpeed > 0
        ? maxLoweringSpeed / meanLoweringSpeed
        : 1
    const speedSpread = maxLoweringSpeed - minLoweringSpeed
    const maxStepFraction =
      loweringSpeedCount >= 4 && rep.loweringTotalDelta > 0
        ? rep.maxLoweringStepDelta / rep.loweringTotalDelta
        : 0

    const fastLoweringFraction =
      loweringSpeedCount > 0 ? rep.fastLoweringFrames / loweringSpeedCount : 0
    const hasSustainedRapidDrop =
      loweringSpeedCount > 0 &&
      rep.fastLoweringFrames >= options.minPatternFrames &&
      (loweringDurationMs === null ||
        loweringDurationMs <= options.maxRapidDropDurationMs) &&
      medianLoweringSpeed !== null &&
      medianLoweringSpeed >= options.minRapidDropMeanSpeedDegPerSec &&
      ((meanLoweringSpeed !== null &&
        meanLoweringSpeed >= options.minRapidDropMeanSpeedDegPerSec) ||
        fastLoweringFraction >= options.minRapidDropFrameFraction)
    const hasAbruptShortSnap =
      loweringSpeedCount > 0 &&
      loweringDurationMs !== null &&
      loweringDurationMs > 0 &&
      loweringDurationMs < options.minAbruptLoweringMs &&
      minElbow !== null &&
      minElbow <= options.validRepPeakElbowAngle &&
      (maxLoweringSpeed >= 360 ||
        (medianLoweringSpeed !== null && medianLoweringSpeed >= 320))
    const hasJerkyFastDrop =
      loweringSpeedCount > 0 &&
      loweringDurationMs !== null &&
      loweringDurationMs > 0 &&
      loweringDurationMs < options.minControlledLoweringMs &&
      minElbow !== null &&
      minElbow <= options.validRepPeakElbowAngle &&
      maxLoweringSpeed >= options.abruptLoweringPeakSpeedDegPerSec &&
      ((speedBurstRatio >= options.abruptLoweringBurstRatio &&
        speedSpread >= options.abruptLoweringSpeedSpread) ||
        maxStepFraction >= options.abruptLoweringStepFraction ||
        rep.loweringDiscontinuities >= 1)

    const hadUncontrolledLowering =
      hasSustainedRapidDrop || hasAbruptShortSnap || hasJerkyFastDrop

    const patterns = [
      ...(hadElbowDrift ? ['elbow_drift'] : []),
      ...(hadBodySwing ? ['body_swing'] : []),
      ...(hadUncontrolledLowering ? ['uncontrolled_lowering'] : []),
    ]

    return {
      side,
      minElbow,
      minLeftElbowAngle: Number.isFinite(rep.minLeftElbowAngle)
        ? roundTo(rep.minLeftElbowAngle, 1)
        : null,
      minRightElbowAngle: Number.isFinite(rep.minRightElbowAngle)
        ? roundTo(rep.minRightElbowAngle, 1)
        : null,
      maxUpperArm,
      maxTrunkSwingDelta: roundTo(rep.maxTrunkSwingDelta, 1),
      loweringDurationMs,
      hadElbowDrift,
      hadBodySwing,
      hadUncontrolledLowering,
      patterns,
    }
  }

  function recordCompletedArmRep(side, rep, timestamp) {
    const evalData = extractRepEvaluation(side, rep, timestamp)

    // Check if the opposite arm just completed an overlapping rep (bilateral sync deduplication)
    const isSynchronizedBilateralPartner =
      lastCompletedRep !== null &&
      lastCompletedRep.side !== side &&
      lastCompletedRep.side !== 'bilateral' &&
      typeof rep.startTimestamp === 'number' &&
      typeof lastCompletedRep.endTimestamp === 'number' &&
      rep.startTimestamp <= lastCompletedRep.endTimestamp &&
      timestamp - lastCompletedRep.endTimestamp <= options.bilateralSyncWindowMs

    if (isSynchronizedBilateralPartner) {
      const existing = lastCompletedRep
      const prevHadDrift = existing.patterns.includes('elbow_drift')
      const prevHadSwing = existing.patterns.includes('body_swing')
      const prevHadFastLower = existing.patterns.includes('uncontrolled_lowering')

      if (evalData.hadElbowDrift && !prevHadDrift) {
        patternStats.elbowDrift.affectedReps += 1
      }
      if (evalData.hadBodySwing && !prevHadSwing) {
        patternStats.bodySwing.affectedReps += 1
      }
      if (evalData.hadUncontrolledLowering && !prevHadFastLower) {
        patternStats.uncontrolledLowering.affectedReps += 1
        patternStats.uncontrolledLowering.activeNow = true
      }
      if (evalData.hadUncontrolledLowering && evalData.loweringDurationMs !== null) {
        patternStats.uncontrolledLowering.fastestLoweringMs =
          patternStats.uncontrolledLowering.fastestLoweringMs === null
            ? evalData.loweringDurationMs
            : Math.min(
                patternStats.uncontrolledLowering.fastestLoweringMs,
                evalData.loweringDurationMs,
              )
      }

      const mergedPatterns = Array.from(
        new Set([...existing.patterns, ...evalData.patterns]),
      )
      const wasCorrect = existing.isCorrect
      const nowCorrect = mergedPatterns.length === 0
      if (wasCorrect && !nowCorrect) {
        correctRepCount = Math.max(0, correctRepCount - 1)
      }

      existing.side = 'bilateral'
      existing.endTimestamp = Math.max(existing.endTimestamp, timestamp)
      existing.durationMs =
        typeof existing.startTimestamp === 'number'
          ? Math.max(0, Math.round(existing.endTimestamp - existing.startTimestamp))
          : existing.durationMs
      if (evalData.minLeftElbowAngle !== null) {
        existing.minLeftElbowAngle =
          existing.minLeftElbowAngle === null
            ? evalData.minLeftElbowAngle
            : Math.min(existing.minLeftElbowAngle, evalData.minLeftElbowAngle)
      }
      if (evalData.minRightElbowAngle !== null) {
        existing.minRightElbowAngle =
          existing.minRightElbowAngle === null
            ? evalData.minRightElbowAngle
            : Math.min(existing.minRightElbowAngle, evalData.minRightElbowAngle)
      }
      if (evalData.minElbow !== null) {
        existing.minElbowAngle =
          existing.minElbowAngle === null
            ? evalData.minElbow
            : Math.min(existing.minElbowAngle, evalData.minElbow)
      }
      if (evalData.maxUpperArm !== null) {
        existing.maxUpperArmAngle =
          existing.maxUpperArmAngle === null
            ? evalData.maxUpperArm
            : Math.max(existing.maxUpperArmAngle, evalData.maxUpperArm)
      }
      if (evalData.maxTrunkSwingDelta !== null) {
        existing.maxTrunkSwingDelta =
          existing.maxTrunkSwingDelta === null
            ? evalData.maxTrunkSwingDelta
            : Math.max(existing.maxTrunkSwingDelta, evalData.maxTrunkSwingDelta)
      }
      existing.patterns = mergedPatterns
      existing.isCorrect = nowCorrect
      return { countedNewRep: false, repSummary: existing }
    }

    const cooldownElapsed =
      timestamp - lastRepCompletedTimestamp >= options.minRepDurationMs
    if (!cooldownElapsed) {
      return { countedNewRep: false, repSummary: null }
    }

    repCount += 1
    lastRepCompletedTimestamp = timestamp

    if (evalData.hadElbowDrift) {
      patternStats.elbowDrift.affectedReps += 1
    }
    if (evalData.hadBodySwing) {
      patternStats.bodySwing.affectedReps += 1
    }
    if (evalData.hadUncontrolledLowering) {
      patternStats.uncontrolledLowering.affectedReps += 1
      patternStats.uncontrolledLowering.activeNow = true
      if (evalData.loweringDurationMs !== null) {
        patternStats.uncontrolledLowering.fastestLoweringMs =
          patternStats.uncontrolledLowering.fastestLoweringMs === null
            ? evalData.loweringDurationMs
            : Math.min(
                patternStats.uncontrolledLowering.fastestLoweringMs,
                evalData.loweringDurationMs,
              )
      }
    }

    const isCorrect = evalData.patterns.length === 0
    if (isCorrect) {
      correctRepCount += 1
    }

    const repSummary = {
      repNumber: repCount,
      side,
      startTimestamp: rep.startTimestamp,
      endTimestamp: timestamp,
      durationMs:
        typeof timestamp === 'number' && typeof rep.startTimestamp === 'number'
          ? Math.max(0, Math.round(timestamp - rep.startTimestamp))
          : null,
      loweringDurationMs: evalData.loweringDurationMs,
      minElbowAngle: evalData.minElbow,
      minLeftElbowAngle: evalData.minLeftElbowAngle,
      minRightElbowAngle: evalData.minRightElbowAngle,
      maxUpperArmAngle: evalData.maxUpperArm,
      maxTrunkSwingDelta: evalData.maxTrunkSwingDelta,
      patterns: evalData.patterns,
      isCorrect,
    }

    repHistory.push(repSummary)
    lastCompletedRep = repSummary
    return { countedNewRep: true, repSummary }
  }

  function recordIncompleteAttempt(minElbow, timestamp) {
    // Deduplicate simultaneous bilateral incomplete curls within sync window
    const withinSyncWindow =
      timestamp - lastIncompleteAttemptTimestamp <= options.bilateralSyncWindowMs
    lastIncompleteAttemptTimestamp = timestamp

    patternStats.incompleteCurl.activeNow = true
    if (minElbow !== null) {
      const roundedMin = roundTo(minElbow, 1)
      patternStats.incompleteCurl.shallowestMinElbowAngle =
        patternStats.incompleteCurl.shallowestMinElbowAngle === null
          ? roundedMin
          : Math.max(patternStats.incompleteCurl.shallowestMinElbowAngle, roundedMin)
    }

    if (!withinSyncWindow) {
      patternStats.incompleteCurl.affectedReps += 1
    }
  }

  function processArmFrame(side, rawElbow, kinematics, timestamp, dtSec) {
    const arm = arms[side]
    const isPostDropoutTransition =
      consecutiveReliableFrames === 1 && arm.smoothedElbowAngle !== null
    let reinitSmoothing = consecutiveReliableFrames === 1 || arm.smoothedElbowAngle === null
    let skipLoweringVelocity = isPostDropoutTransition

    if (consecutiveReliableFrames === 1) {
      arm.pendingGlitchRawAngle = null
      arm.pendingGlitchTimestamp = null
    } else if (arm.smoothedElbowAngle !== null && arm.rawElbowAngle !== null) {
      if (arm.pendingGlitchRawAngle !== null) {
        const returnedNearStable =
          Math.abs(rawElbow - arm.rawElbowAngle) < options.maxPlausibleElbowJumpDeg
        if (returnedNearStable) {
          arm.pendingGlitchRawAngle = null
          arm.pendingGlitchTimestamp = null
          skipLoweringVelocity = true
        } else {
          const glitchDtSec =
            arm.pendingGlitchTimestamp !== null && timestamp > arm.pendingGlitchTimestamp
              ? (timestamp - arm.pendingGlitchTimestamp) / 1000
              : dtSec
          const consistentNewPose = !isImplausibleElbowJump(
            rawElbow - arm.pendingGlitchRawAngle,
            glitchDtSec,
          )
          if (consistentNewPose) {
            arm.pendingGlitchRawAngle = null
            arm.pendingGlitchTimestamp = null
            reinitSmoothing = true
            skipLoweringVelocity = true
          } else {
            arm.pendingGlitchRawAngle = rawElbow
            arm.pendingGlitchTimestamp = timestamp
            if (arm.activeRep) {
              arm.activeRep.fastLoweringStreak = 0
            }
            return false
          }
        }
      } else if (isImplausibleElbowJump(rawElbow - arm.rawElbowAngle, dtSec)) {
        arm.pendingGlitchRawAngle = rawElbow
        arm.pendingGlitchTimestamp = timestamp
        if (arm.activeRep) {
          arm.activeRep.fastLoweringStreak = 0
        }
        return false
      }
    }

    arm.previousRawElbowAngle = arm.rawElbowAngle
    arm.rawElbowAngle = rawElbow
    const rawElbowDelta =
      arm.previousRawElbowAngle !== null ? rawElbow - arm.previousRawElbowAngle : 0

    const alpha = reinitSmoothing ? 1 : options.smoothingAlpha

    arm.previousSmoothedElbowAngle = arm.smoothedElbowAngle
    arm.smoothedElbowAngle =
      arm.smoothedElbowAngle === null
        ? rawElbow
        : alpha * rawElbow + (1 - alpha) * arm.smoothedElbowAngle

    const elbowDelta =
      arm.previousSmoothedElbowAngle !== null
        ? arm.smoothedElbowAngle - arm.previousSmoothedElbowAngle
        : 0

    let repCompletedOnSide = false

    if (arm.phase === BICEP_CURL_PHASES.RETURN_TO_START) {
      if (arm.smoothedElbowAngle <= options.curlStartElbowAngle && elbowDelta <= -0.5) {
        arm.phase = BICEP_CURL_PHASES.CURLING
        arm.awaitingCurlMotion = false
        arm.activeRep = createEmptyRepAccumulator(
          side,
          timestamp,
          frameIndex,
          baselineTrunkLean,
        )
        patternStats.incompleteCurl.activeNow = false
      } else {
        arm.phase = BICEP_CURL_PHASES.STARTING
      }
    } else if (arm.phase === BICEP_CURL_PHASES.STARTING) {
      if (arm.awaitingCurlMotion && arm.smoothedElbowAngle >= options.startingElbowAngle) {
        arm.awaitingCurlMotion = false
      }
      const canEnterCurl = arm.awaitingCurlMotion
        ? arm.smoothedElbowAngle <= options.curlStartElbowAngle &&
          isUpwardCurlMotion(elbowDelta, dtSec)
        : arm.smoothedElbowAngle <= options.curlStartElbowAngle

      if (canEnterCurl) {
        arm.curlConditionStreak += 1
        if (arm.curlConditionStreak >= options.minTransitionFrames) {
          arm.phase = BICEP_CURL_PHASES.CURLING
          arm.awaitingCurlMotion = false
          arm.activeRep = createEmptyRepAccumulator(
            side,
            timestamp,
            frameIndex,
            baselineTrunkLean,
          )
          patternStats.incompleteCurl.activeNow = false
          arm.curlConditionStreak = 0
        }
      } else {
        arm.curlConditionStreak = 0
      }
    }

    if (
      arm.activeRep &&
      (arm.phase === BICEP_CURL_PHASES.CURLING ||
        arm.phase === BICEP_CURL_PHASES.TOP ||
        arm.phase === BICEP_CURL_PHASES.LOWERING)
    ) {
      const rep = arm.activeRep
      rep.frames += 1
      rep.minElbowAngle = Math.min(rep.minElbowAngle, arm.smoothedElbowAngle)

      if (side === 'left' && kinematics.elbowAngles.left !== null) {
        rep.minLeftElbowAngle = Math.min(rep.minLeftElbowAngle, kinematics.elbowAngles.left)
      }
      if (side === 'right' && kinematics.elbowAngles.right !== null) {
        rep.minRightElbowAngle = Math.min(rep.minRightElbowAngle, kinematics.elbowAngles.right)
      }

      overallMinElbowAngle =
        overallMinElbowAngle === null
          ? rep.minElbowAngle
          : Math.min(overallMinElbowAngle, rep.minElbowAngle)

      evaluateArmActiveFramePatterns(
        side,
        arm,
        kinematics,
        elbowDelta,
        dtSec,
        skipLoweringVelocity,
      )

      if (arm.phase === BICEP_CURL_PHASES.CURLING) {
        const isTopContracted =
          arm.smoothedElbowAngle <= options.topElbowThreshold && elbowDelta >= -2
        const hasPartialReversal =
          rep.minElbowAngle <= options.validRepPeakElbowAngle &&
          arm.smoothedElbowAngle - rep.minElbowAngle >= options.reversalDeltaDeg

        if (
          arm.smoothedElbowAngle >= options.startingElbowAngle &&
          rep.minElbowAngle > options.validRepPeakElbowAngle
        ) {
          arm.phase = BICEP_CURL_PHASES.STARTING
          resetArmState(side)
        } else if (isTopContracted || hasPartialReversal) {
          arm.topConditionStreak += 1
          if (arm.topConditionStreak >= options.minTransitionFrames) {
            arm.phase = BICEP_CURL_PHASES.TOP
            arm.topConditionStreak = 0
            if (rep.minElbowAngle > options.sufficientCurlElbowAngle && hasPartialReversal) {
              patternStats.incompleteCurl.activeNow = true
            }
          }
        } else {
          arm.topConditionStreak = 0
        }
      } else if (arm.phase === BICEP_CURL_PHASES.TOP) {
        const isLoweringFromTop =
          arm.smoothedElbowAngle - rep.minElbowAngle >= options.loweringStartDeltaDeg &&
          elbowDelta >= 0.5
        const jumpedToStart = arm.smoothedElbowAngle >= options.startingElbowAngle

        if (isLoweringFromTop || jumpedToStart) {
          if (rep.pendingLoweringTimestamp === null) {
            rep.pendingLoweringTimestamp = timestamp
          }
          if (!skipLoweringVelocity && dtSec > 0 && elbowDelta > 0) {
            rep.pendingLoweringSamples.push({
              delta: elbowDelta,
              speed: elbowDelta / dtSec,
            })
          }
          arm.loweringConditionStreak += 1
          if (arm.loweringConditionStreak >= options.minTransitionFrames || jumpedToStart) {
            arm.phase = BICEP_CURL_PHASES.LOWERING
            rep.loweringStartTimestamp = rep.pendingLoweringTimestamp ?? timestamp
            rep.loweringStartElbowAngle = arm.smoothedElbowAngle
            rep.maxLoweringElbowAngle = arm.smoothedElbowAngle
            rep.lastActiveLoweringTimestamp = timestamp
            rep.loweringPauseStartTimestamp = null
            rep.loweringPauseAnchorElbow = arm.smoothedElbowAngle
            for (const sample of rep.pendingLoweringSamples) {
              rep.loweringSpeeds.push(sample.speed)
              rep.loweringTotalDelta += sample.delta
              rep.maxLoweringStepDelta = Math.max(rep.maxLoweringStepDelta, sample.delta)
              rep.maxLoweringSpeedDegPerSec = Math.max(
                rep.maxLoweringSpeedDegPerSec,
                sample.speed,
              )
              if (sample.speed > options.maxLoweringSpeedDegPerSec) {
                rep.fastLoweringStreak += 1
                if (rep.fastLoweringStreak >= options.minPatternFrames) {
                  rep.fastLoweringFrames += 1
                  const roundedSpeed = roundTo(sample.speed, 1)
                  patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec =
                    patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec === null
                      ? roundedSpeed
                      : Math.max(
                          patternStats.uncontrolledLowering.maxLoweringSpeedDegPerSec,
                          roundedSpeed,
                        )
                }
              } else {
                rep.fastLoweringStreak = 0
              }
            }
            rep.pendingLoweringSamples = []
            arm.loweringConditionStreak = 0
            if (rep.minElbowAngle > options.sufficientCurlElbowAngle) {
              patternStats.incompleteCurl.activeNow = true
            }
          }
        } else {
          rep.pendingLoweringTimestamp = null
          rep.pendingLoweringSamples = []
          arm.loweringConditionStreak = 0
        }
      } else if (arm.phase === BICEP_CURL_PHASES.LOWERING) {
        rep.maxLoweringElbowAngle =
          rep.maxLoweringElbowAngle === null
            ? arm.smoothedElbowAngle
            : Math.max(rep.maxLoweringElbowAngle, arm.smoothedElbowAngle)

        if (rep.loweringPauseAnchorElbow === null) {
          rep.loweringPauseAnchorElbow = arm.smoothedElbowAngle
          rep.lastActiveLoweringTimestamp = timestamp
        } else if (
          Math.abs(arm.smoothedElbowAngle - rep.loweringPauseAnchorElbow) >
          options.loweringPauseBandDeg
        ) {
          if (arm.smoothedElbowAngle > rep.loweringPauseAnchorElbow) {
            rep.lastActiveLoweringTimestamp = timestamp
          }
          rep.loweringPauseAnchorElbow = arm.smoothedElbowAngle
          rep.loweringPauseStartTimestamp = null
        } else if (rep.loweringPauseStartTimestamp === null) {
          rep.loweringPauseStartTimestamp = timestamp
        }

        const pauseDurationMs =
          rep.loweringPauseStartTimestamp !== null
            ? timestamp - rep.loweringPauseStartTimestamp
            : 0

        const isNearTopBounce =
          elbowDelta <= -3 && arm.smoothedElbowAngle < options.topElbowThreshold
        const upwardExcursionFromLowered =
          rep.maxLoweringElbowAngle !== null
            ? rep.maxLoweringElbowAngle - arm.smoothedElbowAngle
            : 0
        const hasRecurlVelocity =
          arm.smoothedElbowAngle <= options.curlStartElbowAngle &&
          rawElbowDelta <= 0 &&
          isUpwardCurlMotion(elbowDelta, dtSec)
        const hasRecurlExcursion =
          arm.smoothedElbowAngle < options.startingElbowAngle &&
          upwardExcursionFromLowered >= options.recurlExcursionDeg &&
          rawElbowDelta <= 0 &&
          elbowDelta <= -0.5

        if (hasRecurlVelocity || hasRecurlExcursion) {
          rep.recurlStreak += 1
        } else {
          rep.recurlStreak = 0
        }
        const isStartingNewCurl = rep.recurlStreak >= options.minTransitionFrames

        if (isNearTopBounce || isStartingNewCurl) {
          const startedFreshAttempt =
            !isNearTopBounce &&
            arm.smoothedElbowAngle >= options.freshRecurlMinElbowAngle &&
            rep.minElbowAngle <= options.validRepPeakElbowAngle
          arm.phase = BICEP_CURL_PHASES.CURLING
          arm.startingConditionStreak = 0
          if (startedFreshAttempt) {
            const freshRep = createEmptyRepAccumulator(
              side,
              timestamp,
              frameIndex,
              baselineTrunkLean,
            )
            freshRep.frames = 1
            freshRep.minElbowAngle = arm.smoothedElbowAngle
            if (side === 'left' && kinematics.elbowAngles.left !== null) {
              freshRep.minLeftElbowAngle = kinematics.elbowAngles.left
            }
            if (side === 'right' && kinematics.elbowAngles.right !== null) {
              freshRep.minRightElbowAngle = kinematics.elbowAngles.right
            }
            arm.activeRep = freshRep
            patternStats.incompleteCurl.activeNow = false
            patternStats.uncontrolledLowering.currentStreak = 0
            patternStats.uncontrolledLowering.activeNow = false
            evaluateArmActiveFramePatterns(
        side,
        arm,
        kinematics,
        elbowDelta,
        dtSec,
        skipLoweringVelocity,
      )
          } else {
            resetLoweringAccumulators(rep)
          }
        } else if (arm.smoothedElbowAngle >= options.startingElbowAngle) {
          if (rep.returnStartTimestamp === null) {
            rep.returnStartTimestamp = timestamp
          }
          arm.startingConditionStreak += 1
          const repEndTimestamp = rep.returnStartTimestamp ?? timestamp
          const repDurationElapsed =
            typeof rep.startTimestamp === 'number' &&
            repEndTimestamp - rep.startTimestamp >= options.minRepDurationMs
          const enoughFrames = rep.frames >= options.minRepFrames
          const settledAtStart =
            arm.startingConditionStreak >= options.minTransitionFrames ||
            arm.smoothedElbowAngle >= options.startingElbowAngle + 4

          if (settledAtStart) {
            const reachedFullCurl = rep.minElbowAngle <= options.sufficientCurlElbowAngle
            const reachedPartialCurl = rep.minElbowAngle <= options.validRepPeakElbowAngle

            if (repDurationElapsed && enoughFrames && reachedFullCurl) {
              const { countedNewRep } = recordCompletedArmRep(side, rep, timestamp)
              if (countedNewRep) {
                repCompletedOnSide = true
              }
              arm.phase = BICEP_CURL_PHASES.RETURN_TO_START
              resetArmState(side)
            } else {
              if (
                repDurationElapsed &&
                enoughFrames &&
                reachedPartialCurl &&
                !reachedFullCurl
              ) {
                recordIncompleteAttempt(rep.minElbowAngle, timestamp)
              }
              arm.phase = BICEP_CURL_PHASES.STARTING
              resetArmState(side)
            }
          }
        } else if (
          arm.smoothedElbowAngle >= options.restingReturnElbowAngle &&
          pauseDurationMs >= options.loweringPauseCompleteMs
        ) {
          const effectiveEndTs =
            rep.lastActiveLoweringTimestamp ?? rep.loweringPauseStartTimestamp ?? timestamp
          const repDurationElapsed =
            typeof rep.startTimestamp === 'number' &&
            effectiveEndTs - rep.startTimestamp >= options.minRepDurationMs
          const enoughFrames = rep.frames >= options.minRepFrames
          const reachedFullCurl = rep.minElbowAngle <= options.sufficientCurlElbowAngle
          const reachedPartialCurl = rep.minElbowAngle <= options.validRepPeakElbowAngle

          if (repDurationElapsed && enoughFrames && reachedFullCurl) {
            const { countedNewRep } = recordCompletedArmRep(side, rep, effectiveEndTs)
            if (countedNewRep) {
              repCompletedOnSide = true
            }
            arm.phase = BICEP_CURL_PHASES.RETURN_TO_START
            resetArmState(side)
          } else {
            if (
              repDurationElapsed &&
              enoughFrames &&
              reachedPartialCurl &&
              !reachedFullCurl
            ) {
              recordIncompleteAttempt(rep.minElbowAngle, effectiveEndTs)
            }
            arm.phase = BICEP_CURL_PHASES.STARTING
            resetArmState(side)
          }
        } else if (pauseDurationMs >= options.loweringStallResetMs) {
          arm.phase = BICEP_CURL_PHASES.STARTING
          resetArmState(side, { awaitingCurlMotion: true })
        } else {
          arm.startingConditionStreak = 0
          rep.returnStartTimestamp = null
        }
      }
    }

    return repCompletedOnSide
  }

  function getOverallPhase() {
    let chosen = BICEP_CURL_PHASES.STARTING
    let bestPriority = 0
    for (const side of ARM_SIDES) {
      const p = arms[side].phase
      const priority = PHASE_DISPLAY_PRIORITY[p] ?? 0
      if (priority > bestPriority) {
        bestPriority = priority
        chosen = p
      }
    }
    return chosen
  }

  function getSmoothedSummaryElbow() {
    const activeSmoothed = ARM_SIDES.filter((s) => arms[s].activeRep !== null)
      .map((s) => arms[s].smoothedElbowAngle)
      .filter((v) => typeof v === 'number' && Number.isFinite(v))
    if (activeSmoothed.length > 0) {
      return roundTo(Math.min(...activeSmoothed), 1)
    }
    return averageFinite([arms.left.smoothedElbowAngle, arms.right.smoothedElbowAngle])
  }

  function getMinThisRep() {
    const mins = ARM_SIDES.filter(
      (s) => arms[s].activeRep && Number.isFinite(arms[s].activeRep.minElbowAngle),
    ).map((s) => arms[s].activeRep.minElbowAngle)
    return mins.length > 0 ? roundTo(Math.min(...mins), 1) : null
  }

  function buildOutput(timestamp, repCompletedThisFrame = false) {
    const detectedPatterns = buildPatternDefinitions(
      patternStats,
      repCount,
      options.minPatternFrames,
    )
    const currentPhase = getOverallPhase()

    return {
      exerciseId: options.exerciseId,
      exerciseName: options.exerciseName,
      timestamp: typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : null,
      currentPhase,
      phaseLabel: BICEP_CURL_PHASE_LABELS[currentPhase] || 'Unknown Phase',
      elbowAngles: {
        left: latestKinematics.elbowAngles.left,
        right: latestKinematics.elbowAngles.right,
        average: latestKinematics.elbowAngles.average,
        smoothed: getSmoothedSummaryElbow(),
        minThisRep: getMinThisRep(),
        minOverall: overallMinElbowAngle !== null ? roundTo(overallMinElbowAngle, 1) : null,
        unit: '°',
      },
      upperArmAngles: {
        left: latestKinematics.upperArmAngles.left,
        right: latestKinematics.upperArmAngles.right,
        average: latestKinematics.upperArmAngles.average,
        unit: '°',
      },
      trunkLeanAngle: latestKinematics.trunkLeanAngle,
      repCount,
      correctRepCount,
      repCompletedThisFrame,
      lastCompletedRep,
      repHistory: [...repHistory],
      detectedPatterns,
      confidence: latestKinematics.visibility,
      disclaimer: BICEP_CURL_DISCLAIMER,
    }
  }

  /**
   * Processes one `{ timestamp, landmarks }` frame from `PoseCamera` or `PoseVideo`.
   */
  function processFrame(payload) {
    const timestamp =
      payload && typeof payload.timestamp === 'number' && Number.isFinite(payload.timestamp)
        ? payload.timestamp
        : frameIndex * 33.33
    const landmarks = payload?.landmarks

    frameIndex += 1
    const kinematics = extractBicepCurlKinematics(landmarks, {
      minVisibility: options.minVisibility,
      requireBothArms: options.requireBothArms,
      requireInFrame: options.requireInFrame,
      use3D: options.use3D,
      aspectRatio: options.aspectRatio,
    })
    const leftElbow = kinematics.elbowAngles.left
    const rightElbow = kinematics.elbowAngles.right

    if (
      !kinematics.visibility.isReliable ||
      leftElbow === null ||
      rightElbow === null
    ) {
      latestKinematics = {
        ...latestKinematics,
        visibility: kinematics.visibility,
      }
      consecutiveReliableFrames = 0
      return buildOutput(timestamp, false)
    }

    const isUprightPosture =
      kinematics.trunkLeanAngle !== null &&
      kinematics.trunkLeanAngle <= options.maxUprightTrunkLeanAngle

    if (!isUprightPosture) {
      nonUprightFrames += 1
      consecutiveReliableFrames = 0
      latestKinematics = {
        ...latestKinematics,
        visibility: kinematics.visibility,
      }
      for (const side of ARM_SIDES) {
        const arm = arms[side]
        arm.curlConditionStreak = 0
        if (arm.activeRep === null || nonUprightFrames >= options.minTransitionFrames) {
          arm.phase = BICEP_CURL_PHASES.STARTING
          resetArmState(side)
        }
      }
      refreshActivePatternFlags()
      return buildOutput(timestamp, false)
    }

    nonUprightFrames = 0
    latestKinematics = kinematics

    const dtSec =
      lastValidTimestamp !== null && timestamp > lastValidTimestamp
        ? (timestamp - lastValidTimestamp) / 1000
        : 0

    consecutiveReliableFrames += 1
    lastValidTimestamp = timestamp

    if (
      arms.left.phase === BICEP_CURL_PHASES.STARTING &&
      arms.right.phase === BICEP_CURL_PHASES.STARTING &&
      arms.left.curlConditionStreak === 0 &&
      arms.right.curlConditionStreak === 0 &&
      (arms.left.smoothedElbowAngle === null ||
        arms.left.smoothedElbowAngle >= options.startingElbowAngle) &&
      (arms.right.smoothedElbowAngle === null ||
        arms.right.smoothedElbowAngle >= options.startingElbowAngle) &&
      kinematics.trunkLeanAngle !== null &&
      kinematics.trunkLeanAngle <= options.maxTrunkLeanAngle
    ) {
      baselineTrunkLean =
        baselineTrunkLean === null
          ? kinematics.trunkLeanAngle
          : 0.2 * kinematics.trunkLeanAngle + 0.8 * baselineTrunkLean
    }

    const leftCompleted = processArmFrame('left', leftElbow, kinematics, timestamp, dtSec)
    const rightCompleted = processArmFrame('right', rightElbow, kinematics, timestamp, dtSec)
    refreshActivePatternFlags()

    return buildOutput(timestamp, leftCompleted || rightCompleted)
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
export function analyzeBicepCurlSequence(frames, options = {}) {
  const analyzer = createBicepCurlAnalyzer(options)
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
 * Maps Bicep Curl analysis output into MoveMate's canonical `AssessmentResult`
 * contract (`integrationContracts.js`).
 */
export function buildBicepCurlIntegrationResult(
  analysis,
  { mode = ASSESSMENT_MODE.LIVE_WEBCAM, id = null } = {},
) {
  const base = createEmptyAssessmentResult(
    analysis?.exerciseId || 'bicep_curl',
    analysis?.exerciseName || 'Bicep Curl Assessment',
    mode,
  )

  if (!analysis) {
    return { ...base, correctRepCount: 0 }
  }

  const minElbow = Number.isFinite(analysis.elbowAngles?.minOverall)
    ? analysis.elbowAngles.minOverall
    : Number.isFinite(analysis.elbowAngles?.average)
      ? analysis.elbowAngles.average
      : null
  const leftElbow = analysis.elbowAngles?.left
  const rightElbow = analysis.elbowAngles?.right
  const leftUpperArm = analysis.upperArmAngles?.left
  const rightUpperArm = analysis.upperArmAngles?.right
  const trunkLean = analysis.trunkLeanAngle

  const jointAngles = [
    {
      id: 'left-elbow-angle',
      label: 'Left Elbow Angle',
      angle: leftElbow,
      unit: '°',
      targetRange: '≤ 68° at top',
      status:
        leftElbow === null
          ? 'pending'
          : leftElbow <= 68
            ? 'optimal'
            : leftElbow <= 95
              ? 'caution'
              : 'pending',
      side: 'Left',
    },
    {
      id: 'right-elbow-angle',
      label: 'Right Elbow Angle',
      angle: rightElbow,
      unit: '°',
      targetRange: '≤ 68° at top',
      status:
        rightElbow === null
          ? 'pending'
          : rightElbow <= 68
            ? 'optimal'
            : rightElbow <= 95
              ? 'caution'
              : 'pending',
      side: 'Right',
    },
    {
      id: 'min-elbow-flexion',
      label: 'Peak Curl Elbow Angle',
      angle: minElbow,
      unit: '°',
      targetRange: '≤ 68°',
      status:
        minElbow === null
          ? 'pending'
          : minElbow <= 68
            ? 'optimal'
            : minElbow <= 90
              ? 'caution'
              : 'risk',
      side: 'Bilateral',
    },
    {
      id: 'left-upper-arm-angle',
      label: 'Left Upper-Arm Stability',
      angle: leftUpperArm,
      unit: '°',
      targetRange: '≤ 35° from torso',
      status:
        leftUpperArm === null
          ? 'pending'
          : leftUpperArm <= 35
            ? 'optimal'
            : 'caution',
      side: 'Left',
    },
    {
      id: 'right-upper-arm-angle',
      label: 'Right Upper-Arm Stability',
      angle: rightUpperArm,
      unit: '°',
      targetRange: '≤ 35° from torso',
      status:
        rightUpperArm === null
          ? 'pending'
          : rightUpperArm <= 35
            ? 'optimal'
            : 'caution',
      side: 'Right',
    },
    {
      id: 'trunk-lean-angle',
      label: 'Upper-Body Torso Lean',
      angle: trunkLean,
      unit: '°',
      targetRange: '≤ 20°',
      status:
        trunkLean === null
          ? 'pending'
          : trunkLean <= 20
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
      id: 'bicep-rep-summary',
      title: `${repTotal} Bicep Curl Repetition${repTotal === 1 ? '' : 's'} Completed (${correctReps} Correct)`,
      description:
        minElbow !== null
          ? `Peak recorded elbow flexion reached ${minElbow}° across ${repTotal} total rep(s) (${correctReps} clean rep(s)).`
          : 'Awaiting reliable arm landmark frames for full kinematic summary.',
      severity: repTotal > 0 && patterns.length === 0 ? 'optimal' : 'moderate',
      bodyRegion: 'Upper Body',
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
    id: id || `bicep_curl-${Date.now()}`,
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
        ? `Screened ${repTotal} bicep curl repetition(s) (${correctReps} with clean form) and flagged ${patterns.length} form issue(s). ${BICEP_CURL_DISCLAIMER}`
        : `Screened ${repTotal} bicep curl repetition(s) (${correctReps} with clean form) with good curl control. ${BICEP_CURL_DISCLAIMER}`,
    isIncomplete,
    incompleteReason: isIncomplete ? analysis.confidence?.message || '' : '',
    observations,
    jointAngles,
    identifiedIssues,
    recommendations: [],
  }
}

/**
 * Generates live UI feedback items for Bicep Curls without emitting unreliable
 * form cues when landmark visibility is insufficient.
 */
export function createLiveFeedbackFromBicepCurlAnalysis(analysis) {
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
      message: analysis.confidence?.message || 'Move into the camera view.',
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
      elbow_drift: 'Keep your elbows close to your body.',
      body_swing: 'Avoid swinging your upper body.',
      incomplete_curl: 'Complete the curling movement.',
      uncontrolled_lowering: 'Lower your arms in a controlled manner.',
    }
    const primaryIssue = rep.patterns[0]
    items.push({
      id: `bicep-rep-${rep.repNumber}`,
      severity: rep.isCorrect ? 'good' : 'warning',
      metric: `Rep ${rep.repNumber}`,
      message: rep.isCorrect
        ? `Good curl! (Rep ${rep.repNumber}, min elbow ${rep.minElbowAngle}°)`
        : issueMessageMap[primaryIssue] ||
          `Rep ${rep.repNumber} completed with form adjustments needed.`,
      timestamp: timeLabel,
    })
  }

  return items
}
