/**
 * Corrective Exercise Knowledge Base
 * -----------------------------------
 * Maps detected movement patterns (reported by Member 3's movement-analysis
 * module) to evidence-informed, non-diagnostic corrective drills.
 *
 * NOTE: This file contains no joint-angle math or pose-analysis logic.
 * All medical claims are intentionally avoided; guidance is framed as general
 * movement-quality and mobility/stability training.
 */

export const PATTERN_CATEGORIES = {
  KNEE_VALGUS: 'knee_valgus',
  LIMITED_DEPTH: 'limited_depth',
  MOVEMENT_ASYMMETRY: 'movement_asymmetry',
  FORWARD_LEAN: 'forward_lean',
  HEEL_LIFT: 'heel_lift',
  GENERAL_MAINTENANCE: 'general_maintenance',
};

export const CORRECTIVE_EXERCISE_CATALOG = [
  {
    id: 'banded-clamshells',
    patternCategory: PATTERN_CATEGORIES.KNEE_VALGUS,
    patternLabel: 'Inward Knee Movement (Knee Valgus)',
    matchKeywords: [
      'valgus',
      'inward knee',
      'knee collapse',
      'medial knee',
      'knee cave',
      'caving',
      'knees inward',
      'knee alignment',
    ],
    bodyRegion: 'Hips & Knees',
    issueExplanation:
      'Your knees moved inward toward each other during the squat. Strengthening the outer hip and glute muscles helps guide the knees smoothly in line with your toes.',
    title: 'Side-Lying Banded Clamshells',
    targetIssue: 'Inward Knee Movement',
    dosage: '3 sets × 12–15 reps per side',
    sets: 3,
    reps: '12–15 per side',
    priority: 'primary',
    description:
      'Activates the gluteus medius and external hip rotators to improve lateral knee control during squatting.',
    instructions: [
      'Lie on your side with knees bent at roughly 45° and feet stacked together.',
      'Place a light resistance band just above your knees (or perform bodyweight first).',
      'Keeping your pelvis steady and feet touching, lift your top knee slowly toward the ceiling.',
      'Pause for 1–2 seconds at the top, then lower with control without rolling your hips back.',
    ],
    cues: [
      'Keep pelvis stacked vertically without rocking backward',
      'Drive the movement from the side of your glute',
      'Control the lowering phase for 2 seconds',
    ],
  },
  {
    id: 'banded-monster-walks',
    patternCategory: PATTERN_CATEGORIES.KNEE_VALGUS,
    patternLabel: 'Inward Knee Movement (Knee Valgus)',
    matchKeywords: [
      'valgus',
      'inward knee',
      'knee collapse',
      'medial knee',
      'knee cave',
      'hip stability',
      'glute',
    ],
    bodyRegion: 'Hips & Knees',
    issueExplanation:
      'Inward knee drift often appears when hip stabilizers fatigue under load. Dynamic lateral stepping teaches your hips to stay engaged while moving.',
    title: 'Banded Lateral Monster Walks',
    targetIssue: 'Inward Knee Movement',
    dosage: '3 sets × 10 steps each direction',
    sets: 3,
    reps: '10 steps each direction',
    priority: 'secondary',
    description:
      'Builds dynamic hip abduction endurance so the knees track steadily over the midfoot.',
    instructions: [
      'Loop a mini-band around both ankles or just above the knees and bend into a quarter-squat.',
      'Keep feet hip-width apart with toes pointing straight ahead.',
      'Step sideways with one foot while maintaining tension on the band, then follow with the trailing foot.',
      'Complete 10 controlled steps in one direction, then return the opposite way.',
    ],
    cues: [
      'Keep tension on the band throughout every step',
      'Avoid letting knees or ankles roll inward',
      'Maintain a tall, steady torso',
    ],
  },
  {
    id: 'counterbalance-box-squat',
    patternCategory: PATTERN_CATEGORIES.LIMITED_DEPTH,
    patternLabel: 'Limited Squat Depth',
    matchKeywords: [
      'depth',
      'shallow',
      'limited squat',
      'insufficient flexion',
      'hip flexion',
      'parallel',
      'incomplete squat',
      'range of motion',
    ],
    bodyRegion: 'Hips & Ankles',
    issueExplanation:
      'Squat depth stopped above a full comfortable range. Using a front counterbalance and a target seat builds confidence, hip control, and deeper mechanics safely.',
    title: 'Counterbalance Box / Chair Squat',
    targetIssue: 'Limited Squat Depth',
    dosage: '3 sets × 8–10 reps',
    sets: 3,
    reps: '8–10 reps',
    priority: 'primary',
    description:
      'Encourages deeper hip crease lowering while keeping balance centered over the midfoot.',
    instructions: [
      'Stand in front of a sturdy chair or low box at roughly knee height with feet shoulder-width apart.',
      'Hold a light weight or extend both arms straight in front of your chest as a counterbalance.',
      'Sit your hips back and down over 3 seconds until you lightly tap the seat without relaxing.',
      'Press evenly through both feet to stand tall, squeezing your glutes at the top.',
    ],
    cues: [
      'Reach arms forward as hips sit back',
      'Lightly tap the box—do not bounce or plop down',
      'Keep entire foot grounded on the floor',
    ],
  },
  {
    id: 'goblet-squat-hold',
    patternCategory: PATTERN_CATEGORIES.LIMITED_DEPTH,
    patternLabel: 'Limited Squat Depth',
    matchKeywords: [
      'depth',
      'shallow',
      'limited squat',
      'mobility',
      'hip tightness',
      'stiffness',
    ],
    bodyRegion: 'Hips & Groin',
    issueExplanation:
      'Spending brief, relaxed time at the bottom of a supported squat helps your hips and ankles adapt to deeper positions.',
    title: 'Supported Bottom-of-Squat Prying Hold',
    targetIssue: 'Limited Squat Depth',
    dosage: '3 sets × 20–30s hold',
    sets: 3,
    reps: '20–30s hold',
    priority: 'secondary',
    description:
      'Gently opens hip flexion and adductor mobility at the bottom of the squat pattern.',
    instructions: [
      'Hold onto a sturdy doorframe, post, or light dumbbell at chest height.',
      'Lower into the deepest comfortable squat position while keeping heels flat.',
      'Gently use your elbows to press your knees slightly outward over your toes.',
      'Breathe steadily for 20–30 seconds, then stand back up smoothly.',
    ],
    cues: [
      'Keep chest lifted and breath relaxed',
      'Stop short of any pinching or discomfort',
      'Keep heels planted on the floor',
    ],
  },
  {
    id: 'split-squat-control',
    patternCategory: PATTERN_CATEGORIES.MOVEMENT_ASYMMETRY,
    patternLabel: 'Movement Asymmetry',
    matchKeywords: [
      'asymmetry',
      'asymmetric',
      'imbalance',
      'uneven',
      'weight shift',
      'left-right',
      'lateral shift',
      'unilateral',
      'side difference',
    ],
    bodyRegion: 'Lower Body (Unilateral)',
    issueExplanation:
      'One side took more load or moved differently than the other. Training each leg independently helps balance strength and coordination from left to right.',
    title: 'Tempo Split Squat',
    targetIssue: 'Movement Asymmetry',
    dosage: '3 sets × 8 reps per leg',
    sets: 3,
    reps: '8 per leg',
    priority: 'primary',
    description:
      'Builds balanced single-leg strength and pelvic stability to reduce side-to-side weight shifting.',
    instructions: [
      'Step into a staggered stance with one foot forward and the rear heel lifted.',
      'Keep hips square forward and weight centered over the front midfoot.',
      'Lower your back knee toward the floor over 3 seconds while keeping the front knee aligned over toes.',
      'Drive through the front foot to return to the start; start each set on your less steady side.',
    ],
    cues: [
      'Keep hips level without dropping to one side',
      'Start sets with your weaker or tighter side first',
      'Use a steady 3-second lowering tempo',
    ],
  },
  {
    id: 'single-leg-glute-bridge',
    patternCategory: PATTERN_CATEGORIES.MOVEMENT_ASYMMETRY,
    patternLabel: 'Movement Asymmetry',
    matchKeywords: [
      'asymmetry',
      'imbalance',
      'uneven',
      'weight shift',
      'hip drop',
      'pelvic',
      'unilateral',
    ],
    bodyRegion: 'Hips & Posterior Chain',
    issueExplanation:
      'Side-to-side differences often stem from uneven hip drive. Single-leg bridging builds symmetrical glute engagement without excessive knee strain.',
    title: 'Single-Leg Glute Bridge',
    targetIssue: 'Movement Asymmetry',
    dosage: '3 sets × 10 reps per side',
    sets: 3,
    reps: '10 per side',
    priority: 'secondary',
    description:
      'Trains each hip independently to equalize glute recruitment and pelvic alignment.',
    instructions: [
      'Lie on your back with knees bent, feet flat, and arms resting at your sides.',
      'Draw one knee gently toward your chest or extend that leg straight in line with the other thigh.',
      'Press through the grounded heel to lift your hips until shoulders, hips, and knee form a straight line.',
      'Pause for 2 seconds with level hips, then lower slowly and repeat on the other side.',
    ],
    cues: [
      'Avoid twisting or dropping the elevated hip',
      'Push through the heel rather than arching the lower back',
      'Match rep quality across both sides',
    ],
  },
  {
    id: 'goblet-core-braced-squat',
    patternCategory: PATTERN_CATEGORIES.FORWARD_LEAN,
    patternLabel: 'Excessive Forward Torso Lean',
    matchKeywords: [
      'forward lean',
      'torso lean',
      'trunk flexion',
      'chest drop',
      'leaning forward',
      'back angle',
      'trunk',
    ],
    bodyRegion: 'Trunk & Upper Back',
    issueExplanation:
      'Your torso pitched noticeably forward as you descended. Holding a light front load naturally cues an upright chest and stronger core bracing.',
    title: 'Tempo Counterbalance / Goblet Squat',
    targetIssue: 'Excessive Forward Torso Lean',
    dosage: '3 sets × 8–10 reps',
    sets: 3,
    reps: '8–10 reps',
    priority: 'primary',
    description:
      'Reinforces upright trunk posture and anterior core engagement throughout the squat descent.',
    instructions: [
      'Hold a light dumbbell, water bottle, or hands clasped slightly in front of your upper chest.',
      'Brace your midsection lightly as if preparing for a cough, keeping ribs stacked over hips.',
      'Lower smoothly over 3 seconds while letting knees travel forward slightly over your toes.',
      'Rise back up keeping chest and hips moving at the same pace.',
    ],
    cues: [
      'Keep elbows pointing down rather than flaring wide',
      'Lift chest and hips together on the way up',
      'Avoid letting the hips shoot up before the shoulders',
    ],
  },
  {
    id: 'wall-thoracic-reach',
    patternCategory: PATTERN_CATEGORIES.FORWARD_LEAN,
    patternLabel: 'Excessive Forward Torso Lean',
    matchKeywords: [
      'forward lean',
      'torso',
      'thoracic',
      'upper back',
      'posture',
      'trunk',
    ],
    bodyRegion: 'Thoracic Spine & Core',
    issueExplanation:
      'Upper-back stiffness can pull your chest downward during squats. Improving thoracic extension helps you stay taller.',
    title: 'Dead Bug Core Brace',
    targetIssue: 'Excessive Forward Torso Lean',
    dosage: '2 sets × 8 reps per side',
    sets: 2,
    reps: '8 per side',
    priority: 'secondary',
    description:
      'Develops deep core stability to maintain a neutral torso angle under lower-body movement.',
    instructions: [
      'Lie on your back with arms extended toward the ceiling and knees bent at 90° above your hips.',
      'Gently press your lower back flat against the floor.',
      'Slowly extend your opposite arm and heel toward the floor without letting your back arch.',
      'Exhale as you return to the center and alternate sides.',
    ],
    cues: [
      'Keep lower back gently anchored to the mat',
      'Move slowly and breathe out as limbs extend',
    ],
  },
  {
    id: 'half-kneeling-ankle-mob',
    patternCategory: PATTERN_CATEGORIES.HEEL_LIFT,
    patternLabel: 'Heel Lift / Limited Ankle Mobility',
    matchKeywords: [
      'heel lift',
      'heels rising',
      'ankle',
      'dorsiflexion',
      'heel rise',
      'calf',
    ],
    bodyRegion: 'Ankles & Calves',
    issueExplanation:
      'Heels lifting off the floor often signals restricted forward ankle motion. Improving ankle mobility helps keep your whole foot planted during squats.',
    title: 'Half-Kneeling Ankle Dorsiflexion Mobilization',
    targetIssue: 'Heel Lift / Limited Ankle Mobility',
    dosage: '2 sets × 10 rocks per side',
    sets: 2,
    reps: '10 rocks per side',
    priority: 'primary',
    description:
      'Increases smooth forward knee-over-toe ankle range while keeping the heel grounded.',
    instructions: [
      'Kneel on one knee with your front foot planted flat a few inches away from a wall.',
      'Keep your front heel pressed firmly into the floor.',
      'Slowly glide your front knee forward toward the wall until you feel a mild calf/ankle stretch.',
      'Hold 2 seconds, return smoothly, and complete 10 controlled rocks per side.',
    ],
    cues: [
      'Do not allow the front heel to peel off the floor',
      'Track knee straight over the second and third toes',
    ],
  },
  {
    id: 'controlled-tempo-squat',
    patternCategory: PATTERN_CATEGORIES.GENERAL_MAINTENANCE,
    patternLabel: 'Balanced Squat Mechanics',
    matchKeywords: ['optimal', 'good', 'balanced', 'maintenance', 'normal'],
    bodyRegion: 'Full Lower Body',
    issueExplanation:
      'No major movement compensations were flagged in your latest screen. Maintaining controlled tempo work keeps your alignment and joint control sharp.',
    title: 'Controlled Bodyweight Tempo Squat',
    targetIssue: 'Movement Quality Maintenance',
    dosage: '2–3 sets × 10 reps',
    sets: 2,
    reps: '10 reps',
    priority: 'maintenance',
    description:
      'Reinforces consistent depth, knee tracking, and balanced tempo when movement patterns look solid.',
    instructions: [
      'Stand with feet shoulder-width apart and toes angled slightly outward.',
      'Lower smoothly over 3 seconds with knees tracking cleanly over your toes.',
      'Pause for 1 second at your comfortable bottom position, keeping heels flat.',
      'Drive evenly through both feet back to standing.',
    ],
    cues: [
      'Maintain steady 3-1-1 tempo throughout every rep',
      'Keep weight evenly distributed across both feet',
    ],
  },
];

export const SAFETY_DISCLAIMER =
  'MoveMate provides preliminary movement-risk screening, not a medical diagnosis. It does not guarantee injury prevention. Consult a qualified healthcare professional if you experience pain or have concerns.';
