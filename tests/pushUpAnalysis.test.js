import assert from 'node:assert/strict'
import test from 'node:test'
import { POSE_LANDMARK_INDEX } from '../src/constants/poseLandmarks.js'
import { enrichAssessmentResult } from '../src/utils/recommendationEngine.js'
import {
  PUSH_UP_PHASES,
  analyzePushUpSequence,
  buildPushUpIntegrationResult,
  createLiveFeedbackFromPushUpAnalysis,
  createPushUpAnalyzer,
} from '../src/utils/pushUpAnalyzer.js'

function createBlankLandmarks() {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }))
}

/**
 * Generates a realistic 33-landmark Push-Up pose frame with controllable
 * elbow angle, plank alignment (hip sag / pike), camera perspective
 * ('side' | 'frontal' | 'incline' | 'standing'), and visibility.
 */
function makePushUpPose({
  elbowAngleDeg = 168,
  hipOffsetRatio = 0, // > 0 = hip sag downward; < 0 = hip pike upward
  view = 'side', // 'side' | 'frontal' | 'incline' | 'standing'
  flareAngleDeg = 35,
  leftVisibility = 0.95,
  rightVisibility = 0.95,
  outOfFrameWrist = false,
} = {}) {
  const landmarks = createBlankLandmarks()
  const armSegLen = 0.14
  const u = ((180 - elbowAngleDeg) / 2) * (Math.PI / 180)

  if (view === 'standing') {
    const setSide = (sideSign, vis) => {
      const sh = { x: 0.5 + sideSign * 0.08, y: 0.25, z: 0, visibility: vis }
      const hip = { x: 0.5 + sideSign * 0.06, y: 0.55, z: 0, visibility: vis }
      const ank = { x: 0.5 + sideSign * 0.06, y: 0.90, z: 0, visibility: vis }
      const el = {
        x: sh.x + sideSign * armSegLen * Math.sin(u),
        y: sh.y + armSegLen * Math.cos(u),
        z: 0,
        visibility: vis,
      }
      const wr = {
        x: el.x - sideSign * armSegLen * Math.sin(u),
        y: el.y + armSegLen * Math.cos(u),
        z: 0,
        visibility: vis,
      }
      return { sh, el, wr, hip, ank }
    }
    const left = setSide(1, leftVisibility)
    const right = setSide(-1, rightVisibility)
    landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = left.sh
    landmarks[POSE_LANDMARK_INDEX.LEFT_ELBOW] = left.el
    landmarks[POSE_LANDMARK_INDEX.LEFT_WRIST] = left.wr
    landmarks[POSE_LANDMARK_INDEX.LEFT_HIP] = left.hip
    landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE] = left.ank
    landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = right.sh
    landmarks[POSE_LANDMARK_INDEX.RIGHT_ELBOW] = right.el
    landmarks[POSE_LANDMARK_INDEX.RIGHT_WRIST] = right.wr
    landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP] = right.hip
    landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE] = right.ank
    return landmarks
  }

  const isFrontal = view === 'frontal'
  const isIncline = view === 'incline'

  const benchY = isIncline ? 0.70 : 0.80
  const wristY = outOfFrameWrist ? 1.15 : benchY
  const shoulderCenterX = isFrontal ? 0.50 : 0.28
  const shoulderY = benchY - 2 * armSegLen * Math.cos(u)
  const ankleCenterX = isFrontal ? 0.62 : 0.84
  const ankleY = isFrontal ? 0.56 : 0.80

  const bodyLen = Math.hypot(ankleCenterX - shoulderCenterX, ankleY - shoulderY)
  const hipMidX = (shoulderCenterX + ankleCenterX) / 2
  const hipMidY = (shoulderY + ankleY) / 2 + hipOffsetRatio * bodyLen

  const shoulderHalfW = isFrontal ? 0.11 : 0.015
  const hipHalfW = isFrontal ? 0.08 : 0.01
  const ankleHalfW = isFrontal ? 0.06 : 0.01

  const buildSide = (sideSign, vis) => {
    const sh = {
      x: shoulderCenterX - sideSign * shoulderHalfW,
      y: shoulderY,
      z: 0,
      visibility: vis,
    }
    const hip = {
      x: hipMidX - sideSign * hipHalfW,
      y: hipMidY,
      z: 0,
      visibility: vis,
    }
    const ank = {
      x: ankleCenterX - sideSign * ankleHalfW,
      y: ankleY,
      z: 0,
      visibility: vis,
    }

    if (isFrontal) {
      // Position elbow laterally outward by flareAngleDeg relative to hip-shoulder trunk line
      const trunkAngle = Math.atan2(hip.y - sh.y, hip.x - sh.x)
      const flareRad = (flareAngleDeg * Math.PI) / 180
      const elAngle = trunkAngle - sideSign * flareRad
      const el = {
        x: sh.x + armSegLen * Math.cos(elAngle),
        y: sh.y + armSegLen * Math.sin(elAngle),
        z: 0,
        visibility: vis,
      }
      // Locate wrist by rotating (shoulder - elbow) by elbowAngleDeg
      const bax = (sh.x - el.x) / armSegLen
      const bay = (sh.y - el.y) / armSegLen
      const theta = (elbowAngleDeg * Math.PI) / 180
      const rotSign = sideSign > 0 ? 1 : -1
      const wr = {
        x: el.x + armSegLen * (bax * Math.cos(theta) - rotSign * bay * Math.sin(theta)),
        y: outOfFrameWrist
          ? 1.15
          : el.y + armSegLen * (rotSign * bax * Math.sin(theta) + bay * Math.cos(theta)),
        z: 0,
        visibility: vis,
      }
      return { sh, el, wr, hip, ank }
    }

    const el = {
      x: sh.x + armSegLen * Math.sin(u),
      y: sh.y + armSegLen * Math.cos(u),
      z: 0,
      visibility: vis,
    }
    const wr = {
      x: sh.x,
      y: outOfFrameWrist ? 1.15 : wristY,
      z: 0,
      visibility: vis,
    }
    return { sh, el, wr, hip, ank }
  }

  const left = buildSide(1, leftVisibility)
  const right = buildSide(-1, rightVisibility)

  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = left.sh
  landmarks[POSE_LANDMARK_INDEX.LEFT_ELBOW] = left.el
  landmarks[POSE_LANDMARK_INDEX.LEFT_WRIST] = left.wr
  landmarks[POSE_LANDMARK_INDEX.LEFT_HIP] = left.hip
  landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE] = left.ank
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = right.sh
  landmarks[POSE_LANDMARK_INDEX.RIGHT_ELBOW] = right.el
  landmarks[POSE_LANDMARK_INDEX.RIGHT_WRIST] = right.wr
  landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP] = right.hip
  landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE] = right.ank

  return landmarks
}

function generatePushUpRepFrames({
  startTimestamp = 0,
  stepMs = 100,
  peakElbowDeg = 85,
  descentSteps = 8,
  bottomHoldFrames = 3,
  ascentSteps = 8,
  view = 'side',
  hipOffsetRatio = 0,
  flareAngleDeg = 35,
  leftVisibility = 0.95,
  rightVisibility = 0.95,
} = {}) {
  const frames = []
  let ts = startTimestamp

  const pushPose = (deg, extra = {}) => {
    frames.push({
      timestamp: ts,
      landmarks: makePushUpPose({
        elbowAngleDeg: deg,
        view,
        hipOffsetRatio,
        flareAngleDeg,
        leftVisibility,
        rightVisibility,
        ...extra,
      }),
    })
    ts += stepMs
  }

  for (let i = 0; i < 4; i++) pushPose(168, { hipOffsetRatio: 0, flareAngleDeg: 30 })
  for (let i = 1; i <= descentSteps; i++) {
    const deg = 168 - ((168 - peakElbowDeg) * i) / descentSteps
    pushPose(deg, { hipOffsetRatio: deg < 140 ? hipOffsetRatio : 0 })
  }
  for (let i = 0; i < bottomHoldFrames; i++) pushPose(peakElbowDeg)
  for (let i = 1; i <= ascentSteps; i++) {
    const deg = peakElbowDeg + ((168 - peakElbowDeg) * i) / ascentSteps
    pushPose(deg, { hipOffsetRatio: deg < 140 ? hipOffsetRatio : 0 })
  }
  for (let i = 0; i < 4; i++) pushPose(168, { hipOffsetRatio: 0, flareAngleDeg: 30 })

  return { frames, nextTimestamp: ts }
}

test('counts clean side-view and incline push-ups accurately with maintenance recommendations', () => {
  // Side-view with far arm occluded (rightVisibility = 0.1) + incline perspective
  const rep1 = generatePushUpRepFrames({
    startTimestamp: 0,
    peakElbowDeg: 85,
    view: 'side',
    rightVisibility: 0.1,
  })
  const rep2 = generatePushUpRepFrames({
    startTimestamp: rep1.nextTimestamp,
    peakElbowDeg: 88,
    view: 'incline',
  })

  const { summary } = analyzePushUpSequence([...rep1.frames, ...rep2.frames])

  assert.equal(summary.exerciseId, 'push_up')
  assert.equal(summary.repCount, 2)
  assert.equal(summary.correctRepCount, 2)
  assert.equal(summary.detectedPatterns.length, 0)

  const enriched = enrichAssessmentResult(buildPushUpIntegrationResult(summary))
  assert.equal(enriched.exerciseId, 'push_up')
  assert.equal(enriched.overallScore, 100)
  assert.ok(enriched.recommendations.some((r) => r.priority === 'maintenance'))
})

test('detects hip sag and hip pike and maps core alignment recommendations', () => {
  const sagRep = generatePushUpRepFrames({
    startTimestamp: 0,
    peakElbowDeg: 86,
    hipOffsetRatio: 0.12,
  })
  const pikeRep = generatePushUpRepFrames({
    startTimestamp: sagRep.nextTimestamp,
    peakElbowDeg: 86,
    hipOffsetRatio: -0.14,
  })

  const { summary } = analyzePushUpSequence([...sagRep.frames, ...pikeRep.frames])
  assert.equal(summary.repCount, 2)
  assert.equal(summary.correctRepCount, 0)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'hip_sag'))
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'hip_pike'))

  const enriched = enrichAssessmentResult(buildPushUpIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some(
      (r) => r.title === 'Forearm Plank Core & Glute Brace',
    ),
  )
  assert.ok(
    enriched.recommendations.some(
      (r) => r.title === 'High-Plank Shoulder-to-Ankle Alignment Hold',
    ),
  )
})

test('detects insufficient depth while ignoring standing micro-bends and suppressing depth on bottom dropouts', () => {
  // Micro-bend (136 deg > 125 deg) should NOT be counted
  const microBend = generatePushUpRepFrames({
    startTimestamp: 0,
    peakElbowDeg: 136,
    descentSteps: 4,
    ascentSteps: 4,
  })

  // Genuine shallow push-up (112 deg: <= 125 deg valid rep, > 98 deg sufficient depth)
  const shallowRep = generatePushUpRepFrames({
    startTimestamp: microBend.nextTimestamp,
    peakElbowDeg: 112,
  })

  const { summary } = analyzePushUpSequence([...microBend.frames, ...shallowRep.frames])
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 0)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'insufficient_depth'))

  const enriched = enrichAssessmentResult(buildPushUpIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some((r) => r.title === 'Incline Full-Range Tempo Push-Up'),
  )
})

test('detects uncontrolled descent in continuous frames and orientation-gated elbow flare in 45-deg view', () => {
  const fastRep = generatePushUpRepFrames({
    startTimestamp: 0,
    stepMs: 80,
    peakElbowDeg: 85,
    descentSteps: 2,
    bottomHoldFrames: 2,
    ascentSteps: 8,
    view: 'side',
  })

  const flareRep = generatePushUpRepFrames({
    startTimestamp: fastRep.nextTimestamp,
    peakElbowDeg: 86,
    view: 'frontal',
    flareAngleDeg: 82,
  })

  const { summary } = analyzePushUpSequence([...fastRep.frames, ...flareRep.frames])
  assert.equal(summary.repCount, 2)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'uncontrolled_descent'))
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'elbow_flare'))

  const enriched = enrichAssessmentResult(buildPushUpIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some((r) => r.title === '3-Second Eccentric Tempo Push-Up'),
  )
  assert.ok(
    enriched.recommendations.some((r) => r.title === '45° Arrow-Path Incline Push-Up'),
  )
})

test('suppresses elbow flare in side-on view and rejects upright standing arm movements', () => {
  const sideRep = generatePushUpRepFrames({
    startTimestamp: 0,
    peakElbowDeg: 86,
    view: 'side',
    flareAngleDeg: 85, // Should be ignored in pure side view
  })
  const standingArmBends = generatePushUpRepFrames({
    startTimestamp: sideRep.nextTimestamp,
    peakElbowDeg: 80,
    view: 'standing',
  })

  const { summary } = analyzePushUpSequence([...sideRep.frames, ...standingArmBends.frames])
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.ok(!summary.detectedPatterns.some((p) => p.id === 'elbow_flare'))
})

test('never counts reps interrupted by tracking dropouts and handles unreliable landmarks safely', () => {
  const analyzer = createPushUpAnalyzer()

  // Missing / low-visibility / out-of-frame landmarks
  assert.equal(analyzer.processFrame({ timestamp: 0, landmarks: [] }).confidence.isReliable, false)
  const outRes = analyzer.processFrame({
    timestamp: 100,
    landmarks: makePushUpPose({ elbowAngleDeg: 90, outOfFrameWrist: true }),
  })
  assert.equal(outRes.confidence.isReliable, false)
  assert.equal(outRes.detectedPatterns.length, 0)
  assert.equal(createLiveFeedbackFromPushUpAnalysis(outRes)[0].metric, 'Visibility')

  // Rep interrupted mid-descent/bottom by a tracking dropout must NOT be counted or flagged
  analyzer.reset()
  let ts = 0
  for (let i = 0; i < 4; i++) {
    analyzer.processFrame({ timestamp: ts, landmarks: makePushUpPose({ elbowAngleDeg: 168 }) })
    ts += 100
  }
  for (const deg of [140, 128, 120]) {
    analyzer.processFrame({ timestamp: ts, landmarks: makePushUpPose({ elbowAngleDeg: deg }) })
    ts += 100
  }
  // Tracking dropout mid-rep
  for (let i = 0; i < 6; i++) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makePushUpPose({ elbowAngleDeg: 85, leftVisibility: 0.1, rightVisibility: 0.1 }),
    })
    ts += 100
  }
  // Recovery jump back to lockout
  for (const deg of [130, 148, 162, 168, 168, 168, 168]) {
    analyzer.processFrame({ timestamp: ts, landmarks: makePushUpPose({ elbowAngleDeg: deg }) })
    ts += 100
  }

  const summary = analyzer.getSummary()
  assert.equal(summary.repCount, 0)
  assert.equal(summary.detectedPatterns.length, 0)

  // Single-frame glitch spike while holding high plank should stay in starting phase
  analyzer.reset()
  for (let i = 0; i < 4; i++) {
    analyzer.processFrame({ timestamp: i * 100, landmarks: makePushUpPose({ elbowAngleDeg: 168 }) })
  }
  const glitchOut = analyzer.processFrame({
    timestamp: 400,
    landmarks: makePushUpPose({ elbowAngleDeg: 75 }),
  })
  assert.equal(glitchOut.currentPhase, PUSH_UP_PHASES.STARTING)
})
