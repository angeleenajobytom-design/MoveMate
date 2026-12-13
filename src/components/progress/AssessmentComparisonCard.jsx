import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, GitCompare, AlertCircle, Sparkles } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import './AssessmentComparisonCard.css';

function formatDelta(current, baseline, unit = '') {
  if (
    current === null ||
    current === undefined ||
    baseline === null ||
    baseline === undefined
  ) {
    return null;
  }
  const diff = Number((current - baseline).toFixed(1));
  if (diff === 0) return `0${unit}`;
  return `${diff > 0 ? `+${diff}` : diff}${unit}`;
}

function getSessionLabel(item, index, total) {
  const num = total - index;
  const modeLabel = item.mode === 'video' ? 'Video' : 'Live';
  const dateLabel = item.completedAt || `Session #${num}`;
  return `#${num} · ${modeLabel} (${dateLabel})`;
}

/**
 * AssessmentComparisonCard
 * ------------------------
 * Side-by-side comparison between two recorded assessments (defaults to
 * previous session vs latest session) showing metric deltas, resolved vs
 * persistent movement patterns, and shared joint-angle changes.
 */
export function AssessmentComparisonCard({ assessments = [] }) {
  const [baselineIdx, setBaselineIdx] = useState(1);
  const [currentIdx, setCurrentIdx] = useState(0);

  const safeCurrentIdx =
    currentIdx < assessments.length ? currentIdx : 0;
  const safeBaselineIdx =
    baselineIdx < assessments.length
      ? baselineIdx
      : Math.min(1, assessments.length - 1);

  const current = assessments[safeCurrentIdx];
  const baseline = assessments[safeBaselineIdx];

  const comparison = useMemo(() => {
    if (!current || !baseline) return null;

    const currentIssueNames = new Set(
      (current.identifiedIssues || []).map((i) => i.title)
    );
    const baselineIssueNames = new Set(
      (baseline.identifiedIssues || []).map((i) => i.title)
    );

    const resolvedIssues = [...baselineIssueNames].filter(
      (title) => !currentIssueNames.has(title)
    );
    const persistentIssues = [...currentIssueNames].filter((title) =>
      baselineIssueNames.has(title)
    );
    const newIssues = [...currentIssueNames].filter(
      (title) => !baselineIssueNames.has(title)
    );

    const baselineAngleMap = new Map(
      (baseline.jointAngles || []).map((a) => [a.label, a])
    );

    const sharedAngles = (current.jointAngles || [])
      .filter((a) => baselineAngleMap.has(a.label))
      .map((a) => {
        const prev = baselineAngleMap.get(a.label);
        return {
          label: a.label,
          unit: a.unit || '°',
          baselineAngle: prev.angle,
          currentAngle: a.angle,
          delta:
            typeof a.angle === 'number' && typeof prev.angle === 'number'
              ? formatDelta(a.angle, prev.angle, a.unit || '°')
              : null,
        };
      });

    return {
      scoreDelta: formatDelta(current.overallScore, baseline.overallScore),
      repDelta: formatDelta(current.repCount, baseline.repCount),
      issueDelta: formatDelta(
        current.identifiedIssues?.length ?? 0,
        baseline.identifiedIssues?.length ?? 0
      ),
      resolvedIssues,
      persistentIssues,
      newIssues,
      sharedAngles,
    };
  }, [current, baseline]);

  if (assessments.length < 2 || !comparison) {
    return null;
  }

  const issueCountDiff =
    (current.identifiedIssues?.length ?? 0) -
    (baseline.identifiedIssues?.length ?? 0);

  return (
    <section className="mm-card mm-card--elevated mm-compare-card" aria-label="Compare assessments">
      <div className="mm-compare-card__head">
        <div>
          <span className="mm-section-header__eyebrow">Session Comparison</span>
          <h2 className="mm-compare-card__title">
            <GitCompare size={19} aria-hidden="true" />
            <span>Compare Repeated Assessments</span>
          </h2>
        </div>

        <div className="mm-compare-selectors">
          <label className="mm-compare-select">
            <span>Baseline</span>
            <select
              value={safeBaselineIdx}
              onChange={(e) => setBaselineIdx(Number(e.target.value))}
            >
              {assessments.map((item, idx) => (
                <option key={item.id || `base-${idx}`} value={idx}>
                  {getSessionLabel(item, idx, assessments.length)}
                </option>
              ))}
            </select>
          </label>

          <ArrowRight size={16} className="mm-compare-arrow" aria-hidden="true" />

          <label className="mm-compare-select">
            <span>Follow-up</span>
            <select
              value={safeCurrentIdx}
              onChange={(e) => setCurrentIdx(Number(e.target.value))}
            >
              {assessments.map((item, idx) => (
                <option key={item.id || `curr-${idx}`} value={idx}>
                  {getSessionLabel(item, idx, assessments.length)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="grid-3">
        <div className="mm-compare-metric">
          <span className="mm-compare-metric__label">Screening Score</span>
          <div className="mm-compare-metric__values mono-value">
            <span>{baseline.overallScore ?? '—'}</span>
            <ArrowRight size={14} />
            <strong>{current.overallScore ?? '—'}</strong>
          </div>
          {comparison.scoreDelta && (
            <StatusBadge
              variant={
                Number(comparison.scoreDelta) > 0
                  ? 'success'
                  : Number(comparison.scoreDelta) < 0
                  ? 'warning'
                  : 'neutral'
              }
              label={`${comparison.scoreDelta} pts`}
            />
          )}
        </div>

        <div className="mm-compare-metric">
          <span className="mm-compare-metric__label">Total Repetitions</span>
          <div className="mm-compare-metric__values mono-value">
            <span>{baseline.repCount ?? '—'}</span>
            <ArrowRight size={14} />
            <strong>{current.repCount ?? '—'}</strong>
          </div>
          {comparison.repDelta && (
            <StatusBadge variant="info" label={`${comparison.repDelta} reps`} />
          )}
        </div>

        <div className="mm-compare-metric">
          <span className="mm-compare-metric__label">Flagged Patterns</span>
          <div className="mm-compare-metric__values mono-value">
            <span>{baseline.identifiedIssues?.length ?? 0}</span>
            <ArrowRight size={14} />
            <strong>{current.identifiedIssues?.length ?? 0}</strong>
          </div>
          <StatusBadge
            variant={
              issueCountDiff < 0
                ? 'success'
                : issueCountDiff > 0
                ? 'warning'
                : 'neutral'
            }
            label={
              issueCountDiff < 0
                ? `${Math.abs(issueCountDiff)} fewer flagged`
                : issueCountDiff > 0
                ? `+${issueCountDiff} flagged`
                : 'No change'
            }
          />
        </div>
      </div>

      <div className="mm-compare-patterns">
        <div className="mm-compare-pattern-group">
          <h4>
            <CheckCircle2 size={15} className="is-success" aria-hidden="true" />
            <span>Resolved Patterns</span>
          </h4>
          {comparison.resolvedIssues.length === 0 ? (
            <p className="mm-compare-none">None resolved between selected sessions.</p>
          ) : (
            <div className="mm-compare-chips">
              {comparison.resolvedIssues.map((title) => (
                <span key={title} className="mm-compare-chip is-resolved">
                  {title}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mm-compare-pattern-group">
          <h4>
            <AlertCircle size={15} className="is-warning" aria-hidden="true" />
            <span>Ongoing Focus Areas</span>
          </h4>
          {comparison.persistentIssues.length === 0 &&
          comparison.newIssues.length === 0 ? (
            <p className="mm-compare-none">No active patterns flagged in follow-up.</p>
          ) : (
            <div className="mm-compare-chips">
              {comparison.persistentIssues.map((title) => (
                <span key={title} className="mm-compare-chip is-persistent">
                  {title}
                </span>
              ))}
              {comparison.newIssues.map((title) => (
                <span key={title} className="mm-compare-chip is-new">
                  New: {title}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {comparison.sharedAngles.length > 0 && (
        <div className="mm-compare-angles">
          <h4>
            <Sparkles size={15} aria-hidden="true" />
            <span>Joint-Angle Comparison</span>
          </h4>
          <div className="mm-compare-angles__grid">
            {comparison.sharedAngles.map((item) => (
              <div key={item.label} className="mm-compare-angle-pill">
                <span>{item.label}</span>
                <strong className="mono-value">
                  {item.baselineAngle ?? '—'}
                  {item.unit} → {item.currentAngle ?? '—'}
                  {item.unit}
                  {item.delta ? ` (${item.delta})` : ''}
                </strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
