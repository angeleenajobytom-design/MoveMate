/**
 * Static exercise definitions and instructional guides.
 * These are static instructional guidelines for the Exercise Selection page,
 * not movement-analysis results.
 */

export const EXERCISES = [
  {
    id: 'squat',
    name: 'Squat Assessment',
    shortName: 'Squat',
    category: 'Lower Body & Core Mobility',
    difficulty: 'Foundational Screen',
    estimatedDuration: '1–2 min',
    recommendedReps: '5–8 controlled repetitions',
    cameraView: 'Front or 45° diagonal full-body view',
    available: true,
    summary:
      'Evaluates bilateral hip, knee, and ankle mobility alongside trunk stability and lower-limb alignment during a bodyweight squat.',
    focusAreas: [
      'Knee tracking & valgus alignment',
      'Hip & knee flexion depth',
      'Forward torso lean & lumbar control',
      'Left-to-right weight symmetry',
    ],
    instructions: [
      {
        step: 1,
        title: 'Position Your Camera',
        detail:
          'Place your laptop or device 2 to 2.5 meters away at waist height so your entire body from head to feet stays inside the frame.',
      },
      {
        step: 2,
        title: 'Set Your Starting Stance',
        detail:
          'Stand with feet roughly shoulder-width apart, toes pointed slightly outward, and arms extended forward or across your chest.',
      },
      {
        step: 3,
        title: 'Perform Controlled Squats',
        detail:
          'Lower your hips smoothly as if sitting back into a chair, pause briefly at the bottom, and drive back up to standing.',
      },
      {
        step: 4,
        title: 'Maintain Natural Rhythm',
        detail:
          'Complete 5–8 steady repetitions at your natural depth without forcing range of motion or rushing through reps.',
      },
    ],
    safetyNotes:
      'Stop immediately if you feel sharp joint pain. MoveMate provides movement-screening guidance and does not replace clinical diagnosis.',
  },
  {
    id: 'bicep_curl',
    name: 'Bicep Curl Assessment',
    shortName: 'Bicep Curls',
    category: 'Upper Body Strength & Control',
    difficulty: 'Foundational Screen',
    estimatedDuration: '1–2 min',
    recommendedReps: '6–10 controlled repetitions',
    cameraView: 'Front-facing upper-body view (hips to head)',
    available: true,
    summary:
      'Evaluates elbow flexion range of motion, upper-arm stability, eccentric lowering control, and torso stillness during standing bicep curls.',
    focusAreas: [
      'Elbow flexion & full curling range of motion',
      'Upper-arm stability close to the torso',
      'Controlled lowering (eccentric tempo)',
      'Minimal upper-body swinging or momentum',
    ],
    instructions: [
      {
        step: 1,
        title: 'Position Your Camera',
        detail:
          'Stand facing the camera so your head, shoulders, both arms, and hips remain clearly visible inside the frame.',
      },
      {
        step: 2,
        title: 'Set Your Starting Position',
        detail:
          'Stand tall with feet hip-width apart, arms extended straight down at your sides, and elbows tucked softly near your torso.',
      },
      {
        step: 3,
        title: 'Perform Controlled Curls',
        detail:
          'Curl both forearms smoothly toward your shoulders without swinging your torso or letting your elbows drift forward or outward.',
      },
      {
        step: 4,
        title: 'Lower With Control',
        detail:
          'Pause briefly at the top contraction, then lower your arms steadily back to the starting position over 2 seconds.',
      },
    ],
    safetyNotes:
      'Use a comfortable load or bodyweight motion and stop immediately if you feel elbow, wrist, or shoulder pain. MoveMate provides movement-screening guidance and does not replace clinical diagnosis.',
  },
  {
    id: 'lunge',
    name: 'Lunge Assessment',
    shortName: 'Lunges',
    category: 'Unilateral Lower Body & Stability',
    difficulty: 'Foundational Screen',
    estimatedDuration: '1–2 min',
    recommendedReps: '6–10 controlled repetitions',
    cameraView: 'Front or 45° diagonal full-body view',
    available: true,
    summary:
      'Evaluates front-leg knee alignment, upright torso stability, lunge depth, and movement control during forward or split lunges.',
    focusAreas: [
      'Front-leg knee tracking & inward collapse',
      'Torso stability & forward lean control',
      'Lunge depth & front knee flexion',
      'Smooth, controlled lowering & balance',
    ],
    instructions: [
      {
        step: 1,
        title: 'Position Your Camera',
        detail:
          'Stand 2 to 2.5 meters away facing the camera (or at a slight 45° angle) so your full body from head to feet stays clearly inside the frame.',
      },
      {
        step: 2,
        title: 'Set Your Starting Stance',
        detail:
          'Stand tall with feet hip-width apart, chest lifted, and hands at your hips or lightly out for balance.',
      },
      {
        step: 3,
        title: 'Perform Controlled Lunges',
        detail:
          'Step into a lunge and lower your hips smoothly until both knees bend comfortably toward 90°, keeping your front knee aligned over your toes.',
      },
      {
        step: 4,
        title: 'Push Back With Control',
        detail:
          'Keep your torso upright and steady as you press through your front foot back to standing, alternating or repeating smoothly.',
      },
    ],
    safetyNotes:
      'Use a pain-free stride length and depth, and keep a chair or wall nearby for balance if needed. Stop immediately if you feel sharp knee or hip pain. MoveMate provides movement-screening guidance and does not replace clinical diagnosis.',
  },
  {
    id: 'push_up',
    name: 'Push-Up Assessment',
    shortName: 'Push-Ups',
    category: 'Upper Body Pushing & Core Stability',
    difficulty: 'Foundational Screen',
    estimatedDuration: '1–2 min',
    recommendedReps: '5–10 controlled repetitions',
    cameraView: 'Side or 45° diagonal full-body floor view',
    available: true,
    summary:
      'Evaluates elbow flexion depth, plank hip alignment (sag or pike), upper-arm flare, and lowering control during bodyweight push-ups.',
    focusAreas: [
      'Push-up depth & full elbow lockout',
      'Plank hip alignment (avoiding sag or pike)',
      'Controlled lowering tempo',
      'Elbow alignment & shoulder stability',
    ],
    instructions: [
      {
        step: 1,
        title: 'Position Your Camera',
        detail:
          'Place your device low near floor level 2 to 2.5 meters away from the side or a 45° diagonal angle so your head, arms, hips, and ankles remain in frame.',
      },
      {
        step: 2,
        title: 'Set Your High-Plank Position',
        detail:
          'Start with hands slightly wider than shoulder-width, arms extended, core lightly braced, and a straight line from shoulders through hips to ankles.',
      },
      {
        step: 3,
        title: 'Lower With Control',
        detail:
          'Lower your chest smoothly toward the floor with elbows angled slightly back (around 45°), keeping your hips level without sagging or piking.',
      },
      {
        step: 4,
        title: 'Press Back to Lockout',
        detail:
          'Push evenly through both hands back to straight arms while maintaining a rigid torso line for 5–10 steady repetitions.',
      },
    ],
    safetyNotes:
      'Use an incline surface (bench or wall) if floor push-ups cause shoulder, wrist, or lower-back discomfort. Stop immediately if you feel sharp joint pain. MoveMate provides movement-screening guidance and does not replace clinical diagnosis.',
  },
];

export function getExerciseById(exerciseId) {
  return EXERCISES.find((exercise) => exercise.id === exerciseId) || EXERCISES[0];
}
