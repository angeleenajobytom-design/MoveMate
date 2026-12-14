import { DEFAULT_VISIBILITY_THRESHOLD } from '../constants/poseLandmarks.js'
import {
  ASSESSMENT_MODE,
  createEmptyAssessmentResult,
} from '../contracts/integrationContracts.js'
import { averageFinite, extractSquatKinematics } from './poseGeometry.js'

export const SQUAT_PHASES = Object.freeze({
  STANDING: 'standing',
  DESCENDING: 'descending',
  BOTTOM: 'bottom',
  ASCENDING: 'ascending',
  RETURN_TO_STANDING: 'return_to_standing',
})

export const SQUAT_PHASE_LABELS = Object.freeze({
  [SQUAT_PHASES.STANDING]: 'Standing Position',
  [SQUAT_PHASES.DESCENDING]: 'Descending Phase',
  [SQUAT_PHASES.BOTTOM]: 'Bottom Squat Position',
  [SQUAT_PHASES.ASCENDING]: 'Ascending Phase',
  [SQUAT_PHASES.RETURN_TO_STANDING]: 'Return to Standing Position',
})

export const SQUAT_DISCLAIMER =
  'This movement screen highlights potentially risky movement patterns for form feedback and does not diagnose conditions or predict injuries.'

export const DEFAULT_SQUAT_OPTIONS = Object.freeze({
  exerciseId: 'squat',
  exerciseName: 'Squat Assessment',
  minVisibility: DEFAULT_VISIBILITY_THRESHOLD,
  use3D: false,
  aspectRatio: 1,
  smoothingAlpha: 0.45,
  standingKneeAngle: 158,
  descentStartKneeAngle: 150,
  bottomKneeThreshold: 112,
  validRepPeakKneeAngle: 138,
  sufficientDepthKneeAngle: 105,
  reversalDeltaDeg: 5,
  ascentStartDeltaDeg: 7,
  minTransitionFrames: 2,
  minRepDurationMs: 250,
  minRepFrames: 4,
  valgusKneeToAnkleRatio: 0.78,
  medialDeviationThreshold: 0.12,
  asymmetryAngleThreshold: 12,
  pelvicShiftThreshold: 0.14,
  trunkLeanThreshold: 45,
  minPatternFrames: 2,
})

function roundTo(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function createEmptyRepAccumulator(startTimestamp, startFrameIndex) {
  return {
    startTimestamp,
    startFrameIndex,
    frames: 0,
    minKneeAngle: Infinity,
    minHipAngle: Infinity,
    minLeftKneeAngle: Infinity,
    minRightKneeAngle: Infinity,
    minLeftHipAngle: Infinity,
minRightHipAngle: Infinity,
    maxTrunkLeanAngle: -Infinity,
    maxHipKneeDepthDelta: -Infinity,
    minKneeToAnkleRatio: Infinity,
    maxLeftMedialDeviation: -Infinity,
    maxRightMedialDeviation: -Infinity,
    maxKneeAsymmetry: -Infinity,
    maxHipAsymmetry: -Infinity,
    maxPelvicShift: -Infinity,
    valgusFrames: 0,
    asymmetryFrames: 0,
    trunkLeanFrames: 0,
    frontalObservableFrames: 0,
    bilateralFrames: 0,
    asymmetrySideNote: null,
    valgusSideNote: null,
  }
}

function buildPatternDefinitions(stats, totalRepsCompleted, minPatternFrames) {
  const patterns = []
  const denom = Math.max(totalRepsCompleted, 1)

  if (stats.inwardKnee.activeNow || stats.inwardKnee.affectedReps > 0) {
    const count = stats.inwardKnee.affectedReps
    const side = stats.inwardKnee.lastSide || 'Bilateral'
    const ratioStr =
      stats.inwardKnee.worstKneeToAnkleRatio !== null
        ? ` (minimum knee-to-ankle span ratio ${stats.inwardKnee.worstKneeToAnkleRatio})`
        : ''
    patterns.push({
      id: 'inward_knee_movement',
      type: 'inward_knee_movement',
      title: 'Inward Knee Movement (Medial Collapse)',
      description: `Observed inward knee tracking toward the midline during squat loading${ratioStr}. Maintaining knee alignment over the midfoot may reduce unnecessary joint stress.`,
      severity:
        stats.inwardKnee.worstKneeToAnkleRatio !== null &&
        stats.inwardKnee.worstKneeToAnkleRatio < 0.68
          ? 'high'
          : 'moderate',
      bodyRegion: 'Knees',
      side,
      activeNow: stats.inwardKnee.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current movement',
      metrics: {
        worstKneeToAnkleRatio: stats.inwardKnee.worstKneeToAnkleRatio,
        maxMedialDeviation: stats.inwardKnee.maxMedialDeviation,
        thresholdRatio: stats.inwardKnee.thresholdRatio,
      },
    })
  }

  if (stats.insufficientDepth.activeNow || stats.insufficientDepth.affectedReps > 0) {
    const count = stats.insufficientDepth.affectedReps
    const shallowest = stats.insufficientDepth.shallowestMinKneeAngle
    patterns.push({
      id: 'insufficient_depth',
      type: 'insufficient_depth',
      title: 'Insufficient Squat Depth',
      description: `Squat descent stopped above target parallel depth${
        shallowest !== null ? ` (minimum knee angle ${shallowest}° vs target ≤ ${stats.insufficientDepth.targetKneeAngle}°)` : ''
      }.`,
      severity: shallowest !== null && shallowest > 122 ? 'high' : 'moderate',
      bodyRegion: 'Hips & Knees',
      side: 'Bilateral',
      activeNow: stats.insufficientDepth.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current repetition',
      metrics: {
        shallowestMinKneeAngle: shallowest,
        targetKneeAngle: stats.insufficientDepth.targetKneeAngle,
      },
    })
  }

  if (stats.asymmetry.activeNow || stats.asymmetry.affectedReps > 0) {
    const count = stats.asymmetry.affectedReps
    const maxDiff = stats.asymmetry.maxAngleDifference
    const sideNote = stats.asymmetry.sideNote ? ` (${stats.asymmetry.sideNote})` : ''
    patterns.push({
      id: 'left_right_asymmetry',
      type: 'left_right_asymmetry',
      title: 'Left-Right Movement Asymmetry',
      description: `Detected uneven left-to-right joint angles or lateral hip shift during the squat${sideNote}${
        maxDiff !== null ? ` with up to ${maxDiff}° difference` : ''
      }.`,
      severity: maxDiff !== null && maxDiff >= 20 ? 'high' : 'moderate',
      bodyRegion: 'Hips & Knees',
      side: 'Bilateral',
      activeNow: stats.asymmetry.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current movement',
      metrics: {
        maxAngleDifference: maxDiff,
        maxPelvicShift: stats.asymmetry.maxPelvicShift,
      },
    })
  }

  if (
    (stats.trunkLean.activeNow && stats.trunkLean.currentStreak >= minPatternFrames) ||
    stats.trunkLean.affectedReps > 0
  ) {
    const count = stats.trunkLean.affectedReps
    patterns.push({
      id: 'forward_trunk_lean',
      type: 'forward_trunk_lean',
      title: 'Pronounced Forward Trunk Lean',
      description: `Torso tilted notably forward relative to vertical${
        stats.trunkLean.maxTrunkLean !== null
          ? ` (up to ${stats.trunkLean.maxTrunkLean}°)`
          : ''
      } during descent or bottom position.`,
      severity:
        stats.trunkLean.maxTrunkLean !== null && stats.trunkLean.maxTrunkLean > 55
          ? 'high'
          : 'moderate',
      bodyRegion: 'Trunk',
      side: 'Midline',
      activeNow: stats.trunkLean.activeNow,
      affectedReps: count,
      frequency:
        totalRepsCompleted > 0
          ? `Observed in ${count} of ${denom} rep${denom === 1 ? '' : 's'}`
          : 'Observed in current movement',
      metrics: {
        maxTrunkLean: stats.trunkLean.maxTrunkLean,
      },
    })
  }

  return patterns
}

/**
 * Creates a stateful squat movement analyzer compatible with frame payloads from
 * both `PoseCamera` and `PoseVideo`: `{ timestamp: number, landmarks: Landmark[] }`.
 */
export function createSquatAnalyzer(userOptions = {}) {
  const options = { ...DEFAULT_SQUAT_OPTIONS, ...userOptions }

  let frameIndex = 0
  let currentPhase = SQUAT_PHASES.STANDING
  let repCount = 0
  let smoothedKneeAngle = null
  let smoothedHipAngle = null
  let previousSmoothedKneeAngle = null
  let lastValidTimestamp = null
  let lastRepCompletedTimestamp = -Infinity
  let consecutiveReliableFrames = 0

  let descentConditionStreak = 0
  let bottomConditionStreak = 0
  let ascentConditionStreak = 0
  let standingConditionStreak = 0

  let activeRep = null
  let lastCompletedRep = null
  const repHistory = []

  let overallMinKneeAngle = null
  let overallMinHipAngle = null
  let latestKinematics = extractSquatKinematics([])

  const patternStats = {
    inwardKnee: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      worstKneeToAnkleRatio: null,
      maxMedialDeviation: null,
      thresholdRatio: options.valgusKneeToAnkleRatio,
      lastSide: null,
    },
    insufficientDepth: {
      activeNow: false,
      affectedReps: 0,
      shallowestMinKneeAngle: null,
      targetKneeAngle: options.sufficientDepthKneeAngle,
    },
    asymmetry: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxAngleDifference: null,
      maxPelvicShift: null,
      sideNote: null,
    },
    trunkLean: {
      activeNow: false,
      currentStreak: 0,
      affectedReps: 0,
      maxTrunkLean: null,
    },
  }

  function resetActiveRepAccumulators() {
    activeRep = null
    descentConditionStreak = 0
    bottomConditionStreak = 0
    ascentConditionStreak = 0
    standingConditionStreak = 0
    patternStats.inwardKnee.activeNow = false
    patternStats.inwardKnee.currentStreak = 0
    patternStats.insufficientDepth.activeNow = false
    patternStats.asymmetry.activeNow = false
    patternStats.asymmetry.currentStreak = 0
    patternStats.trunkLean.activeNow = false
    patternStats.trunkLean.currentStreak = 0
  }

  function reset() {
    frameIndex = 0
    currentPhase = SQUAT_PHASES.STANDING
    repCount = 0
    smoothedKneeAngle = null
    smoothedHipAngle = null
    previousSmoothedKneeAngle = null
    lastValidTimestamp = null
    lastRepCompletedTimestamp = -Infinity
    consecutiveReliableFrames = 0
    lastCompletedRep = null
    repHistory.length = 0
    overallMinKneeAngle = null
    overallMinHipAngle = null
    latestKinematics = extractSquatKinematics([])

    patternStats.inwardKnee.worstKneeToAnkleRatio = null
    patternStats.inwardKnee.maxMedialDeviation = null
    patternStats.inwardKnee.affectedReps = 0
    patternStats.inwardKnee.lastSide = null

    patternStats.insufficientDepth.affectedReps = 0
    patternStats.insufficientDepth.shallowestMinKneeAngle = null

    patternStats.asymmetry.affectedReps = 0
    patternStats.asymmetry.maxAngleDifference = null
    patternStats.asymmetry.maxPelvicShift = null
    patternStats.asymmetry.sideNote = null

    patternStats.trunkLean.affectedReps = 0
    patternStats.trunkLean.maxTrunkLean = null

    resetActiveRepAccumulators()
  }

  function evaluateActiveFramePatterns(kinematics) {
    if (!activeRep) return

    const kneeVal = smoothedKneeAngle ?? kinematics.kneeAngles.average
    const isUnderLoad = kneeVal !== null && kneeVal < 145

    if (!isUnderLoad) {
      patternStats.inwardKnee.activeNow = false
      patternStats.inwardKnee.currentStreak = 0
      patternStats.asymmetry.activeNow = false
      patternStats.asymmetry.currentStreak = 0
      patternStats.trunkLean.activeNow = false
      patternStats.trunkLean.currentStreak = 0
      return
    }

    // 1. Inward knee movement (only evaluated when frontal plane is observable)
    if (kinematics.frontalAlignment.isObservable) {
      activeRep.frontalObservableFrames += 1
      const { kneeToAnkleRatio, leftMedialDeviation, rightMedialDeviation } =
        kinematics.frontalAlignment

      if (kneeToAnkleRatio !== null) {
        activeRep.minKneeToAnkleRatio = Math.min(
          activeRep.minKneeToAnkleRatio,
          kneeToAnkleRatio,
        )
      }
      if (leftMedialDeviation !== null) {
        activeRep.maxLeftMedialDeviation = Math.max(
          activeRep.maxLeftMedialDeviation,
          leftMedialDeviation,
        )
      }
      if (rightMedialDeviation !== null) {
        activeRep.maxRightMedialDeviation = Math.max(
          activeRep.maxRightMedialDeviation,
          rightMedialDeviation,
        )
      }

      const ratioTriggered =
        kneeToAnkleRatio !== null && kneeToAnkleRatio < options.valgusKneeToAnkleRatio
      const leftTriggered =
        leftMedialDeviation !== null &&
        leftMedialDeviation > options.medialDeviationThreshold
      const rightTriggered =
        rightMedialDeviation !== null &&
        rightMedialDeviation > options.medialDeviationThreshold

      if (ratioTriggered || leftTriggered || rightTriggered) {
        patternStats.inwardKnee.currentStreak += 1
        if (patternStats.inwardKnee.currentStreak >= options.minPatternFrames) {
          patternStats.inwardKnee.activeNow = true
          activeRep.valgusFrames += 1

          const sideLabel =
            leftTriggered && !rightTriggered
              ? 'Left'
              : rightTriggered && !leftTriggered
                ? 'Right'
                : 'Bilateral'
          activeRep.valgusSideNote = sideLabel
          patternStats.inwardKnee.lastSide = sideLabel

          if (kneeToAnkleRatio !== null) {
            patternStats.inwardKnee.worstKneeToAnkleRatio =
              patternStats.inwardKnee.worstKneeToAnkleRatio === null
                ? kneeToAnkleRatio
                : Math.min(patternStats.inwardKnee.worstKneeToAnkleRatio, kneeToAnkleRatio)
          }

          const frameMaxMedial = Math.max(
            leftMedialDeviation ?? -Infinity,
            rightMedialDeviation ?? -Infinity,
          )
          if (Number.isFinite(frameMaxMedial)) {
            patternStats.inwardKnee.maxMedialDeviation =
              patternStats.inwardKnee.maxMedialDeviation === null
                ? frameMaxMedial
                : Math.max(patternStats.inwardKnee.maxMedialDeviation, frameMaxMedial)
          }
        }
      } else {
        patternStats.inwardKnee.currentStreak = 0
        patternStats.inwardKnee.activeNow = false
      }
    }

    // 2. Left-right asymmetry (requires bilateral landmark visibility)
    if (kinematics.visibility.bilateralVisible) {
      activeRep.bilateralFrames += 1
      const { left: lKnee, right: rKnee } = kinematics.kneeAngles
      const { left: lHip, right: rHip } = kinematics.hipAngles

      const kneeDiff =
        lKnee !== null && rKnee !== null ? roundTo(Math.abs(lKnee - rKnee), 1) : null
      const hipDiff =
        lHip !== null && rHip !== null ? roundTo(Math.abs(lHip - rHip), 1) : null
      const pelvicShift = kinematics.frontalAlignment.isObservable
        ? kinematics.frontalAlignment.pelvicShift
        : null

      if (kneeDiff !== null) {
        activeRep.maxKneeAsymmetry = Math.max(activeRep.maxKneeAsymmetry, kneeDiff)
      }
      if (hipDiff !== null) {
        activeRep.maxHipAsymmetry = Math.max(activeRep.maxHipAsymmetry, hipDiff)
      }
      if (pelvicShift !== null) {
        activeRep.maxPelvicShift = Math.max(activeRep.maxPelvicShift, pelvicShift)
      }

      const angleAsymmetryTriggered =
        (kneeDiff !== null && kneeDiff >= options.asymmetryAngleThreshold) ||
        (hipDiff !== null && hipDiff >= options.asymmetryAngleThreshold)
      const shiftTriggered =
        pelvicShift !== null && pelvicShift >= options.pelvicShiftThreshold

      if (angleAsymmetryTriggered || shiftTriggered) {
        patternStats.asymmetry.currentStreak += 1
        if (patternStats.asymmetry.currentStreak >= options.minPatternFrames) {
          patternStats.asymmetry.activeNow = true
          activeRep.asymmetryFrames += 1

          const worstFrameDiff = Math.max(kneeDiff ?? 0, hipDiff ?? 0)
          if (worstFrameDiff > 0) {
            patternStats.asymmetry.maxAngleDifference =
              patternStats.asymmetry.maxAngleDifference === null
                ? worstFrameDiff
                : Math.max(patternStats.asymmetry.maxAngleDifference, worstFrameDiff)
          }
          if (pelvicShift !== null) {
            patternStats.asymmetry.maxPelvicShift =
              patternStats.asymmetry.maxPelvicShift === null
                ? pelvicShift
                : Math.max(patternStats.asymmetry.maxPelvicShift, pelvicShift)
          }

          if (lKnee !== null && rKnee !== null && Math.abs(lKnee - rKnee) >= 8) {
            const deeperSide = lKnee < rKnee ? 'left knee flexed deeper' : 'right knee flexed deeper'
            activeRep.asymmetrySideNote = deeperSide
            patternStats.asymmetry.sideNote = deeperSide
          }
        }
      } else {
        patternStats.asymmetry.currentStreak = 0
        patternStats.asymmetry.activeNow = false
      }
    }

    // 3. Forward trunk lean
    if (kinematics.trunkLeanAngle !== null) {
      activeRep.maxTrunkLeanAngle = Math.max(
        activeRep.maxTrunkLeanAngle,
        kinematics.trunkLeanAngle,
      )
      if (kinematics.trunkLeanAngle > options.trunkLeanThreshold) {
        patternStats.trunkLean.currentStreak += 1
        patternStats.trunkLean.activeNow =
          patternStats.trunkLean.currentStreak >= options.minPatternFrames
        if (patternStats.trunkLean.activeNow) {
          activeRep.trunkLeanFrames += 1
          patternStats.trunkLean.maxTrunkLean =
            patternStats.trunkLean.maxTrunkLean === null
              ? kinematics.trunkLeanAngle
              : Math.max(patternStats.trunkLean.maxTrunkLean, kinematics.trunkLeanAngle)
        }
      } else {
        patternStats.trunkLean.currentStreak = 0
        patternStats.trunkLean.activeNow = false
      }
    }
  }

  function finalizeCompletedRep(timestamp) {
    if (!activeRep) return null

    const minKnee = Number.isFinite(activeRep.minKneeAngle)
      ? roundTo(activeRep.minKneeAngle, 1)
      : null
    const minHip = Number.isFinite(activeRep.minHipAngle)
      ? roundTo(activeRep.minHipAngle, 1)
      : null
    const maxTrunkLean = Number.isFinite(activeRep.maxTrunkLeanAngle)
      ? roundTo(activeRep.maxTrunkLeanAngle, 1)
      : null
    const maxHipKneeDelta = Number.isFinite(activeRep.maxHipKneeDepthDelta)
      ? roundTo(activeRep.maxHipKneeDepthDelta, 4)
      : null

    const reachedDepthByAngle =
      minKnee !== null && minKnee <= options.sufficientDepthKneeAngle
    const reachedDepthByHipCrease =
      maxHipKneeDelta !== null && maxHipKneeDelta >= -0.02
    const hasInsufficientDepth =
      minKnee !== null && !reachedDepthByAngle && !reachedDepthByHipCrease

    const hadInwardKnee = activeRep.valgusFrames >= options.minPatternFrames
    const hadAsymmetry = activeRep.asymmetryFrames >= options.minPatternFrames
    const hadTrunkLean = activeRep.trunkLeanFrames >= options.minPatternFrames

    if (hadInwardKnee) {
      patternStats.inwardKnee.affectedReps += 1
    }
    if (hasInsufficientDepth) {
      patternStats.insufficientDepth.affectedReps += 1
      patternStats.insufficientDepth.activeNow = true
      if (minKnee !== null) {
        patternStats.insufficientDepth.shallowestMinKneeAngle =
          patternStats.insufficientDepth.shallowestMinKneeAngle === null
            ? minKnee
            : Math.max(patternStats.insufficientDepth.shallowestMinKneeAngle, minKnee)
      }
    }
    if (hadAsymmetry) {
      patternStats.asymmetry.affectedReps += 1
    }
    if (hadTrunkLean) {
      patternStats.trunkLean.affectedReps += 1
    }

    const repSummary = {
      repNumber: repCount,
      startTimestamp: activeRep.startTimestamp,
      endTimestamp: timestamp,
      durationMs:
        typeof timestamp === 'number' && typeof activeRep.startTimestamp === 'number'
          ? Math.max(0, Math.round(timestamp - activeRep.startTimestamp))
          : null,
      minKneeAngle: minKnee,
      minHipAngle: minHip,
      minLeftKneeAngle: Number.isFinite(activeRep.minLeftKneeAngle)
  ? roundTo(activeRep.minLeftKneeAngle, 1)
  : null,
minRightKneeAngle: Number.isFinite(activeRep.minRightKneeAngle)
  ? roundTo(activeRep.minRightKneeAngle, 1)
  : null,
minLeftHipAngle: Number.isFinite(activeRep.minLeftHipAngle)
  ? roundTo(activeRep.minLeftHipAngle, 1)
  : null,
minRightHipAngle: Number.isFinite(activeRep.minRightHipAngle)
  ? roundTo(activeRep.minRightHipAngle, 1)
  : null,
      maxTrunkLeanAngle: maxTrunkLean,
      minKneeToAnkleRatio: Number.isFinite(activeRep.minKneeToAnkleRatio)
        ? roundTo(activeRep.minKneeToAnkleRatio, 3)
        : null,
      maxKneeAsymmetry: Number.isFinite(activeRep.maxKneeAsymmetry)
        ? roundTo(activeRep.maxKneeAsymmetry, 1)
        : null,
      patterns: [
        ...(hadInwardKnee ? ['inward_knee_movement'] : []),
        ...(hasInsufficientDepth ? ['insufficient_depth'] : []),
        ...(hadAsymmetry ? ['left_right_asymmetry'] : []),
        ...(hadTrunkLean ? ['forward_trunk_lean'] : []),
      ],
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
      phaseLabel: SQUAT_PHASE_LABELS[currentPhase] || 'Unknown Phase',
      kneeAngles: {
        left: lastCompletedRep?.minLeftKneeAngle ?? latestKinematics.kneeAngles.left,
right: lastCompletedRep?.minRightKneeAngle ?? latestKinematics.kneeAngles.right,
        average: latestKinematics.kneeAngles.average,
        smoothed: smoothedKneeAngle !== null ? roundTo(smoothedKneeAngle, 1) : null,
        minThisRep:
          activeRep && Number.isFinite(activeRep.minKneeAngle)
            ? roundTo(activeRep.minKneeAngle, 1)
            : null,
        minOverall: overallMinKneeAngle !== null ? roundTo(overallMinKneeAngle, 1) : null,
        unit: '°',
      },
      hipAngles: {
        left: lastCompletedRep?.minLeftHipAngle ?? latestKinematics.hipAngles.left,
right: lastCompletedRep?.minRightHipAngle ?? latestKinematics.hipAngles.right,
        average: latestKinematics.hipAngles.average,
        smoothed: smoothedHipAngle !== null ? roundTo(smoothedHipAngle, 1) : null,
        minThisRep:
          activeRep && Number.isFinite(activeRep.minHipAngle)
            ? roundTo(activeRep.minHipAngle, 1)
            : null,
        minOverall: overallMinHipAngle !== null ? roundTo(overallMinHipAngle, 1) : null,
        unit: '°',
      },
      otherAngles: {
        leftAnkle: latestKinematics.ankleAngles.left,
        rightAnkle: latestKinematics.ankleAngles.right,
        averageAnkle: latestKinematics.ankleAngles.average,
        trunkLean: latestKinematics.trunkLeanAngle,
        unit: '°',
      },
      frontalAlignment: latestKinematics.frontalAlignment,
      repCount,
      repCompletedThisFrame,
      lastCompletedRep,
      repHistory: [...repHistory],
      detectedPatterns,
      confidence: latestKinematics.visibility,
      disclaimer: SQUAT_DISCLAIMER,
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
    const kinematics = extractSquatKinematics(landmarks, {
      minVisibility: options.minVisibility,
      use3D: options.use3D,
      aspectRatio: options.aspectRatio,
    })
    latestKinematics = kinematics

    const rawKnee = kinematics.kneeAngles.average
    const rawHip = kinematics.hipAngles.average

    // Pause phase progression cleanly when landmarks are missing or too low-visibility.
    if (!kinematics.visibility.isReliable || rawKnee === null) {
      consecutiveReliableFrames = 0
      return buildOutput(timestamp, false)
    }

    consecutiveReliableFrames += 1
    lastValidTimestamp = timestamp

    const alpha =
      consecutiveReliableFrames === 1 || smoothedKneeAngle === null
        ? 1
        : options.smoothingAlpha

    previousSmoothedKneeAngle = smoothedKneeAngle
    smoothedKneeAngle =
      smoothedKneeAngle === null
        ? rawKnee
        : alpha * rawKnee + (1 - alpha) * smoothedKneeAngle

    if (rawHip !== null) {
      smoothedHipAngle =
        smoothedHipAngle === null
          ? rawHip
          : alpha * rawHip + (1 - alpha) * smoothedHipAngle
    }

    const kneeDelta =
      previousSmoothedKneeAngle !== null
        ? smoothedKneeAngle - previousSmoothedKneeAngle
        : 0

    let repCompletedThisFrame = false

    // Transition return_to_standing -> standing on the subsequent frame once settled.
    if (currentPhase === SQUAT_PHASES.RETURN_TO_STANDING) {
      if (smoothedKneeAngle < options.descentStartKneeAngle && kneeDelta <= -0.5) {
        currentPhase = SQUAT_PHASES.DESCENDING
        activeRep = createEmptyRepAccumulator(timestamp, frameIndex)
      } else {
        currentPhase = SQUAT_PHASES.STANDING
      }
    } else if (currentPhase === SQUAT_PHASES.STANDING) {
      if (smoothedKneeAngle <= options.descentStartKneeAngle) {
        descentConditionStreak += 1
        if (descentConditionStreak >= options.minTransitionFrames) {
          currentPhase = SQUAT_PHASES.DESCENDING
          activeRep = createEmptyRepAccumulator(timestamp, frameIndex)
          patternStats.insufficientDepth.activeNow = false
          descentConditionStreak = 0
        }
      } else {
        descentConditionStreak = 0
      }
    }

    if (
      activeRep &&
      (currentPhase === SQUAT_PHASES.DESCENDING ||
        currentPhase === SQUAT_PHASES.BOTTOM ||
        currentPhase === SQUAT_PHASES.ASCENDING)
    ) {
      activeRep.frames += 1
      activeRep.minKneeAngle = Math.min(activeRep.minKneeAngle, smoothedKneeAngle)
      if (smoothedHipAngle !== null) {
        activeRep.minHipAngle = Math.min(activeRep.minHipAngle, smoothedHipAngle)
      }
      if (kinematics.kneeAngles.left !== null) {
        activeRep.minLeftKneeAngle = Math.min(
          activeRep.minLeftKneeAngle,
          kinematics.kneeAngles.left,
        )
      }
      if (kinematics.kneeAngles.right !== null) {
        activeRep.minRightKneeAngle = Math.min(
          activeRep.minRightKneeAngle,
          kinematics.kneeAngles.right,
        )
      }
      if (kinematics.hipAngles.left !== null) {
  activeRep.minLeftHipAngle = Math.min(
    activeRep.minLeftHipAngle,
    kinematics.hipAngles.left,
  )
}

if (kinematics.hipAngles.right !== null) {
  activeRep.minRightHipAngle = Math.min(
    activeRep.minRightHipAngle,
    kinematics.hipAngles.right,
  )
}
      if (kinematics.hipKneeDepthDelta !== null) {
        activeRep.maxHipKneeDepthDelta = Math.max(
          activeRep.maxHipKneeDepthDelta,
          kinematics.hipKneeDepthDelta,
        )
      }

      overallMinKneeAngle =
        overallMinKneeAngle === null
          ? activeRep.minKneeAngle
          : Math.min(overallMinKneeAngle, activeRep.minKneeAngle)
      if (Number.isFinite(activeRep.minHipAngle)) {
        overallMinHipAngle =
          overallMinHipAngle === null
            ? activeRep.minHipAngle
            : Math.min(overallMinHipAngle, activeRep.minHipAngle)
      }

      evaluateActiveFramePatterns(kinematics)

      if (currentPhase === SQUAT_PHASES.DESCENDING) {
        const isDeepBottomPaused =
          smoothedKneeAngle <= options.bottomKneeThreshold && kneeDelta >= -1.5
        const hasShallowReversal =
          activeRep.minKneeAngle <= options.validRepPeakKneeAngle &&
          smoothedKneeAngle - activeRep.minKneeAngle >= options.reversalDeltaDeg

        // Aborted micro-bend: user returned upright without squatting past validRepPeakKneeAngle.
        if (
          smoothedKneeAngle >= options.standingKneeAngle &&
          activeRep.minKneeAngle > options.validRepPeakKneeAngle
        ) {
          currentPhase = SQUAT_PHASES.STANDING
          resetActiveRepAccumulators()
        } else if (isDeepBottomPaused || hasShallowReversal) {
          bottomConditionStreak += 1
          if (bottomConditionStreak >= options.minTransitionFrames) {
            currentPhase = SQUAT_PHASES.BOTTOM
            bottomConditionStreak = 0
            if (activeRep.minKneeAngle > options.sufficientDepthKneeAngle && hasShallowReversal) {
              patternStats.insufficientDepth.activeNow = true
            }
          }
        } else {
          bottomConditionStreak = 0
        }
      } else if (currentPhase === SQUAT_PHASES.BOTTOM) {
        const isRisingFromBottom =
          smoothedKneeAngle - activeRep.minKneeAngle >= options.ascentStartDeltaDeg &&
          kneeDelta >= 0.5
        const jumpedStraightToStanding = smoothedKneeAngle >= options.standingKneeAngle

        if (isRisingFromBottom || jumpedStraightToStanding) {
          ascentConditionStreak += 1
          if (ascentConditionStreak >= options.minTransitionFrames || jumpedStraightToStanding) {
            currentPhase = SQUAT_PHASES.ASCENDING
            ascentConditionStreak = 0
            if (activeRep.minKneeAngle > options.sufficientDepthKneeAngle) {
              patternStats.insufficientDepth.activeNow = true
            }
          }
        } else {
          ascentConditionStreak = 0
        }
      } else if (currentPhase === SQUAT_PHASES.ASCENDING) {
        // If user drops back into a deeper squat before standing, return to descending instead of counting.
        if (kneeDelta <= -2.5 && smoothedKneeAngle < options.bottomKneeThreshold) {
          currentPhase = SQUAT_PHASES.DESCENDING
          standingConditionStreak = 0
        } else if (smoothedKneeAngle >= options.standingKneeAngle) {
          standingConditionStreak += 1
          const cooldownElapsed =
            timestamp - lastRepCompletedTimestamp >= options.minRepDurationMs
          const enoughFrames = activeRep.frames >= options.minRepFrames

          if (
            (standingConditionStreak >= options.minTransitionFrames ||
              smoothedKneeAngle >= options.standingKneeAngle + 4) &&
            cooldownElapsed &&
            enoughFrames &&
            activeRep.minKneeAngle <= options.validRepPeakKneeAngle
          ) {
            repCount += 1
            repCompletedThisFrame = true
            lastRepCompletedTimestamp = timestamp
            currentPhase = SQUAT_PHASES.RETURN_TO_STANDING
            finalizeCompletedRep(timestamp)
            resetActiveRepAccumulators()
          } else if (
            standingConditionStreak >= options.minTransitionFrames &&
            activeRep.minKneeAngle > options.validRepPeakKneeAngle
          ) {
            currentPhase = SQUAT_PHASES.STANDING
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
 * Batch-analyzes a full sequence of landmark frames (ideal for uploaded video processing).
 */
export function analyzeSquatSequence(frames, options = {}) {
  const analyzer = createSquatAnalyzer(options)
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
 * Maps squat analysis output into MoveMate's frontend `integrationContracts.js`
 * structures (`AssessmentResult`, `JointAngleMetric[]`, `MovementObservation[]`,
 * `IdentifiedIssue[]`, `LiveFeedbackItem[]`).
 *
 * Leaves `recommendations` empty (`[]`) as corrective recommendations belong to Member 4.
 */
export function buildSquatIntegrationResult(
  analysis,
  { mode = ASSESSMENT_MODE.LIVE_WEBCAM, id = null } = {},
) {
  const base = createEmptyAssessmentResult(
    analysis?.exerciseId || 'squat',
    analysis?.exerciseName || 'Squat Assessment',
    mode,
  )

  if (!analysis) {
    return base
  }

  const minKnee = analysis.kneeAngles?.minOverall ?? analysis.kneeAngles?.average
  const minHip = analysis.hipAngles?.minOverall ?? analysis.hipAngles?.average
  const leftKnee = analysis.kneeAngles?.left
  const rightKnee = analysis.kneeAngles?.right
  const leftHip = analysis.hipAngles?.left
  const rightHip = analysis.hipAngles?.right
  const trunkLean = analysis.otherAngles?.trunkLean

  const jointAngles = [
    {
      id: 'left-knee-angle',
      label: 'Left Knee Angle',
      angle: leftKnee,
      unit: '°',
      targetRange: '≤ 105° at bottom',
      status:
        leftKnee === null
          ? 'pending'
          : leftKnee <= 105
            ? 'optimal'
            : leftKnee <= 125
              ? 'caution'
              : 'pending',
      side: 'Left',
    },
    {
      id: 'right-knee-angle',
      label: 'Right Knee Angle',
      angle: rightKnee,
      unit: '°',
      targetRange: '≤ 105° at bottom',
      status:
        rightKnee === null
          ? 'pending'
          : rightKnee <= 105
            ? 'optimal'
            : rightKnee <= 125
              ? 'caution'
              : 'pending',
      side: 'Right',
    },
    {
      id: 'min-knee-depth',
      label: 'Peak Squat Knee Angle',
      angle: minKnee,
      unit: '°',
      targetRange: '≤ 105°',
      status:
        minKnee === null
          ? 'pending'
          : minKnee <= 105
            ? 'optimal'
            : minKnee <= 122
              ? 'caution'
              : 'risk',
      side: 'Bilateral',
    },
    {
      id: 'left-hip-angle',
      label: 'Left Hip Angle',
      angle: leftHip,
      unit: '°',
      targetRange: '60° – 105° at bottom',
      status: leftHip === null ? 'pending' : 'optimal',
      side: 'Left',
    },
    {
      id: 'right-hip-angle',
      label: 'Right Hip Angle',
      angle: rightHip,
      unit: '°',
      targetRange: '60° – 105° at bottom',
      status: rightHip === null ? 'pending' : 'optimal',
      side: 'Right',
    },
    {
      id: 'trunk-lean-angle',
      label: 'Forward Trunk Lean',
      angle: trunkLean,
      unit: '°',
      targetRange: '≤ 45°',
      status:
        trunkLean === null
          ? 'pending'
          : trunkLean <= 45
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

  const observations = [
    {
      id: 'rep-summary',
      title: `${analysis.repCount ?? 0} Squat Repetition${analysis.repCount === 1 ? '' : 's'} Completed`,
      description:
        minKnee !== null
          ? `Peak recorded knee angle reached ${minKnee}°${
              minHip !== null ? ` with minimum hip angle ${minHip}°` : ''
            }.`
          : 'Awaiting reliable lower-body landmark frames for full kinematic summary.',
      severity:
        (analysis.repCount ?? 0) > 0 && patterns.length === 0 ? 'optimal' : 'moderate',
      bodyRegion: 'Full Body',
    },
    ...patterns.map((pattern) => ({
      id: `obs-${pattern.id}`,
      title: pattern.title,
      description: pattern.description,
      severity: pattern.severity === 'high' ? 'high' : 'moderate',
      bodyRegion: pattern.bodyRegion,
    })),
  ]

  const isIncomplete =
    !analysis.confidence?.isReliable && (analysis.repCount ?? 0) === 0

  return {
    ...base,
    id: id || `squat-${Date.now()}`,
    completedAt: new Date().toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    repCount: analysis.repCount ?? 0,
    overallScore: null,
    summary:
      patterns.length > 0
        ? `Screened ${analysis.repCount ?? 0} repetition(s) with ${patterns.length} flagged movement pattern(s). ${SQUAT_DISCLAIMER}`
        : `Screened ${analysis.repCount ?? 0} repetition(s) with no risky movement patterns flagged. ${SQUAT_DISCLAIMER}`,
    isIncomplete,
    incompleteReason: isIncomplete ? analysis.confidence?.message || '' : '',
    observations,
    jointAngles,
    identifiedIssues,
    recommendations: [],
  }
}

/**
 * Generates live UI feedback items when phases change or risky patterns trigger.
 */
export function createLiveFeedbackFromAnalysis(analysis) {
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
      message: analysis.confidence?.message || 'Adjust position so full body is visible.',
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
    const hasIssues = rep.patterns.length > 0
    items.push({
      id: `rep-${rep.repNumber}`,
      severity: hasIssues ? 'warning' : 'good',
      metric: `Rep ${rep.repNumber}`,
      message: hasIssues
        ? `Rep ${rep.repNumber} completed (min knee ${rep.minKneeAngle}°). Flagged: ${rep.patterns.join(', ').replaceAll('_', ' ')}.`
        : `Rep ${rep.repNumber} completed cleanly (min knee ${rep.minKneeAngle}°).`,
      timestamp: timeLabel,
    })
  }

  return items
}

export function averageAngles(left, right) {
  return averageFinite([left, right])
}
