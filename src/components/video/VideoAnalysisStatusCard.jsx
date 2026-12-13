import { AlertCircle, CheckCircle2, Loader2, Play, Server, XCircle } from 'lucide-react';
import {
  VIDEO_ANALYSIS_STATUS,
  VIDEO_STATUS_LABELS,
} from '../../contracts/integrationContracts';
import { DEFAULT_VIDEO_ANALYSIS_ENDPOINT } from '../../services/videoAssessmentApi';
import { StatusBadge } from '../common/StatusBadge';
import './VideoAnalysisStatusCard.css';

const BADGE_MAP = {
  [VIDEO_ANALYSIS_STATUS.IDLE]: 'neutral',
  [VIDEO_ANALYSIS_STATUS.UPLOADING]: 'info',
  [VIDEO_ANALYSIS_STATUS.ANALYZING]: 'info',
  [VIDEO_ANALYSIS_STATUS.COMPLETED]: 'success',
  [VIDEO_ANALYSIS_STATUS.INCOMPLETE]: 'warning',
  [VIDEO_ANALYSIS_STATUS.ERROR]: 'danger',
};

export function VideoAnalysisStatusCard({
  hasFile = false,
  selectedExerciseName = 'Squat Assessment',
  status = VIDEO_ANALYSIS_STATUS.IDLE,
  uploadProgress = 0,
  errorMessage = '',
  incompleteReason = '',
  endpoint = DEFAULT_VIDEO_ANALYSIS_ENDPOINT,
  onStartAnalysis,
  onCancelAnalysis,
}) {
  const isBusy =
    status === VIDEO_ANALYSIS_STATUS.UPLOADING ||
    status === VIDEO_ANALYSIS_STATUS.ANALYZING;

  const statusLabel = VIDEO_STATUS_LABELS[status] || status;

  return (
    <div className="mm-card mm-card--elevated mm-video-status-card">
      <div className="mm-video-status-card__top">
        <div>
          <span className="mm-status-bar__label">Analysis Pipeline</span>
          <h2 className="mm-video-status-card__title">
            {selectedExerciseName} Submission
          </h2>
        </div>
        <StatusBadge
          variant={BADGE_MAP[status] || 'neutral'}
          label={statusLabel}
        />
      </div>

      {isBusy && (
        <div className="mm-progress-box" aria-live="polite">
          <div className="mm-progress-box__head">
            <span className="mm-progress-box__label">
              <Loader2 size={16} className="mm-spin" />
              <span>
                {status === VIDEO_ANALYSIS_STATUS.UPLOADING
                  ? 'Uploading video to analysis server...'
                  : 'Running MediaPipe pose detection & movement analysis...'}
              </span>
            </span>
            <span className="mono-value mm-progress-box__pct">
              {uploadProgress}%
            </span>
          </div>
          <div className="mm-progress-track" role="progressbar" aria-valuenow={uploadProgress} aria-valuemin={0} aria-valuemax={100}>
            <div
              className={`mm-progress-fill ${
                status === VIDEO_ANALYSIS_STATUS.ANALYZING ? 'is-analyzing' : ''
              }`}
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {status === VIDEO_ANALYSIS_STATUS.ERROR && errorMessage && (
        <div className="mm-api-alert mm-api-alert--error" role="alert">
          <XCircle size={18} aria-hidden="true" />
          <div>
            <strong>Analysis Request Failed</strong>
            <p>{errorMessage}</p>
          </div>
        </div>
      )}

      {status === VIDEO_ANALYSIS_STATUS.INCOMPLETE && (
        <div className="mm-api-alert mm-api-alert--warning" role="status">
          <AlertCircle size={18} aria-hidden="true" />
          <div>
            <strong>Analysis Incomplete</strong>
            <p>
              {incompleteReason ||
                'Some movement metrics could not be computed from this video. Ensure full-body framing and adequate lighting.'}
            </p>
          </div>
        </div>
      )}

      {status === VIDEO_ANALYSIS_STATUS.COMPLETED && (
        <div className="mm-api-alert mm-api-alert--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <div>
            <strong>Analysis Results Ready</strong>
            <p>
              Scroll down to review movement observations, joint angles,
              repetitions, identified issues, and corrective exercises.
            </p>
          </div>
        </div>
      )}

      <div className="mm-video-status-card__actions">
        <div className="mm-video-status-card__endpoint">
          <Server size={14} aria-hidden="true" />
          <code>POST {endpoint}</code>
        </div>

        <div className="mm-video-status-card__btns">
          {isBusy && onCancelAnalysis && (
            <button
              type="button"
              className="mm-btn mm-btn--secondary"
              onClick={onCancelAnalysis}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            className="mm-btn mm-btn--primary mm-btn--lg"
            onClick={onStartAnalysis}
            disabled={!hasFile || isBusy}
          >
            {isBusy ? (
              <>
                <Loader2 size={17} className="mm-spin" />
                <span>
                  {status === VIDEO_ANALYSIS_STATUS.UPLOADING
                    ? 'Uploading...'
                    : 'Analysing...'}
                </span>
              </>
            ) : (
              <>
                <Play size={17} />
                <span>Start Analysis</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
