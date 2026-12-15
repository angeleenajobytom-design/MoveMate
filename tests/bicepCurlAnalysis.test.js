import assert from 'node:assert/strict'
import test from 'node:test'
import { POSE_LANDMARK_INDEX } from '../src/constants/poseLandmarks.js'
import { enrichAssessmentResult } from '../src/utils/recommendationEngine.js'
import {
  BICEP_CURL_PHASES,
  analyzeBicepCurlSequence,
  buildBicepCurlIntegrationResult,
  createBicepCurlAnalyzer,
  createLiveFeedbackFromBicepCurlAnalysis,
} from '../src/utils/bicepCurlAnalyzer.js'

function createBlankLandmarks() {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }))
}

/**
 * Generates a realistic 33-landmark frontal upper-body pose frame with
 * independent left/right elbow angles and upper-arm swing angles.
 */
function makeBicepCurlPose({
  elbowAngleDeg = 170,
  leftElbowAngleDeg = null,
  rightElbowAngleDeg = null,
  upperArmSwingDeg = 8,
  leftUpperArmSwingDeg = null,
  rightUpperArmSwingDeg = null,
  trunkLeanDeg = 4,
  leftVisibility = 0.95,
  rightVisibility = 0.95,
} = {}) {
  const landmarks = createBlankLandmarks()

  const torsoLength = 0.28
  const upperArmLength = 0.17
  const forearmLength = 0.16
  const hipHalfWidth = 0.1
  const shoulderHalfWidth = 0.13

  const trunkRad = (trunkLeanDeg * Math.PI) / 180
  const hipMidY = 0.65
  const shoulderMidX = 0.5 + torsoLength * Math.sin(trunkRad)
  const shoulderMidY = hipMidY - torsoLength * Math.cos(trunkRad)

  const makeArm = (sideSign, vis, armElbowDeg, armSwingDeg) => {
    const upperArmRad = (armSwingDeg * Math.PI) / 180
    const hip = { x: 0.5 + sideSign * hipHalfWidth, y: hipMidY, z: 0, visibility: vis }
    const shoulder = {
      x: shoulderMidX + sideSign * shoulderHalfWidth,
      y: shoulderMidY,
      z: 0,
      visibility: vis,
    }

    const elbow = {
      x: shoulder.x + sideSign * upperArmLength * Math.sin(upperArmRad),
      y: shoulder.y + upperArmLength * Math.cos(upperArmRad),
      z: 0,
      visibility: vis,
    }

    const ux = (shoulder.x - elbow.x) / upperArmLength
    const uy = (shoulder.y - elbow.y) / upperArmLength

    const theta = (armElbowDeg * Math.PI) / 180
    const rotSign = sideSign
    const fx = ux * Math.cos(theta) - rotSign * uy * Math.sin(theta)
    const fy = rotSign * ux * Math.sin(theta) + uy * Math.cos(theta)

    const wrist = {
      x: elbow.x + forearmLength * fx,
      y: elbow.y + forearmLength * fy,
      z: 0,
      visibility: vis,
    }

    return { hip, shoulder, elbow, wrist }
  }

  const left = makeArm(
    1,
    leftVisibility,
    leftElbowAngleDeg ?? elbowAngleDeg,
    leftUpperArmSwingDeg ?? upperArmSwingDeg,
  )
  const right = makeArm(
    -1,
    rightVisibility,
    rightElbowAngleDeg ?? elbowAngleDeg,
    rightUpperArmSwingDeg ?? upperArmSwingDeg,
  )

  landmarks[POSE_LANDMARK_INDEX.LEFT_HIP] = left.hip
  landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP] = right.hip
  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = left.shoulder
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = right.shoulder
  landmarks[POSE_LANDMARK_INDEX.LEFT_ELBOW] = left.elbow
  landmarks[POSE_LANDMARK_INDEX.RIGHT_ELBOW] = right.elbow
  landmarks[POSE_LANDMARK_INDEX.LEFT_WRIST] = left.wrist
  landmarks[POSE_LANDMARK_INDEX.RIGHT_WRIST] = right.wrist

  return landmarks
}

function buildCurlRepFrames({
  startTimestamp = 0,
  stepMs = 100,
  peakElbowAngleDeg = 44,
  curlSteps = 6,
  holdTopFrames = 3,
  lowerSteps = 12,
  activeSide = 'both', // 'both' | 'left' | 'right'
  stationaryAngleDeg = 168,
  poseOptions = {},
  perStepPoseFn = null,
} = {}) {
  const frames = []
  let t = startTimestamp

  const pushPose = (movingAngleDeg, phaseTag, extra = {}) => {
    const dynamic = perStepPoseFn ? perStepPoseFn(phaseTag, movingAngleDeg) : {}
    const leftElbowAngleDeg =
      activeSide === 'right' ? stationaryAngleDeg : movingAngleDeg
    const rightElbowAngleDeg =
      activeSide === 'left' ? stationaryAngleDeg : movingAngleDeg

    frames.push({
      timestamp: t,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg,
        rightElbowAngleDeg,
        ...poseOptions,
        ...extra,
        ...dynamic,
      }),
    })
    t += stepMs
  }

  for (let i = 0; i < 4; i += 1) {
    pushPose(168, 'start')
  }

  for (let i = 1; i <= curlSteps; i += 1) {
    const angle = 168 - ((168 - peakElbowAngleDeg) * i) / curlSteps
    pushPose(angle, 'curl')
  }

  for (let i = 0; i < holdTopFrames; i += 1) {
    pushPose(peakElbowAngleDeg, 'top')
  }

  for (let i = 1; i <= lowerSteps; i += 1) {
    const angle = peakElbowAngleDeg + ((168 - peakElbowAngleDeg) * i) / lowerSteps
    pushPose(angle, 'lower')
  }

  for (let i = 0; i < 4; i += 1) {
    pushPose(168, 'end')
  }

  return { frames, endTimestamp: t }
}

test('bicepCurlAnalyzer tracks all curl phases and counts one clean bilateral rep with Good curl feedback', () => {
  const { frames } = buildCurlRepFrames({ activeSide: 'both' })
  const analyzer = createBicepCurlAnalyzer()
  const perFrame = frames.map((frame) => analyzer.processFrame(frame))
  const summary = analyzer.getSummary()

  const seenPhases = new Set(perFrame.map((f) => f.currentPhase))
  assert.ok(seenPhases.has(BICEP_CURL_PHASES.STARTING))
  assert.ok(seenPhases.has(BICEP_CURL_PHASES.CURLING))
  assert.ok(seenPhases.has(BICEP_CURL_PHASES.TOP))
  assert.ok(seenPhases.has(BICEP_CURL_PHASES.LOWERING))
  assert.ok(seenPhases.has(BICEP_CURL_PHASES.RETURN_TO_START))

  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.detectedPatterns.length, 0)

  const repFrame = perFrame.find((f) => f.repCompletedThisFrame)
  assert.ok(repFrame)
  const feedback = createLiveFeedbackFromBicepCurlAnalysis(repFrame)
  assert.ok(feedback.some((item) => item.message.includes('Good curl!')))
})

test('bicepCurlAnalyzer counts left-arm-only clean curl as exactly one repetition', () => {
  const { frames } = buildCurlRepFrames({ activeSide: 'left' })
  const { summary } = analyzeBicepCurlSequence(frames)

  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.detectedPatterns.length, 0)
  assert.equal(summary.repHistory[0].side, 'left')
})

test('bicepCurlAnalyzer counts right-arm-only clean curl as exactly one repetition', () => {
  const { frames } = buildCurlRepFrames({ activeSide: 'right' })
  const { summary } = analyzeBicepCurlSequence(frames)

  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.detectedPatterns.length, 0)
  assert.equal(summary.repHistory[0].side, 'right')
})

test('bicepCurlAnalyzer counts simultaneous bilateral curl as one repetition even with slight phase stagger', () => {
  // Right arm lags left arm by 2 frames (200 ms) while curling simultaneously
  const frames = []
  const leftAngles = [
    168, 168, 168, 168,
    140, 120, 95, 70, 50, 44,
    44, 44, 44,
    55, 68, 82, 96, 110, 124, 136, 148, 158, 168, 168, 168, 168,
  ]
  const rightAngles = [168, 168, ...leftAngles.slice(0, -2)]

  for (let i = 0; i < leftAngles.length; i += 1) {
    frames.push({
      timestamp: i * 100,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: leftAngles[i],
        rightElbowAngleDeg: rightAngles[i],
      }),
    })
  }

  const { summary } = analyzeBicepCurlSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.repHistory[0].side, 'bilateral')
})

test('bicepCurlAnalyzer counts multiple bilateral reps accurately', () => {
  const rep1 = buildCurlRepFrames({ startTimestamp: 0, activeSide: 'both' })
  const rep2 = buildCurlRepFrames({ startTimestamp: rep1.endTimestamp, activeSide: 'both' })
  const rep3 = buildCurlRepFrames({ startTimestamp: rep2.endTimestamp, activeSide: 'both' })

  const { summary } = analyzeBicepCurlSequence([
    ...rep1.frames,
    ...rep2.frames,
    ...rep3.frames,
  ])

  assert.equal(summary.repCount, 3)
  assert.equal(summary.correctRepCount, 3)
})

test('bicepCurlAnalyzer counts multiple single-arm reps while opposite arm remains stationary', () => {
  const rep1 = buildCurlRepFrames({ startTimestamp: 0, activeSide: 'left' })
  const rep2 = buildCurlRepFrames({ startTimestamp: rep1.endTimestamp, activeSide: 'left' })
  const rep3 = buildCurlRepFrames({ startTimestamp: rep2.endTimestamp, activeSide: 'left' })

  const { summary } = analyzeBicepCurlSequence([
    ...rep1.frames,
    ...rep2.frames,
    ...rep3.frames,
  ])

  assert.equal(summary.repCount, 3)
  assert.equal(summary.correctRepCount, 3)
})

test('bicepCurlAnalyzer suppresses reps and form cues when arms are missing or only one arm is visible', () => {
  const analyzer = createBicepCurlAnalyzer()

  for (let i = 0; i < 4; i += 1) {
    const out = analyzer.processFrame({ timestamp: i * 100, landmarks: [] })
    assert.equal(out.confidence.isReliable, false)
    assert.equal(out.confidence.message, 'Move into the camera view.')
    const fb = createLiveFeedbackFromBicepCurlAnalysis(out)
    assert.equal(fb.length, 1)
    assert.equal(fb[0].message, 'Move into the camera view.')
  }

  for (let i = 4; i < 12; i += 1) {
    const out = analyzer.processFrame({
      timestamp: i * 100,
      landmarks: makeBicepCurlPose({
        elbowAngleDeg: 50,
        upperArmSwingDeg: 55,
        leftVisibility: 0.1,
        rightVisibility: 0.95,
      }),
    })
    assert.equal(out.confidence.bothArmsVisible, false)
    assert.equal(out.confidence.isReliable, false)
    assert.equal(out.detectedPatterns.length, 0)
  }

  assert.equal(analyzer.getSummary().repCount, 0)
})

test('bicepCurlAnalyzer does not count single-arm incomplete curl and flags Complete the curling movement', () => {
  const shallowLeftSeq = buildCurlRepFrames({
    activeSide: 'left',
    peakElbowAngleDeg: 95,
  })
  const shallowRes = analyzeBicepCurlSequence(shallowLeftSeq.frames).summary

  assert.equal(shallowRes.repCount, 0)
  assert.equal(shallowRes.correctRepCount, 0)
  assert.ok(
    shallowRes.detectedPatterns.some(
      (p) => p.type === 'incomplete_curl' && p.title === 'Complete the curling movement.',
    ),
  )
})

test('bicepCurlAnalyzer detects single-arm elbow drift only on the participating arm', () => {
  // Participating left arm drifts -> flagged
  const driftLeftSeq = buildCurlRepFrames({
    activeSide: 'left',
    poseOptions: {
      leftUpperArmSwingDeg: 45,
      rightUpperArmSwingDeg: 8,
    },
  })
  const driftRes = analyzeBicepCurlSequence(driftLeftSeq.frames).summary
  assert.equal(driftRes.repCount, 1)
  assert.equal(driftRes.correctRepCount, 0)
  assert.ok(
    driftRes.detectedPatterns.some(
      (p) => p.type === 'elbow_drift' && p.title === 'Keep your elbows close to your body.',
    ),
  )

  // Left arm curls cleanly while stationary right arm sits wide -> NOT flagged
  const cleanLeftWideStationaryRight = buildCurlRepFrames({
    activeSide: 'left',
    poseOptions: {
      leftUpperArmSwingDeg: 8,
      rightUpperArmSwingDeg: 45,
    },
  })
  const cleanRes = analyzeBicepCurlSequence(cleanLeftWideStationaryRight.frames).summary
  assert.equal(cleanRes.repCount, 1)
  assert.equal(cleanRes.correctRepCount, 1)
  assert.equal(cleanRes.detectedPatterns.length, 0)
})

test('bicepCurlAnalyzer detects single-arm uncontrolled lowering and upper-body swing', () => {
  // Controlled-fast smooth lowering (~300 ms measured lowering duration) should remain clean
  const smoothFastSeq = buildCurlRepFrames({
    activeSide: 'left',
    stepMs: 40,
    curlSteps: 10,
    holdTopFrames: 3,
    lowerSteps: 9, // ~360 ms total lowering (~280–320 ms measured) smoothly
  })
  const smoothFastRes = analyzeBicepCurlSequence(smoothFastSeq.frames).summary
  assert.equal(smoothFastRes.repCount, 1)
  assert.equal(smoothFastRes.correctRepCount, 1)
  assert.ok(smoothFastRes.repHistory[0].loweringDurationMs < 450)
  assert.equal(smoothFastRes.detectedPatterns.length, 0)

  // Clearly abrupt/uncontrolled lowering (right arm free-fall drop)
  const fastLowerRightSeq = buildCurlRepFrames({
    activeSide: 'right',
    stepMs: 50,
    curlSteps: 10,
    lowerSteps: 3, // ~150 ms lowering
  })
  const fastLowerRes = analyzeBicepCurlSequence(fastLowerRightSeq.frames).summary
  assert.equal(fastLowerRes.repCount, 1)
  assert.equal(fastLowerRes.correctRepCount, 0)
  assert.ok(
    fastLowerRes.detectedPatterns.some(
      (p) =>
        p.type === 'uncontrolled_lowering' &&
        p.title === 'Lower your arms in a controlled manner.',
    ),
  )

  // Abrupt jerky drop (~360 ms lowering with sudden collapse after initial slow drift)
  const jerkyAngles = [
    168, 168, 168, 168,
    145, 120, 95, 70, 50, 44,
    44, 44, 44,
    52, 56, 60, 64, 68, 118, 168, 168, 168,
  ]
  const jerkyFrames = jerkyAngles.map((ang, idx) => ({
    timestamp: idx * 50,
    landmarks: makeBicepCurlPose({
      leftElbowAngleDeg: ang,
      rightElbowAngleDeg: 168,
    }),
  }))
  const jerkyRes = analyzeBicepCurlSequence(jerkyFrames).summary
  assert.equal(jerkyRes.repCount, 1)
  assert.equal(jerkyRes.correctRepCount, 0)
  assert.ok(
    jerkyRes.detectedPatterns.some(
      (p) =>
        p.type === 'uncontrolled_lowering' &&
        p.title === 'Lower your arms in a controlled manner.',
    ),
  )

  // Shared torso swing during curl
  const swingSeq = buildCurlRepFrames({
    activeSide: 'left',
    perStepPoseFn: (phaseTag) =>
      phaseTag === 'curl' || phaseTag === 'top' ? { trunkLeanDeg: 25 } : { trunkLeanDeg: 2 },
  })
  const swingRes = analyzeBicepCurlSequence(swingSeq.frames).summary
  assert.equal(swingRes.repCount, 1)
  assert.equal(swingRes.correctRepCount, 0)
  assert.ok(
    swingRes.detectedPatterns.some(
      (p) => p.type === 'body_swing' && p.title === 'Avoid swinging your upper body.',
    ),
  )
})

test('buildBicepCurlIntegrationResult and enrichAssessmentResult generate Bicep Curl recommendations', () => {
  const { frames } = buildCurlRepFrames({
    activeSide: 'right',
    poseOptions: { rightUpperArmSwingDeg: 45 },
  })
  const { summary } = analyzeBicepCurlSequence(frames)
  const rawResult = buildBicepCurlIntegrationResult(summary)

  assert.equal(rawResult.exerciseId, 'bicep_curl')
  assert.equal(rawResult.repCount, 1)
  assert.equal(rawResult.correctRepCount, 0)

  const enriched = enrichAssessmentResult(rawResult, { exerciseId: 'bicep_curl' })
  assert.equal(enriched.exerciseId, 'bicep_curl')
  assert.equal(enriched.correctRepCount, 0)
  assert.ok(enriched.recommendations.length >= 1)
  assert.ok(
    enriched.recommendations.some((rec) =>
      rec.title.includes('Wall-Supported Strict Bicep Curl'),
    ),
  )

  const cleanSummary = analyzeBicepCurlSequence(
    buildCurlRepFrames({ activeSide: 'left' }).frames,
  ).summary
  const cleanEnriched = enrichAssessmentResult(
    buildBicepCurlIntegrationResult(cleanSummary),
    { exerciseId: 'bicep_curl' },
  )
  assert.equal(cleanEnriched.repCount, 1)
  assert.equal(cleanEnriched.correctRepCount, 1)
  assert.equal(cleanEnriched.recommendations.length, 1)
  assert.equal(
    cleanEnriched.recommendations[0].title,
    'Controlled Tempo Strict Bicep Curl',
  )
})

test('bicepCurlAnalyzer rejects a too-fast movement under minRepDurationMs and counts a subsequent valid-duration rep', () => {
  const tooFastRep = buildCurlRepFrames({
    activeSide: 'left',
    startTimestamp: 0,
    stepMs: 25,
    curlSteps: 4,
    holdTopFrames: 1,
    lowerSteps: 4, // ~225 ms total movement < 350 ms minRepDurationMs
  })
  const validRep = buildCurlRepFrames({
    activeSide: 'left',
    startTimestamp: tooFastRep.endTimestamp + 200,
    stepMs: 100, // > 1000 ms total movement >= 350 ms minRepDurationMs
  })

  const tooFastOnly = analyzeBicepCurlSequence(tooFastRep.frames).summary
  assert.equal(tooFastOnly.repCount, 0)

  const combined = analyzeBicepCurlSequence([
    ...tooFastRep.frames,
    ...validRep.frames,
  ]).summary
  assert.equal(combined.repCount, 1)
  assert.equal(combined.correctRepCount, 1)
})

test('bicepCurlAnalyzer handles lowering followed by a resting pause without getting stuck or inflating lowering duration', () => {
  // Curl to 44 deg, lower smoothly to slightly bent 145 deg, pause for 2400 ms
  const angles = [
    168, 168, 168, 168,
    140, 115, 90, 68, 50, 44,
    44, 44, 44,
    56, 70, 86, 102, 118, 132, 145,
    ...Array.from({ length: 24 }, () => 145),
  ]
  const frames = angles.map((ang, idx) => ({
    timestamp: idx * 100,
    landmarks: makeBicepCurlPose({
      leftElbowAngleDeg: ang,
      rightElbowAngleDeg: 168,
    }),
  }))

  const { summary } = analyzeBicepCurlSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.ok(summary.repHistory[0].loweringDurationMs <= 1000)
  assert.equal(summary.currentPhase, BICEP_CURL_PHASES.STARTING)
})

test('bicepCurlAnalyzer resets lowering accumulators when lowering is followed by a new curl', () => {
  // Attempt 1 curls to 44 deg, drops rapidly partway down to 120 deg (injecting rapid drop frames),
  // then immediately reverses into a clean full rep without inheriting stale lowering data
  const frames = []
  let t = 0
  const push = (ang, stepMs = 100) => {
    frames.push({
      timestamp: t,
      landmarks: makeBicepCurlPose({ leftElbowAngleDeg: ang, rightElbowAngleDeg: 168 }),
    })
    t += stepMs
  }

  for (const a of [168, 168, 168, 168, 140, 110, 80, 52, 44, 44, 44]) push(a, 100)
  // Fast partial drop toward 120 deg (50ms steps -> >440 deg/s)
  for (const a of [60, 92, 122]) push(a, 50)
  // Immediately start a new controlled curl from 122 -> 44 and lower smoothly to 168
  for (const a of [105, 84, 64, 48, 44, 44, 44]) push(a, 100)
  for (let i = 1; i <= 12; i += 1) push(44 + (124 * i) / 12, 100)
  for (let i = 0; i < 4; i += 1) push(168, 100)

  const { summary } = analyzeBicepCurlSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.detectedPatterns.length, 0)
})

test('bicepCurlAnalyzer ignores isolated tracking spikes during a long controlled lowering phase', () => {
  // Slow ~2800 ms lowering with a 2-frame MediaPipe jump (> 500 deg/s) in the middle
  const frames = []
  let t = 0
  const push = (ang, stepMs = 100) => {
    frames.push({
      timestamp: t,
      landmarks: makeBicepCurlPose({ leftElbowAngleDeg: ang, rightElbowAngleDeg: 168 }),
    })
    t += stepMs
  }

  for (const a of [168, 168, 168, 168, 140, 110, 80, 52, 44, 44, 44]) push(a, 100)
  const slowLowering = [
    50, 54, 58, 62, 66, 70, 74, 78, 82, 86, 90,
    122, 152, 98, // isolated 2-frame spike then back to smooth 98
    102, 106, 110, 116, 122, 128, 134, 140, 146, 152, 158, 164, 168, 168, 168, 168,
  ]
  for (const a of slowLowering) push(a, 100)

  const { summary } = analyzeBicepCurlSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
  assert.equal(summary.detectedPatterns.length, 0)
})

test('bicepCurlAnalyzer flags genuinely rapid sustained uncontrolled lowering and counts consecutive valid reps', () => {
  // Genuinely rapid drop (~250 ms across 5 frames at > 500 deg/s)
  const rapidDrop = buildCurlRepFrames({
    activeSide: 'left',
    stepMs: 50,
    curlSteps: 10,
    holdTopFrames: 3,
    lowerSteps: 5, // 250 ms total lowering
  })
  const rapidRes = analyzeBicepCurlSequence(rapidDrop.frames).summary
  assert.equal(rapidRes.repCount, 1)
  assert.equal(rapidRes.correctRepCount, 0)
  assert.ok(
    rapidRes.detectedPatterns.some((p) => p.type === 'uncontrolled_lowering'),
  )

  // Multiple consecutive valid reps with slight pauses
  const r1 = buildCurlRepFrames({ startTimestamp: 0, activeSide: 'right' })
  const r2 = buildCurlRepFrames({ startTimestamp: r1.endTimestamp + 300, activeSide: 'right' })
  const r3 = buildCurlRepFrames({ startTimestamp: r2.endTimestamp + 300, activeSide: 'right' })
  const multiRes = analyzeBicepCurlSequence([
    ...r1.frames,
    ...r2.frames,
    ...r3.frames,
  ]).summary
  assert.equal(multiRes.repCount, 3)
  assert.equal(multiRes.correctRepCount, 3)
})

test('bicepCurlAnalyzer detects slow smooth upward recurl after mid-lowering pause at 30 FPS and 60 FPS', () => {
  for (const fps of [30, 60]) {
    const stepMs = 1000 / fps
    const frames = []
    let t = 0
    const push = (ang) => {
      frames.push({
        timestamp: t,
        landmarks: makeBicepCurlPose({ leftElbowAngleDeg: ang, rightElbowAngleDeg: 168 }),
      })
      t += stepMs
    }

    // Initial curl to 44 deg
    for (let i = 0; i < 6; i += 1) push(168)
    for (let i = 1; i <= Math.round(0.6 * fps); i += 1) {
      push(168 - (124 * i) / Math.round(0.6 * fps))
    }
    for (let i = 0; i < 4; i += 1) push(44)

    // Lower halfway to ~104 deg, pause ~400 ms
    const halfLowerSteps = Math.round(0.4 * fps)
    for (let i = 1; i <= halfLowerSteps; i += 1) {
      push(44 + (60 * i) / halfLowerSteps)
    }
    for (let i = 0; i < Math.round(0.4 * fps); i += 1) push(104)

    // Slow, smooth upward recurl (~60 deg/s: 104 -> 44 over 1.0 s)
    const slowRecurlSteps = fps
    for (let i = 1; i <= slowRecurlSteps; i += 1) {
      push(104 - (60 * i) / slowRecurlSteps)
    }
    for (let i = 0; i < 4; i += 1) push(44)

    // Complete controlled lowering to 168 deg over 1.0 s
    for (let i = 1; i <= fps; i += 1) {
      push(44 + (124 * i) / fps)
    }
    for (let i = 0; i < 6; i += 1) push(168)

    const { summary } = analyzeBicepCurlSequence(frames)
    assert.equal(summary.repCount, 1, `Expected 1 rep at ${fps} FPS`)
    assert.equal(summary.correctRepCount, 1, `Expected 1 clean rep at ${fps} FPS`)
    assert.equal(summary.detectedPatterns.length, 0)
  }
})

test('bicepCurlAnalyzer resets cleanly after pauses around 95-109 deg and 145-149 deg without trunk contamination', () => {
  // 1. Pause at ~102 deg (95-109 deg) with extreme trunk swing on aborted first attempt,
  // followed by a clean curl (trunkLeanDeg = 4) -> trunk swing must NOT contaminate the new rep
  const frames95 = []
  let t = 0
  const push95 = (ang, trunkDeg = 4, stepMs = 50) => {
    frames95.push({
      timestamp: t,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: ang,
        rightElbowAngleDeg: 168,
        trunkLeanDeg: trunkDeg,
      }),
    })
    t += stepMs
  }

  for (let i = 0; i < 5; i += 1) push95(168, 4)
  for (const a of [150, 125, 95, 65, 44, 44, 44]) push95(a, 28)
  for (const a of [55, 70, 86, 102]) push95(a, 18)
  // Pause at 102 deg with clean upright posture (4 deg)
  for (let i = 0; i < 8; i += 1) push95(102, 4)
  // Slow smooth recurl from 102 -> 44 and controlled lowering to 168
  for (let i = 1; i <= 14; i += 1) push95(102 - (58 * i) / 14, 4)
  for (let i = 0; i < 4; i += 1) push95(44, 4)
  for (let i = 1; i <= 20; i += 1) push95(44 + (124 * i) / 20, 4)
  for (let i = 0; i < 6; i += 1) push95(168, 4)

  const res95 = analyzeBicepCurlSequence(frames95).summary
  assert.equal(res95.repCount, 1)
  assert.equal(res95.correctRepCount, 1)
  assert.equal(res95.detectedPatterns.length, 0)
  assert.ok((res95.repHistory[0].maxTrunkSwingDelta ?? 0) < 10)

  // 2. Pause at ~146 deg (145-149 deg, < 600 ms) followed by recurl
  const frames146 = []
  let t2 = 0
  const push146 = (ang, stepMs = 50) => {
    frames146.push({
      timestamp: t2,
      landmarks: makeBicepCurlPose({ leftElbowAngleDeg: ang, rightElbowAngleDeg: 168 }),
    })
    t2 += stepMs
  }
  for (let i = 0; i < 5; i += 1) push146(168)
  for (const a of [145, 115, 85, 55, 44, 44, 44]) push146(a)
  for (let i = 1; i <= 16; i += 1) push146(44 + (102 * i) / 16) // down to 146 deg
  for (let i = 0; i < 6; i += 1) push146(146) // 300 ms pause (< 600 ms)
  for (let i = 1; i <= 16; i += 1) push146(146 - (102 * i) / 16) // smooth recurl to 44
  for (let i = 0; i < 4; i += 1) push146(44)
  for (let i = 1; i <= 20; i += 1) push146(44 + (124 * i) / 20)
  for (let i = 0; i < 6; i += 1) push146(168)

  const res146 = analyzeBicepCurlSequence(frames146).summary
  assert.equal(res146.repCount, 1)
  assert.equal(res146.correctRepCount, 1)
})

test('bicepCurlAnalyzer keeps a genuine near-top bounce as a single repetition', () => {
  const frames = []
  let t = 0
  const push = (ang) => {
    frames.push({
      timestamp: t,
      landmarks: makeBicepCurlPose({ leftElbowAngleDeg: ang, rightElbowAngleDeg: 168 }),
    })
    t += 50
  }

  for (let i = 0; i < 4; i += 1) push(168)
  for (let i = 1; i <= 10; i += 1) push(168 - (124 * i) / 10)
  for (let i = 0; i < 3; i += 1) push(44)
  // Slight drop to ~58 deg then genuine near-top bounce back to 44 deg
  for (const a of [49, 54, 58, 52, 46, 44, 44]) push(a)
  for (let i = 1; i <= 20; i += 1) push(44 + (124 * i) / 20)
  for (let i = 0; i < 5; i += 1) push(168)

  const { summary } = analyzeBicepCurlSequence(frames)
  assert.equal(summary.repCount, 1)
  assert.equal(summary.correctRepCount, 1)
})

test('bicepCurlAnalyzer excludes post-dropout jump from lowering warnings while keeping rapid and normal lowering accurate', () => {
  // 1. Tracking dropout followed by a large angle jump during controlled lowering (< 450ms)
  const dropoutFrames = []
  let t1 = 0
  const pushValid1 = (leftDeg) => {
    dropoutFrames.push({
      timestamp: t1,
      landmarks: makeBicepCurlPose({ leftElbowAngleDeg: leftDeg, rightElbowAngleDeg: 168 }),
    })
    t1 += 30
  }

  for (let i = 0; i < 5; i += 1) pushValid1(168)
  for (let i = 1; i <= 10; i += 1) pushValid1(168 - (124 * i) / 10)
  for (let i = 0; i < 3; i += 1) pushValid1(44)
  for (const ang of [52, 58, 64, 70, 76]) pushValid1(ang)
  // Simulate visibility dropout frame
  dropoutFrames.push({ timestamp: t1, landmarks: [] })
  t1 += 30
  // Large post-dropout catch-up jump followed by smooth completion
  for (const ang of [132, 138, 144, 150, 158, 168, 168, 168]) pushValid1(ang)

  const dropoutRes = analyzeBicepCurlSequence(dropoutFrames).summary
  assert.equal(dropoutRes.repCount, 1)
  assert.equal(dropoutRes.correctRepCount, 1)
  assert.equal(dropoutRes.detectedPatterns.length, 0)

  // 2. Genuine rapid continuous lowering is still flagged as uncontrolled_lowering
  const rapidDrop = buildCurlRepFrames({
    activeSide: 'left',
    stepMs: 40,
    curlSteps: 10,
    holdTopFrames: 3,
    lowerSteps: 4,
  })
  const rapidRes = analyzeBicepCurlSequence(rapidDrop.frames).summary
  assert.equal(rapidRes.repCount, 1)
  assert.equal(rapidRes.correctRepCount, 0)
  assert.ok(rapidRes.detectedPatterns.some((p) => p.type === 'uncontrolled_lowering'))

  // 3. Normal controlled lowering remains clean
  const normalDrop = buildCurlRepFrames({
    activeSide: 'left',
    stepMs: 80,
    curlSteps: 10,
    holdTopFrames: 3,
    lowerSteps: 12,
  })
  const normalRes = analyzeBicepCurlSequence(normalDrop.frames).summary
  assert.equal(normalRes.repCount, 1)
  assert.equal(normalRes.correctRepCount, 1)
  assert.equal(normalRes.detectedPatterns.length, 0)
})

test('bicepCurlAnalyzer rejects high-visibility single-frame jumps and recovers from mid-lowering glitches', () => {
  // 1. High-visibility single-frame landmark jump at top does not contaminate lowering or duration
  const topJumpFrames = []
  let t1 = 0
  const pushJump1 = (ang) => {
    topJumpFrames.push({
      timestamp: t1,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: ang,
        rightElbowAngleDeg: 168,
        leftVisibility: 0.95,
        rightVisibility: 0.95,
      }),
    })
    t1 += 40
  }

  for (let i = 0; i < 5; i += 1) pushJump1(168)
  for (let i = 1; i <= 10; i += 1) pushJump1(168 - (124 * i) / 10)
  for (let i = 0; i < 3; i += 1) pushJump1(44)
  // High-visibility single-frame spike at top (44 -> 174 -> 44)
  pushJump1(174)
  pushJump1(44)
  for (let i = 1; i <= 12; i += 1) pushJump1(44 + (124 * i) / 12)
  for (let i = 0; i < 5; i += 1) pushJump1(168)

  const topJumpRes = analyzeBicepCurlSequence(topJumpFrames).summary
  assert.equal(topJumpRes.repCount, 1)
  assert.equal(topJumpRes.correctRepCount, 1)
  assert.equal(topJumpRes.detectedPatterns.length, 0)
  assert.ok(topJumpRes.repHistory[0].loweringDurationMs >= 350)

  // 2. Mid-lowering high-visibility angle glitch does not trigger EMA rebound warnings
  const midGlitchFrames = []
  let t2 = 0
  const pushJump2 = (ang) => {
    midGlitchFrames.push({
      timestamp: t2,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: ang,
        rightElbowAngleDeg: 168,
        leftVisibility: 0.95,
        rightVisibility: 0.95,
      }),
    })
    t2 += 40
  }

  for (let i = 0; i < 5; i += 1) pushJump2(168)
  for (let i = 1; i <= 10; i += 1) pushJump2(168 - (124 * i) / 10)
  for (let i = 0; i < 3; i += 1) pushJump2(44)
  for (const ang of [54, 64, 74, 84, 94, 24, 104, 114, 126, 138, 150, 162, 168, 168, 168]) {
    pushJump2(ang)
  }

  const midGlitchRes = analyzeBicepCurlSequence(midGlitchFrames).summary
  assert.equal(midGlitchRes.repCount, 1)
  assert.equal(midGlitchRes.correctRepCount, 1)
  assert.equal(midGlitchRes.detectedPatterns.length, 0)

  // 3. Persistent pose shift after a glitch reinitializes smoothing safely without lowering warnings
  const persistentShiftFrames = []
  let t3 = 0
  const pushJump3 = (ang) => {
    persistentShiftFrames.push({
      timestamp: t3,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: ang,
        rightElbowAngleDeg: 168,
        leftVisibility: 0.95,
        rightVisibility: 0.95,
      }),
    })
    t3 += 40
  }

  for (let i = 0; i < 5; i += 1) pushJump3(168)
  for (let i = 1; i <= 10; i += 1) pushJump3(168 - (124 * i) / 10)
  for (let i = 0; i < 3; i += 1) pushJump3(44)
  for (const ang of [54, 64, 74, 138, 144, 150, 158, 168, 168, 168]) {
    pushJump3(ang)
  }

  const persistentRes = analyzeBicepCurlSequence(persistentShiftFrames).summary
  assert.equal(persistentRes.repCount, 1)
  assert.equal(persistentRes.correctRepCount, 1)
  assert.equal(persistentRes.detectedPatterns.length, 0)
})

test('bicepCurlAnalyzer excludes non-upright setup frames and formats incomplete attempt frequency cleanly', () => {
  // 1. Non-upright setup frames (trunkLean > 40 deg, wide upper-arm flare) + clean upright rep + bent camera-stop frames
  const setupFrames = []
  let ts = 0
  const pushSetup = (leftDeg, extra = {}) => {
    setupFrames.push({
      timestamp: ts,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: leftDeg,
        rightElbowAngleDeg: 168,
        ...extra,
      }),
    })
    ts += 50
  }

  // Bent-over camera setup simulating curl-like elbow motion & wide arm flare (inside [0,1] bounds)
  for (const ang of [168, 130, 90, 50, 44, 44, 80, 120, 168, 168]) {
    pushSetup(ang, { trunkLeanDeg: -65, leftUpperArmSwingDeg: 75 })
  }

  // Upright clean curl
  const cleanUpright = buildCurlRepFrames({
    startTimestamp: ts + 100,
    activeSide: 'left',
    poseOptions: { trunkLeanDeg: 4, leftUpperArmSwingDeg: 8, rightUpperArmSwingDeg: 8 },
  })
  const allFrames = [...setupFrames, ...cleanUpright.frames]
  ts = cleanUpright.endTimestamp + 50
  // Bent camera-stop frames after valid rep (all landmarks inside frame bounds)
  for (const ang of [160, 110, 82, 82, 125, 168, 168]) {
    allFrames.push({
      timestamp: ts,
      landmarks: makeBicepCurlPose({
        leftElbowAngleDeg: ang,
        rightElbowAngleDeg: 168,
        trunkLeanDeg: -55,
        leftUpperArmSwingDeg: 75,
      }),
    })
    ts += 50
  }

  const setupRes = analyzeBicepCurlSequence(allFrames).summary
  assert.equal(setupRes.repCount, 1)
  assert.equal(setupRes.correctRepCount, 1)
  assert.equal(setupRes.detectedPatterns.length, 0)
  assert.ok(setupRes.trunkLeanAngle <= 10)
  assert.ok(setupRes.upperArmAngles.left <= 25)

  // 2. Incomplete-curl frequency reports incomplete attempt count rather than "2 of 1 reps"
  const rep1 = buildCurlRepFrames({ startTimestamp: 0, activeSide: 'left' })
  const inc1 = buildCurlRepFrames({
    startTimestamp: rep1.endTimestamp + 200,
    activeSide: 'left',
    peakElbowAngleDeg: 84,
  })
  const inc2 = buildCurlRepFrames({
    startTimestamp: inc1.endTimestamp + 700,
    activeSide: 'right',
    peakElbowAngleDeg: 88,
  })

  const incRes = analyzeBicepCurlSequence([
    ...rep1.frames,
    ...inc1.frames,
    ...inc2.frames,
  ]).summary
  assert.equal(incRes.repCount, 1)
  const incompletePattern = incRes.detectedPatterns.find((p) => p.type === 'incomplete_curl')
  assert.ok(incompletePattern)
  assert.equal(incompletePattern.frequency, '2 incomplete attempts detected')
})
