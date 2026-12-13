import { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import './ProgressTrendChart.css';

const METRICS = [
  {
    id: 'overallScore',
    label: 'Screening Score',
    unit: '/100',
    minMax: [0, 100],
    higherIsBetter: true,
    getValue: (item) =>
      typeof item.overallScore === 'number' ? item.overallScore : null,
  },
  {
    id: 'repCount',
    label: 'Repetitions',
    unit: ' reps',
    minMax: null,
    higherIsBetter: true,
    getValue: (item) =>
      typeof item.repCount === 'number' ? item.repCount : null,
  },
  {
    id: 'issueCount',
    label: 'Flagged Patterns',
    unit: ' issues',
    minMax: null,
    higherIsBetter: false,
    getValue: (item) =>
      Array.isArray(item.identifiedIssues) ? item.identifiedIssues.length : 0,
  },
];

const CHART_DIMENSIONS = {
  width: 680,
  height: 220,
  padLeft: 44,
  padRight: 28,
  padTop: 22,
  padBottom: 38,
};

/**
 * ProgressTrendChart
 * ------------------
 * Responsive SVG trend chart plotting repeated MoveMate assessments in
 * chronological order across Screening Score, Repetitions, and Flagged Patterns.
 */
export function ProgressTrendChart({ assessments = [] }) {
  const [activeMetricId, setActiveMetricId] = useState('overallScore');
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const activeMetric =
    METRICS.find((m) => m.id === activeMetricId) || METRICS[0];

  // Assessments in context are newest-first; reverse for left-to-right timeline.
  const chronological = useMemo(
    () => [...assessments].reverse(),
    [assessments]
  );

  const series = useMemo(() => {
    return chronological
      .map((item, idx) => ({
        sessionNumber: idx + 1,
        label: item.completedAt || `Session ${idx + 1}`,
        shortLabel: `#${idx + 1}`,
        mode: item.mode === 'video' ? 'Video' : 'Live',
        value: activeMetric.getValue(item),
      }))
      .filter((pt) => pt.value !== null && pt.value !== undefined);
  }, [chronological, activeMetric]);

  const stats = useMemo(() => {
    if (series.length === 0) return null;
    const latest = series[series.length - 1].value;
    const first = series[0].value;
    const delta = Number((latest - first).toFixed(1));
    const best = activeMetric.higherIsBetter
      ? Math.max(...series.map((s) => s.value))
      : Math.min(...series.map((s) => s.value));
    return { latest, first, delta, best };
  }, [series, activeMetric]);

  const plotGeometry = useMemo(() => {
    if (series.length === 0) return null;

    const { width, height, padLeft, padRight, padTop, padBottom } =
      CHART_DIMENSIONS;
    const innerWidth = width - padLeft - padRight;
    const innerHeight = height - padTop - padBottom;

    const rawValues = series.map((s) => s.value);
    const minVal = activeMetric.minMax
      ? activeMetric.minMax[0]
      : Math.min(0, ...rawValues);
    const maxValRaw = activeMetric.minMax
      ? activeMetric.minMax[1]
      : Math.max(...rawValues, 1);
    const maxVal = maxValRaw === minVal ? minVal + 1 : maxValRaw;

    const points = series.map((pt, i) => {
      const x =
        series.length === 1
          ? padLeft + innerWidth / 2
          : padLeft + (i / (series.length - 1)) * innerWidth;
      const ratio = (pt.value - minVal) / (maxVal - minVal);
      const y = padTop + innerHeight - ratio * innerHeight;
      return { ...pt, x, y };
    });

    const linePath = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const baselineY = padTop + innerHeight;
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY} L ${points[0].x.toFixed(1)} ${baselineY} Z`
        : '';

    const yTicks = [0, 0.5, 1].map((t) => ({
      value: Math.round(minVal + t * (maxVal - minVal)),
      y: padTop + innerHeight - t * innerHeight,
    }));

    return { points, linePath, areaPath, yTicks, baselineY };
  }, [series, activeMetric]);

  const deltaIsPositive =
    stats && stats.delta !== 0
      ? activeMetric.higherIsBetter
        ? stats.delta > 0
        : stats.delta < 0
      : null;

  return (
    <div className="mm-trend-chart">
      <div className="mm-trend-chart__toolbar">
        <div className="mm-trend-chart__tabs" role="tablist" aria-label="Progress metric">
          {METRICS.map((metric) => {
            const isActive = metric.id === activeMetric.id;
            return (
              <button
                key={metric.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`mm-trend-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveMetricId(metric.id);
                  setHoveredIndex(null);
                }}
              >
                {metric.label}
              </button>
            );
          })}
        </div>

        {stats && (
          <div className="mm-trend-chart__kpis">
            <div className="mm-trend-kpi">
              <span>Latest</span>
              <strong className="mono-value">
                {stats.latest}
                {activeMetric.unit}
              </strong>
            </div>
            <div className="mm-trend-kpi">
              <span>Best</span>
              <strong className="mono-value">
                {stats.best}
                {activeMetric.unit}
              </strong>
            </div>
            {series.length > 1 && (
              <div
                className={`mm-trend-kpi mm-trend-kpi--delta ${
                  deltaIsPositive === true
                    ? 'is-improved'
                    : deltaIsPositive === false
                    ? 'is-regressed'
                    : ''
                }`}
              >
                <span>Change</span>
                <strong className="mono-value">
                  {deltaIsPositive === true ? (
                    <TrendingUp size={14} />
                  ) : deltaIsPositive === false ? (
                    <TrendingDown size={14} />
                  ) : (
                    <Minus size={14} />
                  )}
                  {stats.delta > 0 ? `+${stats.delta}` : stats.delta}
                </strong>
              </div>
            )}
          </div>
        )}
      </div>

      {!plotGeometry ? (
        <div className="mm-trend-chart__empty">
          <p>
            No numeric <strong>{activeMetric.label}</strong> values were included in the
            recorded assessments yet. Try switching metrics above.
          </p>
        </div>
      ) : (
        <div className="mm-trend-chart__svg-wrap">
          <svg
            viewBox={`0 0 ${CHART_DIMENSIONS.width} ${CHART_DIMENSIONS.height}`}
            className="mm-trend-svg"
            role="img"
            aria-label={`${activeMetric.label} trend across ${series.length} assessments`}
          >
            <defs>
              <linearGradient id="mmTrendArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {plotGeometry.yTicks.map((tick) => (
              <g key={tick.y}>
                <line
                  x1={CHART_DIMENSIONS.padLeft}
                  x2={CHART_DIMENSIONS.width - CHART_DIMENSIONS.padRight}
                  y1={tick.y}
                  y2={tick.y}
                  className="mm-trend-gridline"
                />
                <text
                  x={CHART_DIMENSIONS.padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="mm-trend-axis-label"
                >
                  {tick.value}
                </text>
              </g>
            ))}

            {plotGeometry.areaPath && (
              <path d={plotGeometry.areaPath} fill="url(#mmTrendArea)" />
            )}

            {plotGeometry.points.length > 1 && (
              <path d={plotGeometry.linePath} className="mm-trend-line" />
            )}

            {plotGeometry.points.map((pt, idx) => {
              const isFocused = hoveredIndex === idx;
              return (
                <g
                  key={`${pt.shortLabel}-${idx}`}
                  className="mm-trend-point-group"
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isFocused ? 7 : 5}
                    className={`mm-trend-point ${isFocused ? 'is-focused' : ''}`}
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 12}
                    textAnchor="middle"
                    className="mm-trend-value-label"
                  >
                    {pt.value}
                  </text>
                  <text
                    x={pt.x}
                    y={plotGeometry.baselineY + 20}
                    textAnchor="middle"
                    className="mm-trend-axis-label"
                  >
                    {pt.shortLabel} ({pt.mode})
                  </text>
                </g>
              );
            })}
          </svg>

          {hoveredIndex !== null && plotGeometry.points[hoveredIndex] && (
            <div className="mm-trend-tooltip">
              <span>{plotGeometry.points[hoveredIndex].label}</span>
              <strong className="mono-value">
                {plotGeometry.points[hoveredIndex].value}
                {activeMetric.unit}
              </strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
