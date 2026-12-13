/**
 * Assessment History Persistence
 * ------------------------------
 * Stores completed MoveMate assessment results in browser localStorage so
 * users can track and compare repeated sessions across Live Webcam and
 * Upload Video modes. Fails gracefully in restricted/SSR environments.
 */

const STORAGE_KEY = 'movemate.assessmentHistory.v1';
const MAX_STORED_SESSIONS = 30;

export function loadStoredAssessments() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredAssessments(assessments) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const trimmed = Array.isArray(assessments)
      ? assessments.slice(0, MAX_STORED_SESSIONS)
      : [];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota/storage errors
  }
}

export function clearStoredAssessments() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
