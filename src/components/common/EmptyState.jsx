import './EmptyState.css';

/**
 * Clean placeholder state displayed when downstream MediaPipe,
 * Movement Analysis, or Recommendation data has not yet arrived.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  integrationHint,
  action,
}) {
  return (
    <div className="mm-empty-state">
      {Icon && (
        <div className="mm-empty-state__icon" aria-hidden="true">
          <Icon size={24} />
        </div>
      )}
      <h3 className="mm-empty-state__title">{title}</h3>
      <p className="mm-empty-state__desc">{description}</p>
      {integrationHint && (
        <code className="mm-empty-state__hint">{integrationHint}</code>
      )}
      {action && <div className="mm-empty-state__action">{action}</div>}
    </div>
  );
}
