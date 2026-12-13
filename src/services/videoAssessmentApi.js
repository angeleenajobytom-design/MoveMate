import {
  ASSESSMENT_MODE,
  VIDEO_ANALYSIS_STATUS,
  VIDEO_UPLOAD_CONSTRAINTS,
} from '../contracts/integrationContracts';
import { getExerciseById } from '../data/exercises';
import { enrichAssessmentResult } from '../utils/recommendationEngine';

export const DEFAULT_VIDEO_ANALYSIS_ENDPOINT = '/api/assessments/video';

export function getApiBaseUrl() {
  return (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
}

export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Validates file existence, format (MP4, MOV, WebM), and size limit.
 */
export function validateVideoFile(
  file,
  maxBytes = VIDEO_UPLOAD_CONSTRAINTS.MAX_FILE_SIZE_BYTES
) {
  if (!file) {
    return { valid: false, error: 'Please select a video file to upload.' };
  }

  const fileName = (file.name || '').toLowerCase();
  const hasAllowedExtension = VIDEO_UPLOAD_CONSTRAINTS.ACCEPTED_EXTENSIONS.some(
    (ext) => fileName.endsWith(ext)
  );
  const hasAllowedMime =
    !file.type ||
    VIDEO_UPLOAD_CONSTRAINTS.ACCEPTED_MIME_TYPES.includes(file.type.toLowerCase());

  if (!hasAllowedExtension || !hasAllowedMime) {
    return {
      valid: false,
      error:
        'Unsupported file format. Please upload an MP4, MOV, or WebM exercise video.',
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'The selected video file is empty. Please choose a valid recording.',
    };
  }

  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File size (${formatFileSize(file.size)}) exceeds the ${limitMb} MB upload limit.`,
    };
  }

  return { valid: true, error: '' };
}

/**
 * Normalizes backend JSON (supporting both camelCase and snake_case keys)
 * into MoveMate's frontend AssessmentResult contract without inventing data.
 */
export function normalizeVideoAnalysisResponse(rawData, exerciseId = 'squat') {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Backend returned an empty or invalid analysis payload.');
  }

  const payload = rawData.data && typeof rawData.data === 'object' ? rawData.data : rawData;
  const exercise = getExerciseById(payload.exerciseId || payload.exercise_id || exerciseId);

  const observations = Array.isArray(payload.observations)
    ? payload.observations
    : Array.isArray(payload.movement_observations)
    ? payload.movement_observations
    : [];

  const jointAngles = Array.isArray(payload.jointAngles)
    ? payload.jointAngles
    : Array.isArray(payload.joint_angles)
    ? payload.joint_angles
    : [];

  const identifiedIssues = Array.isArray(payload.identifiedIssues)
    ? payload.identifiedIssues
    : Array.isArray(payload.identified_issues)
    ? payload.identified_issues
    : Array.isArray(payload.issues)
    ? payload.issues
    : [];

  const recommendations = Array.isArray(payload.recommendations)
    ? payload.recommendations
    : Array.isArray(payload.corrective_recommendations)
    ? payload.corrective_recommendations
    : [];

  const repCount =
    payload.repCount ?? payload.rep_count ?? payload.repetitions ?? null;

  const overallScore = payload.overallScore ?? payload.overall_score ?? null;

  const backendStatus = String(payload.status || '').toLowerCase();
  const hasAnyMetrics =
    repCount !== null ||
    observations.length > 0 ||
    jointAngles.length > 0 ||
    identifiedIssues.length > 0 ||
    recommendations.length > 0;

  const isIncomplete =
    backendStatus === VIDEO_ANALYSIS_STATUS.INCOMPLETE ||
    Boolean(payload.isIncomplete ?? payload.is_incomplete) ||
    !hasAnyMetrics;

  const incompleteReason =
    payload.incompleteReason ||
    payload.incomplete_reason ||
    (!hasAnyMetrics
      ? 'The backend returned a response without pose or biomechanical metrics. Verify the person is fully visible in the video and all analysis modules are running.'
      : '');

  return enrichAssessmentResult(
    {
      id: payload.id || `video-${Date.now()}`,
      mode: ASSESSMENT_MODE.VIDEO_UPLOAD,
      exerciseId: exercise.id,
      exerciseName: payload.exerciseName || payload.exercise_name || exercise.name,
      completedAt:
        payload.completedAt ||
        payload.completed_at ||
        new Date().toLocaleString([], {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      repCount,
      overallScore,
      summary: payload.summary || '',
      isIncomplete,
      incompleteReason,
      observations,
      jointAngles,
      identifiedIssues,
      recommendations,
    },
    { exerciseId: exercise.id, mode: ASSESSMENT_MODE.VIDEO_UPLOAD }
  );
}

/**
 * Uploads an exercise video and selected exercise type to the backend API.
 * Uses XMLHttpRequest so real upload progress (0-100%) can be tracked.
 *
 * Integration team contract:
 * - Endpoint: `${VITE_API_BASE_URL}${endpoint}` (defaults to `/api/assessments/video`)
 * - Request: `multipart/form-data` with fields `video` (File) and `exercise` (string)
 * - Response: JSON matching `AssessmentResult` (camelCase or snake_case)
 */
export function uploadAndAnalyzeVideo({
  file,
  exerciseId,
  endpoint = DEFAULT_VIDEO_ANALYSIS_ENDPOINT,
  onUploadProgress,
  onStageChange,
  signal,
}) {
  const url = `${getApiBaseUrl()}${endpoint}`;
  const formData = new FormData();
  formData.append('video', file);
  formData.append('exercise', exerciseId);
  formData.append('exerciseType', exerciseId);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.responseType = 'text';

    const handleAbort = () => {
      xhr.abort();
      reject(new Error('Video upload was cancelled.'));
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onUploadProgress?.(percent);
        if (percent === 100) {
          onStageChange?.(VIDEO_ANALYSIS_STATUS.ANALYZING);
        }
      }
    };

    xhr.onload = () => {
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }

      let parsedBody = null;
      if (xhr.responseText) {
        try {
          parsedBody = JSON.parse(xhr.responseText);
        } catch {
          parsedBody = null;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!parsedBody) {
          reject(
            new Error(
              'The analysis endpoint responded without valid JSON results. Ensure the MoveMate backend API is running and configured.'
            )
          );
          return;
        }
        try {
          resolve(normalizeVideoAnalysisResponse(parsedBody, exerciseId));
        } catch (err) {
          reject(err);
        }
        return;
      }

      const serverMessage =
        parsedBody?.detail ||
        parsedBody?.message ||
        parsedBody?.error ||
        `Server responded with status ${xhr.status}.`;
      reject(new Error(serverMessage));
    };

    xhr.onerror = () => {
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
      reject(
        new Error(
          `Unable to reach the MoveMate analysis API (${url}). Check that the backend server is running or set VITE_API_BASE_URL.`
        )
      );
    };

    xhr.ontimeout = () => {
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
      reject(new Error('Video analysis request timed out. Please try a shorter clip or retry.'));
    };

    onStageChange?.(VIDEO_ANALYSIS_STATUS.UPLOADING);
    onUploadProgress?.(0);
    xhr.send(formData);
  });
}
