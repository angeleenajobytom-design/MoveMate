import { Sparkles } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './RecommendationList.css';

export function RecommendationList({ recommendations = [] }) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Corrective Exercise Recommendations</h2>
        <span className="mm-results-block__count">
          {recommendations.length} drill{recommendations.length === 1 ? '' : 's'}
        </span>
      </div>

      {recommendations.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No Corrective Exercises Assigned Yet"
          description="Personalised mobility, stability, and activation drills from the recommendations module will appear here once an assessment is analysed."
          integrationHint="prop: recommendations[]"
        />
      ) : (
        <div className="grid-2">
          {recommendations.map((rec) => (
            <article key={rec.id || rec.title} className="mm-card mm-rec-card">
              <div className="mm-rec-card__top">
                <StatusBadge
                  status={rec.priority || 'primary'}
                  label={rec.priority ? `${rec.priority} focus` : 'Recommended'}
                />
                {rec.dosage && (
                  <span className="mm-rec-card__dosage mono-value">
                    {rec.dosage}
                  </span>
                )}
              </div>

              <div>
                <h3 className="mm-rec-card__title">{rec.title}</h3>
                {rec.targetIssue && (
                  <span className="mm-rec-card__target">
                    Addresses: {rec.targetIssue}
                  </span>
                )}
              </div>

              <p className="mm-rec-card__desc">{rec.description}</p>

              {rec.cues?.length > 0 && (
                <ul className="mm-rec-card__cues">
                  {rec.cues.map((cue) => (
                    <li key={cue}>{cue}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
