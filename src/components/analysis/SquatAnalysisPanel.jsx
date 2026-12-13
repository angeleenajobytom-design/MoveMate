import { Activity, AlertTriangle, CheckCircle2, Eye } from 'lucide-react'
import { StatusBadge } from '../common/StatusBadge'
import './SquatAnalysisPanel.css'

function formatAngle(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}°` : '—'
}

function getConfidenceBadge(confidence) {
  switch (confidence?.status) {
    case 'visible':
      return { status: 'optimal', label: 'Clear Visibility' }
    case 'partial_side':
      return { status: 'caution', label: 'Single-Side View' }
    case 'low_visibility':
      return { status: 'warning', label: 'Low Visibility' }
    default:
      return { status: 'pending', label: 'Awaiting Pose' }
  }
}

function getPhaseBadgeStatus(phase) {
  switch (phase) {
    case 'bottom':
      return 'primary'
    case 'descending':
    case 'ascending':
      return 'active'
    case 'return_to_standing':
      return 'optimal'
    default:
      return 'idle'
  }
}

/**
 * Reusable display panel for Member 3's structured squat movement analysis.
 * Works identically with frames streamed from `PoseCamera` or `PoseVideo`.
 */
export function SquatAnalysisPanel({ analysis }) {
  if (!analysis) {
    return null
  }

  const confidenceBadge = getConfidenceBadge(analysis.confidence)
  const patterns = analysis.detectedPatterns || []

  return (
    <section className="mm-card mm-squat-panel" aria-label="Squat movement analysis">
      <div className="mm-squat-panel__header">
        <div>
          <span className="mm-squat-panel__eyebrow">Movement Analysis</span>
          <h2 className="mm-squat-panel__title">{analysis.exerciseName}</h2>
        </div>

        <div className="mm-squat-panel__badges">
          <StatusBadge
            status={getPhaseBadgeStatus(analysis.currentPhase)}
            label={analysis.phaseLabel}
            icon={Activity}
          />
          <StatusBadge
            status={confidenceBadge.status}
            label={confidenceBadge.label}
            icon={Eye}
          />
        </div>
      </div>

      <div className="mm-squat-panel__metrics">
        <div className="mm-squat-metric mm-squat-metric--highlight">
          <span className="mm-squat-metric__label">Completed Reps</span>
          <strong className="mm-squat-metric__value mono-value">
            {analysis.repCount ?? 0}
          </strong>
          <span className="mm-squat-metric__sub">
            {analysis.confidence?.visibleJoints ?? 0}/
            {analysis.confidence?.requiredJoints ?? 8} core joints visible
          </span>
        </div>

        <div className="mm-squat-metric">
          <span className="mm-squat-metric__label">Knee Angles (L / R)</span>
          <strong className="mm-squat-metric__value mono-value">
            {formatAngle(analysis.kneeAngles?.left)} / {formatAngle(analysis.kneeAngles?.right)}
          </strong>
          <span className="mm-squat-metric__sub">
            Avg: {formatAngle(analysis.kneeAngles?.average)} · Min:{' '}
            {formatAngle(analysis.kneeAngles?.minOverall)}
          </span>
        </div>

        <div className="mm-squat-metric">
          <span className="mm-squat-metric__label">Hip Angles (L / R)</span>
          <strong className="mm-squat-metric__value mono-value">
            {formatAngle(analysis.hipAngles?.left)} / {formatAngle(analysis.hipAngles?.right)}
          </strong>
          <span className="mm-squat-metric__sub">
            Avg: {formatAngle(analysis.hipAngles?.average)} · Trunk lean:{' '}
            {formatAngle(analysis.otherAngles?.trunkLean)}
          </span>
        </div>
      </div>

      <div className="mm-squat-panel__patterns">
        <div className="mm-squat-panel__subhead">
          <h3>Detected Movement Patterns</h3>
          <span className="mono-value">{patterns.length} flagged</span>
        </div>

        {patterns.length === 0 ? (
          <div className="mm-squat-pattern-empty">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>
              {analysis.confidence?.isReliable
                ? 'No risky movement patterns flagged so far.'
                : analysis.confidence?.message}
            </span>
          </div>
        ) : (
          <ul className="mm-squat-pattern-list">
            {patterns.map((pattern) => (
              <li key={pattern.id} className="mm-squat-pattern-item">
                <div className="mm-squat-pattern-item__top">
                  <span className="mm-squat-pattern-item__title">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <strong>{pattern.title}</strong>
                  </span>
                  <StatusBadge
                    status={pattern.severity === 'high' ? 'risk' : 'warning'}
                    label={pattern.frequency || pattern.severity}
                  />
                </div>
                <p className="mm-squat-pattern-item__desc">{pattern.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {analysis.disclaimer && (
        <p className="mm-squat-panel__disclaimer">{analysis.disclaimer}</p>
      )}
    </section>
  )
}
