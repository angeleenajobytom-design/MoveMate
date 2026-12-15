/**
 * Movement Analysis Adapter
 * -------------------------
 * Normalizes structured movement-analysis results from Member 3 (whether from
 * Live Webcam or Upload Video, camelCase or snake_case, or compact flag formats)
 * into MoveMate's canonical AssessmentResult shape without calculating any
 * joint angles or duplicating Member 3's biomechanical analysis.
 */

import { ASSESSMENT_MODE } from '../contracts/integrationContracts.js';
import { getExerciseById } from '../data/exercises.js';

function normalizeSeverity(rawSeverity) {
  const value = String(rawSeverity || '').toLowerCase().trim();
  if (['high', 'risk', 'severe', 'critical'].includes(value)) return 'high';
  if (['moderate', 'warning', 'caution', 'medium', 'flagged'].includes(value)) {
    return 'moderate';
  }
  if (['low', 'minor'].includes(value)) return 'low';
  if (['optimal', 'good', 'normal', 'pass'].includes(value)) return 'optimal';
  return 'moderate';
}

function normalizeAngleStatus(rawStatus) {
  const value = String(rawStatus || '').toLowerCase().trim();
  if (['optimal', 'good', 'normal'].includes(value)) return 'optimal';
  if (['caution', 'moderate', 'warning'].includes(value)) return 'caution';
  if (['risk', 'high', 'danger'].includes(value)) return 'risk';
  if (['pending'].includes(value)) return 'pending';
  return rawStatus ? 'caution' : undefined;
}

function formatPatternCodeAsTitle(code) {
  return String(code || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Normalizes a single detected movement pattern / issue from Member 3.
 * Supports objects, strings, or snake_case payloads.
 */
function normalizeIssueItem(item, index) {
  if (!item) return null;

  if (typeof item === 'string') {
    const title = formatPatternCodeAsTitle(item);
    return {
      id: `issue-${index + 1}-${item.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      code: item,
      title,
      description: `Detected movement pattern reported by analysis: ${title}.`,
      severity: 'moderate',
      bodyRegion: '',
      frequency: '',
    };
  }

  const rawCode = item.code || item.pattern || item.type || item.key || item.id || '';
  const title =
    item.title ||
    item.name ||
    item.label ||
    item.patternName ||
    item.pattern_name ||
    (rawCode ? formatPatternCodeAsTitle(rawCode) : `Movement Pattern ${index + 1}`);

  return {
    id: item.id || `issue-${index + 1}`,
    code: rawCode,
    title,
    description:
      item.description ||
      item.explanation ||
      item.message ||
      item.detail ||
      `Movement pattern detected during screening: ${title}.`,
    severity: normalizeSeverity(item.severity || item.riskLevel || item.risk_level),
    bodyRegion: item.bodyRegion || item.body_region || item.region || item.joint || '',
    frequency: item.frequency || item.occurrence || item.repsAffected || item.reps_affected || '',
  };
}

function normalizeObservationItem(item, index) {
  if (!item) return null;
  if (typeof item === 'string') {
    return {
      id: `obs-${index + 1}`,
      title: 'Movement Observation',
      description: item,
      severity: 'moderate',
      bodyRegion: '',
    };
  }

  return {
    id: item.id || `obs-${index + 1}`,
    title: item.title || item.label || item.name || `Observation ${index + 1}`,
    description: item.description || item.message || item.detail || '',
    severity: normalizeSeverity(item.severity),
    bodyRegion: item.bodyRegion || item.body_region || item.region || '',
  };
}

function normalizeJointAngleItem(item, index) {
  if (!item) return null;
  const rawAngle = item.angle ?? item.value ?? item.degrees ?? null;
  const parsedAngle =
    rawAngle === null || rawAngle === undefined || rawAngle === ''
      ? null
      : Number.isFinite(Number(rawAngle))
      ? Number(rawAngle)
      : rawAngle;

  return {
    id: item.id || `angle-${index + 1}`,
    label: item.label || item.name || item.joint || `Joint Metric ${index + 1}`,
    angle: parsedAngle,
    unit: item.unit || '°',
    targetRange: item.targetRange || item.target_range || item.referenceRange || '',
    status: normalizeAngleStatus(item.status),
    side: item.side || '',
  };
}

/**
 * Converts key-value angle maps (e.g., { leftKneeFlexion: 92, trunkLean: 24 })
 * into JointAngleMetric[] without performing any new angle math.
 */
function normalizeJointAngles(rawAngles) {
  if (Array.isArray(rawAngles)) {
    return rawAngles.map(normalizeJointAngleItem).filter(Boolean);
  }
  if (rawAngles && typeof rawAngles === 'object') {
    return Object.entries(rawAngles).map(([key, val], index) => {
      if (val && typeof val === 'object') {
        return normalizeJointAngleItem(
          { id: key, label: formatPatternCodeAsTitle(key), ...val },
          index
        );
      }
      return normalizeJointAngleItem(
        { id: key, label: formatPatternCodeAsTitle(key), angle: val },
        index
      );
    });
  }
  return [];
}

/**
 * Extracts detected movement patterns from any supported Member 3 field:
 * - identifiedIssues / identified_issues / issues
 * - detectedPatterns / detected_patterns / riskyPatterns / risky_patterns / patterns / flags
 * - boolean risk flags object (e.g., { kneeValgus: true, limitedDepth: true })
 */
function extractIdentifiedIssues(raw) {
  const listSource =
    raw.identifiedIssues ??
    raw.identified_issues ??
    raw.issues ??
    raw.detectedPatterns ??
    raw.detected_patterns ??
    raw.riskyPatterns ??
    raw.risky_patterns ??
    raw.patterns;

  if (Array.isArray(listSource)) {
    return listSource.map(normalizeIssueItem).filter(Boolean);
  }

  const flagObject =
    raw.flags ??
    raw.patternFlags ??
    raw.pattern_flags ??
    (listSource && typeof listSource === 'object' ? listSource : null);

  if (flagObject && typeof flagObject === 'object') {
    return Object.entries(flagObject)
      .filter(([, active]) => Boolean(active))
      .map(([key, val], index) => {
        if (val && typeof val === 'object') {
          return normalizeIssueItem({ code: key, ...val }, index);
        }
        return normalizeIssueItem(key, index);
      })
      .filter(Boolean);
  }

  return [];
}

/**
 * Normalizes Member 3's movement-analysis output into MoveMate's canonical
 * AssessmentResult structure.
 */
export function adaptMovementAnalysisResult(rawResult, fallback = {}) {
  if (!rawResult || typeof rawResult !== 'object') {
    return null;
  }

  const exerciseId =
    rawResult.exerciseId ||
    rawResult.exercise_id ||
    rawResult.exerciseType ||
    rawResult.exercise_type ||
    rawResult.exercise ||
    fallback.exerciseId ||
    'squat';

  const exercise = getExerciseById(exerciseId);

  const repCount =
    rawResult.repCount ??
    rawResult.rep_count ??
    rawResult.repetitions ??
    rawResult.totalReps ??
    rawResult.total_reps ??
    rawResult.reps ??
    null;

  const correctRepCount =
    rawResult.correctRepCount ??
    rawResult.correct_rep_count ??
    rawResult.correctReps ??
    rawResult.correct_reps ??
    null;

  const overallScore =
    rawResult.overallScore ??
    rawResult.overall_score ??
    rawResult.score ??
    rawResult.movementScore ??
    rawResult.movement_score ??
    null;

  const rawObservations =
    rawResult.observations ?? rawResult.movementObservations ?? rawResult.movement_observations;
  const observations = Array.isArray(rawObservations)
    ? rawObservations.map(normalizeObservationItem).filter(Boolean)
    : [];

  const jointAngles = normalizeJointAngles(
    rawResult.jointAngles ?? rawResult.joint_angles ?? rawResult.angles
  );

  const identifiedIssues = extractIdentifiedIssues(rawResult);

  const rawRecs =
    rawResult.recommendations ??
    rawResult.correctiveRecommendations ??
    rawResult.corrective_recommendations;
  const recommendations = Array.isArray(rawRecs) ? rawRecs : [];

  const mode =
    rawResult.mode ||
    fallback.mode ||
    ASSESSMENT_MODE.LIVE_WEBCAM;

  const completedAt =
    rawResult.completedAt ||
    rawResult.completed_at ||
    rawResult.timestamp ||
    new Date().toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return {
    id: rawResult.id || `${mode}-${Date.now()}`,
    mode,
    exerciseId: exercise.id,
    exerciseName:
      rawResult.exerciseName ||
      rawResult.exercise_name ||
      exercise.name,
    completedAt,
    completedAtIso:
      rawResult.completedAtIso ||
      rawResult.completed_at_iso ||
      new Date().toISOString(),
    repCount,
    ...(correctRepCount !== null ? { correctRepCount } : {}),
    overallScore,
    summary: rawResult.summary || rawResult.overallSummary || rawResult.overall_summary || '',
    isIncomplete: Boolean(rawResult.isIncomplete ?? rawResult.is_incomplete),
    incompleteReason:
      rawResult.incompleteReason || rawResult.incomplete_reason || '',
    observations,
    jointAngles,
    identifiedIssues,
    recommendations,
  };
}
