import { Link, useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import { SectionHeader } from '../components/common/SectionHeader';
import { ProgressChartPlaceholder } from '../components/progress/ProgressChartPlaceholder';
import { AssessmentHistoryList } from '../components/progress/AssessmentHistoryList';
import { useAssessment } from '../context/useAssessment';

/**
 * ProgressPage
 * ------------
 * Displays historical assessment records and a chart integration slot
 * driven by `assessments` prop (or `assessmentHistory` in context).
 */
export function ProgressPage({
  assessments: propAssessments,
  renderChart = null,
}) {
  const navigate = useNavigate();
  const { assessmentHistory, setLatestResult } = useAssessment();
  const resolvedAssessments = propAssessments ?? assessmentHistory;

  const handleSelectAssessment = (assessment) => {
    setLatestResult(assessment);
    navigate('/results');
  };

  return (
    <div className="container page-stack">
      <SectionHeader
        eyebrow="Longitudinal Tracking"
        title="Movement Progress"
        subtitle="Track how your movement patterns, joint angles, and screening results evolve across assessments."
        action={
          <Link to="/exercises" className="mm-btn mm-btn--primary mm-btn--sm">
            <Play size={15} />
            <span>New Assessment</span>
          </Link>
        }
      />

      <ProgressChartPlaceholder
        assessments={resolvedAssessments}
        renderChart={renderChart}
      />

      <AssessmentHistoryList
        assessments={resolvedAssessments}
        onSelectAssessment={handleSelectAssessment}
      />
    </div>
  );
}
