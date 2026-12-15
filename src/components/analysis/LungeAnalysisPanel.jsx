import { Activity, AlertTriangle, CheckCircle2, Eye } from 'lucide-react'
import { StatusBadge } from '../common/StatusBadge'
import './LungeAnalysisPanel.css'

function formatAngle(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}°` : '—'
}

function formatFrontLeg(frontLeg) {
  if (frontLeg === 'left') return 'Left Lead'
  if (frontLeg === 'right') return 'Right Lead'
  return 'Detecting Lead'
}

function getConfidenceBadge(confidence) {
  switch (confidence?.status) {
    case 'visible':
      return { status: 'optimal', label: 'Full Body Visible' }
    case 'partial_visibility':
      return { status: 'warning', label: 'Keep Full Body in View' }
    case 'low_visibility':
      return { status: 'warning', label: 'Move Into Camera View' }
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
 * Live movement analysis panel for Lunges.
 * Mirrors the structure of `BicepCurlAnalysisPanel` without modifying Squat or Bicep Curl panels.
 */
export function LungeAnalysisPanel({ analysis }) {
  if (!analysis) {
    return null
  }

  const confidenceBadge = getConfidenceBadge(analysis.confidence)
  const patterns = analysis.detectedPatterns || []

  return (
    <section className="mm-card mm-lunge-panel" aria-label="Lunge movement analysis">
      <div className="mm-lunge-panel__header">
        <div>
          <span className="mm-lunge-panel__eyebrow">Movement Analysis</span>
          <h2 className="mm-lunge-panel__title">{analysis.exerciseName}</h2>
        </div>

        <div className="mm-lunge-panel__badges">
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

      <div className="mm-lunge-panel__metrics">
        <div className="mm-lunge-metric mm-lunge-metric--highlight">
          <span className="mm-lunge-metric__label">Completed Reps</span>
          <strong className="mm-lunge-metric__value mono-value">
            {analysis.repCount ?? 0}
          </strong>
          <span className="mm-lunge-metric__sub">
            Correct: {analysis.correctRepCount ?? 0} ·{' '}
            {analysis.confidence?.visibleJoints ?? 0}/
            {analysis.confidence?.requiredJoints ?? 8} core joints visible
          </span>
        </div>

        <div className="mm-lunge-metric">
          <span className="mm-lunge-metric__label">Knee Angles (L / R)</span>
          <strong className="mm-lunge-metric__value mono-value">
            {formatAngle(analysis.kneeAngles?.left)} / {formatAngle(analysis.kneeAngles?.right)}
          </strong>
          <span className="mm-lunge-metric__sub">
            {formatFrontLeg(analysis.frontLeg)} · Min front:{' '}
            {formatAngle(analysis.kneeAngles?.minOverall)}
          </span>
        </div>

        <div className="mm-lunge-metric">
          <span className="mm-lunge-metric__label">Torso Lean &amp; Alignment</span>
          <strong className="mm-lunge-metric__value mono-value">
            {formatAngle(analysis.trunkLeanAngle)}
          </strong>
          <span className="mm-lunge-metric__sub">
            {analysis.frontalAlignment?.isObservable
              ? `Frontal knee alignment active`
              : 'Side/oblique angle — knee valgus gated'}
          </span>
        </div>
      </div>

      <div className="mm-lunge-panel__patterns">
        <div className="mm-lunge-panel__subhead">
          <h3>Detected Movement Risks</h3>
          <span className="mono-value">{patterns.length} flagged</span>
        </div>

        {patterns.length === 0 ? (
          <div className="mm-lunge-pattern-empty">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>
              {analysis.confidence?.isReliable
                ? 'Good lunge control — no movement risks flagged so far.'
                : analysis.confidence?.message ||
                  'Move into the camera view so your full body is visible.'}
            </span>
          </div>
        ) : (
          <ul className="mm-lunge-pattern-list">
            {patterns.map((pattern) => (
              <li key={pattern.id} className="mm-lunge-pattern-item">
                <div className="mm-lunge-pattern-item__top">
                  <span className="mm-lunge-pattern-item__title">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <strong>{pattern.title}</strong>
                  </span>
                  <StatusBadge
                    status={pattern.severity === 'high' ? 'risk' : 'warning'}
                    label={pattern.frequency || pattern.severity}
                  />
                </div>
                <p className="mm-lunge-pattern-item__desc">{pattern.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {analysis.disclaimer && (
        <p className="mm-lunge-panel__disclaimer">{analysis.disclaimer}</p>
      )}
    </section>
  )
}
