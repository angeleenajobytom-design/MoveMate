
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Footer } from './components/common/Footer';
import { Navbar } from './components/common/Navbar';
import { AssessmentProvider } from './context/AssessmentContext';
import { ExerciseSelectionPage } from './pages/ExerciseSelectionPage';
import { HomePage } from './pages/HomePage';
import { LiveAssessmentPage } from './pages/LiveAssessmentPage';
import { ProgressPage } from './pages/ProgressPage';
import { ResultsPage } from './pages/ResultsPage';
import { VideoAssessmentPage } from './pages/VideoAssessmentPage';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname]);

  return null;
}

export function App() {
  return (
    <AssessmentProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Navbar />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/exercises" element={<ExerciseSelectionPage />} />
            <Route path="/assessment" element={<LiveAssessmentPage />} />
            <Route path="/video-assessment" element={<VideoAssessmentPage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Footer />
      </BrowserRouter>
    </AssessmentProvider>
  );
}

export default App;
