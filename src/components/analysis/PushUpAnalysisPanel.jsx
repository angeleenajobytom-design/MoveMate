import { Activity, AlertTriangle, CheckCircle2, Eye } from 'lucide-react'
import { StatusBadge } from '../common/StatusBadge'
import './PushUpAnalysisPanel.css'

function formatAngle(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}°` : '—'
}

function getConfidenceBadge(confidence) {
  switch (confidence?.status) {
    case 'visible':
      return { status: 'optimal', label: 'Full Plank Visible' }
    case 'side_view':
      return { status: 'optimal', label: 'Side-View Plank Active' }
    case 'low_visibility':
      return { status: 'warning', label: 'Keep Full Body in View' }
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
    case 'return_to_start':
      return 'optimal'
    default:
      return 'idle'
  }
}

/**
 * Live movement analysis panel for Push-Ups.
 * Isolated from Squat, Bicep Curl, and Lunge panels.
 */
export function PushUpAnalysisPanel({ analysis }) {
  if (!analysis) {
    return null
  }

  const confidenceBadge = getConfidenceBadge(analysis.confidence)
  const patterns = analysis.detectedPatterns || []

  return (
    <section className="mm-card mm-pushup-panel" aria-label="Push-up movement analysis">
      <div className="mm-pushup-panel__header">
        <div>
          <span className="mm-pushup-panel__eyebrow">Movement Analysis</span>
          <h2 className="mm-pushup-panel__title">{analysis.exerciseName}</h2>
        </div>

        <div className="mm-pushup-panel__badges">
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

      <div className="mm-pushup-panel__metrics">
        <div className="mm-pushup-metric mm-pushup-metric--highlight">
          <span className="mm-pushup-metric__label">Completed Reps</span>
          <strong className="mm-pushup-metric__value mono-value">
            {analysis.repCount ?? 0}
          </strong>
          <span className="mm-pushup-metric__sub">
            Correct: {analysis.correctRepCount ?? 0} ·{' '}
            {analysis.confidence?.visibleJoints ?? 0}/
            {analysis.confidence?.requiredJoints ?? 10} plank joints visible
          </span>
        </div>

        <div className="mm-pushup-metric">
          <span className="mm-pushup-metric__label">Elbow Angles (L / R)</span>
          <strong className="mm-pushup-metric__value mono-value">
            {formatAngle(analysis.elbowAngles?.left)} / {formatAngle(analysis.elbowAngles?.right)}
          </strong>
          <span className="mm-pushup-metric__sub">
            Active: {formatAngle(analysis.elbowAngles?.active)} · Min:{' '}
            {formatAngle(analysis.elbowAngles?.minOverall)}
          </span>
        </div>

        <div className="mm-pushup-metric">
          <span className="mm-pushup-metric__label">Plank Body-Line Angle</span>
          <strong className="mm-pushup-metric__value mono-value">
            {formatAngle(analysis.bodyLineAngle)}
          </strong>
          <span className="mm-pushup-metric__sub">
            {analysis.isPlankPosture
              ? analysis.bodyAlignmentObservable
                ? 'Hip alignment active'
                : 'Plank active (alignment gated)'
              : 'Assume high plank to begin'}
          </span>
        </div>
      </div>

      <div className="mm-pushup-panel__patterns">
        <div className="mm-pushup-panel__subhead">
          <h3>Detected Movement Risks</h3>
          <span className="mono-value">{patterns.length} flagged</span>
        </div>

        {patterns.length === 0 ? (
          <div className="mm-pushup-pattern-empty">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>
              {analysis.confidence?.isReliable
                ? 'Good push-up control — no movement risks flagged so far.'
                : analysis.confidence?.message ||
                  'Keep your shoulder, elbow, wrist, hip, and ankle in camera view.'}
            </span>
          </div>
        ) : (
          <ul className="mm-pushup-pattern-list">
            {patterns.map((pattern) => (
              <li key={pattern.id} className="mm-pushup-pattern-item">
                <div className="mm-pushup-pattern-item__top">
                  <span className="mm-pushup-pattern-item__title">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <strong>{pattern.title}</strong>
                  </span>
                  <StatusBadge
                    status={pattern.severity === 'high' ? 'risk' : 'warning'}
                    label={pattern.frequency || pattern.severity}
                  />
                </div>
                <p className="mm-pushup-pattern-item__desc">{pattern.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {analysis.disclaimer && (
        <p className="mm-pushup-panel__disclaimer">{analysis.disclaimer}</p>
      )}
    </section>
  )
}
