/**
 * Bicep Curl Corrective Exercise & Coaching Catalog
 * -------------------------------------------------
 * Dedicated corrective guidance for Bicep Curl movement patterns.
 * Kept strictly separate from `correctiveExercises.js` so existing
 * Squat recommendations and tests remain untouched.
 */

import { SAFETY_DISCLAIMER } from './correctiveExercises.js';

export const BICEP_CURL_PATTERN_CATEGORIES = {
  ELBOW_DRIFT: 'elbow_drift',
  BODY_SWING: 'body_swing',
  INCOMPLETE_CURL: 'incomplete_curl',
  UNCONTROLLED_LOWERING: 'uncontrolled_lowering',
  BICEP_CURL_MAINTENANCE: 'bicep_curl_maintenance',
};

export const BICEP_CURL_CORRECTIVE_CATALOG = [
  {
    id: 'wall-braced-strict-curl',
    patternCategory: BICEP_CURL_PATTERN_CATEGORIES.ELBOW_DRIFT,
    patternLabel: 'Upper-Arm Drift / Flared Elbows',
    matchKeywords: [
      'elbow',
      'elbows close',
      'elbow drift',
      'upper arm',
      'upper-arm',
      'flare',
      'flaring',
    ],
    bodyRegion: 'Shoulders & Elbows',
    issueExplanation:
      'Your elbows drifted away from your sides while curling, shifting tension away from the biceps and onto the front shoulders.',
    title: 'Wall-Supported Strict Bicep Curl',
    targetIssue: 'Keep your elbows close to your body.',
    dosage: '3 sets × 10–12 reps',
    sets: 3,
    reps: '10–12 reps',
    priority: 'primary',
    description:
      'Uses light wall contact behind the shoulders and upper arms to cue stationary elbow alignment throughout each curl.',
    instructions: [
      'Stand with your upper back and the backs of your upper arms resting lightly against a flat wall.',
      'Step your feet slightly forward with knees soft and palms facing forward.',
      'Pin your elbows gently near your ribs and curl your hands toward your shoulders without letting your elbows lift off the wall.',
      'Lower smoothly back down while keeping your upper arms vertical.',
    ],
    cues: [
      'Keep upper arms perpendicular to the floor',
      'Pin elbows softly alongside your ribcage',
      'Use a manageable resistance that allows zero elbow swing',
    ],
  },
  {
    id: 'tall-kneeling-core-curl',
    patternCategory: BICEP_CURL_PATTERN_CATEGORIES.BODY_SWING,
    patternLabel: 'Upper-Body Swinging / Momentum',
    matchKeywords: [
      'swing',
      'swinging',
      'upper body',
      'torso',
      'momentum',
      'rocking',
      'lean',
    ],
    bodyRegion: 'Trunk & Core',
    issueExplanation:
      'Torso rocking adds momentum to lift the weight, reducing controlled bicep engagement and increasing lower-back strain.',
    title: 'Tall-Kneeling Core-Braced Curl',
    targetIssue: 'Avoid swinging your upper body.',
    dosage: '3 sets × 8–10 reps',
    sets: 3,
    reps: '8–10 reps',
    priority: 'primary',
    description:
      'Removes lower-body drive so your midsection stays braced and only the elbow joint moves during the curl.',
    instructions: [
      'Kneel upright on a mat with hips extended, glutes lightly engaged, and ribs stacked over your pelvis.',
      'Hold light dumbbells or a resistance band at your sides with arms straight.',
      'Brace your core gently before initiating the curl and keep your shoulders still.',
      'Curl smoothly to the top without leaning backward, then lower with control.',
    ],
    cues: [
      'Keep chest stacked directly over hips',
      'Exhale softly as you curl upward',
      'Choose a lighter load if your torso begins to sway',
    ],
  },
  {
    id: 'full-rom-pause-curl',
    patternCategory: BICEP_CURL_PATTERN_CATEGORIES.INCOMPLETE_CURL,
    patternLabel: 'Incomplete Curling Range of Motion',
    matchKeywords: [
      'complete the curling',
      'incomplete',
      'range of motion',
      'full curl',
      'short',
      'flexion',
    ],
    bodyRegion: 'Elbows',
    issueExplanation:
      'Stopping the curl before full elbow flexion limits bicep recruitment through the top half of the movement.',
    title: 'Full-Range Pause Bicep Curl',
    targetIssue: 'Complete the curling movement.',
    dosage: '3 sets × 10 reps',
    sets: 3,
    reps: '10 reps',
    priority: 'primary',
    description:
      'Builds strength and awareness through the complete flexion arc with a brief squeeze at peak contraction.',
    instructions: [
      'Stand tall with feet hip-width apart and arms fully extended at your sides.',
      'Curl both forearms all the way up until your hands approach shoulder height without lifting your elbows.',
      'Pause for 1 second at the top contraction to confirm full flexion.',
      'Extend all the way back down to the starting position before beginning the next rep.',
    ],
    cues: [
      'Start each rep from a full straight-arm position',
      'Squeeze gently for 1 second at the top',
      'Keep wrists neutral and aligned with forearms',
    ],
  },
  {
    id: 'tempo-eccentric-curl',
    patternCategory: BICEP_CURL_PATTERN_CATEGORIES.UNCONTROLLED_LOWERING,
    patternLabel: 'Fast / Uncontrolled Lowering',
    matchKeywords: [
      'lower your arms',
      'controlled manner',
      'uncontrolled',
      'eccentric',
      'lowering',
      'fast',
      'drop',
    ],
    bodyRegion: 'Elbows & Forearms',
    issueExplanation:
      'Letting the arms drop quickly on the way down misses valuable eccentric muscle control and stresses the elbow joint.',
    title: '3-Second Eccentric Tempo Curl',
    targetIssue: 'Lower your arms in a controlled manner.',
    dosage: '3 sets × 8–10 reps',
    sets: 3,
    reps: '8–10 reps',
    priority: 'primary',
    description:
      'Slows down the lowering phase with a deliberate 3-second count to reinforce smooth muscular control.',
    instructions: [
      'Stand tall with elbows tucked comfortably at your sides and shoulders relaxed.',
      'Curl smoothly up over 1–2 seconds to full flexion.',
      'Count slowly ("one-thousand-one, one-thousand-two, one-thousand-three") as you lower your forearms back down.',
      'Stop smoothly at full extension without letting the arms bounce at the bottom.',
    ],
    cues: [
      'Take 3 full seconds to lower on every repetition',
      'Resist gravity smoothly all the way to the bottom',
      'Keep shoulders relaxed away from your ears',
    ],
  },
  {
    id: 'controlled-strict-curl-maintenance',
    patternCategory: BICEP_CURL_PATTERN_CATEGORIES.BICEP_CURL_MAINTENANCE,
    patternLabel: 'Controlled Bicep Curl Mechanics',
    matchKeywords: ['good curl', 'optimal', 'maintenance', 'clean'],
    bodyRegion: 'Upper Body',
    issueExplanation:
      'Your curls showed steady elbow alignment, full range of motion, and controlled lowering with no major form issues flagged.',
    title: 'Controlled Tempo Strict Bicep Curl',
    targetIssue: 'Upper-Body Form Maintenance',
    dosage: '2–3 sets × 10–12 reps',
    sets: 2,
    reps: '10–12 reps',
    priority: 'maintenance',
    description:
      'Reinforces strict elbow stability, full flexion-extension range, and smooth eccentric tempo.',
    instructions: [
      'Stand upright with feet hip-width apart and core lightly braced.',
      'Keep upper arms steady at your sides and curl through full elbow flexion.',
      'Pause briefly at the top, then lower over 2–3 seconds to full extension.',
    ],
    cues: [
      'Maintain stationary elbows and an upright torso',
      'Use smooth 2-1-2 curl-pause-lower rhythm',
    ],
  },
];

export { SAFETY_DISCLAIMER };
