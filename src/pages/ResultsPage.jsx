import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, RotateCcw, TrendingUp, UploadCloud } from 'lucide-react';
import { SectionHeader } from '../components/common/SectionHeader';
import { AssessmentSummaryBanner } from '../components/results/AssessmentSummaryBanner';
import { RepCountCard } from '../components/results/RepCountCard';
import { JointAngleGrid } from '../components/results/JointAngleGrid';
import { ObservationList } from '../components/results/ObservationList';
import { IdentifiedIssuesList } from '../components/results/IdentifiedIssuesList';
import { RecommendationList } from '../components/results/RecommendationList';
import { useAssessment } from '../context/useAssessment';
import { enrichAssessmentResult } from '../utils/recommendationEngine';

/**
 * ResultsPage
 * -----------
 * Renders biomechanical screening outcomes and personalised corrective
 * recommendations from props (or `latestResult` in AssessmentContext).
 * Automatically runs Member 4's recommendation engine when Member 3's raw
 * movement-analysis output is supplied without pre-selected recommendations.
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

  const activeResult = useMemo(() => {
    const base = propResult || latestResult;
    if (
      !base &&
      propObservations === undefined &&
      propJointAngles === undefined &&
      propIdentifiedIssues === undefined &&
      propRepCount === undefined &&
      propRecommendations === undefined
    ) {
      return null;
    }

    return enrichAssessmentResult(
      {
        ...(base || {}),
        ...(propObservations !== undefined ? { observations: propObservations } : {}),
        ...(propJointAngles !== undefined ? { jointAngles: propJointAngles } : {}),
        ...(propIdentifiedIssues !== undefined
          ? { identifiedIssues: propIdentifiedIssues }
          : {}),
        ...(propRepCount !== undefined ? { repCount: propRepCount } : {}),
        ...(propRecommendations !== undefined
          ? { recommendations: propRecommendations }
          : {}),
      },
      { exerciseId: selectedExercise.id }
    );
  }, [
    propResult,
    latestResult,
    propObservations,
    propJointAngles,
    propIdentifiedIssues,
    propRepCount,
    propRecommendations,
    selectedExercise.id,
  ]);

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
        subtitle="Review repetition metrics, joint-angle measurements, movement observations, identified issues, and personalised corrective exercises."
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

      <AssessmentSummaryBanner
        exerciseName={exerciseName}
        mode={activeResult?.mode ?? null}
        repCount={repCount}
        overallScore={overallScore}
        identifiedIssues={identifiedIssues}
        recommendations={recommendations}
        summary={summary}
      />

      <RepCountCard
        repCount={repCount}
        exerciseName={exerciseName}
        completedAt={completedAt}
        overallScore={overallScore}
        summary={summary}
      />

      <JointAngleGrid jointAngles={jointAngles} />

      <ObservationList observations={observations} />

      <IdentifiedIssuesList
        issues={identifiedIssues}
        recommendations={recommendations}
      />

      <RecommendationList recommendations={recommendations} />
    </div>
  );
}
