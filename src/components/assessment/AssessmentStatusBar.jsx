import { Activity, Radio } from 'lucide-react';
import { ASSESSMENT_STATUS, STATUS_LABELS } from '../../contracts/integrationContracts';
import { StatusBadge } from '../common/StatusBadge';
import './AssessmentStatusBar.css';

export function AssessmentStatusBar({
  status = ASSESSMENT_STATUS.IDLE,
  exerciseName = 'Squat Assessment',
  repCount = null,
  activePhase = null,
  statusMessage = '',
}) {
  const statusLabel = STATUS_LABELS[status] || status;

  return (
    <div className="mm-card mm-status-bar">
      <div className="mm-status-bar__item">
        <span className="mm-status-bar__label">Assessment Status</span>
        <div className="mm-status-bar__value-row">
          <StatusBadge status={status} label={statusLabel} icon={Radio} />
          {statusMessage && (
            <span className="mm-status-bar__note">{statusMessage}</span>
          )}
        </div>
      </div>

      <div className="mm-status-bar__item">
        <span className="mm-status-bar__label">Selected Screen</span>
        <span className="mm-status-bar__value">{exerciseName}</span>
      </div>

      <div className="mm-status-bar__item">
        <span className="mm-status-bar__label">Live Reps</span>
        <span className="mm-status-bar__value mono-value">
          {repCount !== null && repCount !== undefined ? repCount : '—'}
        </span>
      </div>

      <div className="mm-status-bar__item">
        <span className="mm-status-bar__label">Movement Phase</span>
        <span className="mm-status-bar__value mm-status-bar__phase">
          <Activity size={15} aria-hidden="true" />
          <span>{activePhase || 'Awaiting analysis'}</span>
        </span>
      </div>
    </div>
  );
}
