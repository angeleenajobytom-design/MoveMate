/**
 * Lunge Corrective Exercise & Coaching Catalog
 * --------------------------------------------
 * Dedicated corrective guidance for Lunge movement patterns.
 * Kept strictly separate from Squat and Bicep Curl catalogs so existing
 * recommendations and tests remain untouched.
 */

import { SAFETY_DISCLAIMER } from './correctiveExercises.js';

export const LUNGE_PATTERN_CATEGORIES = {
  INWARD_KNEE: 'inward_knee_movement',
  TORSO_LEAN: 'forward_torso_lean',
  INSUFFICIENT_DEPTH: 'insufficient_depth',
  UNCONTROLLED_MOVEMENT: 'uncontrolled_movement',
  LUNGE_MAINTENANCE: 'lunge_maintenance',
};

export const LUNGE_CORRECTIVE_CATALOG = [
  {
    id: 'banded-split-squat-tracking',
    patternCategory: LUNGE_PATTERN_CATEGORIES.INWARD_KNEE,
    patternLabel: 'Front Knee Caving Inward',
    matchKeywords: [
      'inward',
      'valgus',
      'caving',
      'knee alignment',
      'medial',
      'collapse',
      'drifted inward',
    ],
    bodyRegion: 'Knees & Hips',
    issueExplanation:
      'Your front knee drifted inward toward the midline while lowering. Strengthening your outer hip muscles helps keep the front knee aligned over your midfoot.',
    title: 'Wall-Press Hip & Knee Alignment Split Squat',
    targetIssue: 'Keep your front knee aligned over your toes.',
    dosage: '3 sets × 8–10 reps per leg',
    sets: 3,
    reps: '8–10 per leg',
    priority: 'primary',
    description:
      'Builds glute medius engagement and front-leg tracking stability so the knee stays centered over the second and third toes.',
    instructions: [
      'Set up in a comfortable staggered split stance next to a wall or with a light mini-band just above your knees.',
      'Keep your front foot planted flat and align your front kneecap over the middle of your toes.',
      'Lower smoothly over 2–3 seconds while actively pressing the front knee gently outward into neutral alignment.',
      'Drive evenly through the front heel and midfoot to stand tall.',
    ],
    cues: [
      'Keep your front kneecap pointing in line with your middle toes',
      'Press evenly through the whole front foot',
      'Use a light band above the knees if helpful for tactile feedback',
    ],
  },
  {
    id: 'side-lying-hip-abduction',
    patternCategory: LUNGE_PATTERN_CATEGORIES.INWARD_KNEE,
    patternLabel: 'Front Knee Caving Inward',
    matchKeywords: ['glute', 'hip stability', 'inward', 'valgus', 'knee alignment'],
    bodyRegion: 'Outer Hips',
    issueExplanation:
      'Targeted outer-hip strengthening supports single-leg pelvic stability and reduces inward knee drift during lunges.',
    title: 'Side-Lying Straight-Leg Hip Raise',
    targetIssue: 'Strengthen hip stabilizers for knee alignment.',
    dosage: '3 sets × 12 reps per side',
    sets: 3,
    reps: '12 per side',
    priority: 'secondary',
    description:
      'Isolates the gluteus medius to improve frontal-plane knee control during single-leg lowering.',
    instructions: [
      'Lie on your side with your bottom knee slightly bent and your top leg straight in line with your torso.',
      'Keep your pelvis stacked vertically without rolling backward.',
      'Lift your top leg smoothly upward about 30–40 cm, pause 1 second, and lower with control.',
    ],
    cues: [
      'Keep toes pointing straight ahead, not toward the ceiling',
      'Avoid leaning your upper body backward',
    ],
  },
  {
    id: 'tall-torso-split-squat',
    patternCategory: LUNGE_PATTERN_CATEGORIES.TORSO_LEAN,
    patternLabel: 'Excessive Forward Torso Lean / Instability',
    matchKeywords: [
      'torso',
      'forward lean',
      'trunk',
      'upright',
      'chest',
      'sway',
      'instability',
    ],
    bodyRegion: 'Trunk & Core',
    issueExplanation:
      'Your upper body leaned noticeably forward or swayed during the lunge. Bracing your core and dropping straight down helps keep your torso balanced over your hips.',
    title: 'Assisted Upright-Torso Split Squat',
    targetIssue: 'Keep your torso upright and steady.',
    dosage: '3 sets × 8 reps per leg',
    sets: 3,
    reps: '8 per leg',
    priority: 'primary',
    description:
      'Trains vertical hip-and-knee lowering with light fingertip support so your chest stays tall without pitching forward.',
    instructions: [
      'Stand in a staggered split stance with fingertips lightly touching a chair back or wall for balance.',
      'Stack your ribs directly over your pelvis and brace your midsection lightly.',
      'Lower your back knee straight down toward the floor rather than lunging your chest forward.',
      'Press through the front foot to rise back up while keeping your shoulders level.',
    ],
    cues: [
      'Think "drop down like an elevator, not forward like an escalator"',
      'Keep your gaze level ahead and ribs stacked over hips',
      'Avoid overarching or rounding your lower back',
    ],
  },
  {
    id: 'pallof-core-brace',
    patternCategory: LUNGE_PATTERN_CATEGORIES.TORSO_LEAN,
    patternLabel: 'Torso Stability & Core Control',
    matchKeywords: ['torso', 'core', 'sway', 'instability', 'lean'],
    bodyRegion: 'Core & Pelvis',
    issueExplanation:
      'Improving anti-flexion and anti-rotation core bracing helps keep your trunk steady during single-leg transitions.',
    title: 'Half-Kneeling Core Brace Hold',
    targetIssue: 'Build upright torso stability in a lunge stance.',
    dosage: '2 sets × 20–30s per side',
    sets: 2,
    reps: '20–30s per side',
    priority: 'secondary',
    description:
      'Builds isometric trunk and hip alignment directly in the bottom lunge position.',
    instructions: [
      'Kneel on a soft pad with one foot planted in front at roughly a 90° knee bend.',
      'Gently engage your rear glute and brace your abdominal muscles.',
      'Hold an upright, stacked posture for 20–30 seconds while breathing steadily, then switch sides.',
    ],
    cues: [
      'Keep front knee stacked over ankle and shoulders over hips',
      'Breathe steadily while maintaining light core tension',
    ],
  },
  {
    id: 'pad-assisted-split-squat',
    patternCategory: LUNGE_PATTERN_CATEGORIES.INSUFFICIENT_DEPTH,
    patternLabel: 'Shallow Lunge Depth',
    matchKeywords: [
      'depth',
      'shallow',
      'incomplete',
      'range of motion',
      'flexion',
      'short',
    ],
    bodyRegion: 'Hips & Knees',
    issueExplanation:
      'Lunge depth stopped short of a full comfortable bend. Using a folded pad or cushion as a consistent target helps build depth safely.',
    title: 'Target-Pad Assisted Lunge',
    targetIssue: 'Build comfortable, consistent lunge depth.',
    dosage: '3 sets × 8 reps per leg',
    sets: 3,
    reps: '8 per leg',
    priority: 'primary',
    description:
      'Uses a raised cushion under the back knee and light hand support to progressively deepen knee and hip flexion.',
    instructions: [
      'Place a folded mat or cushion on the floor where your back knee will lower, with a chair nearby if needed.',
      'Step into a balanced stride length so your front shin stays comfortable.',
      'Lower slowly until your back knee lightly taps the cushion and your front knee reaches roughly 90°.',
      'Pause briefly, then press smoothly back up without bouncing.',
    ],
    cues: [
      'Choose a stride length that lets both knees bend comfortably',
      'Lightly tap the pad rather than dropping onto your knee',
      'Stay within a pain-free range of motion',
    ],
  },
  {
    id: 'tempo-eccentric-lunge',
    patternCategory: LUNGE_PATTERN_CATEGORIES.UNCONTROLLED_MOVEMENT,
    patternLabel: 'Uncontrolled Descent / Balance Instability',
    matchKeywords: [
      'uncontrolled',
      'rushed',
      'fast',
      'control',
      'balance',
      'descent',
      'bounce',
      'jerky',
    ],
    bodyRegion: 'Lower Body & Balance',
    issueExplanation:
      'Lowering too rapidly or bouncing at the bottom reduces muscular control and makes balance harder to maintain.',
    title: '3-Second Tempo Split Squat',
    targetIssue: 'Lower and rise with smooth, steady control.',
    dosage: '3 sets × 6–8 reps per leg',
    sets: 3,
    reps: '6–8 per leg',
    priority: 'primary',
    description:
      'Slows down the lowering phase with a 3-second count and brief bottom pause to improve single-leg stability and control.',
    instructions: [
      'Begin in a stationary split stance with feet hip-width apart laterally for a wider balance base.',
      'Count 3 full seconds ("one-thousand-one, two, three") as you lower smoothly into the lunge.',
      'Pause for 1 full second at the bottom without bouncing.',
      'Drive smoothly through your front foot back to the starting stance.',
    ],
    cues: [
      'Keep feet hip-width apart side-to-side (like train tracks, not a tightrope)',
      'Count 3 seconds on every descent',
      'Pause cleanly at the bottom before standing up',
    ],
  },
  {
    id: 'controlled-lunge-maintenance',
    patternCategory: LUNGE_PATTERN_CATEGORIES.LUNGE_MAINTENANCE,
    patternLabel: 'Balanced Lunge Mechanics',
    matchKeywords: ['optimal', 'good', 'maintenance', 'clean', 'balanced'],
    bodyRegion: 'Lower Body & Core',
    issueExplanation:
      'Your lunges showed aligned front-knee tracking, steady upright torso posture, and controlled depth with no major risks flagged.',
    title: 'Controlled Tempo Bodyweight Lunge',
    targetIssue: 'Lunge Form Maintenance',
    dosage: '2–3 sets × 8–10 reps per leg',
    sets: 2,
    reps: '8–10 per leg',
    priority: 'maintenance',
    description:
      'Reinforces clean front-knee alignment, upright trunk posture, and smooth lowering tempo.',
    instructions: [
      'Stand tall with feet hip-width apart and core lightly braced.',
      'Step smoothly into your lunge and lower over 2–3 seconds with your front knee aligned over your toes.',
      'Pause briefly at the bottom, then press smoothly back to standing.',
    ],
    cues: [
      'Keep front knee aligned with toes and torso tall',
      'Maintain smooth 2-1-1 lowering-pause-return rhythm',
    ],
  },
];

export { SAFETY_DISCLAIMER };
