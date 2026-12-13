import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ScanLine,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import './HeroSection.css';

export function HeroSection() {
  return (
    <section className="mm-hero">
      <div className="mm-hero__content">
        <span className="mm-hero__pill">
          <Sparkles size={14} />
          <span>AI-Powered Movement Screening</span>
        </span>

        <h1 className="mm-hero__title">
          Detect Risky Movement Patterns{' '}
          <span className="mm-hero__highlight">Before Injury Happens.</span>
        </h1>

        <p className="mm-hero__subtitle">
          MoveMate turns a standard webcam into an intelligent movement screen.
          Track real-time joint kinematics, uncover biomechanical asymmetries,
          and receive personalised corrective exercise guidance in minutes.
        </p>

        <div className="mm-hero__cta">
          <Link to="/exercises" className="mm-btn mm-btn--primary mm-btn--lg">
            <span>Start Live Assessment</span>
            <ArrowRight size={18} />
          </Link>
          <Link to="/video-assessment" className="mm-btn mm-btn--secondary mm-btn--lg">
            <UploadCloud size={18} />
            <span>Upload Exercise Video</span>
          </Link>
        </div>

        <div className="mm-hero__pillars">
          <div className="mm-hero__pillar">
            <ScanLine size={16} />
            <span>Real-time pose landmark ready</span>
          </div>
          <div className="mm-hero__pillar">
            <ShieldCheck size={16} />
            <span>Corrective exercise guidance</span>
          </div>
        </div>
      </div>

      <div className="mm-hero__visual mm-card mm-card--elevated" aria-label="MoveMate screening pipeline overview">
        <div className="mm-pipeline-card__header">
          <span className="mm-pipeline-card__title">Screening Pipeline</span>
          <span className="mm-badge mm-badge--info">Squat Screen Ready</span>
        </div>

        <div className="mm-pipeline-stages">
          <div className="mm-pipeline-stage">
            <span className="mm-pipeline-stage__index">01</span>
            <div>
              <h3>MediaPipe Pose Capture</h3>
              <p>33-point full-body landmark tracking overlaid on live webcam video.</p>
            </div>
          </div>

          <div className="mm-pipeline-stage">
            <span className="mm-pipeline-stage__index">02</span>
            <div>
              <h3>Joint-Angle &amp; Form Analysis</h3>
              <p>Evaluates knee alignment, squat depth, trunk angle, and rep cadence.</p>
            </div>
          </div>

          <div className="mm-pipeline-stage">
            <span className="mm-pipeline-stage__index">03</span>
            <div>
              <h3>Corrective Recommendations</h3>
              <p>Translates detected risk patterns into targeted mobility and stability drills.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
