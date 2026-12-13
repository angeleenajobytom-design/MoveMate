import { Link } from 'react-router-dom';
import { UploadCloud, Video } from 'lucide-react';
import { ASSESSMENT_MODE } from '../../contracts/integrationContracts';
import './AssessmentModeSwitch.css';

export function AssessmentModeSwitch({ activeMode = ASSESSMENT_MODE.LIVE_WEBCAM }) {
  return (
    <div className="mm-mode-switch" role="navigation" aria-label="Assessment mode switcher">
      <Link
        to="/assessment"
        className={`mm-mode-switch__tab ${
          activeMode === ASSESSMENT_MODE.LIVE_WEBCAM ? 'is-active' : ''
        }`}
      >
        <Video size={16} />
        <span>Live Webcam Assessment</span>
      </Link>
      <Link
        to="/video-assessment"
        className={`mm-mode-switch__tab ${
          activeMode === ASSESSMENT_MODE.VIDEO_UPLOAD ? 'is-active' : ''
        }`}
      >
        <UploadCloud size={16} />
        <span>Upload Video Assessment</span>
      </Link>
    </div>
  );
}
