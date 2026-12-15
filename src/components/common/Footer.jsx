import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SAFETY_DISCLAIMER } from '../../data/correctiveExercises';
import './Footer.css';

export function Footer() {
  return (
    <footer className="mm-footer">
      <div className="container mm-footer__inner">
        <div className="mm-footer__brand">
          <span className="mm-footer__logo">
            <Activity size={16} />
            <span>MoveMate</span>
          </span>
          <p className="mm-footer__copy">
            AI-powered movement-risk screening &amp; corrective exercise guidance.
          </p>
        </div>

        <div className="mm-footer__links">
          <Link to="/">Home</Link>
          <Link to="/exercises">Exercises</Link>
          <Link to="/assessment">Live Webcam</Link>
          <Link to="/video-assessment">Video Upload</Link>
          <Link to="/results">Results</Link>
          <Link to="/progress">Progress</Link>
        </div>

        <p className="mm-footer__disclaimer">
          {SAFETY_DISCLAIMER}
        </p>
      </div>
    </footer>
  );
}
