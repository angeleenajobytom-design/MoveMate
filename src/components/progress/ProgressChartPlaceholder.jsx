import { LineChart } from 'lucide-react';
import './ProgressChartPlaceholder.css';

/**
 * ProgressChartPlaceholder
 * ------------------------
 * Dedicated chart slot for movement-quality trends across sessions.
 * Pass `renderChart(assessments)` to mount a real charting library
 * (e.g., Recharts or Chart.js) once longitudinal assessment data is connected.
 */
export function ProgressChartPlaceholder({
  assessments = [],
  renderChart = null,
}) {
  return (
    <section className="mm-card mm-card--elevated mm-chart-card">
      <div className="mm-chart-card__head">
        <div>
          <span className="mm-section-header__eyebrow">Trend Visualization</span>
          <h2 className="mm-chart-card__title">Movement Progress Chart</h2>
        </div>
        <span className="mm-badge mm-badge--info">
          {assessments.length} session{assessments.length === 1 ? '' : 's'}
        </span>
      </div>

      {renderChart && assessments.length > 0 ? (
        <div className="mm-chart-card__canvas">{renderChart(assessments)}</div>
      ) : (
        <div className="mm-chart-placeholder" role="region" aria-label="Progress chart placeholder">
          <div className="mm-chart-placeholder__grid" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>

          <div className="mm-chart-placeholder__overlay">
            <div className="mm-chart-placeholder__icon" aria-hidden="true">
              <LineChart size={24} />
            </div>
            <h3>Progress Chart Placeholder</h3>
            <p>
              {assessments.length === 0
                ? 'Complete two or more assessments to visualize joint-angle symmetry, squat depth, and overall movement trends over time.'
                : 'Assessment data detected. Attach a chart renderer via the renderChart prop to plot historical metrics.'}
            </p>
            <code className="mm-empty-state__hint">
              Integration Slot: prop renderChart(assessments)
            </code>
          </div>
        </div>
      )}
    </section>
  );
}
