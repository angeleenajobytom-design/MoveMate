import assert from 'node:assert/strict'
import test from 'node:test'
import { POSE_LANDMARK_INDEX } from '../src/constants/poseLandmarks.js'
import { enrichAssessmentResult } from '../src/utils/recommendationEngine.js'
import {
  LUNGE_PHASES,
  analyzeLungeSequence,
  buildLungeIntegrationResult,
  createLiveFeedbackFromLungeAnalysis,
  createLungeAnalyzer,
} from '../src/utils/lungeAnalyzer.js'

function createBlankLandmarks() {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }))
}

/**
 * Generates a realistic 33-landmark Lunge pose frame with controllable
 * front leg, front/back knee flexion angles, frontal vs side camera view,
 * medial knee collapse, and torso forward lean.
 */
function makeLungePose({
  frontLeg = 'left',
  frontKneeAngleDeg = 170,
  backKneeAngleDeg = 170,
  view = 'frontal', // 'frontal' (45-deg observable) | 'side' (side-on, valgus gated)
  medialCollapseRatio = 0, // fraction of hipWidth that front knee collapses inward
  trunkLeanDeg = 6,
  visibility = 0.95,
  outOfFrameAnkle = false,
} = {}) {
  const landmarks = createBlankLandmarks()
  const isSide = view === 'side'

  const hipHalfWidth = isSide ? 0.005 : 0.08 // hipWidth = 0.16 in frontal, 0.01 in side
  const shoulderHalfWidth = isSide ? 0.008 : 0.11 // shoulderWidth = 0.22 in frontal
  const torsoLen = 0.26
  const thighLen = 0.20
  const shinLen = 0.20

  const depthFactor = Math.max(0, Math.min(1, (170 - frontKneeAngleDeg) / 80))
  const hipMidX = 0.5
  const hipMidY = 0.50 + 0.12 * depthFactor

  const trunkRad = (trunkLeanDeg * Math.PI) / 180
  const shoulderMidX = hipMidX + torsoLen * Math.sin(trunkRad)
  const shoulderMidY = hipMidY - torsoLen * Math.cos(trunkRad)

  const lHip = { x: hipMidX + hipHalfWidth, y: hipMidY, z: 0, visibility }
  const rHip = { x: hipMidX - hipHalfWidth, y: hipMidY, z: 0, visibility }
  const lShoulder = {
    x: shoulderMidX + shoulderHalfWidth,
    y: shoulderMidY,
    z: 0,
    visibility,
  }
  const rShoulder = {
    x: shoulderMidX - shoulderHalfWidth,
    y: shoulderMidY,
    z: 0,
    visibility,
  }

  // Front leg bends forward along +x in side/45-deg plane; shin stays vertical.
  const makeFrontLeg = (hip, sideSign, angleDeg) => {
    const alpha = ((180 - angleDeg) * Math.PI) / 180
    const dir = isSide ? 1 : sideSign
    const baseKneeX = hip.x + dir * thighLen * Math.sin(alpha)
    const kneeY = hip.y + thighLen * Math.cos(alpha)

    // When testing medial collapse in frontal view, shift knee inward toward midline (x=0.5)
    const hipWidth = hipHalfWidth * 2
    const collapseShift = isSide ? 0 : medialCollapseRatio * hipWidth
    const kneeX =
      collapseShift > 0 ? hip.x - sideSign * collapseShift : baseKneeX
    const ankleX = collapseShift > 0 ? hip.x + sideSign * 0.02 : baseKneeX

    const knee = { x: kneeX, y: kneeY, z: -0.12, visibility }
    const ankle = {
      x: ankleX,
      y: outOfFrameAnkle ? 1.15 : kneeY + shinLen,
      z: -0.12,
      visibility,
    }
    const heel = { x: ankle.x - 0.02, y: ankle.y + 0.01, z: -0.12, visibility }
    const foot = { x: ankle.x + 0.04, y: ankle.y + 0.01, z: -0.12, visibility }
    return { knee, ankle, heel, foot }
  }

  // Back leg drops knee downward toward the floor and bends shin backward.
  const makeBackLeg = (hip, sideSign, angleDeg) => {
    const thighDownTilt = 0.25 * depthFactor
    const ux = -thighDownTilt
    const uy = Math.sqrt(1 - ux * ux)
    const knee = {
      x: hip.x + ux * thighLen,
      y: hip.y + uy * thighLen,
      z: 0.12,
      visibility,
    }

    // Rotate (hip - knee) vector by angleDeg to locate ankle so angle(hip, knee, ankle) === angleDeg
    const bax = (hip.x - knee.x) / thighLen
    const bay = (hip.y - knee.y) / thighLen
    const theta = (angleDeg * Math.PI) / 180
    // In image space, bending back shin backward means rotating counterclockwise (negative x)
    const rotSign = isSide ? 1 : sideSign > 0 ? -1 : 1
    const bcx = bax * Math.cos(theta) - rotSign * bay * Math.sin(theta)
    const bcy = rotSign * bax * Math.sin(theta) + bay * Math.cos(theta)

    const ankle = {
      x: knee.x + shinLen * bcx,
      y: knee.y + shinLen * bcy,
      z: 0.15,
      visibility,
    }
    const heel = { x: ankle.x - 0.02, y: ankle.y + 0.01, z: 0.15, visibility }
    const foot = { x: ankle.x + 0.03, y: ankle.y + 0.01, z: 0.15, visibility }
    return { knee, ankle, heel, foot }
  }

  const leftGeo =
    frontLeg === 'left'
      ? makeFrontLeg(lHip, 1, frontKneeAngleDeg)
      : makeBackLeg(lHip, 1, backKneeAngleDeg)
  const rightGeo =
    frontLeg === 'right'
      ? makeFrontLeg(rHip, -1, frontKneeAngleDeg)
      : makeBackLeg(rHip, -1, backKneeAngleDeg)

  landmarks[POSE_LANDMARK_INDEX.NOSE] = {
    x: shoulderMidX + (isSide ? 0.05 : 0),
    y: shoulderMidY - 0.12,
    z: 0,
    visibility,
  }
  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = lShoulder
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = rShoulder
  landmarks[POSE_LANDMARK_INDEX.LEFT_HIP] = lHip
  landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP] = rHip
  landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE] = leftGeo.knee
  landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE] = rightGeo.knee
  landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE] = leftGeo.ankle
  landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE] = rightGeo.ankle
  landmarks[POSE_LANDMARK_INDEX.LEFT_HEEL] = leftGeo.heel
  landmarks[POSE_LANDMARK_INDEX.RIGHT_HEEL] = rightGeo.heel
  landmarks[POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX] = leftGeo.foot
  landmarks[POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX] = rightGeo.foot

  return landmarks
}

function generateLungeRepFrames({
  startTimestamp = 0,
  stepMs = 100,
  frontLeg = 'left',
  peakFrontKneeDeg = 92,
  peakBackKneeDeg = 96,
  descentSteps = 8,
  bottomHoldFrames = 3,
  ascentSteps = 8,
  view = 'frontal',
  medialCollapseRatio = 0,
  trunkLeanDeg = 8,
} = {}) {
  const frames = []
  let ts = startTimestamp

  const pushPose = (frontDeg, backDeg, extra = {}) => {
    frames.push({
      timestamp: ts,
      landmarks: makeLungePose({
        frontLeg,
        frontKneeAngleDeg: frontDeg,
        backKneeAngleDeg: backDeg,
        view,
        trunkLeanDeg,
        ...extra,
      }),
    })
    ts += stepMs
  }

  // Standing baseline
  for (let i = 0; i < 4; i++) {
    pushPose(170, 170, { medialCollapseRatio: 0 })
  }

  // Descent
  for (let i = 1; i <= descentSteps; i++) {
    const t = i / descentSteps
    const frontDeg = 170 - (170 - peakFrontKneeDeg) * t
    const backDeg = 170 - (170 - peakBackKneeDeg) * t
    pushPose(frontDeg, backDeg, {
      medialCollapseRatio: frontDeg < 140 ? medialCollapseRatio : 0,
    })
  }

  // Bottom hold
  for (let i = 0; i < bottomHoldFrames; i++) {
    pushPose(peakFrontKneeDeg, peakBackKneeDeg, { medialCollapseRatio })
  }

  // Ascent
  for (let i = 1; i <= ascentSteps; i++) {
    const t = i / ascentSteps
    const frontDeg = peakFrontKneeDeg + (170 - peakFrontKneeDeg) * t
    const backDeg = peakBackKneeDeg + (170 - peakBackKneeDeg) * t
    pushPose(frontDeg, backDeg, {
      medialCollapseRatio: frontDeg < 140 ? medialCollapseRatio : 0,
    })
  }

  // Return standing
  for (let i = 0; i < 4; i++) {
    pushPose(170, 170, { medialCollapseRatio: 0 })
  }

  return { frames, nextTimestamp: ts }
}

test('counts alternating clean left and right lunge repetitions with zero movement risks', () => {
  const rep1 = generateLungeRepFrames({
    startTimestamp: 0,
    frontLeg: 'left',
    peakFrontKneeDeg: 90,
    trunkLeanDeg: 10,
  })
  const rep2 = generateLungeRepFrames({
    startTimestamp: rep1.nextTimestamp,
    frontLeg: 'right',
    peakFrontKneeDeg: 94,
    trunkLeanDeg: 12,
  })

  const { summary } = analyzeLungeSequence([...rep1.frames, ...rep2.frames])

  assert.equal(summary.exerciseId, 'lunge')
  assert.equal(summary.repCount, 2)
  assert.equal(summary.correctRepCount, 2)
  assert.equal(summary.repHistory[0].frontLeg, 'left')
  assert.equal(summary.repHistory[1].frontLeg, 'right')
  assert.equal(summary.detectedPatterns.length, 0)

  const integration = buildLungeIntegrationResult(summary)
  const enriched = enrichAssessmentResult(integration)
  assert.equal(enriched.exerciseId, 'lunge')
  assert.equal(enriched.repCount, 2)
  assert.equal(enriched.correctRepCount, 2)
  assert.equal(enriched.overallScore, 100)
  assert.ok(enriched.recommendations.some((r) => r.priority === 'maintenance'))
})

test('detects inward front-knee movement in frontal view and maps corrective recommendation', () => {
  const { frames } = generateLungeRepFrames({
    frontLeg: 'left',
    peakFrontKneeDeg: 92,
    view: 'frontal',
    medialCollapseRatio: 0.36,
    trunkLeanDeg: 8,
  })

  const { summary } = analyzeLungeSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 0)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'inward_knee_movement'))

  const enriched = enrichAssessmentResult(buildLungeIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some(
      (r) => r.title === 'Wall-Press Hip & Knee Alignment Split Squat',
    ),
  )
})

test('suppresses false inward-knee warnings in side-on camera view', () => {
  const { frames } = generateLungeRepFrames({
    frontLeg: 'left',
    peakFrontKneeDeg: 92,
    view: 'side',
    medialCollapseRatio: 0,
    trunkLeanDeg: 8,
  })

  const { summary } = analyzeLungeSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.frontalAlignment.isObservable, false)
  assert.ok(!summary.detectedPatterns.some((p) => p.id === 'inward_knee_movement'))
})

test('detects excessive forward torso lean and maps torso stability drill', () => {
  const { frames } = generateLungeRepFrames({
    frontLeg: 'right',
    peakFrontKneeDeg: 95,
    trunkLeanDeg: 38,
  })

  const { summary } = analyzeLungeSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 0)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'forward_torso_lean'))

  const enriched = enrichAssessmentResult(buildLungeIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some(
      (r) => r.title === 'Assisted Upright-Torso Split Squat',
    ),
  )
})

test('detects shallow lunge depth while ignoring tiny standing micro-bends', () => {
  // Micro-bend (144 deg > 135 deg) should NOT be counted as a rep or shallow lunge
  const microBend = generateLungeRepFrames({
    startTimestamp: 0,
    peakFrontKneeDeg: 144,
    peakBackKneeDeg: 146,
    descentSteps: 4,
    ascentSteps: 4,
  })

  // Shallow lunge (120 deg: <= 135 deg valid rep, > 108 deg sufficient depth)
  const shallowRep = generateLungeRepFrames({
    startTimestamp: microBend.nextTimestamp,
    peakFrontKneeDeg: 120,
    peakBackKneeDeg: 124,
  })

  const { summary } = analyzeLungeSequence([...microBend.frames, ...shallowRep.frames])
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 0)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'insufficient_depth'))

  const enriched = enrichAssessmentResult(buildLungeIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some((r) => r.title === 'Target-Pad Assisted Lunge'),
  )
})

test('detects rapid uncontrolled descent and maps tempo split squat drill', () => {
  // Fast 2-step drop at 80ms/frame = 160ms total descent (> 250 deg/s)
  const { frames } = generateLungeRepFrames({
    stepMs: 80,
    frontLeg: 'left',
    peakFrontKneeDeg: 90,
    descentSteps: 2,
    bottomHoldFrames: 2,
    ascentSteps: 8,
    trunkLeanDeg: 8,
  })

  const { summary } = analyzeLungeSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 0)
  assert.ok(summary.detectedPatterns.some((p) => p.id === 'uncontrolled_movement'))

  const enriched = enrichAssessmentResult(buildLungeIntegrationResult(summary))
  assert.ok(
    enriched.recommendations.some((r) => r.title === '3-Second Tempo Split Squat'),
  )
})

test('handles missing, low-visibility, out-of-frame landmarks and single-frame glitch spikes safely', () => {
  const analyzer = createLungeAnalyzer()

  // Missing landmarks
  const emptyRes = analyzer.processFrame({ timestamp: 0, landmarks: [] })
  assert.equal(emptyRes.confidence.isReliable, false)
  assert.equal(emptyRes.repCount, 0)
  assert.equal(emptyRes.detectedPatterns.length, 0)

  // Low visibility
  const lowVisRes = analyzer.processFrame({
    timestamp: 100,
    landmarks: makeLungePose({ frontKneeAngleDeg: 90, visibility: 0.2 }),
  })
  assert.equal(lowVisRes.confidence.isReliable, false)
  assert.equal(lowVisRes.detectedPatterns.length, 0)

  // Out-of-frame ankle
  const outFrameRes = analyzer.processFrame({
    timestamp: 200,
    landmarks: makeLungePose({ frontKneeAngleDeg: 90, outOfFrameAnkle: true }),
  })
  assert.equal(outFrameRes.confidence.isReliable, false)
  assert.equal(outFrameRes.detectedPatterns.length, 0)

  const feedback = createLiveFeedbackFromLungeAnalysis(outFrameRes)
  assert.equal(feedback.length, 1)
  assert.equal(feedback[0].metric, 'Visibility')

  // Standing frames + single-frame 85-deg glitch spike should NOT trigger descent or rep
  analyzer.reset()
  for (let i = 0; i < 4; i++) {
    analyzer.processFrame({
      timestamp: i * 100,
      landmarks: makeLungePose({ frontKneeAngleDeg: 170, backKneeAngleDeg: 170 }),
    })
  }
  const glitchOut = analyzer.processFrame({
    timestamp: 400,
    landmarks: makeLungePose({ frontKneeAngleDeg: 80, backKneeAngleDeg: 85 }),
  })
  assert.equal(glitchOut.currentPhase, LUNGE_PHASES.STANDING)
  const recoveredOut = analyzer.processFrame({
    timestamp: 500,
    landmarks: makeLungePose({ frontKneeAngleDeg: 170, backKneeAngleDeg: 170 }),
  })
  assert.equal(recoveredOut.repCount, 0)
  assert.equal(recoveredOut.detectedPatterns.length, 0)
})

test('suppresses false depth and uncontrolled-movement warnings when bottom frames drop out and recovery jumps occur', () => {
  const analyzer = createLungeAnalyzer()
  let ts = 0

  // Standing baseline
  for (let i = 0; i < 4; i++) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makeLungePose({ frontKneeAngleDeg: 170, backKneeAngleDeg: 170 }),
    })
    ts += 40
  }

  // Partial descent to 124 deg, then bottom frames drop out (occluded rear ankle)
  for (const deg of [150, 140, 130, 124]) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makeLungePose({ frontKneeAngleDeg: deg, backKneeAngleDeg: deg + 4 }),
    })
    ts += 40
  }

  // Occluded bottom frames (missing landmarks)
  for (let i = 0; i < 10; i++) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makeLungePose({ frontKneeAngleDeg: 90, visibility: 0.2 }),
    })
    ts += 40
  }

  // Recovery frames with large angle jump (90 -> 132 -> 145 -> 160 -> 170)
  for (const deg of [132, 145, 155, 165, 170, 170, 170, 170]) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makeLungePose({ frontKneeAngleDeg: deg, backKneeAngleDeg: deg }),
    })
    ts += 40
  }

  const summary = analyzer.getSummary()
  assert.ok(!summary.detectedPatterns.some((p) => p.id === 'insufficient_depth'))
  assert.ok(!summary.detectedPatterns.some((p) => p.id === 'uncontrolled_movement'))
})

test('ignores stance transitions and transition-frame valgus without counting fake reps or risks', () => {
  const analyzer = createLungeAnalyzer()
  let ts = 0

  // Standing
  for (let i = 0; i < 4; i++) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makeLungePose({ frontKneeAngleDeg: 170, backKneeAngleDeg: 170 }),
    })
    ts += 100
  }

  // Stance transition: lead leg stays straight (162-168 deg) with brief valgus-like offset
  // while trailing foot lifts/steps back (110 deg)
  for (const backDeg of [145, 125, 110, 128, 150, 165, 170, 170, 170]) {
    analyzer.processFrame({
      timestamp: ts,
      landmarks: makeLungePose({
        frontLeg: 'left',
        frontKneeAngleDeg: 162,
        backKneeAngleDeg: backDeg,
        view: 'frontal',
        medialCollapseRatio: 0.32,
      }),
    })
    ts += 100
  }

  const summary = analyzer.getSummary()
  assert.equal(summary.repCount, 0)
  assert.equal(summary.detectedPatterns.length, 0)
})
