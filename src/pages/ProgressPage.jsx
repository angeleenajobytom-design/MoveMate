import { Link, useNavigate } from 'react-router-dom';
import { Play, Trash2 } from 'lucide-react';
import { SectionHeader } from '../components/common/SectionHeader';
import { ProgressChartPlaceholder } from '../components/progress/ProgressChartPlaceholder';
import { ProgressTrendChart } from '../components/progress/ProgressTrendChart';
import { AssessmentComparisonCard } from '../components/progress/AssessmentComparisonCard';
import { AssessmentHistoryList } from '../components/progress/AssessmentHistoryList';
import { useAssessment } from '../context/useAssessment';

/**
 * ProgressPage
 * ------------
 * Displays longitudinal trend charts, side-by-side session comparison,
 * and historical assessment records driven by `assessments` prop
 * (or `assessmentHistory` in context).
 */
export function ProgressPage({
  assessments: propAssessments,
  renderChart = null,
}) {
  const navigate = useNavigate();
  const { assessmentHistory, setLatestResult, clearAssessmentHistory } =
    useAssessment();
  const resolvedAssessments = propAssessments ?? assessmentHistory;

  const handleSelectAssessment = (assessment) => {
    setLatestResult(assessment);
    navigate('/results');
  };

  const defaultRenderChart = (items) => <ProgressTrendChart assessments={items} />;

  return (
    <div className="container page-stack">
      <SectionHeader
        eyebrow="Longitudinal Tracking"
        title="Movement Progress"
        subtitle="Track how your movement patterns, repetition counts, and screening scores evolve across repeated assessments."
        action={
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
            {!propAssessments && resolvedAssessments.length > 0 && (
              <button
                type="button"
                className="mm-btn mm-btn--secondary mm-btn--sm"
                onClick={clearAssessmentHistory}
              >
                <Trash2 size={15} />
                <span>Clear History</span>
              </button>
            )}
            <Link to="/exercises" className="mm-btn mm-btn--primary mm-btn--sm">
              <Play size={15} />
              <span>New Assessment</span>
            </Link>
          </div>
        }
      />

      <ProgressChartPlaceholder
        assessments={resolvedAssessments}
        renderChart={renderChart || defaultRenderChart}
      />

      <AssessmentComparisonCard assessments={resolvedAssessments} />

      <AssessmentHistoryList
        assessments={resolvedAssessments}
        onSelectAssessment={handleSelectAssessment}
      />
    </div>
  );
}
