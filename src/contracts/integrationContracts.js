/**
 * MoveMate Frontend Integration Contracts
 * --------------------------------------
 * Shared data shapes and status constants for integrating:
 * 1. MediaPipe Pose Detection module (pose-detection branch)
 * 2. Movement Analysis engine (movement-analysis branch)
 * 3. Corrective Recommendations engine (recommendations branch)
 *
 * NOTE: No fake pose landmarks, fake analysis metrics, or fake
 * recommendations are generated here. All runtime values remain empty/null
 * until provided via props or context callbacks from integrated modules.
 */

export const ASSESSMENT_MODE = {
  LIVE_WEBCAM: 'live',
  VIDEO_UPLOAD: 'video',
};

export const ASSESSMENT_STATUS = {
  IDLE: 'idle',
  INITIALIZING: 'initializing',
  ACTIVE: 'active',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  ERROR: 'error',
};

export const STATUS_LABELS = {
  [ASSESSMENT_STATUS.IDLE]: 'Ready to Start',
  [ASSESSMENT_STATUS.INITIALIZING]: 'Initializing Camera',
  [ASSESSMENT_STATUS.ACTIVE]: 'Assessment Active',
  [ASSESSMENT_STATUS.PAUSED]: 'Paused',
  [ASSESSMENT_STATUS.COMPLETED]: 'Assessment Completed',
  [ASSESSMENT_STATUS.ERROR]: 'Camera / Sensor Error',
};

export const VIDEO_ANALYSIS_STATUS = {
  IDLE: 'idle',
  UPLOADING: 'uploading',
  ANALYZING: 'analyzing',
  COMPLETED: 'completed',
  INCOMPLETE: 'incomplete',
  ERROR: 'error',
};

export const VIDEO_STATUS_LABELS = {
  [VIDEO_ANALYSIS_STATUS.IDLE]: 'Ready to Upload',
  [VIDEO_ANALYSIS_STATUS.UPLOADING]: 'Uploading Video',
  [VIDEO_ANALYSIS_STATUS.ANALYZING]: 'Analysing Movement',
  [VIDEO_ANALYSIS_STATUS.COMPLETED]: 'Analysis Complete',
  [VIDEO_ANALYSIS_STATUS.INCOMPLETE]: 'Analysis Incomplete',
  [VIDEO_ANALYSIS_STATUS.ERROR]: 'Upload / Analysis Failed',
};

export const VIDEO_UPLOAD_CONSTRAINTS = {
  ACCEPTED_EXTENSIONS: ['.mp4', '.mov', '.webm'],
  ACCEPTED_MIME_TYPES: ['video/mp4', 'video/quicktime', 'video/webm'],
  MAX_FILE_SIZE_MB: 100,
  MAX_FILE_SIZE_BYTES: 100 * 1024 * 1024,
};

/**
 * @typedef {Object} PoseFrame
 * @property {number} timestamp - Frame timestamp in ms
 * @property {Array<{x: number, y: number, z: number, visibility?: number}>} landmarks - MediaPipe normalized landmarks
 * @property {Array<{x: number, y: number, z: number, visibility?: number}>} [worldLandmarks] - Optional 3D world landmarks
 * @property {boolean} [isPersonDetected] - Whether a full-body pose is detected
 */

/**
 * @typedef {Object} LiveFeedbackItem
 * @property {string} id
 * @property {'good' | 'warning' | 'risk' | 'info'} severity
 * @property {string} message - Real-time coaching cue from movement analysis
 * @property {string} [metric] - Optional metric name (e.g., "Knee Valgus", "Depth")
 * @property {string} [timestamp] - Formatted time or frame label
 */

/**
 * @typedef {Object} JointAngleMetric
 * @property {string} id
 * @property {string} label - Joint / segment name (e.g., "Left Knee Flexion")
 * @property {number|string|null} angle - Measured angle value
 * @property {string} [unit] - Defaults to "°"
 * @property {string} [targetRange] - Reference clinical/screening range
 * @property {'optimal' | 'caution' | 'risk' | 'pending'} [status]
 * @property {string} [side] - e.g., "Left", "Right", "Bilateral"
 */

/**
 * @typedef {Object} MovementObservation
 * @property {string} id
 * @property {string} title - Short observation heading
 * @property {string} description - Detailed biomechanical finding
 * @property {'optimal' | 'moderate' | 'high'} severity
 * @property {string} [bodyRegion] - e.g., "Knees", "Hips", "Trunk", "Ankles"
 */

/**
 * @typedef {Object} IdentifiedIssue
 * @property {string} id
 * @property {string} title - Issue label (e.g., "Medial Knee Collapse")
 * @property {string} description - Explanation of the biomechanical risk
 * @property {'low' | 'moderate' | 'high' | 'risk' | 'caution'} severity
 * @property {string} [bodyRegion] - Affected joint or segment
 * @property {string} [frequency] - e.g., "Observed in 3 of 5 reps"
 */

/**
 * @typedef {Object} CorrectiveRecommendation
 * @property {string} id
 * @property {string} title - Exercise or drill name
 * @property {string} targetIssue - Movement pattern addressed
 * @property {string} [issueExplanation] - Plain-language explanation of the issue
 * @property {string} [bodyRegion] - Target joint or region
 * @property {string} [dosage] - e.g., "3 sets × 12 reps" or "2 × 30s hold"
 * @property {string} description - How the drill helps
 * @property {string[]} [instructions] - Short step-by-step instructions
 * @property {string[]} [cues] - Key execution cues
 * @property {'primary' | 'secondary' | 'maintenance'} [priority]
 * @property {string} [disclaimer] - Non-diagnostic educational screening note
 */

/**
 * @typedef {Object} AssessmentResult
 * @property {string} id
 * @property {'live' | 'video'} [mode]
 * @property {string} exerciseId
 * @property {string} exerciseName
 * @property {string} completedAt - ISO date string or formatted timestamp
 * @property {number|null} repCount
 * @property {number|null} [overallScore] - Optional 0-100 screening score
 * @property {string} [summary] - Optional overall summary text
 * @property {boolean} [isIncomplete] - True when backend reports partial/incomplete analysis
 * @property {string} [incompleteReason] - Optional explanation from backend
 * @property {MovementObservation[]} observations
 * @property {JointAngleMetric[]} jointAngles
 * @property {IdentifiedIssue[]} identifiedIssues
 * @property {CorrectiveRecommendation[]} recommendations
 */

export function createEmptyAssessmentResult(
  exerciseId = 'squat',
  exerciseName = 'Squat Assessment',
  mode = ASSESSMENT_MODE.LIVE_WEBCAM
) {
  return {
    id: null,
    mode,
    exerciseId,
    exerciseName,
    completedAt: null,
    repCount: null,
    overallScore: null,
    summary: '',
    isIncomplete: false,
    incompleteReason: '',
    observations: [],
    jointAngles: [],
    identifiedIssues: [],
    recommendations: [],
  };
}
