const VARIANT_MAP = {
  idle: 'neutral',
  initializing: 'info',
  active: 'success',
  paused: 'warning',
  completed: 'info',
  error: 'danger',
  optimal: 'success',
  good: 'success',
  primary: 'info',
  caution: 'warning',
  moderate: 'warning',
  warning: 'warning',
  risk: 'danger',
  high: 'danger',
  pending: 'neutral',
  secondary: 'neutral',
  maintenance: 'success',
};

/**
 * Reusable status badge component.
 * Accepts either explicit `variant` or derives style from `status`.
 */
export function StatusBadge({ status = 'neutral', variant, label, icon: Icon }) {
  const resolvedVariant = variant || VARIANT_MAP[status] || 'neutral';
  const displayLabel = label || status;

  return (
    <span className={`mm-badge mm-badge--${resolvedVariant}`}>
      {Icon && <Icon size={13} aria-hidden="true" />}
      <span>{displayLabel}</span>
    </span>
  );
}
