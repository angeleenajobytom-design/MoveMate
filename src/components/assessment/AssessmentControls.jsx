import { ArrowRight, Play, RotateCcw, Square } from 'lucide-react';
import { ASSESSMENT_STATUS } from '../../contracts/integrationContracts';
import './AssessmentControls.css';

export function AssessmentControls({
  status = ASSESSMENT_STATUS.IDLE,
  onStart,
  onStop,
  onReset,
  onViewResults,
}) {
  const isActive =
    status === ASSESSMENT_STATUS.ACTIVE ||
    status === ASSESSMENT_STATUS.INITIALIZING;
  const isCompleted = status === ASSESSMENT_STATUS.COMPLETED;

  return (
    <div className="mm-card mm-controls">
      <div className="mm-controls__buttons">
        <button
          type="button"
          className="mm-btn mm-btn--primary"
          onClick={onStart}
          disabled={isActive}
        >
          <Play size={16} />
          <span>Start</span>
        </button>

        <button
          type="button"
          className="mm-btn mm-btn--danger"
          onClick={onStop}
          disabled={!isActive}
        >
          <Square size={15} />
          <span>Stop</span>
        </button>

        <button
          type="button"
          className="mm-btn mm-btn--secondary"
          onClick={onReset}
          disabled={status === ASSESSMENT_STATUS.IDLE}
        >
          <RotateCcw size={15} />
          <span>Reset</span>
        </button>
      </div>

      {onViewResults && (
        <button
          type="button"
          className={`mm-btn ${isCompleted ? 'mm-btn--primary' : 'mm-btn--secondary'}`}
          onClick={onViewResults}
        >
          <span>View Results</span>
          <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}
