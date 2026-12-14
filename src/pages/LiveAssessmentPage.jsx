import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ASSESSMENT_MODE } from '../contracts/integrationContracts';
import { AssessmentModeSwitch } from '../components/common/AssessmentModeSwitch';
import { SectionHeader } from '../components/common/SectionHeader';
import { AssessmentControls } from '../components/assessment/AssessmentControls';
import { AssessmentStatusBar } from '../components/assessment/AssessmentStatusBar';
import { CameraFeedPlaceholder } from '../components/assessment/CameraFeedPlaceholder';
import { LiveFeedbackPanel } from '../components/assessment/LiveFeedbackPanel';
import { SquatAnalysisPanel } from '../components/analysis/SquatAnalysisPanel';
import { useAssessment } from '../context/useAssessment';
import { useSquatAnalysis } from '../hooks/useSquatAnalysis';
import './LiveAssessmentPage.css';

/**
 * LiveAssessmentPage
 * ------------------
 * Accepts optional integration props (`CameraComponent`, `videoRef`,
 * `canvasRef`, `overlaySlot`, `onStreamReady`, `onStartAssessment`,
 * `onStopAssessment`, `feedbackItems`, `repCount`, `activePhase`, `status`)
 * and defaults to `AssessmentContext` when rendered via the router.
 */
export function LiveAssessmentPage({ CameraComponent = null, videoRef = null, canvasRef = null, overlaySlot = null, onStreamReady, onStartAssessment, onStopAssessment, feedbackItems: propFeedbackItems, repCount: propRepCount, activePhase: propActivePhase, status: propStatus }) {
  const navigate = useNavigate();
 const {
  selectedExercise,
  assessmentStatus,
  statusMessage,
  setStatusMessage,
  liveFeedback,
  liveMetrics,
  startAssessment,
  stopAssessment,
  resetAssessment,
  setLiveMetrics,
  pushLiveFeedback,
  submitAssessmentResult,
} = useAssessment();

const {
  analysis,
  liveFeedback: squatFeedback,
  onLandmarks,
  resetAnalysis,
  getIntegrationResult,
} = useSquatAnalysis();
const handleLandmarks = (payload) => {
  const nextAnalysis = onLandmarks(payload);

  setLiveMetrics({
    repCount: nextAnalysis.repCount,
    activePhase: nextAnalysis.phaseLabel,
  });
};

const handleCameraStatus = (cameraInfo) => {
  if (cameraInfo.cameraError) {
    setStatusMessage(cameraInfo.cameraError);
  }
};

  const resolvedStatus = propStatus ?? assessmentStatus;
  const resolvedFeedback = propFeedbackItems ?? squatFeedback;
  const resolvedRepCount = propRepCount ?? liveMetrics.repCount;
  const resolvedPhase = propActivePhase ?? liveMetrics.activePhase;

  const handleStart = () => {
  resetAnalysis();
  startAssessment();
  onStartAssessment?.(selectedExercise);
};

const handleStop = () => {
  stopAssessment();

  const result = getIntegrationResult({
    mode: ASSESSMENT_MODE.LIVE_WEBCAM,
  });

  console.log('FINAL WEBCAM RESULT:', result);

  submitAssessmentResult(result);
  onStopAssessment?.(selectedExercise);
};

const handleReset = () => {
  resetAnalysis();
  resetAssessment();
};

  return (
    <div className="container page-stack">
      <AssessmentModeSwitch activeMode={ASSESSMENT_MODE.LIVE_WEBCAM} />
      <SectionHeader
        eyebrow="Step 2 · Live Screening"
        title={`Live ${selectedExercise.name}`}
        subtitle="Position your full body in the camera frame. Start the session to capture video and stream pose landmarks."
        action={
          <Link to="/exercises" className="mm-btn mm-btn--secondary mm-btn--sm">
            <ArrowLeft size={15} />
            <span>Change Exercise</span>
          </Link>
        }
      />

      <AssessmentStatusBar
        status={resolvedStatus}
        exerciseName={selectedExercise.name}
        repCount={resolvedRepCount}
        activePhase={resolvedPhase}
        statusMessage={statusMessage}
      />

      <div className="mm-live-grid">
        <div className="mm-live-grid__primary">
          <CameraFeedPlaceholder
  status={resolvedStatus}
  CameraComponent={CameraComponent}
  onLandmarks={handleLandmarks}
  onStatusChange={handleCameraStatus}
  videoRef={videoRef}
  canvasRef={canvasRef}
  overlaySlot={overlaySlot}
  onStreamReady={onStreamReady}
  onCameraError={setStatusMessage}
/>

          <AssessmentControls
            status={resolvedStatus}
            onStart={handleStart}
            onStop={handleStop}
            onReset={handleReset}
            onViewResults={() => navigate('/results')}
          />
        </div>

        <LiveFeedbackPanel
          feedbackItems={resolvedFeedback}
          status={resolvedStatus}
        />
      </div>

      {analysis && <SquatAnalysisPanel analysis={analysis} />}
    </div>
  );
}
