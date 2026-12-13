import { useCallback, useMemo, useState } from 'react';
import { ASSESSMENT_STATUS } from '../contracts/integrationContracts';
import { EXERCISES, getExerciseById } from '../data/exercises';
import {
  clearStoredAssessments,
  loadStoredAssessments,
  saveStoredAssessments,
} from '../utils/assessmentStorage';
import { enrichAssessmentResult } from '../utils/recommendationEngine';
import { AssessmentContext } from './useAssessment';

/**
 * Shared state provider for MoveMate.
 * Exposes clean setters and callbacks so MediaPipe pose detection,
 * movement analysis, and recommendation modules can supply real data
 * without tight coupling to individual page components.
 */
export function AssessmentProvider({ children }) {
  const [selectedExerciseId, setSelectedExerciseId] = useState(EXERCISES[0].id);
  const [assessmentStatus, setAssessmentStatus] = useState(ASSESSMENT_STATUS.IDLE);
  const [statusMessage, setStatusMessage] = useState('');
  const [liveFeedback, setLiveFeedback] = useState([]);
  const [liveMetrics, setLiveMetrics] = useState({
    repCount: null,
    activePhase: null,
  });
  const [assessmentHistory, setAssessmentHistory] = useState(() =>
    loadStoredAssessments()
  );
  const [latestResult, setLatestResult] = useState(
    () => loadStoredAssessments()[0] ?? null
  );

  const selectedExercise = useMemo(
    () => getExerciseById(selectedExerciseId),
    [selectedExerciseId]
  );

  const startAssessment = useCallback(() => {
    setLiveFeedback([]);
    setLiveMetrics({ repCount: null, activePhase: null });
    setStatusMessage('');
    setAssessmentStatus(ASSESSMENT_STATUS.ACTIVE);
  }, []);

  const stopAssessment = useCallback(() => {
    setAssessmentStatus(ASSESSMENT_STATUS.COMPLETED);
  }, []);

  const resetAssessment = useCallback(() => {
    setLiveFeedback([]);
    setLiveMetrics({ repCount: null, activePhase: null });
    setStatusMessage('');
    setAssessmentStatus(ASSESSMENT_STATUS.IDLE);
  }, []);

  const pushLiveFeedback = useCallback((item) => {
    if (!item) return;
    setLiveFeedback((prev) => [item, ...prev].slice(0, 25));
  }, []);

  const submitAssessmentResult = useCallback(
    (result) => {
      if (!result) return;
      const enriched = enrichAssessmentResult(result, {
        exerciseId: selectedExerciseId,
      });
      if (!enriched) return;

      setLatestResult(enriched);
      setAssessmentHistory((prev) => {
        const next = [enriched, ...prev.filter((item) => item.id !== enriched.id)];
        saveStoredAssessments(next);
        return next;
      });
      setAssessmentStatus(ASSESSMENT_STATUS.COMPLETED);
    },
    [selectedExerciseId]
  );

  const clearAssessmentHistory = useCallback(() => {
    clearStoredAssessments();
    setAssessmentHistory([]);
    setLatestResult(null);
  }, []);

  const value = useMemo(
    () => ({
      exercises: EXERCISES,
      selectedExerciseId,
      selectedExercise,
      setSelectedExerciseId,
      assessmentStatus,
      setAssessmentStatus,
      statusMessage,
      setStatusMessage,
      liveFeedback,
      setLiveFeedback,
      pushLiveFeedback,
      liveMetrics,
      setLiveMetrics,
      latestResult,
      setLatestResult,
      assessmentHistory,
      setAssessmentHistory,
      submitAssessmentResult,
      clearAssessmentHistory,
      startAssessment,
      stopAssessment,
      resetAssessment,
    }),
    [
      selectedExerciseId,
      selectedExercise,
      assessmentStatus,
      statusMessage,
      liveFeedback,
      pushLiveFeedback,
      liveMetrics,
      latestResult,
      assessmentHistory,
      submitAssessmentResult,
      clearAssessmentHistory,
      startAssessment,
      stopAssessment,
      resetAssessment,
    ]
  );

  return (
    <AssessmentContext.Provider value={value}>
      {children}
    </AssessmentContext.Provider>
  );
}
