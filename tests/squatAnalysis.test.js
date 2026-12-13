import assert from 'node:assert/strict'
import test from 'node:test'
import { POSE_LANDMARK_INDEX } from '../src/constants/poseLandmarks.js'
import {
  calculateJointAngle,
  calculateVerticalTiltAngle,
  extractSquatKinematics,
} from '../src/utils/poseGeometry.js'
import {
  SQUAT_PHASES,
  analyzeSquatSequence,
  buildSquatIntegrationResult,
  createSquatAnalyzer,
} from '../src/utils/squatAnalyzer.js'

function createBlankLandmarks() {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }))
}

/**
 * Generates a realistic 33-landmark pose frame from parametric knee flexion
 * (0 = standing straight ~176 deg, 1 = deep squat bottom ~86 deg) plus
 * optional medial knee collapse, asymmetry, or mirroring.
 */
function makeSquatPose({
  flexion = 0,
  leftValgusShift = 0,
  rightValgusShift = 0,
  leftExtraFlexion = 0,
  rightExtraFlexion = 0,
  pelvicShift = 0,
  trunkLeanOffset = 0,
  mirrored = false,
  sideView = false,
  leftVisibility = 0.95,
  rightVisibility = 0.95,
} = {}) {
  const landmarks = createBlankLandmarks()

  const clampFlex = (val) => Math.max(0, Math.min(1.15, val))
  const fLeft = clampFlex(flexion + leftExtraFlexion)
  const fRight = clampFlex(flexion + rightExtraFlexion)
  const fAvg = (fLeft + fRight) / 2

  const ankleSpread = sideView ? 0.008 : 0.14
  const hipSpread = sideView ? 0.008 : 0.11
  const shoulderSpread = sideView ? 0.01 : 0.14
  const sign = mirrored ? -1 : 1

  const ankleY = 0.9
  const shinLength = 0.22
  const thighLength = 0.22
  const torsoLength = 0.28

  // Angle from vertical for shin & thigh creates realistic hip/knee/ankle geometry
  const makeSide = (sideSign, f, valgusShift, vis) => {
    const ankleX = 0.5 + sideSign * ankleSpread
    const shinForward = sideView ? 0.06 * f : 0.01 * f
    const kneeY = ankleY - shinLength * (1 - 0.15 * f)
    const kneeX =
      0.5 +
      sideSign * (sideView ? ankleSpread : ankleSpread * 1.02 - valgusShift) +
      shinForward

    // At f=0: hip sits above knee; at f=1: hip drops near knee level (parallel/below)
    const thighPitch = f * (Math.PI * 0.48) // 0 -> ~86 deg from vertical
    const hipY = kneeY - thighLength * Math.cos(thighPitch)
    const hipBackX = sideView ? -thighLength * Math.sin(thighPitch) : 0
    const hipX = 0.5 + sideSign * hipSpread + hipBackX + pelvicShift

    const torsoTilt = (0.12 + trunkLeanOffset) * f
    const shoulderY = hipY - torsoLength * Math.cos(torsoTilt)
    const shoulderForwardX = sideView ? torsoLength * Math.sin(torsoTilt) : 0
    const shoulderX = hipX + (shoulderSpread - hipSpread) * sideSign + shoulderForwardX

    const footX = ankleX + (sideView ? 0.08 : sideSign * 0.02)
    const footY = ankleY + 0.02

    return {
      shoulder: { x: shoulderX, y: shoulderY, z: 0, visibility: vis },
      hip: { x: hipX, y: hipY, z: 0, visibility: vis },
      knee: { x: kneeX, y: kneeY, z: -0.05 * f, visibility: vis },
      ankle: { x: ankleX, y: ankleY, z: 0, visibility: vis },
      foot: { x: footX, y: footY, z: 0, visibility: vis },
    }
  }

  // Average-based torso tilt note: keep shoulders aligned vertically with fAvg
  void fAvg

  const left = makeSide(sign, fLeft, leftValgusShift, leftVisibility)
  const right = makeSide(-sign, fRight, rightValgusShift, rightVisibility)

  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = left.shoulder
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = right.shoulder
  landmarks[POSE_LANDMARK_INDEX.LEFT_HIP] = left.hip
  landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP] = right.hip
  landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE] = left.knee
  landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE] = right.knee
  landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE] = left.ankle
  landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE] = right.ankle
  landmarks[POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX] = left.foot
  landmarks[POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX] = right.foot

  return landmarks
}

function buildSquatRepFrames({
  peakFlexion = 1.0,
  startTimestamp = 0,
  stepMs = 50,
  holdBottomFrames = 4,
  bounceAtBottom = false,
  poseOptions = {},
} = {}) {
  const frames = []
  let t = startTimestamp

  const pushPose = (flexion, extra = {}) => {
    frames.push({
      timestamp: t,
      landmarks: makeSquatPose({ flexion, ...poseOptions, ...extra }),
    })
    t += stepMs
  }

  // Standing lead-in
  for (let i = 0; i < 4; i += 1) pushPose(0)

  // Descent
  for (let i = 1; i <= 8; i += 1) {
    pushPose((peakFlexion * i) / 8)
  }

  // Bottom hold (and optional bounce)
  for (let i = 0; i < holdBottomFrames; i += 1) {
    const offset = bounceAtBottom && i % 2 === 1 ? -0.12 : 0
    pushPose(peakFlexion + offset)
  }

  // Ascent
  for (let i = 7; i >= 1; i -= 1) {
    pushPose((peakFlexion * i) / 8)
  }

  // Return to standing
  for (let i = 0; i < 4; i += 1) pushPose(0)

  return { frames, endTimestamp: t }
}

test('calculateJointAngle computes exact 90, 180, and 45 degree angles', () => {
  const p = (x, y, z = 0, visibility = 0.9) => ({ x, y, z, visibility })

  assert.equal(calculateJointAngle(p(0, 0), p(0, 1), p(1, 1)), 90)
  assert.equal(calculateJointAngle(p(0, 0), p(0, 1), p(0, 2)), 180)
  assert.equal(calculateJointAngle(p(1, 0), p(0, 0), p(1, 1)), 45)
  assert.equal(
    calculateJointAngle(p(0, 0, 1), p(0, 0, 0), p(0, 1, 0), { use3D: true }),
    90,
  )
})

test('calculateJointAngle and vertical tilt return null for missing or low-visibility landmarks', () => {
  const good = { x: 0.5, y: 0.5, z: 0, visibility: 0.9 }
  const lowVis = { x: 0.5, y: 0.7, z: 0, visibility: 0.2 }

  assert.equal(calculateJointAngle(good, lowVis, { x: 0.5, y: 0.9, visibility: 0.9 }), null)
  assert.equal(calculateJointAngle(null, good, good), null)
  assert.equal(calculateJointAngle(good, good, good), null) // degenerate zero vector
  assert.equal(calculateVerticalTiltAngle(lowVis, good), null)
})

test('extractSquatKinematics handles partial single-side occlusion gracefully', () => {
  const landmarks = makeSquatPose({
    flexion: 0.9,
    leftVisibility: 0.1,
    rightVisibility: 0.95,
    sideView: true,
  })

  const kinematics = extractSquatKinematics(landmarks)
  assert.equal(kinematics.visibility.status, 'partial_side')
  assert.equal(kinematics.visibility.isReliable, true)
  assert.equal(kinematics.kneeAngles.left, null)
  assert.ok(typeof kinematics.kneeAngles.right === 'number')
  assert.equal(kinematics.kneeAngles.average, kinematics.kneeAngles.right)
  assert.equal(kinematics.frontalAlignment.isObservable, false)
})

test('squatAnalyzer identifies all five movement phases and counts one clean rep', () => {
  const { frames } = buildSquatRepFrames({
    peakFlexion: 1.0,
    poseOptions: { sideView: true },
  })
  const { summary, frames: perFrame } = analyzeSquatSequence(frames)

  const seenPhases = new Set(perFrame.map((f) => f.currentPhase))
  assert.ok(seenPhases.has(SQUAT_PHASES.STANDING))
  assert.ok(seenPhases.has(SQUAT_PHASES.DESCENDING))
  assert.ok(seenPhases.has(SQUAT_PHASES.BOTTOM))
  assert.ok(seenPhases.has(SQUAT_PHASES.ASCENDING))
  assert.ok(seenPhases.has(SQUAT_PHASES.RETURN_TO_STANDING))

  assert.equal(summary.repCount, 1)
  assert.equal(summary.exerciseName, 'Squat Assessment')
  assert.equal(summary.detectedPatterns.length, 0)
  assert.ok(summary.kneeAngles.minOverall <= 105)
})

test('squatAnalyzer counts multiple reps accurately and prevents double-counting on bottom bounces', () => {
  const rep1 = buildSquatRepFrames({
    peakFlexion: 1.0,
    startTimestamp: 0,
    bounceAtBottom: true,
    holdBottomFrames: 8,
    poseOptions: { sideView: true },
  })
  const rep2 = buildSquatRepFrames({
    peakFlexion: 1.0,
    startTimestamp: rep1.endTimestamp,
    poseOptions: { sideView: true },
  })
  const rep3 = buildSquatRepFrames({
    peakFlexion: 1.0,
    startTimestamp: rep2.endTimestamp,
    poseOptions: { sideView: true },
  })

  const { summary } = analyzeSquatSequence([
    ...rep1.frames,
    ...rep2.frames,
    ...rep3.frames,
  ])
  assert.equal(summary.repCount, 3)
  assert.equal(summary.repHistory.length, 3)
})

test('squatAnalyzer ignores small knee bends and low-visibility dropouts without false reps', () => {
  const analyzer = createSquatAnalyzer()

  // Standing frames
  for (let i = 0; i < 4; i += 1) {
    analyzer.processFrame({ timestamp: i * 50, landmarks: makeSquatPose({ flexion: 0 }) })
  }
  // Small aborted twitch (~155 deg, not a squat)
  for (let i = 4; i < 10; i += 1) {
    analyzer.processFrame({
      timestamp: i * 50,
      landmarks: makeSquatPose({ flexion: 0.25 }),
    })
  }
  // Missing / low-visibility frames
  for (let i = 10; i < 14; i += 1) {
    const out = analyzer.processFrame({ timestamp: i * 50, landmarks: [] })
    assert.equal(out.confidence.status, 'no_person')
    assert.equal(out.confidence.isReliable, false)
  }
  // Back to standing
  for (let i = 14; i < 18; i += 1) {
    analyzer.processFrame({ timestamp: i * 50, landmarks: makeSquatPose({ flexion: 0 }) })
  }

  assert.equal(analyzer.getSummary().repCount, 0)
})

test('squatAnalyzer detects insufficient squat depth on shallow squats', () => {
  const { frames } = buildSquatRepFrames({
    peakFlexion: 0.56, // stops around ~120 deg knee angle
    poseOptions: { sideView: true },
  })
  const { summary } = analyzeSquatSequence(frames)

  assert.equal(summary.repCount, 1)
  const depthPattern = summary.detectedPatterns.find(
    (p) => p.type === 'insufficient_depth',
  )
  assert.ok(depthPattern, 'Expected insufficient_depth pattern to be flagged')
  assert.ok(depthPattern.metrics.shallowestMinKneeAngle > 105)
})

test('squatAnalyzer detects inward knee movement regardless of horizontal mirroring', () => {
  for (const mirrored of [false, true]) {
    const { frames } = buildSquatRepFrames({
      peakFlexion: 0.95,
      poseOptions: {
        mirrored,
        leftValgusShift: 0.055,
        rightValgusShift: 0.055,
      },
    })
    const { summary } = analyzeSquatSequence(frames)

    assert.equal(summary.repCount, 1)
    const valgusPattern = summary.detectedPatterns.find(
      (p) => p.type === 'inward_knee_movement',
    )
    assert.ok(
      valgusPattern,
      `Expected inward_knee_movement when mirrored=${mirrored}`,
    )
  }
})

test('squatAnalyzer detects left-right movement asymmetry', () => {
  const { frames } = buildSquatRepFrames({
    peakFlexion: 0.85,
    poseOptions: {
      leftExtraFlexion: 0.25,
      rightExtraFlexion: -0.25,
      pelvicShift: 0.05,
    },
  })
  const { summary } = analyzeSquatSequence(frames)

  assert.equal(summary.repCount, 1)
  const asymmetryPattern = summary.detectedPatterns.find(
    (p) => p.type === 'left_right_asymmetry',
  )
  assert.ok(asymmetryPattern, 'Expected left_right_asymmetry pattern to be flagged')
})

test('buildSquatIntegrationResult adheres to integrationContracts and leaves recommendations empty for Member 4', () => {
  const { frames } = buildSquatRepFrames({
    peakFlexion: 0.96,
    poseOptions: {
      leftValgusShift: 0.055,
      rightValgusShift: 0.055,
    },
  })
  const { summary } = analyzeSquatSequence(frames)
  const result = buildSquatIntegrationResult(summary)

  assert.equal(result.exerciseId, 'squat')
  assert.equal(result.repCount, 1)
  assert.ok(Array.isArray(result.jointAngles) && result.jointAngles.length >= 4)
  assert.ok(Array.isArray(result.identifiedIssues) && result.identifiedIssues.length >= 1)
  assert.ok(Array.isArray(result.observations) && result.observations.length >= 1)
  assert.deepEqual(result.recommendations, [])
  assert.ok(!/predict/i.test(result.identifiedIssues.map((i) => i.description).join(' ')))
})
