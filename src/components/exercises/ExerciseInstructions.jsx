import { AlertTriangle, Play, Shield, UploadCloud } from 'lucide-react';
import './ExerciseInstructions.css';

export function ExerciseInstructions({
  exercise,
  onStartAssessment,
  onStartVideoAssessment,
}) {
  if (!exercise) return null;

  return (
    <aside className="mm-card mm-card--elevated mm-instructions">
      <div className="mm-instructions__header">
        <div>
          <span className="mm-section-header__eyebrow">Exercise Instructions</span>
          <h2 className="mm-instructions__title">How to Perform {exercise.name}</h2>
        </div>
        <span className="mm-badge mm-badge--neutral">{exercise.difficulty}</span>
      </div>

      <ol className="mm-instructions__steps">
        {exercise.instructions.map((item) => (
          <li key={item.step} className="mm-instructions__step">
            <span className="mm-instructions__step-num mono-value">
              0{item.step}
            </span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      {exercise.safetyNotes && (
        <div className="mm-instructions__safety" role="note">
          <AlertTriangle size={18} aria-hidden="true" />
          <p>{exercise.safetyNotes}</p>
        </div>
      )}

      <div className="mm-instructions__footer">
        <div className="mm-instructions__privacy">
          <Shield size={15} aria-hidden="true" />
          <span>Choose live webcam screening or pre-recorded video upload.</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          {onStartVideoAssessment && (
            <button
              type="button"
              className="mm-btn mm-btn--secondary"
              onClick={() => onStartVideoAssessment(exercise)}
            >
              <UploadCloud size={16} />
              <span>Upload Video</span>
            </button>
          )}
          <button
            type="button"
            className="mm-btn mm-btn--primary"
            onClick={() => onStartAssessment?.(exercise)}
          >
            <Play size={16} />
            <span>Start Live Assessment</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
