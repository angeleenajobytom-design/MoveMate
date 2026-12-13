import { Dumbbell, Info, ListChecks, Sparkles } from 'lucide-react';
import { SAFETY_DISCLAIMER } from '../../data/correctiveExercises';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './RecommendationList.css';

/**
 * RecommendationList
 * ------------------
 * Displays personalised corrective feedback cards:
 * - Detected movement issue & body region
 * - Plain-language explanation of the issue
 * - Recommended corrective exercise
 * - Short step-by-step instructions
 * - Suggested sets & repetitions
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

                    {rec.dosage && (
                      <span className="mm-rec-card__dosage mono-value">
                        {rec.dosage}
                      </span>
                    )}
                  </div>

                  {rec.targetIssue && (
                    <div className="mm-rec-card__issue-box">
                      <span className="mm-rec-card__issue-label">
                        Detected Issue: <strong>{rec.targetIssue}</strong>
                      </span>
                      {(rec.issueExplanation || rec.issueDescription) && (
                        <p className="mm-rec-card__issue-why">
                          {rec.issueExplanation || rec.issueDescription}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mm-rec-card__exercise">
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
                        <span>How to Perform</span>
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
                    <ul className="mm-rec-card__cues" aria-label="Coaching cues">
                      {rec.cues.map((cue) => (
                        <li key={cue}>{cue}</li>
                      ))}
                    </ul>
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
