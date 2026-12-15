import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { SAFETY_DISCLAIMER } from '../data/correctiveExercises';
import { ASSESSMENT_MODE } from '../contracts/integrationContracts';
import { AssessmentModeSwitch } from '../components/common/AssessmentModeSwitch';
import { SectionHeader } from '../components/common/SectionHeader';
import { AssessmentControls } from '../components/assessment/AssessmentControls';
import { AssessmentStatusBar } from '../components/assessment/AssessmentStatusBar';
import { CameraFeedPlaceholder } from '../components/assessment/CameraFeedPlaceholder';
import { LiveFeedbackPanel } from '../components/assessment/LiveFeedbackPanel';
import { SquatAnalysisPanel } from '../components/analysis/SquatAnalysisPanel';
import { BicepCurlAnalysisPanel } from '../components/analysis/BicepCurlAnalysisPanel';
import { LungeAnalysisPanel } from '../components/analysis/LungeAnalysisPanel';
import { PushUpAnalysisPanel } from '../components/analysis/PushUpAnalysisPanel';
import PoseCamera from '../components/PoseCamera';
import { useAssessment } from '../context/useAssessment';
import { useSquatAnalysis } from '../hooks/useSquatAnalysis';
import { useBicepCurlAnalysis } from '../hooks/useBicepCurlAnalysis';
import { useLungeAnalysis } from '../hooks/useLungeAnalysis';
import { usePushUpAnalysis } from '../hooks/usePushUpAnalysis';
import './LiveAssessmentPage.css';

/**
 * LiveAssessmentPage
 * ------------------
 * Accepts optional integration props (`CameraComponent`, `videoRef`,
 * `canvasRef`, `overlaySlot`, `onStreamReady`, `onStartAssessment`,
 * `onStopAssessment`, `feedbackItems`, `repCount`, `activePhase`, `status`)
 * and defaults to `AssessmentContext` when rendered via the router.
 */
export function LiveAssessmentPage({ CameraComponent = PoseCamera, videoRef = null, canvasRef = null, overlaySlot = null, onStreamReady, onStartAssessment, onStopAssessment, feedbackItems: propFeedbackItems, repCount: propRepCount, activePhase: propActivePhase, status: propStatus }) {
  const navigate = useNavigate();
 const {
  selectedExercise,
  assessmentStatus,
  statusMessage,
  setStatusMessage,
  liveMetrics,
  startAssessment,
  stopAssessment,
  resetAssessment,
  setLiveMetrics,
  submitAssessmentResult,
} = useAssessment();

const isBicepCurl = selectedExercise.id === 'bicep_curl';
const isLunge = selectedExercise.id === 'lunge';
const isPushUp = selectedExercise.id === 'push_up';

const {
  analysis,
  liveFeedback: squatFeedback,
  onLandmarks,
  resetAnalysis,
  getIntegrationResult,
} = useSquatAnalysis();

const {
  analysis: bicepCurlAnalysis,
  liveFeedback: bicepCurlFeedback,
  onLandmarks: onBicepCurlLandmarks,
  resetAnalysis: resetBicepCurlAnalysis,
  getIntegrationResult: getBicepCurlIntegrationResult,
} = useBicepCurlAnalysis();

const {
  analysis: lungeAnalysis,
  liveFeedback: lungeFeedback,
  onLandmarks: onLungeLandmarks,
  resetAnalysis: resetLungeAnalysis,
  getIntegrationResult: getLungeIntegrationResult,
} = useLungeAnalysis();

const {
  analysis: pushUpAnalysis,
  liveFeedback: pushUpFeedback,
  onLandmarks: onPushUpLandmarks,
  resetAnalysis: resetPushUpAnalysis,
  getIntegrationResult: getPushUpIntegrationResult,
} = usePushUpAnalysis();

const activeAnalysis = isBicepCurl
  ? bicepCurlAnalysis
  : isLunge
  ? lungeAnalysis
  : isPushUp
  ? pushUpAnalysis
  : analysis;
const activeFeedback = isBicepCurl
  ? bicepCurlFeedback
  : isLunge
  ? lungeFeedback
  : isPushUp
  ? pushUpFeedback
  : squatFeedback;

const handleLandmarks = (payload) => {
  const nextAnalysis = isBicepCurl
    ? onBicepCurlLandmarks(payload)
    : isLunge
    ? onLungeLandmarks(payload)
    : isPushUp
    ? onPushUpLandmarks(payload)
    : onLandmarks(payload);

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
  const resolvedFeedback = propFeedbackItems ?? activeFeedback;
  const resolvedRepCount = propRepCount ?? liveMetrics.repCount;
  const resolvedPhase = propActivePhase ?? liveMetrics.activePhase;

  const handleStart = () => {
  resetAnalysis();
  resetBicepCurlAnalysis();
  resetLungeAnalysis();
  resetPushUpAnalysis();
  startAssessment();
  onStartAssessment?.(selectedExercise);
};

const handleStop = () => {
  stopAssessment();

  const result = isBicepCurl
    ? getBicepCurlIntegrationResult({ mode: ASSESSMENT_MODE.LIVE_WEBCAM })
    : isLunge
    ? getLungeIntegrationResult({ mode: ASSESSMENT_MODE.LIVE_WEBCAM })
    : isPushUp
    ? getPushUpIntegrationResult({ mode: ASSESSMENT_MODE.LIVE_WEBCAM })
    : getIntegrationResult({
        mode: ASSESSMENT_MODE.LIVE_WEBCAM,
      });

  console.log('FINAL WEBCAM RESULT:', result);

  submitAssessmentResult(result);
  onStopAssessment?.(selectedExercise);
};

const handleReset = () => {
  resetAnalysis();
  resetBicepCurlAnalysis();
  resetLungeAnalysis();
  resetPushUpAnalysis();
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

      {isBicepCurl
        ? activeAnalysis && <BicepCurlAnalysisPanel analysis={activeAnalysis} />
        : isLunge
        ? activeAnalysis && <LungeAnalysisPanel analysis={activeAnalysis} />
        : isPushUp
        ? activeAnalysis && <PushUpAnalysisPanel analysis={activeAnalysis} />
        : activeAnalysis && <SquatAnalysisPanel analysis={activeAnalysis} />}

      <p className="mm-live-disclaimer" role="note">
        <Info size={14} aria-hidden="true" />
        <span>{SAFETY_DISCLAIMER}</span>
      </p>
    </div>
  );
}
