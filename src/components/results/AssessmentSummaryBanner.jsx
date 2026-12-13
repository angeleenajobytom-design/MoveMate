import { Activity, AlertTriangle, CheckCircle2, ClipboardList, Info, Sparkles } from 'lucide-react';
import { SAFETY_DISCLAIMER } from '../../data/correctiveExercises';
import { StatusBadge } from '../common/StatusBadge';
import './AssessmentSummaryBanner.css';

/**
 * AssessmentSummaryBanner
 * -----------------------
 * Displays the overall movement-screening takeaway: detected exercise,
 * assessment mode, total repetitions, detected movement patterns, and
 * corrective guidance count, framed in non-diagnostic wellness language.
 */
export function AssessmentSummaryBanner({
  exerciseName = 'Squat Assessment',
  mode = null,
  repCount = null,
  overallScore = null,
  identifiedIssues = [],
  recommendations = [],
  summary = '',
}) {
  const hasData =
    repCount !== null ||
    overallScore !== null ||
    identifiedIssues.length > 0 ||
    recommendations.length > 0 ||
    Boolean(summary);

  const issueCount = identifiedIssues.length;
  const hasHighRisk = identifiedIssues.some((issue) =>
    ['high', 'risk'].includes(String(issue.severity || '').toLowerCase())
  );

  const statusVariant = !hasData
    ? 'neutral'
    : issueCount === 0
    ? 'success'
    : hasHighRisk
    ? 'danger'
    : 'warning';

  const statusLabel = !hasData
    ? 'Awaiting Analysis'
    : issueCount === 0
    ? 'Well-Aligned Mechanics'
    : `${issueCount} Pattern${issueCount === 1 ? '' : 's'} Flagged`;

  return (
    <section className="mm-card mm-summary-banner" aria-label="Overall assessment summary">
      <div className="mm-summary-banner__top">
        <div className="mm-summary-banner__badges">
          <StatusBadge
            variant={statusVariant}
            label={statusLabel}
            icon={issueCount === 0 && hasData ? CheckCircle2 : AlertTriangle}
          />
          {mode && (
            <StatusBadge
              variant="info"
              label={mode === 'video' ? 'Uploaded Video' : 'Live Camera'}
            />
          )}
        </div>

        <span className="mm-summary-banner__exercise mono-value">{exerciseName}</span>
      </div>

      <div className="mm-summary-banner__stats">
        <div className="mm-summary-pill">
          <Activity size={16} aria-hidden="true" />
          <span>
            <strong>{repCount !== null && repCount !== undefined ? repCount : '—'}</strong> total reps
          </span>
        </div>

        <div className="mm-summary-pill">
          <ClipboardList size={16} aria-hidden="true" />
          <span>
            <strong>{issueCount}</strong> pattern{issueCount === 1 ? '' : 's'} detected
          </span>
        </div>

        <div className="mm-summary-pill">
          <Sparkles size={16} aria-hidden="true" />
          <span>
            <strong>{recommendations.length}</strong> corrective drill
            {recommendations.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {summary && <p className="mm-summary-banner__copy">{summary}</p>}

      {identifiedIssues.length > 0 && (
        <div className="mm-summary-banner__chips" aria-label="Detected movement patterns">
          {identifiedIssues.map((issue) => (
            <span key={issue.id || issue.title} className="mm-pattern-chip">
              {issue.title}
            </span>
          ))}
        </div>
      )}

      {hasData && (
        <p className="mm-summary-banner__disclaimer">
          <Info size={14} aria-hidden="true" />
          <span>{SAFETY_DISCLAIMER}</span>
        </p>
      )}
    </section>
  );
}
