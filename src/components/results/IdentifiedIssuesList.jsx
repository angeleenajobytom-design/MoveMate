import { AlertCircle, ArrowDownRight, HelpCircle } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './IdentifiedIssuesList.css';

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingRecommendations(issue, recommendations = []) {
  if (!issue || !Array.isArray(recommendations) || recommendations.length === 0) {
    return [];
  }

  const issueId = String(issue.id || '').toLowerCase();
  const issueTitle = normalizeText(issue.title);
  const issueDesc = normalizeText(issue.description);

  const matches = recommendations.filter((rec) => {
    const recId = String(rec.id || '').toLowerCase();
    const recCategory = String(rec.patternCategory || '').toLowerCase();
    const recTarget = normalizeText(rec.targetIssue);
    const recIssueDesc = normalizeText(rec.issueDescription);

    if (issueId && (recId.endsWith(`-${issueId}`) || recCategory === issueId)) {
      return true;
    }
    if (issueTitle && recTarget && (recTarget === issueTitle || recTarget.includes(issueTitle) || issueTitle.includes(recTarget))) {
      return true;
    }
    if (issueDesc && recIssueDesc && recIssueDesc === issueDesc) {
      return true;
    }
    return false;
  });

  return matches;
}

const DEFAULT_CONCERN_TEXT =
  'Repeating this movement pattern—especially when tired or rushing—can place extra stress on your joints and reduce exercise control.';

export function IdentifiedIssuesList({ issues = [], recommendations = [] }) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Identified Movement Risks &amp; Feedback</h2>
        <span className="mm-results-block__count">
          {issues.length} issue{issues.length === 1 ? '' : 's'}
        </span>
      </div>

      {issues.length === 0 ? (
        <EmptyState
          icon={AlertCircle}
          title="No Movement Risks Flagged"
          description="No risky movement compensations were flagged for the tracked repetitions. Any posture, alignment, depth, or control risks detected in future sessions will appear here with plain-language guidance."
          integrationHint="prop: identifiedIssues[]"
        />
      ) : (
        <div className="grid-2">
          {issues.map((issue) => {
            const matchedRecs = findMatchingRecommendations(issue, recommendations);
            const primaryRec = matchedRecs[0] || null;
            const concernText =
              issue.concern ||
              primaryRec?.issueExplanation ||
              DEFAULT_CONCERN_TEXT;
            const improvementTip =
              issue.actionHint ||
              (primaryRec
                ? `Practice ${primaryRec.title}${
                    primaryRec.dosage ? ` (${primaryRec.dosage})` : ''
                  }${
                    primaryRec.cues?.[0] ? ` — focus on: "${primaryRec.cues[0]}".` : '.'
                  }`
                : 'Slow your tempo, focus on balanced alignment, and follow the recommended corrective drills below.');

            return (
              <article key={issue.id || issue.title} className="mm-card mm-issue-card">
                <div className="mm-issue-card__top">
                  <div className="mm-issue-card__title-group">
                    <h3>{issue.title}</h3>
                    {issue.bodyRegion && (
                      <span className="mm-issue-card__region">
                        {issue.bodyRegion}
                      </span>
                    )}
                  </div>
                  <StatusBadge
                    status={issue.severity || 'caution'}
                    label={issue.severity || 'Flagged'}
                  />
                </div>

                {issue.description && (
                  <p className="mm-issue-card__desc">{issue.description}</p>
                )}

                <div className="mm-issue-card__guidance">
                  <div className="mm-issue-card__callout">
                    <span className="mm-issue-card__callout-label">
                      <HelpCircle size={13} aria-hidden="true" />
                      <span>Why It Matters</span>
                    </span>
                    <p>{concernText}</p>
                  </div>

                  <div className="mm-issue-card__callout mm-issue-card__callout--action">
                    <span className="mm-issue-card__callout-label">
                      <ArrowDownRight size={13} aria-hidden="true" />
                      <span>What You Can Do</span>
                    </span>
                    <p>{improvementTip}</p>
                  </div>
                </div>

                {issue.frequency && (
                  <span className="mm-issue-card__freq mono-value">
                    {issue.frequency}
                  </span>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
