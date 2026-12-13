import { Eye } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './ObservationList.css';

export function ObservationList({ observations = [] }) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Movement Observations</h2>
        <span className="mm-results-block__count">
          {observations.length} finding{observations.length === 1 ? '' : 's'}
        </span>
      </div>

      {observations.length === 0 ? (
        <EmptyState
          icon={Eye}
          title="No Movement Observations Yet"
          description="Detected movement compensations, symmetry notes, and risk patterns from the movement-analysis module will display here."
          integrationHint="prop: observations[]"
        />
      ) : (
        <div className="mm-observation-list">
          {observations.map((obs) => (
            <article key={obs.id || obs.title} className="mm-card mm-observation-card">
              <div className="mm-observation-card__top">
                <div className="mm-observation-card__title-wrap">
                  <h3>{obs.title}</h3>
                  {obs.bodyRegion && (
                    <span className="mm-observation-card__region">
                      {obs.bodyRegion}
                    </span>
                  )}
                </div>
                <StatusBadge
                  status={obs.severity || 'moderate'}
                  label={obs.severity || 'Observed'}
                />
              </div>
              <p className="mm-observation-card__desc">{obs.description}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
