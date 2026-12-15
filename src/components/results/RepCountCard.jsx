import { Calendar, Repeat, Award } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import './RepCountCard.css';

export function RepCountCard({
  repCount = null,
  correctRepCount = null,
  exerciseName = 'Squat Assessment',
  completedAt = null,
  overallScore = null,
  summary = '',
}) {
  const hasRepData = repCount !== null && repCount !== undefined;
  const hasCorrectRepData =
    correctRepCount !== null && correctRepCount !== undefined;

  return (
    <section className="mm-card mm-card--elevated mm-rep-card">
      <div className="mm-rep-card__main">
        <div className="mm-rep-card__badge-row">
          <StatusBadge
            variant={hasRepData ? 'success' : 'neutral'}
            label={hasRepData ? 'Analysis Received' : 'Awaiting Assessment Data'}
          />
          {completedAt && (
            <span className="mm-rep-card__date">
              <Calendar size={14} />
              <span>{completedAt}</span>
            </span>
          )}
        </div>

        <h2 className="mm-rep-card__title">{exerciseName} Summary</h2>
        <p className="mm-rep-card__desc">
          {summary ||
            (hasRepData
              ? 'Completed movement analysis summary and repetition metrics.'
              : 'Complete a live assessment with the movement-analysis module connected to populate repetition counts and screening results.')}
        </p>
      </div>

      <div className="mm-rep-card__metrics">
        <div className="mm-rep-stat">
          <div className="mm-rep-stat__icon" aria-hidden="true">
            <Repeat size={20} />
          </div>
          <div>
            <span className="mm-rep-stat__label">Repetition Count</span>
            <span className="mm-rep-stat__value mono-value">
              {hasRepData ? repCount : '—'}
            </span>
          </div>
        </div>

        {hasCorrectRepData && (
          <div className="mm-rep-stat">
            <div className="mm-rep-stat__icon" aria-hidden="true">
              <Repeat size={20} />
            </div>
            <div>
              <span className="mm-rep-stat__label">Correct Reps</span>
              <span className="mm-rep-stat__value mono-value">
                {correctRepCount}
              </span>
            </div>
          </div>
        )}

        <div className="mm-rep-stat">
          <div className="mm-rep-stat__icon mm-rep-stat__icon--cyan" aria-hidden="true">
            <Award size={20} />
          </div>
          <div>
            <span className="mm-rep-stat__label">Screening Score</span>
            <span className="mm-rep-stat__value mono-value">
              {overallScore !== null && overallScore !== undefined
                ? `${overallScore}/100`
                : '—'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
