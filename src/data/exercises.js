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
];

export function getExerciseById(exerciseId) {
  return EXERCISES.find((exercise) => exercise.id === exerciseId) || EXERCISES[0];
}
