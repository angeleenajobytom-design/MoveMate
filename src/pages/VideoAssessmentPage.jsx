import PoseVideo from '../components/PoseVideo';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck } from 'lucide-react';
import {
  ASSESSMENT_MODE,
  VIDEO_ANALYSIS_STATUS,
} from '../contracts/integrationContracts';
import { useAssessment } from '../context/useAssessment';
import {
  DEFAULT_VIDEO_ANALYSIS_ENDPOINT,
  normalizeVideoAnalysisResponse,
  uploadAndAnalyzeVideo,
} from '../services/videoAssessmentApi';
import { AssessmentModeSwitch } from '../components/common/AssessmentModeSwitch';
import { SectionHeader } from '../components/common/SectionHeader';
import { VideoUploadPanel } from '../components/video/VideoUploadPanel';
import { VideoAnalysisStatusCard } from '../components/video/VideoAnalysisStatusCard';
import { AssessmentSummaryBanner } from '../components/results/AssessmentSummaryBanner';
import { RepCountCard } from '../components/results/RepCountCard';
import { JointAngleGrid } from '../components/results/JointAngleGrid';
import { ObservationList } from '../components/results/ObservationList';
import { IdentifiedIssuesList } from '../components/results/IdentifiedIssuesList';
import { RecommendationList } from '../components/results/RecommendationList';
import './VideoAssessmentPage.css';

/**
 * VideoAssessmentPage
 * -------------------
 * Dedicated pre-recorded exercise video assessment workflow:
 * 1. Video file selection (MP4/MOV/WebM), drag-and-drop, validation & preview
 * 2. Exercise selection (Squat Assessment) & instructions before submission
 * 3. Upload progress, analysis status & API error handling
 * 4. Results presentation from backend MediaPipe / Analysis / Recommendation modules
 */
export function VideoAssessmentPage({
  endpoint = DEFAULT_VIDEO_ANALYSIS_ENDPOINT,
  onAnalyzeVideo = null,
}) {
  const {
    exercises,
    selectedExerciseId,
    selectedExercise,
    setSelectedExerciseId,
    submitAssessmentResult,
  } = useAssessment();

  const [selectedFile, setSelectedFile] = useState(null);
  const [analysisStatus, setAnalysisStatus] = useState(VIDEO_ANALYSIS_STATUS.IDLE);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [analysisResult, setAnalysisResult] = useState(null);

  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const isBusy =
    analysisStatus === VIDEO_ANALYSIS_STATUS.UPLOADING ||
    analysisStatus === VIDEO_ANALYSIS_STATUS.ANALYZING;

  const handleFileSelect = (file) => {
    setSelectedFile(file);
    setAnalysisStatus(VIDEO_ANALYSIS_STATUS.IDLE);
    setUploadProgress(0);
    setErrorMessage('');
    setAnalysisResult(null);
  };

  const handleRemoveFile = () => {
    abortControllerRef.current?.abort();
    setSelectedFile(null);
    setAnalysisStatus(VIDEO_ANALYSIS_STATUS.IDLE);
    setUploadProgress(0);
    setErrorMessage('');
    setAnalysisResult(null);
  };

  const handleCancelAnalysis = () => {
    abortControllerRef.current?.abort();
    setAnalysisStatus(VIDEO_ANALYSIS_STATUS.IDLE);
    setUploadProgress(0);
  };

  const handleStartAnalysis = async () => {
    if (!selectedFile || isBusy) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMessage('');
    setAnalysisResult(null);
    setUploadProgress(0);
    setAnalysisStatus(VIDEO_ANALYSIS_STATUS.UPLOADING);

    try {
      const rawOrNormalized = onAnalyzeVideo
        ? await onAnalyzeVideo({
            file: selectedFile,
            exerciseId: selectedExerciseId,
            onUploadProgress: setUploadProgress,
            onStageChange: setAnalysisStatus,
            signal: controller.signal,
          })
        : await uploadAndAnalyzeVideo({
            file: selectedFile,
            exerciseId: selectedExerciseId,
            endpoint,
            onUploadProgress: setUploadProgress,
            onStageChange: setAnalysisStatus,
            signal: controller.signal,
          });

      const normalized = rawOrNormalized?.exerciseId
        ? rawOrNormalized
        : normalizeVideoAnalysisResponse(rawOrNormalized, selectedExerciseId);

      setUploadProgress(100);
      setAnalysisResult(normalized);
      submitAssessmentResult(normalized);
      setAnalysisStatus(
        normalized.isIncomplete
          ? VIDEO_ANALYSIS_STATUS.INCOMPLETE
          : VIDEO_ANALYSIS_STATUS.COMPLETED
      );
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      setAnalysisStatus(VIDEO_ANALYSIS_STATUS.ERROR);
      setErrorMessage(
        err?.message || 'An unexpected error occurred during video analysis.'
      );
    }
  };

  return (
    <div className="container page-stack">
      <div className="mm-video-page__top">
        <AssessmentModeSwitch activeMode={ASSESSMENT_MODE.VIDEO_UPLOAD} />
        <SectionHeader
          eyebrow="Video Upload Mode"
          title="Upload Video Movement Assessment"
          subtitle="Upload a recorded exercise clip, select the movement screen, and submit it to the backend AI pipeline for biomechanical analysis."
        />
      </div>

      <div className="mm-video-workspace">
        <div className="mm-video-workspace__main">
          <VideoUploadPanel
            selectedFile={selectedFile}
            onFileSelect={handleFileSelect}
            onRemoveFile={handleRemoveFile}
            disabled={isBusy}
          />
          {selectedFile && (
            <PoseVideo file={selectedFile} />
          )}

          <VideoAnalysisStatusCard
            hasFile={Boolean(selectedFile)}
            selectedExerciseName={selectedExercise.name}
            status={analysisStatus}
            uploadProgress={uploadProgress}
            errorMessage={errorMessage}
            incompleteReason={analysisResult?.incompleteReason}
            endpoint={endpoint}
            onStartAnalysis={handleStartAnalysis}
            onCancelAnalysis={handleCancelAnalysis}
          />
        </div>

        <aside className="mm-card mm-card--elevated mm-video-sidebar">
          <div className="mm-video-sidebar__section">
            <span className="mm-section-header__eyebrow">Exercise Selection</span>
            <h2 className="mm-video-sidebar__title">Select Exercise Performed</h2>

            <div className="mm-exercise-options" role="radiogroup" aria-label="Exercise performed in video">
              {exercises.map((exercise) => {
                const isSelected = exercise.id === selectedExerciseId;
                return (
                  <button
                    key={exercise.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isBusy}
                    onClick={() => setSelectedExerciseId(exercise.id)}
                    className={`mm-exercise-option ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div>
                      <strong>{exercise.name}</strong>
                      <span>{exercise.category}</span>
                    </div>
                    {isSelected && <CheckCircle2 size={18} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mm-video-sidebar__section">
            <h3 className="mm-video-sidebar__subhead">
              Recording &amp; Execution Instructions
            </h3>
            <ol className="mm-video-cue-list">
              {selectedExercise.instructions.map((step) => (
                <li key={step.step}>
                  <span className="mono-value">0{step.step}</span>
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {selectedExercise.safetyNotes && (
            <div className="mm-instructions__safety" role="note">
              <AlertTriangle size={17} aria-hidden="true" />
              <p>{selectedExercise.safetyNotes}</p>
            </div>
          )}
        </aside>
      </div>

      {analysisResult && (
        <section className="mm-video-results" aria-label="Video analysis results">
          <div className="mm-video-results__header">
            <div className="mm-video-results__title-wrap">
              <ClipboardCheck size={20} />
              <div>
                <h2>Returned Movement Analysis Results</h2>
                <p>
                  Results below are rendered directly from the backend analysis
                  response for <strong>{analysisResult.exerciseName}</strong>.
                </p>
              </div>
            </div>

            <Link to="/results" className="mm-btn mm-btn--secondary mm-btn--sm">
              <span>Open Full Results Page</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          <AssessmentSummaryBanner
            exerciseName={analysisResult.exerciseName}
            mode={analysisResult.mode}
            repCount={analysisResult.repCount}
            overallScore={analysisResult.overallScore}
            identifiedIssues={analysisResult.identifiedIssues}
            recommendations={analysisResult.recommendations}
            summary={analysisResult.summary}
          />

          <RepCountCard
            repCount={analysisResult.repCount}
            exerciseName={analysisResult.exerciseName}
            completedAt={analysisResult.completedAt}
            overallScore={analysisResult.overallScore}
            summary={analysisResult.summary}
          />

          <JointAngleGrid jointAngles={analysisResult.jointAngles} />

          <ObservationList observations={analysisResult.observations} />

          <IdentifiedIssuesList
            issues={analysisResult.identifiedIssues}
            recommendations={analysisResult.recommendations}
          />

          <RecommendationList recommendations={analysisResult.recommendations} />
        </section>
      )}
    </div>
  );
}
