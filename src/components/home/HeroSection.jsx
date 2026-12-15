import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ScanLine,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Users,
} from 'lucide-react';
import './HeroSection.css';

export function HeroSection() {
  return (
    <section className="mm-hero">
      <div className="mm-hero__content">
        <span className="mm-hero__pill">
          <Sparkles size={14} />
          <span>AI-Powered Movement-Risk Screening</span>
        </span>

        <h1 className="mm-hero__title">
          Catch Risky Movement Patterns{' '}
          <span className="mm-hero__highlight">Before Injury Happens.</span>
        </h1>

        <p className="mm-hero__subtitle">
          Record your exercise with a phone camera or webcam for AI-powered pose
          and movement analysis. Spot potential movement risks early and get
          understandable feedback with practical corrective exercise guidance—built
          for students, athletes, gym-goers, and physiotherapists.
        </p>

        <div className="mm-hero__cta">
          <Link to="/exercises" className="mm-btn mm-btn--primary mm-btn--lg">
            <span>Start Live Assessment</span>
            <ArrowRight size={18} />
          </Link>
          <Link to="/video-assessment" className="mm-btn mm-btn--secondary mm-btn--lg">
            <UploadCloud size={18} />
            <span>Upload Phone or Webcam Video</span>
          </Link>
        </div>

        <div className="mm-hero__pillars">
          <div className="mm-hero__pillar">
            <ScanLine size={16} />
            <span>Phone camera &amp; webcam ready</span>
          </div>
          <div className="mm-hero__pillar">
            <ShieldCheck size={16} />
            <span>Actionable corrective guidance</span>
          </div>
          <div className="mm-hero__pillar">
            <Users size={16} />
            <span>For students, athletes, gym-goers &amp; physios</span>
          </div>
        </div>
      </div>

      <div className="mm-hero__visual mm-card mm-card--elevated" aria-label="MoveMate screening pipeline overview">
        <div className="mm-pipeline-card__header">
          <span className="mm-pipeline-card__title">Early Screening Pipeline</span>
          <span className="mm-badge mm-badge--info">4 Exercises Ready</span>
        </div>

        <div className="mm-pipeline-stages">
          <div className="mm-pipeline-stage">
            <span className="mm-pipeline-stage__index">01</span>
            <div>
              <h3>Phone Camera or Webcam Capture</h3>
              <p>Record live on a webcam or upload a clip filmed on your phone—no wearables needed.</p>
            </div>
          </div>

          <div className="mm-pipeline-stage">
            <span className="mm-pipeline-stage__index">02</span>
            <div>
              <h3>AI Pose &amp; Movement-Risk Analysis</h3>
              <p>Tracks Squat, Bicep Curl, Lunge, and Push-Up mechanics to spot alignment, depth, posture, and control risks.</p>
            </div>
          </div>

          <div className="mm-pipeline-stage">
            <span className="mm-pipeline-stage__index">03</span>
            <div>
              <h3>Clear Feedback &amp; Corrective Drills</h3>
              <p>Explains why flagged patterns matter and pairs them with easy-to-follow sets, reps, and form cues.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
