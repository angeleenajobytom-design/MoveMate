import { Compass } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './JointAngleGrid.css';

export function JointAngleGrid({ jointAngles = [] }) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Joint-Angle Measurements</h2>
        <span className="mm-results-block__count">
          {jointAngles.length} metric{jointAngles.length === 1 ? '' : 's'}
        </span>
      </div>

      {jointAngles.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No Joint-Angle Measurements Yet"
          description="Measured hip, knee, ankle, and torso angles from the movement-analysis module will appear here."
          integrationHint="prop: jointAngles[]"
        />
      ) : (
        <div className="grid-3">
          {jointAngles.map((item) => (
            <article key={item.id || item.label} className="mm-card mm-angle-card">
              <div className="mm-angle-card__top">
                <span className="mm-angle-card__label">{item.label}</span>
                {item.status && (
                  <StatusBadge status={item.status} label={item.status} />
                )}
              </div>

              <div className="mm-angle-card__value mono-value">
                {item.angle !== null && item.angle !== undefined
                  ? `${item.angle}${item.unit || '°'}`
                  : '—'}
              </div>

              <div className="mm-angle-card__meta">
                {item.side && <span>Side: {item.side}</span>}
                {item.targetRange && <span>Target: {item.targetRange}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
