import { CheckCircle2, Clock, Camera, Repeat } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import './ExerciseCard.css';

export function ExerciseCard({ exercise, isSelected = false, onSelect }) {
  if (!exercise) return null;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(exercise.id)}
      aria-pressed={isSelected}
      className={`mm-card mm-card--interactive mm-exercise-card ${
        isSelected ? 'is-selected' : ''
      }`}
    >
      <div className="mm-exercise-card__top">
        <div className="mm-exercise-card__badges">
          <StatusBadge
            variant="info"
            label={exercise.available ? 'Available Now' : 'Coming Soon'}
          />
          <span className="mm-exercise-card__category">{exercise.category}</span>
        </div>
        {isSelected && (
          <span className="mm-exercise-card__selected-icon" aria-label="Selected">
            <CheckCircle2 size={20} />
          </span>
        )}
      </div>

      <div className="mm-exercise-card__body">
        <h2 className="mm-exercise-card__title">{exercise.name}</h2>
        <p className="mm-exercise-card__summary">{exercise.summary}</p>
      </div>

      <div className="mm-exercise-card__meta">
        <span>
          <Clock size={15} />
          {exercise.estimatedDuration}
        </span>
        <span>
          <Repeat size={15} />
          {exercise.recommendedReps}
        </span>
        <span>
          <Camera size={15} />
          {exercise.cameraView}
        </span>
      </div>

      {exercise.focusAreas?.length > 0 && (
        <div className="mm-exercise-card__focus">
          <span className="mm-exercise-card__focus-label">Screening Focus</span>
          <ul className="mm-exercise-card__focus-list">
            {exercise.focusAreas.map((area) => (
              <li key={area}>{area}</li>
            ))}
          </ul>
        </div>
      )}
    </button>
  );
}
