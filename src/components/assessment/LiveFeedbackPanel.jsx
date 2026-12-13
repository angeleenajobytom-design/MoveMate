import { Activity, MessageSquareText } from 'lucide-react';
import { ASSESSMENT_STATUS } from '../../contracts/integrationContracts';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './LiveFeedbackPanel.css';

/**
 * Displays real-time movement cues passed via `feedbackItems`.
 * Never manufactures fake coaching cues when no analysis module is connected.
 */
export function LiveFeedbackPanel({
  feedbackItems = [],
  status = ASSESSMENT_STATUS.IDLE,
}) {
  return (
    <aside className="mm-card mm-feedback-panel" aria-live="polite">
      <div className="mm-feedback-panel__header">
        <div className="mm-feedback-panel__title-group">
          <MessageSquareText size={18} className="mm-feedback-panel__icon" />
          <h2>Live Movement Feedback</h2>
        </div>
        <StatusBadge
          status={status}
          label={
            feedbackItems.length > 0
              ? `${feedbackItems.length} cue${feedbackItems.length === 1 ? '' : 's'}`
              : 'Standby'
          }
        />
      </div>

      {feedbackItems.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Awaiting Live Movement Feedback"
          description={
            status === ASSESSMENT_STATUS.ACTIVE
              ? 'Session is active. Real-time cues from the movement-analysis module will stream here.'
              : 'Start the assessment and connect the pose-detection and movement-analysis modules to display live form feedback.'
          }
          integrationHint="prop: feedbackItems[]"
        />
      ) : (
        <ul className="mm-feedback-list">
          {feedbackItems.map((item) => (
            <li
              key={item.id}
              className={`mm-feedback-item mm-feedback-item--${item.severity || 'info'}`}
            >
              <div className="mm-feedback-item__top">
                <StatusBadge
                  status={item.severity || 'info'}
                  label={item.metric || item.severity || 'Feedback'}
                />
                {item.timestamp && (
                  <span className="mm-feedback-item__time mono-value">
                    {item.timestamp}
                  </span>
                )}
              </div>
              <p className="mm-feedback-item__msg">{item.message}</p>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
