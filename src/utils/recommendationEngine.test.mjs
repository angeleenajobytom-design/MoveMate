import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptMovementAnalysisResult } from './movementAnalysisAdapter.js';
import {
  enrichAssessmentResult,
  selectCorrectiveRecommendations,
} from './recommendationEngine.js';

test('maps inward knee movement, limited depth, and asymmetry to targeted corrective drills', () => {
  const member3Output = {
    exercise: 'squat',
    totalReps: 6,
    overallScore: 68,
    mode: 'live',
    jointAngles: [
      { id: 'knee-l', label: 'Left Knee Flexion', angle: 78, status: 'caution', side: 'Left' },
      { id: 'knee-r', label: 'Right Knee Flexion', angle: 92, status: 'optimal', side: 'Right' },
    ],
    identifiedIssues: [
      {
        id: 'valgus',
        title: 'Inward Knee Movement',
        description: 'Knees drifted medially during descent in 4 of 6 reps.',
        severity: 'high',
        bodyRegion: 'Knees',
        frequency: '4 of 6 reps',
      },
      {
        id: 'depth',
        title: 'Limited Squat Depth',
        description: 'Hip crease remained above parallel.',
        severity: 'moderate',
        bodyRegion: 'Hips',
      },
      {
        id: 'asym',
        title: 'Movement Asymmetry',
        description: 'Left-right weight shift observed at bottom position.',
        severity: 'moderate',
        bodyRegion: 'Lower Body',
      },
    ],
  };

  const enriched = enrichAssessmentResult(member3Output);

  assert.equal(enriched.exerciseId, 'squat');
  assert.equal(enriched.repCount, 6);
  assert.equal(enriched.mode, 'live');
  assert.ok(enriched.summary.includes('6 repetitions'));
  assert.ok(enriched.recommendations.length >= 3);

  const titles = enriched.recommendations.map((r) => r.title);
  assert.ok(titles.includes('Side-Lying Banded Clamshells'));
  assert.ok(titles.includes('Counterbalance Box / Chair Squat'));
  assert.ok(titles.includes('Tempo Split Squat'));

  for (const rec of enriched.recommendations) {
    assert.ok(rec.targetIssue);
    assert.ok(rec.issueExplanation);
    assert.ok(Array.isArray(rec.instructions) && rec.instructions.length >= 3);
    assert.ok(rec.dosage);
    assert.ok(rec.disclaimer);
  }
});

test('adapts compact snake_case and boolean flag formats from Member 3 / video API', () => {
  const rawSnakePayload = {
    exercise_type: 'squat',
    rep_count: 8,
    score: 74,
    mode: 'video',
    flags: {
      knee_valgus: true,
      forward_lean: true,
      heel_lift: false,
    },
    angles: {
      trunkLean: 38,
    },
  };

  const adapted = adaptMovementAnalysisResult(rawSnakePayload);
  assert.equal(adapted.repCount, 8);
  assert.equal(adapted.overallScore, 74);
  assert.equal(adapted.identifiedIssues.length, 2);
  assert.equal(adapted.jointAngles.length, 1);
  assert.equal(adapted.jointAngles[0].angle, 38);

  const recs = selectCorrectiveRecommendations(adapted);
  const categories = new Set(recs.map((r) => r.patternCategory));
  assert.ok(categories.has('knee_valgus'));
  assert.ok(categories.has('forward_lean'));
  assert.ok(!categories.has('heel_lift'));
});

test('provides maintenance guidance when reps complete with zero risky issues', () => {
  const optimalResult = enrichAssessmentResult({
    exerciseId: 'squat',
    repCount: 8,
    overallScore: 94,
    identifiedIssues: [],
    observations: [
      {
        id: 'obs-1',
        title: 'Consistent Depth',
        description: 'Smooth hip and knee flexion across all reps.',
        severity: 'optimal',
      },
    ],
  });

  assert.equal(optimalResult.recommendations.length, 1);
  assert.equal(optimalResult.recommendations[0].priority, 'maintenance');
  assert.ok(optimalResult.summary.includes('No risky movement patterns were flagged'));
});
