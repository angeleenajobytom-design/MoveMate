import './SectionHeader.css';

export function SectionHeader({ eyebrow, title, subtitle, action }) {
  return (
    <div className="mm-section-header">
      <div className="mm-section-header__copy">
        {eyebrow && <span className="mm-section-header__eyebrow">{eyebrow}</span>}
        <h1 className="mm-section-header__title">{title}</h1>
        {subtitle && <p className="mm-section-header__subtitle">{subtitle}</p>}
      </div>
      {action && <div className="mm-section-header__action">{action}</div>}
    </div>
  );
}
