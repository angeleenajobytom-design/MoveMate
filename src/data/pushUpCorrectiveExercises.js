/**
 * Push-Up Corrective Exercise & Coaching Catalog
 * ----------------------------------------------
 * Dedicated corrective guidance for Push-Up movement patterns.
 * Kept strictly separate from Squat, Bicep Curl, and Lunge catalogs so
 * existing recommendations and tests remain untouched.
 */

import { SAFETY_DISCLAIMER } from './correctiveExercises.js';

export const PUSH_UP_PATTERN_CATEGORIES = {
  INSUFFICIENT_DEPTH: 'insufficient_depth',
  HIP_SAG: 'hip_sag',
  HIP_PIKE: 'hip_pike',
  UNCONTROLLED_DESCENT: 'uncontrolled_descent',
  ELBOW_FLARE: 'elbow_flare',
  PUSH_UP_MAINTENANCE: 'push_up_maintenance',
};

export const PUSH_UP_CORRECTIVE_CATALOG = [
  {
    id: 'incline-tempo-pushup',
    patternCategory: PUSH_UP_PATTERN_CATEGORIES.INSUFFICIENT_DEPTH,
    patternLabel: 'Shallow Push-Up Depth',
    matchKeywords: [
      'insufficient_depth',
      'depth',
      'shallow',
      'closer to the floor',
      'range of motion',
      'short',
    ],
    bodyRegion: 'Chest, Shoulders & Triceps',
    issueExplanation:
      'Your elbows stopped short of full push-up depth. Elevating your hands on a sturdy bench or counter lets you comfortably reach full range of motion and build strength cleanly.',
    title: 'Incline Full-Range Tempo Push-Up',
    targetIssue: 'Lower your chest closer to the floor.',
    dosage: '3 sets × 8–10 reps',
    sets: 3,
    reps: '8–10 reps',
    priority: 'primary',
    description:
      'Reduces bodyweight load slightly using an elevated surface so you can consistently reach 90°+ elbow flexion with clean form.',
    instructions: [
      'Place your hands shoulder-width apart on a sturdy bench, countertop, or wall.',
      'Step your feet back into a straight plank line and brace your midsection.',
      'Lower your chest smoothly until your upper arms reach at least parallel to your torso (around 90° elbow bend).',
      'Pause briefly, then press smoothly back to full arm extension.',
    ],
    cues: [
      'Lead with your chest, not your chin',
      'Use a height that lets you hit full depth cleanly',
      'Keep shoulders packed gently away from your ears',
    ],
  },
  {
    id: 'forearm-plank-brace',
    patternCategory: PUSH_UP_PATTERN_CATEGORIES.HIP_SAG,
    patternLabel: 'Hip Sag / Core Drop',
    matchKeywords: [
      'hip_sag',
      'sag',
      'sagging',
      'lower back',
      'hips dropped',
    ],
    bodyRegion: 'Core & Pelvis',
    issueExplanation:
      'Your hips dipped below the straight line between your shoulders and ankles, placing extra arch on your lower back. Strengthening anterior core and glute bracing keeps your plank rigid.',
    title: 'Forearm Plank Core & Glute Brace',
    targetIssue: 'Brace your core to keep your hips from sagging.',
    dosage: '3 sets × 20–30s hold',
    sets: 3,
    reps: '20–30s hold',
    priority: 'primary',
    description:
      'Builds isometric abdominal and glute tension to hold a neutral pelvis throughout every push-up.',
    instructions: [
      'Set up on your forearms with elbows directly beneath your shoulders and legs extended.',
      'Lightly squeeze your glutes and draw your lower ribs gently toward your pelvis.',
      'Hold a straight line from ears through shoulders and hips to ankles for 20–30 seconds without letting your lower back sag.',
    ],
    cues: [
      'Tuck your tailbone slightly toward neutral',
      'Breathe steadily behind a light abdominal brace',
      'Stop the hold before your lower back dips',
    ],
  },
  {
    id: 'high-plank-alignment-hold',
    patternCategory: PUSH_UP_PATTERN_CATEGORIES.HIP_PIKE,
    patternLabel: 'Hip Pike / Elevated Hips',
    matchKeywords: [
      'hip_pike',
      'pike',
      'piking',
      'hips lifted',
      'hips high',
    ],
    bodyRegion: 'Core & Shoulders',
    issueExplanation:
      'Your hips lifted above your shoulder-to-ankle line during the push-up, shifting work away from the chest and triceps. Practicing straight-line plank alignment restores balanced pushing mechanics.',
    title: 'High-Plank Shoulder-to-Ankle Alignment Hold',
    targetIssue: 'Lower your hips in line with your shoulders and ankles.',
    dosage: '3 sets × 20–30s hold',
    sets: 3,
    reps: '20–30s hold',
    priority: 'primary',
    description:
      'Reinforces neutral hip height and shoulder stacking over the hands before adding pushing repetitions.',
    instructions: [
      'Assume a straight-arm high plank with hands stacked directly under your shoulders.',
      'Shift your weight subtly forward over your wrists and lengthen from crown to heels.',
      'Keep your hips level with your shoulders and ankles—avoid lifting your hips toward the ceiling.',
    ],
    cues: [
      'Think "long straight board from head to heels"',
      'Keep shoulders stacked over wrists',
      'Elevate hands on a bench if floor planks cause piking',
    ],
  },
  {
    id: 'eccentric-tempo-pushup',
    patternCategory: PUSH_UP_PATTERN_CATEGORIES.UNCONTROLLED_DESCENT,
    patternLabel: 'Fast / Uncontrolled Lowering',
    matchKeywords: [
      'uncontrolled_descent',
      'uncontrolled',
      'rapid',
      'drop',
      'tempo',
      'steady control',
      'bounce',
    ],
    bodyRegion: 'Upper Body & Core',
    issueExplanation:
      'Lowering too rapidly or bouncing at the bottom reduces muscular control and increases stress on the front of the shoulders.',
    title: '3-Second Eccentric Tempo Push-Up',
    targetIssue: 'Lower with steady control instead of dropping.',
    dosage: '3 sets × 6–8 reps',
    sets: 3,
    reps: '6–8 reps',
    priority: 'primary',
    description:
      'Uses a deliberate 3-second lowering count and brief pause near the bottom to build eccentric pressing control.',
    instructions: [
      'Start in a steady high plank (on the floor or an incline bench).',
      'Count 3 full seconds ("one-thousand-one, two, three") as you lower your chest smoothly.',
      'Pause 1 second near the bottom without collapsing onto the floor, then press back up cleanly.',
    ],
    cues: [
      'Take 3 full seconds to lower every repetition',
      'Maintain core tension at the bottom pause',
    ],
  },
  {
    id: 'incline-tucked-elbow-pushup',
    patternCategory: PUSH_UP_PATTERN_CATEGORIES.ELBOW_FLARE,
    patternLabel: 'Excessive Elbow Flare',
    matchKeywords: [
      'elbow_flare',
      'flare',
      'flaring',
      '45°',
      'elbows wide',
    ],
    bodyRegion: 'Shoulders & Elbows',
    issueExplanation:
      'Your elbows flared wide toward 90° out from your torso, which can crowd the shoulder joint. Angling elbows slightly back (about 45°) improves pressing leverage.',
    title: '45° Arrow-Path Incline Push-Up',
    targetIssue: 'Angle your elbows slightly back (~45°) rather than flaring wide.',
    dosage: '3 sets × 8–10 reps',
    sets: 3,
    reps: '8–10 reps',
    priority: 'primary',
    description:
      'Trains an arrow-shaped upper-arm path (~45° from the ribs) instead of a wide T-shape for smoother shoulder mechanics.',
    instructions: [
      'Place hands slightly wider than shoulder-width with fingers pointing mostly forward.',
      'Lightly "screw" your palms outward into the surface to engage your lats and keep shoulders stable.',
      'As you lower, guide your elbows back at roughly a 45° angle from your sides rather than straight out.',
    ],
    cues: [
      'Form an arrow shape with your arms and torso, not a "T"',
      'Keep neck long and shoulders away from ears',
    ],
  },
  {
    id: 'controlled-tempo-pushup',
    patternCategory: PUSH_UP_PATTERN_CATEGORIES.PUSH_UP_MAINTENANCE,
    patternLabel: 'Balanced Push-Up Mechanics',
    matchKeywords: ['optimal', 'good', 'maintenance', 'clean', 'balanced'],
    bodyRegion: 'Upper Body & Core',
    issueExplanation:
      'Your push-ups showed solid depth, steady plank alignment, and controlled lowering with no major movement risks flagged.',
    title: 'Controlled Tempo Bodyweight Push-Up',
    targetIssue: 'Push-Up Form Maintenance',
    dosage: '2–3 sets × 8–10 reps',
    sets: 2,
    reps: '8–10 reps',
    priority: 'maintenance',
    description:
      'Reinforces rigid plank alignment, full elbow range of motion, and smooth 2-1-1 lowering-pause-press rhythm.',
    instructions: [
      'Set up in a straight high plank with core and glutes lightly engaged.',
      'Lower smoothly over 2 seconds with elbows angled comfortably at ~45°.',
      'Press evenly back to full arm extension while keeping hips level.',
    ],
    cues: [
      'Keep ears, shoulders, hips, and ankles aligned',
      'Maintain smooth, controlled tempo on every rep',
    ],
  },
];

export { SAFETY_DISCLAIMER };
