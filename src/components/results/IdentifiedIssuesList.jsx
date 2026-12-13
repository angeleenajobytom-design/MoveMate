import { AlertCircle } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import './IdentifiedIssuesList.css';

export function IdentifiedIssuesList({ issues = [] }) {
  return (
    <section className="mm-results-block">
      <div className="mm-results-block__head">
        <h2>Identified Movement Issues</h2>
        <span className="mm-results-block__count">
          {issues.length} issue{issues.length === 1 ? '' : 's'}
        </span>
      </div>

      {issues.length === 0 ? (
        <EmptyState
          icon={AlertCircle}
          title="No Movement Issues Reported Yet"
          description="Potentially risky movement patterns or biomechanical compensations flagged by the movement-analysis module will appear here."
          integrationHint="prop: identifiedIssues[]"
        />
      ) : (
        <div className="grid-2">
          {issues.map((issue) => (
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

              <p className="mm-issue-card__desc">{issue.description}</p>

              {issue.frequency && (
                <span className="mm-issue-card__freq mono-value">
                  {issue.frequency}
                </span>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
