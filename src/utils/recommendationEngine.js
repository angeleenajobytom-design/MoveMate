/**
 * Corrective Recommendation Engine
 * --------------------------------
 * Pure recommendation-selection logic kept strictly separate from UI components
 * and separate from Member 3's movement-analysis calculations.
 *
 * Input:  Structured movement-analysis results from Member 3
 *         (detected issues, observations, repCount, jointAngles, exerciseName).
 * Output: Personalised corrective exercise recommendations, plain-language issue
 *         explanations, step-by-step instructions, sets/reps, and an overall
 *         non-diagnostic screening summary.
 */

import {
  BICEP_CURL_CORRECTIVE_CATALOG,
  BICEP_CURL_PATTERN_CATEGORIES,
} from '../data/bicepCurlCorrectiveExercises.js';
import {
  CORRECTIVE_EXERCISE_CATALOG,
  PATTERN_CATEGORIES,
  SAFETY_DISCLAIMER,
} from '../data/correctiveExercises.js';
import {
  LUNGE_CORRECTIVE_CATALOG,
  LUNGE_PATTERN_CATEGORIES,
} from '../data/lungeCorrectiveExercises.js';
import {
  PUSH_UP_CORRECTIVE_CATALOG,
  PUSH_UP_PATTERN_CATEGORIES,
} from '../data/pushUpCorrectiveExercises.js';
import { adaptMovementAnalysisResult } from './movementAnalysisAdapter.js';

const SEVERITY_WEIGHT = {
  high: 3,
  risk: 3,
  moderate: 2,
  caution: 2,
  warning: 2,
  low: 1,
  optimal: 0,
};

const PRIORITY_WEIGHT = {
  primary: 3,
  secondary: 2,
  maintenance: 1,
};

/**
 * Normalizes a text blob for keyword matching against Member 3 pattern labels.
 */
function buildSearchableText(item) {
  return [
    item?.code,
    item?.title,
    item?.description,
    item?.bodyRegion,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/**
 * Determines which corrective pattern category best matches a flagged
 * movement issue or observation from Member 3.
 */
export function matchPatternCategory(item) {
  const text = buildSearchableText(item);
  if (!text) return null;

  for (const entry of CORRECTIVE_EXERCISE_CATALOG) {
    if (entry.patternCategory === PATTERN_CATEGORIES.GENERAL_MAINTENANCE) {
      continue;
    }
    if (entry.matchKeywords.some((kw) => text.includes(kw))) {
      return entry.patternCategory;
    }
  }

  return null;
}

/**
 * Formats a catalog exercise + matched Member 3 issue into a complete
 * CorrectiveRecommendation object for the Results dashboard.
 */
function toRecommendation(catalogItem, matchedIssue) {
  return {
    id: `${catalogItem.id}-${matchedIssue?.id || 'general'}`,
    catalogId: catalogItem.id,
    patternCategory: catalogItem.patternCategory,
    title: catalogItem.title,
    targetIssue: matchedIssue?.title || catalogItem.targetIssue,
    issueDescription: matchedIssue?.description || '',
    issueExplanation: catalogItem.issueExplanation,
    issueSeverity: matchedIssue?.severity || 'moderate',
    frequency: matchedIssue?.frequency || '',
    bodyRegion: matchedIssue?.bodyRegion || catalogItem.bodyRegion,
    dosage: catalogItem.dosage,
    sets: catalogItem.sets,
    reps: catalogItem.reps,
    description: catalogItem.description,
    instructions: catalogItem.instructions,
    cues: catalogItem.cues,
    priority: catalogItem.priority,
    disclaimer: SAFETY_DISCLAIMER,
  };
}

function matchBicepCurlPatternCategory(item) {
  const text = buildSearchableText(item);
  if (!text) return null;

  for (const entry of BICEP_CURL_CORRECTIVE_CATALOG) {
    if (
      entry.patternCategory ===
      BICEP_CURL_PATTERN_CATEGORIES.BICEP_CURL_MAINTENANCE
    ) {
      continue;
    }
    if (entry.matchKeywords.some((kw) => text.includes(kw))) {
      return entry.patternCategory;
    }
  }

  return null;
}

function matchPushUpPatternCategory(item) {
  const exactCode = String(item?.code || item?.id || item?.type || '').toLowerCase();
  for (const entry of PUSH_UP_CORRECTIVE_CATALOG) {
    if (
      entry.patternCategory !== PUSH_UP_PATTERN_CATEGORIES.PUSH_UP_MAINTENANCE &&
      exactCode === entry.patternCategory
    ) {
      return entry.patternCategory;
    }
  }

  const text = buildSearchableText(item);
  if (!text) return null;

  for (const entry of PUSH_UP_CORRECTIVE_CATALOG) {
    if (
      entry.patternCategory === PUSH_UP_PATTERN_CATEGORIES.PUSH_UP_MAINTENANCE
    ) {
      continue;
    }
    if (entry.matchKeywords.some((kw) => text.includes(kw))) {
      return entry.patternCategory;
    }
  }

  return null;
}

function matchLungePatternCategory(item) {
  const exactCode = String(item?.code || item?.id || item?.type || '').toLowerCase();
  for (const entry of LUNGE_CORRECTIVE_CATALOG) {
    if (
      entry.patternCategory !== LUNGE_PATTERN_CATEGORIES.LUNGE_MAINTENANCE &&
      exactCode === entry.patternCategory
    ) {
      return entry.patternCategory;
    }
  }

  const text = buildSearchableText(item);
  if (!text) return null;

  for (const entry of LUNGE_CORRECTIVE_CATALOG) {
    if (
      entry.patternCategory === LUNGE_PATTERN_CATEGORIES.LUNGE_MAINTENANCE
    ) {
      continue;
    }
    if (entry.matchKeywords.some((kw) => text.includes(kw))) {
      return entry.patternCategory;
    }
  }

  return null;
}

/**
 * Normalizes any pre-existing recommendations supplied by a backend API
 * so every card displays consistent fields (instructions, dosage, targetIssue).
 */
function normalizeIncomingRecommendation(rec, index, catalog = CORRECTIVE_EXERCISE_CATALOG) {
  const catalogMatch = catalog.find(
    (item) =>
      item.id === rec.catalogId ||
      item.id === rec.id ||
      item.title.toLowerCase() === String(rec.title || '').toLowerCase()
  );

  const instructions = Array.isArray(rec.instructions) && rec.instructions.length > 0
    ? rec.instructions
    : Array.isArray(rec.cues) && rec.cues.length > 0
    ? rec.cues
    : catalogMatch?.instructions || [];

  return {
    id: rec.id || `backend-rec-${index + 1}`,
    catalogId: rec.catalogId || catalogMatch?.id || null,
    patternCategory: rec.patternCategory || catalogMatch?.patternCategory || null,
    title: rec.title || catalogMatch?.title || `Corrective Drill ${index + 1}`,
    targetIssue: rec.targetIssue || rec.target_issue || catalogMatch?.targetIssue || 'Movement Control',
    issueDescription: rec.issueDescription || rec.issue_description || '',
    issueExplanation:
      rec.issueExplanation ||
      rec.issue_explanation ||
      catalogMatch?.issueExplanation ||
      rec.description ||
      '',
    issueSeverity: rec.issueSeverity || rec.severity || 'moderate',
    frequency: rec.frequency || '',
    bodyRegion: rec.bodyRegion || rec.body_region || catalogMatch?.bodyRegion || '',
    dosage: rec.dosage || rec.setsReps || rec.sets_reps || catalogMatch?.dosage || '',
    description: rec.description || catalogMatch?.description || '',
    instructions,
    cues: Array.isArray(rec.cues) ? rec.cues : catalogMatch?.cues || [],
    priority: rec.priority || catalogMatch?.priority || 'primary',
    disclaimer: rec.disclaimer || SAFETY_DISCLAIMER,
  };
}

function selectBicepCurlRecommendations(analysisResult, options = {}) {
  const maxRecommendations = options.maxRecommendations ?? 6;
  const maxPerPattern = options.maxPerPattern ?? 2;

  const incomingRecs = Array.isArray(analysisResult.recommendations)
    ? analysisResult.recommendations.map((rec, index) =>
        normalizeIncomingRecommendation(rec, index, BICEP_CURL_CORRECTIVE_CATALOG)
      )
    : [];

  const issues = Array.isArray(analysisResult.identifiedIssues)
    ? analysisResult.identifiedIssues
    : [];

    const fallbackObsIssues =
    issues.length === 0 && Array.isArray(analysisResult.observations)
      ? analysisResult.observations.filter(
          (obs) =>
            !['bicep-rep-summary', 'bicep_rep_summary'].includes(obs.id) &&
            obs.severity &&
            obs.severity !== 'optimal'
        )
      : [];

  const activeSignals = [...issues, ...fallbackObsIssues].sort(
    (a, b) => (SEVERITY_WEIGHT[b.severity] ?? 1) - (SEVERITY_WEIGHT[a.severity] ?? 1)
  );

  const selected = [...incomingRecs];
  const usedCatalogIds = new Set(
    selected.map((rec) => rec.catalogId || rec.title.toLowerCase())
  );

  for (const signal of activeSignals) {
    const category = matchBicepCurlPatternCategory(signal);
    if (!category) continue;

    const candidates = BICEP_CURL_CORRECTIVE_CATALOG.filter(
      (entry) => entry.patternCategory === category
    ).sort((a, b) => (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0));

    let addedForSignal = 0;
    for (const candidate of candidates) {
      if (addedForSignal >= maxPerPattern) break;
      if (usedCatalogIds.has(candidate.id)) continue;

      selected.push(toRecommendation(candidate, signal));
      usedCatalogIds.add(candidate.id);
      addedForSignal += 1;
    }
  }

  const hasCompletedReps =
    typeof analysisResult.repCount === 'number' && analysisResult.repCount > 0;
    const hasAnalysisSignals = hasCompletedReps;

  if (selected.length === 0 && activeSignals.length === 0 && hasAnalysisSignals) {
    const maintenanceDrills = BICEP_CURL_CORRECTIVE_CATALOG.filter(
      (entry) =>
        entry.patternCategory ===
        BICEP_CURL_PATTERN_CATEGORIES.BICEP_CURL_MAINTENANCE
    );
    for (const drill of maintenanceDrills) {
      selected.push(
        toRecommendation(drill, {
          id: 'optimal-bicep-curl-form',
          title: 'Controlled Bicep Curl Mechanics',
          severity: 'optimal',
          description:
            'Your curls showed steady elbow alignment and controlled range of motion with no form issues flagged.',
        })
      );
    }
  }

  return selected
    .sort((a, b) => {
      const sevDiff =
        (SEVERITY_WEIGHT[b.issueSeverity] ?? 0) - (SEVERITY_WEIGHT[a.issueSeverity] ?? 0);
      if (sevDiff !== 0) return sevDiff;
      return (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
    })
    .slice(0, maxRecommendations);
}

function selectLungeRecommendations(analysisResult, options = {}) {
  const maxRecommendations = options.maxRecommendations ?? 6;
  const maxPerPattern = options.maxPerPattern ?? 2;

  const incomingRecs = Array.isArray(analysisResult.recommendations)
    ? analysisResult.recommendations.map((rec, index) =>
        normalizeIncomingRecommendation(rec, index, LUNGE_CORRECTIVE_CATALOG)
      )
    : [];

  const issues = Array.isArray(analysisResult.identifiedIssues)
    ? analysisResult.identifiedIssues
    : [];

  const fallbackObsIssues =
    issues.length === 0 && Array.isArray(analysisResult.observations)
      ? analysisResult.observations.filter(
          (obs) =>
            !['lunge-rep-summary', 'lunge_rep_summary', 'pose_detection'].includes(obs.id) &&
            obs.severity &&
            obs.severity !== 'optimal'
        )
      : [];

  const activeSignals = [...issues, ...fallbackObsIssues].sort(
    (a, b) => (SEVERITY_WEIGHT[b.severity] ?? 1) - (SEVERITY_WEIGHT[a.severity] ?? 1)
  );

  const selected = [...incomingRecs];
  const usedCatalogIds = new Set(
    selected.map((rec) => rec.catalogId || rec.title.toLowerCase())
  );

  for (const signal of activeSignals) {
    const category = matchLungePatternCategory(signal);
    if (!category) continue;

    const candidates = LUNGE_CORRECTIVE_CATALOG.filter(
      (entry) => entry.patternCategory === category
    ).sort((a, b) => (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0));

    let addedForSignal = 0;
    for (const candidate of candidates) {
      if (addedForSignal >= maxPerPattern) break;
      if (usedCatalogIds.has(candidate.id)) continue;

      selected.push(toRecommendation(candidate, signal));
      usedCatalogIds.add(candidate.id);
      addedForSignal += 1;
    }
  }

  const hasCompletedReps =
    typeof analysisResult.repCount === 'number' && analysisResult.repCount > 0;

  if (selected.length === 0 && activeSignals.length === 0 && hasCompletedReps) {
    const maintenanceDrills = LUNGE_CORRECTIVE_CATALOG.filter(
      (entry) =>
        entry.patternCategory === LUNGE_PATTERN_CATEGORIES.LUNGE_MAINTENANCE
    );
    for (const drill of maintenanceDrills) {
      selected.push(
        toRecommendation(drill, {
          id: 'optimal-lunge-form',
          title: 'Balanced Lunge Mechanics',
          severity: 'optimal',
          description:
            'Your lunges showed aligned front-knee tracking, steady torso posture, and controlled depth with no form risks flagged.',
        })
      );
    }
  }

  return selected
    .sort((a, b) => {
      const sevDiff =
        (SEVERITY_WEIGHT[b.issueSeverity] ?? 0) - (SEVERITY_WEIGHT[a.issueSeverity] ?? 0);
      if (sevDiff !== 0) return sevDiff;
      return (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
    })
    .slice(0, maxRecommendations);
}

function selectPushUpRecommendations(analysisResult, options = {}) {
  const maxRecommendations = options.maxRecommendations ?? 6;
  const maxPerPattern = options.maxPerPattern ?? 2;

  const incomingRecs = Array.isArray(analysisResult.recommendations)
    ? analysisResult.recommendations.map((rec, index) =>
        normalizeIncomingRecommendation(rec, index, PUSH_UP_CORRECTIVE_CATALOG)
      )
    : [];

  const issues = Array.isArray(analysisResult.identifiedIssues)
    ? analysisResult.identifiedIssues
    : [];

  const fallbackObsIssues =
    issues.length === 0 && Array.isArray(analysisResult.observations)
      ? analysisResult.observations.filter(
          (obs) =>
            !['pushup-rep-summary', 'push_up_rep_summary', 'pose_detection'].includes(obs.id) &&
            obs.severity &&
            obs.severity !== 'optimal'
        )
      : [];

  const activeSignals = [...issues, ...fallbackObsIssues].sort(
    (a, b) => (SEVERITY_WEIGHT[b.severity] ?? 1) - (SEVERITY_WEIGHT[a.severity] ?? 1)
  );

  const selected = [...incomingRecs];
  const usedCatalogIds = new Set(
    selected.map((rec) => rec.catalogId || rec.title.toLowerCase())
  );

  for (const signal of activeSignals) {
    const category = matchPushUpPatternCategory(signal);
    if (!category) continue;

    const candidates = PUSH_UP_CORRECTIVE_CATALOG.filter(
      (entry) => entry.patternCategory === category
    ).sort((a, b) => (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0));

    let addedForSignal = 0;
    for (const candidate of candidates) {
      if (addedForSignal >= maxPerPattern) break;
      if (usedCatalogIds.has(candidate.id)) continue;

      selected.push(toRecommendation(candidate, signal));
      usedCatalogIds.add(candidate.id);
      addedForSignal += 1;
    }
  }

  const hasCompletedReps =
    typeof analysisResult.repCount === 'number' && analysisResult.repCount > 0;

  if (selected.length === 0 && activeSignals.length === 0 && hasCompletedReps) {
    const maintenanceDrills = PUSH_UP_CORRECTIVE_CATALOG.filter(
      (entry) =>
        entry.patternCategory === PUSH_UP_PATTERN_CATEGORIES.PUSH_UP_MAINTENANCE
    );
    for (const drill of maintenanceDrills) {
      selected.push(
        toRecommendation(drill, {
          id: 'optimal-pushup-form',
          title: 'Balanced Push-Up Mechanics',
          severity: 'optimal',
          description:
            'Your push-ups showed steady plank alignment, full range of motion, and controlled tempo with no movement risks flagged.',
        })
      );
    }
  }

  return selected
    .sort((a, b) => {
      const sevDiff =
        (SEVERITY_WEIGHT[b.issueSeverity] ?? 0) - (SEVERITY_WEIGHT[a.issueSeverity] ?? 0);
      if (sevDiff !== 0) return sevDiff;
      return (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
    })
    .slice(0, maxRecommendations);
}

/**
 * Selects personalised corrective exercise recommendations from Member 3's
 * structured movement-analysis output.
 */
export function selectCorrectiveRecommendations(analysisResult, options = {}) {
  const maxRecommendations = options.maxRecommendations ?? 6;
  const maxPerPattern = options.maxPerPattern ?? 2;

  if (!analysisResult) return [];

  if (analysisResult.exerciseId === 'bicep_curl') {
    return selectBicepCurlRecommendations(analysisResult, options);
  }

  if (analysisResult.exerciseId === 'lunge') {
    return selectLungeRecommendations(analysisResult, options);
  }

  if (analysisResult.exerciseId === 'push_up') {
    return selectPushUpRecommendations(analysisResult, options);
  }

  const incomingRecs = Array.isArray(analysisResult.recommendations)
    ? analysisResult.recommendations.map(normalizeIncomingRecommendation)
    : [];

  // Collect flagged issues from Member 3. If identifiedIssues is empty, also
  // inspect non-optimal observations as fallback pattern signals.
  const issues = Array.isArray(analysisResult.identifiedIssues)
    ? analysisResult.identifiedIssues
    : [];

  const fallbackObsIssues =
    issues.length === 0 && Array.isArray(analysisResult.observations)
      ? analysisResult.observations.filter(
          (obs) => obs.severity && obs.severity !== 'optimal'
        )
      : [];

  const activeSignals = [...issues, ...fallbackObsIssues].sort(
    (a, b) => (SEVERITY_WEIGHT[b.severity] ?? 1) - (SEVERITY_WEIGHT[a.severity] ?? 1)
  );

  const selected = [...incomingRecs];
  const usedCatalogIds = new Set(
    selected.map((rec) => rec.catalogId || rec.title.toLowerCase())
  );

  for (const signal of activeSignals) {
    const category = matchPatternCategory(signal);
    if (!category) continue;

    const candidates = CORRECTIVE_EXERCISE_CATALOG.filter(
      (entry) => entry.patternCategory === category
    ).sort((a, b) => (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0));

    let addedForSignal = 0;
    for (const candidate of candidates) {
      if (addedForSignal >= maxPerPattern) break;
      if (usedCatalogIds.has(candidate.id)) continue;

      selected.push(toRecommendation(candidate, signal));
      usedCatalogIds.add(candidate.id);
      addedForSignal += 1;
    }
  }

  // If the assessment completed with reps and zero flagged issues/recommendations,
  // provide a supportive movement-quality maintenance drill.
  const hasCompletedReps =
    typeof analysisResult.repCount === 'number' && analysisResult.repCount > 0;
  const hasAnalysisSignals =
    hasCompletedReps ||
    (analysisResult.jointAngles?.length ?? 0) > 0 ||
    (analysisResult.observations?.length ?? 0) > 0;

  if (selected.length === 0 && activeSignals.length === 0 && hasAnalysisSignals) {
    const maintenanceDrills = CORRECTIVE_EXERCISE_CATALOG.filter(
      (entry) => entry.patternCategory === PATTERN_CATEGORIES.GENERAL_MAINTENANCE
    );
    for (const drill of maintenanceDrills) {
      selected.push(
        toRecommendation(drill, {
          id: 'optimal-form',
          title: 'Balanced Squat Mechanics',
          severity: 'optimal',
          description:
            'Your movement screen showed steady control with no risky compensations flagged.',
        })
      );
    }
  }

  return selected
    .sort((a, b) => {
      const sevDiff =
        (SEVERITY_WEIGHT[b.issueSeverity] ?? 0) - (SEVERITY_WEIGHT[a.issueSeverity] ?? 0);
      if (sevDiff !== 0) return sevDiff;
      return (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
    })
    .slice(0, maxRecommendations);
}

/**
 * Generates a plain-language overall assessment summary based strictly on
 * Member 3's reported metrics and selected corrective guidance.
 */
export function buildOverallAssessmentSummary(analysisResult, recommendations = []) {
  if (analysisResult?.summary) {
    return analysisResult.summary;
  }

  if (!analysisResult) return '';

  if (analysisResult?.exerciseId === 'bicep_curl') {
    const exerciseName = analysisResult.exerciseName || 'Bicep Curl Assessment';
    const repCount = analysisResult.repCount;
    const correctRepCount = analysisResult.correctRepCount;
    const issueCount = analysisResult.identifiedIssues?.length ?? 0;

    const repFragment =
      typeof repCount === 'number'
        ? typeof correctRepCount === 'number'
          ? `${repCount} repetition${repCount === 1 ? '' : 's'} analysed (${correctRepCount} correct)`
          : `${repCount} repetition${repCount === 1 ? '' : 's'} analysed`
        : 'Movement screen analysed';

    if (issueCount === 0) {
      return `${repFragment} for ${exerciseName}. Good curl form maintained with no movement issues flagged.`;
    }

    const issueTitles = analysisResult.identifiedIssues
      .slice(0, 2)
      .map((issue) => issue.title)
      .join(' and ');

    const recCount = recommendations.length;
    return `${repFragment} for ${exerciseName}. Detected ${issueCount} form issue${
      issueCount === 1 ? '' : 's'
    } (${issueTitles}) and matched ${recCount} targeted recommendation${
      recCount === 1 ? '' : 's'
    }.`;
  }

  if (analysisResult?.exerciseId === 'lunge') {
    const exerciseName = analysisResult.exerciseName || 'Lunge Assessment';
    const repCount = analysisResult.repCount;
    const correctRepCount = analysisResult.correctRepCount;
    const issueCount = analysisResult.identifiedIssues?.length ?? 0;

    const repFragment =
      typeof repCount === 'number'
        ? typeof correctRepCount === 'number'
          ? `${repCount} repetition${repCount === 1 ? '' : 's'} analysed (${correctRepCount} correct)`
          : `${repCount} repetition${repCount === 1 ? '' : 's'} analysed`
        : 'Movement screen analysed';

    if (issueCount === 0) {
      return `${repFragment} for ${exerciseName}. Good lunge alignment and control maintained with no movement risks flagged.`;
    }

    const issueTitles = analysisResult.identifiedIssues
      .slice(0, 2)
      .map((issue) => issue.title)
      .join(' and ');

    const recCount = recommendations.length;
    return `${repFragment} for ${exerciseName}. Detected ${issueCount} movement risk${
      issueCount === 1 ? '' : 's'
    } (${issueTitles}) and matched ${recCount} targeted recommendation${
      recCount === 1 ? '' : 's'
    }.`;
  }

  if (analysisResult?.exerciseId === 'push_up') {
    const exerciseName = analysisResult.exerciseName || 'Push-Up Assessment';
    const repCount = analysisResult.repCount;
    const correctRepCount = analysisResult.correctRepCount;
    const issueCount = analysisResult.identifiedIssues?.length ?? 0;

    const repFragment =
      typeof repCount === 'number'
        ? typeof correctRepCount === 'number'
          ? `${repCount} repetition${repCount === 1 ? '' : 's'} analysed (${correctRepCount} correct)`
          : `${repCount} repetition${repCount === 1 ? '' : 's'} analysed`
        : 'Movement screen analysed';

    if (issueCount === 0) {
      return `${repFragment} for ${exerciseName}. Good plank alignment and push-up control maintained with no movement risks flagged.`;
    }

    const issueTitles = analysisResult.identifiedIssues
      .slice(0, 2)
      .map((issue) => issue.title)
      .join(' and ');

    const recCount = recommendations.length;
    return `${repFragment} for ${exerciseName}. Detected ${issueCount} movement risk${
      issueCount === 1 ? '' : 's'
    } (${issueTitles}) and matched ${recCount} targeted recommendation${
      recCount === 1 ? '' : 's'
    }.`;
  }

  const exerciseName = analysisResult.exerciseName || 'Squat Assessment';
  const repCount = analysisResult.repCount;
  const issueCount = analysisResult.identifiedIssues?.length ?? 0;

  const repFragment =
    typeof repCount === 'number'
      ? `${repCount} repetition${repCount === 1 ? '' : 's'} analysed`
      : 'Movement screen analysed';

  if (issueCount === 0) {
    return `${repFragment} for ${exerciseName}. No risky movement patterns were flagged; continue controlled tempo practice to maintain form.`;
  }

  const issueTitles = analysisResult.identifiedIssues
    .slice(0, 2)
    .map((issue) => issue.title)
    .join(' and ');

  const recCount = recommendations.length;
  return `${repFragment} for ${exerciseName}. Detected ${issueCount} movement pattern${
    issueCount === 1 ? '' : 's'
  } (${issueTitles}) and matched ${recCount} targeted corrective exercise${
    recCount === 1 ? '' : 's'
  }.`;
}

/**
 * End-to-end helper used by both Live Webcam and Upload Video pipelines:
 * adapts Member 3's output, selects personalised corrective recommendations,
 * and builds the overall assessment summary.
 */

export function enrichAssessmentResult(rawResult, fallback = {}) {
  const normalized = adaptMovementAnalysisResult(rawResult, fallback);
  if (!normalized) return null;

  const catalogForExercise =
    normalized.exerciseId === 'bicep_curl'
      ? BICEP_CURL_CORRECTIVE_CATALOG
      : normalized.exerciseId === 'lunge'
      ? LUNGE_CORRECTIVE_CATALOG
      : normalized.exerciseId === 'push_up'
      ? PUSH_UP_CORRECTIVE_CATALOG
      : CORRECTIVE_EXERCISE_CATALOG;

  const recommendations =
    Array.isArray(normalized.recommendations) &&
    normalized.recommendations.length > 0
      ? normalized.recommendations.map((rec, index) =>
          normalizeIncomingRecommendation(rec, index, catalogForExercise)
        )
      : selectCorrectiveRecommendations(normalized);

  const summary = buildOverallAssessmentSummary(normalized, recommendations);

  return {
    ...normalized,
    recommendations,
    summary,
    disclaimer: SAFETY_DISCLAIMER,
  };
}
