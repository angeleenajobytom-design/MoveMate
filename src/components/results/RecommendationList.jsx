import { CheckCircle2, Dumbbell, Info, ListChecks, Sparkles } from 'lucide-react';
import { SAFETY_DISCLAIMER } from '../../data/correctiveExercises';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './RecommendationList.css';

/**
 * RecommendationList
 * ------------------
 * Displays personalised corrective feedback cards:
 * - Detected movement issue & body region
 * - Plain-language explanation of why the pattern matters
 * - Recommended corrective exercise name
 * - Clear sets & repetitions
 * - Step-by-step instructions and form cues
 */
export function RecommendationList({ recommendations = [] }) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Personalised Corrective Exercise Plan</h2>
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
        <>
          <div className="grid-2">
            {recommendations.map((rec) => {
              const steps =
                rec.instructions?.length > 0
                  ? rec.instructions
                  : rec.cues?.length > 0
                  ? rec.cues
                  : [];

              const volumeLabel =
                rec.dosage ||
                (rec.sets && rec.reps ? `${rec.sets} sets × ${rec.reps}` : '');

              return (
                <article key={rec.id || rec.title} className="mm-card mm-rec-card">
                  <div className="mm-rec-card__top">
                    <div className="mm-rec-card__badges">
                      <StatusBadge
                        status={rec.priority || 'primary'}
                        label={rec.priority ? `${rec.priority} focus` : 'Recommended'}
                      />
                      {rec.bodyRegion && (
                        <span className="mm-rec-card__region">{rec.bodyRegion}</span>
                      )}
                    </div>

                    {volumeLabel && (
                      <span className="mm-rec-card__dosage mono-value" title="Suggested sets and repetitions">
                        Sets &amp; Reps: {volumeLabel}
                      </span>
                    )}
                  </div>

                  {rec.targetIssue && (
                    <div className="mm-rec-card__issue-box">
                      <span className="mm-rec-card__issue-label">
                        Addresses Issue: <strong>{rec.targetIssue}</strong>
                      </span>
                      {(rec.issueExplanation || rec.issueDescription) && (
                        <p className="mm-rec-card__issue-why">
                          <strong>Why it helps:</strong>{' '}
                          {rec.issueExplanation || rec.issueDescription}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mm-rec-card__exercise">
                    <span className="mm-rec-card__eyebrow">Recommended Exercise</span>
                    <div className="mm-rec-card__exercise-head">
                      <Dumbbell size={16} aria-hidden="true" />
                      <h3 className="mm-rec-card__title">{rec.title}</h3>
                    </div>
                    {rec.description && (
                      <p className="mm-rec-card__desc">{rec.description}</p>
                    )}
                  </div>

                  {steps.length > 0 && (
                    <div className="mm-rec-card__instructions-wrap">
                      <span className="mm-rec-card__instructions-label">
                        <ListChecks size={14} aria-hidden="true" />
                        <span>Step-by-Step Instructions</span>
                      </span>
                      <ol className="mm-rec-card__steps">
                        {steps.map((step, index) => (
                          <li key={`${rec.id || rec.title}-step-${index}`}>
                            <span className="mm-rec-card__step-num mono-value">
                              {index + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {rec.cues?.length > 0 && rec.instructions?.length > 0 && (
                    <div className="mm-rec-card__cues-wrap">
                      <span className="mm-rec-card__cues-label">
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Key Form Cues</span>
                      </span>
                      <ul className="mm-rec-card__cues" aria-label="Form cues">
                        {rec.cues.map((cue) => (
                          <li key={cue}>{cue}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <p className="mm-rec-disclaimer" role="note">
            <Info size={14} aria-hidden="true" />
            <span>{SAFETY_DISCLAIMER}</span>
          </p>
        </>
      )}
    </section>
  );
}
