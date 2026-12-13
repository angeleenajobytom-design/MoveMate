import { Link } from 'react-router-dom';
import { AlertCircle, RotateCcw, TrendingUp, UploadCloud } from 'lucide-react';
import { SectionHeader } from '../components/common/SectionHeader';
import { RepCountCard } from '../components/results/RepCountCard';
import { JointAngleGrid } from '../components/results/JointAngleGrid';
import { ObservationList } from '../components/results/ObservationList';
import { IdentifiedIssuesList } from '../components/results/IdentifiedIssuesList';
import { RecommendationList } from '../components/results/RecommendationList';
import { useAssessment } from '../context/useAssessment';

/**
 * ResultsPage
 * -----------
 * Renders biomechanical screening outcomes and corrective recommendations
 * from props (or `latestResult` in AssessmentContext).
 */
export function ResultsPage({
  result: propResult = null,
  observations: propObservations,
  jointAngles: propJointAngles,
  identifiedIssues: propIdentifiedIssues,
  repCount: propRepCount,
  recommendations: propRecommendations,
}) {
  const { latestResult, selectedExercise } = useAssessment();
  const activeResult = propResult || latestResult;

  const exerciseName =
    activeResult?.exerciseName || selectedExercise.name || 'Squat Assessment';
  const repCount = propRepCount ?? activeResult?.repCount ?? null;
  const overallScore = activeResult?.overallScore ?? null;
  const completedAt = activeResult?.completedAt ?? null;
  const summary = activeResult?.summary ?? '';
  const jointAngles = propJointAngles ?? activeResult?.jointAngles ?? [];
  const observations = propObservations ?? activeResult?.observations ?? [];
  const identifiedIssues =
    propIdentifiedIssues ?? activeResult?.identifiedIssues ?? [];
  const recommendations =
    propRecommendations ?? activeResult?.recommendations ?? [];

  return (
    <div className="container page-stack">
      <SectionHeader
        eyebrow="Step 3 · Screening Report"
        title="Assessment Results & Guidance"
        subtitle="Review repetition metrics, joint-angle measurements, movement observations, identified issues, and targeted corrective exercises."
        action={
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
            <Link to="/assessment" className="mm-btn mm-btn--secondary mm-btn--sm">
              <RotateCcw size={15} />
              <span>Live Webcam</span>
            </Link>
            <Link to="/video-assessment" className="mm-btn mm-btn--secondary mm-btn--sm">
              <UploadCloud size={15} />
              <span>Upload Video</span>
            </Link>
            <Link to="/progress" className="mm-btn mm-btn--primary mm-btn--sm">
              <TrendingUp size={15} />
              <span>View Progress</span>
            </Link>
          </div>
        }
      />

      {activeResult?.isIncomplete && (
        <div className="mm-api-alert mm-api-alert--warning" role="status">
          <AlertCircle size={18} aria-hidden="true" />
          <div>
            <strong>Partial or Incomplete Analysis</strong>
            <p>
              {activeResult.incompleteReason ||
                'Some analysis fields were not returned by the backend. Try uploading a clearer full-body video or running another live assessment.'}
            </p>
          </div>
        </div>
      )}

      <RepCountCard
        repCount={repCount}
        exerciseName={exerciseName}
        completedAt={completedAt}
        overallScore={overallScore}
        summary={summary}
      />

      <JointAngleGrid jointAngles={jointAngles} />

      <ObservationList observations={observations} />

      <IdentifiedIssuesList issues={identifiedIssues} />

      <RecommendationList recommendations={recommendations} />
    </div>
  );
}
