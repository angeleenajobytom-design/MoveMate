import { ArrowRight, Calendar, History, Repeat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './AssessmentHistoryList.css';

export function AssessmentHistoryList({
  assessments = [],
  onSelectAssessment,
}) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Previous Assessment Results</h2>
        <span className="mm-results-block__count">
          {assessments.length} recorded
        </span>
      </div>

      {assessments.length === 0 ? (
        <EmptyState
          icon={History}
          title="No Previous Assessments Recorded"
          description="Completed movement screenings will appear here with timestamps, repetition counts, and quick access to detailed results."
          integrationHint="prop: assessments[]"
          action={
            <Link to="/exercises" className="mm-btn mm-btn--primary mm-btn--sm">
              <span>Start First Assessment</span>
              <ArrowRight size={15} />
            </Link>
          }
        />
      ) : (
        <div className="mm-history-list">
          {assessments.map((item, idx) => (
            <article
              key={item.id || `${item.exerciseId}-${idx}`}
              className="mm-card mm-card--interactive mm-history-item"
            >
              <div className="mm-history-item__info">
                <div className="mm-history-item__top">
                  <h3>{item.exerciseName || 'Squat Assessment'}</h3>
                  {item.mode && (
                    <StatusBadge
                      variant="neutral"
                      label={item.mode === 'video' ? 'Video Upload' : 'Live Webcam'}
                    />
                  )}
                  {item.overallScore !== null && item.overallScore !== undefined && (
                    <StatusBadge
                      variant="info"
                      label={`Score ${item.overallScore}/100`}
                    />
                  )}
                </div>

                <div className="mm-history-item__meta">
                  {item.completedAt && (
                    <span>
                      <Calendar size={14} />
                      {item.completedAt}
                    </span>
                  )}
                  <span>
                    <Repeat size={14} />
                    {item.repCount !== null && item.repCount !== undefined
                      ? `${item.repCount} reps`
                      : 'Reps —'}
                  </span>
                  <span>
                    {item.observations?.length || 0} observation
                    {item.observations?.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {onSelectAssessment && (
                <button
                  type="button"
                  className="mm-btn mm-btn--secondary mm-btn--sm"
                  onClick={() => onSelectAssessment(item)}
                >
                  <span>View Details</span>
                  <ArrowRight size={15} />
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
