import { Activity, AlertTriangle, CheckCircle2, Eye } from 'lucide-react'
import { StatusBadge } from '../common/StatusBadge'
import './BicepCurlAnalysisPanel.css'

function formatAngle(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}°` : '—'
}

function getConfidenceBadge(confidence) {
  switch (confidence?.status) {
    case 'visible':
      return { status: 'optimal', label: 'Both Arms Visible' }
    case 'partial_visibility':
      return { status: 'warning', label: 'Keep Both Arms in View' }
    case 'low_visibility':
      return { status: 'warning', label: 'Move Into Camera View' }
    default:
      return { status: 'pending', label: 'Awaiting Pose' }
  }
}

function getPhaseBadgeStatus(phase) {
  switch (phase) {
    case 'top':
      return 'primary'
    case 'curling':
    case 'lowering':
      return 'active'
    case 'return_to_start':
      return 'optimal'
    default:
      return 'idle'
  }
}

/**
 * Live movement analysis panel for Bicep Curls.
 * Mirrors the structure of `SquatAnalysisPanel` without modifying it.
 */
export function BicepCurlAnalysisPanel({ analysis }) {
  if (!analysis) {
    return null
  }

  const confidenceBadge = getConfidenceBadge(analysis.confidence)
  const patterns = analysis.detectedPatterns || []

  return (
    <section className="mm-card mm-bicep-panel" aria-label="Bicep curl movement analysis">
      <div className="mm-bicep-panel__header">
        <div>
          <span className="mm-bicep-panel__eyebrow">Movement Analysis</span>
          <h2 className="mm-bicep-panel__title">{analysis.exerciseName}</h2>
        </div>

        <div className="mm-bicep-panel__badges">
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

      <div className="mm-bicep-panel__metrics">
        <div className="mm-bicep-metric mm-bicep-metric--highlight">
          <span className="mm-bicep-metric__label">Completed Reps</span>
          <strong className="mm-bicep-metric__value mono-value">
            {analysis.repCount ?? 0}
          </strong>
          <span className="mm-bicep-metric__sub">
            Correct: {analysis.correctRepCount ?? 0} ·{' '}
            {analysis.confidence?.visibleJoints ?? 0}/
            {analysis.confidence?.requiredJoints ?? 8} arm/torso joints visible
          </span>
        </div>

        <div className="mm-bicep-metric">
          <span className="mm-bicep-metric__label">Elbow Angles (L / R)</span>
          <strong className="mm-bicep-metric__value mono-value">
            {formatAngle(analysis.elbowAngles?.left)} / {formatAngle(analysis.elbowAngles?.right)}
          </strong>
          <span className="mm-bicep-metric__sub">
            Avg: {formatAngle(analysis.elbowAngles?.average)} · Min:{' '}
            {formatAngle(analysis.elbowAngles?.minOverall)}
          </span>
        </div>

        <div className="mm-bicep-metric">
          <span className="mm-bicep-metric__label">Upper-Arm Angle (L / R)</span>
          <strong className="mm-bicep-metric__value mono-value">
            {formatAngle(analysis.upperArmAngles?.left)} /{' '}
            {formatAngle(analysis.upperArmAngles?.right)}
          </strong>
          <span className="mm-bicep-metric__sub">
            Torso lean: {formatAngle(analysis.trunkLeanAngle)}
          </span>
        </div>
      </div>

      <div className="mm-bicep-panel__patterns">
        <div className="mm-bicep-panel__subhead">
          <h3>Detected Form Issues</h3>
          <span className="mono-value">{patterns.length} flagged</span>
        </div>

        {patterns.length === 0 ? (
          <div className="mm-bicep-pattern-empty">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>
              {analysis.confidence?.isReliable
                ? 'Good curl control — no form issues flagged so far.'
                : analysis.confidence?.message || 'Move into the camera view.'}
            </span>
          </div>
        ) : (
          <ul className="mm-bicep-pattern-list">
            {patterns.map((pattern) => (
              <li key={pattern.id} className="mm-bicep-pattern-item">
                <div className="mm-bicep-pattern-item__top">
                  <span className="mm-bicep-pattern-item__title">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <strong>{pattern.title}</strong>
                  </span>
                  <StatusBadge
                    status={pattern.severity === 'high' ? 'risk' : 'warning'}
                    label={pattern.frequency || pattern.severity}
                  />
                </div>
                <p className="mm-bicep-pattern-item__desc">{pattern.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {analysis.disclaimer && (
        <p className="mm-bicep-panel__disclaimer">{analysis.disclaimer}</p>
      )}
    </section>
  )
}
