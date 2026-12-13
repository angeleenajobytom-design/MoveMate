import { useNavigate } from 'react-router-dom';
import { SectionHeader } from '../components/common/SectionHeader';
import { ExerciseCard } from '../components/exercises/ExerciseCard';
import { ExerciseInstructions } from '../components/exercises/ExerciseInstructions';
import { useAssessment } from '../context/useAssessment';
import './ExerciseSelectionPage.css';

export function ExerciseSelectionPage() {
  const navigate = useNavigate();
  const {
    exercises,
    selectedExerciseId,
    selectedExercise,
    setSelectedExerciseId,
    resetAssessment,
  } = useAssessment();

  const handleStartAssessment = (exercise) => {
    setSelectedExerciseId(exercise.id);
    resetAssessment();
    navigate('/assessment');
  };

  const handleStartVideoAssessment = (exercise) => {
    setSelectedExerciseId(exercise.id);
    resetAssessment();
    navigate('/video-assessment');
  };

  return (
    <div className="container page-stack">
      <SectionHeader
        eyebrow="Step 1 · Movement Screen Selection"
        title="Select Your Assessment Exercise"
        subtitle="Choose a movement screen and review the camera framing and execution instructions before starting."
      />

      <div className="mm-exercises-layout">
        <div className="mm-exercises-list">
          {exercises.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              isSelected={exercise.id === selectedExerciseId}
              onSelect={setSelectedExerciseId}
            />
          ))}
        </div>

        <ExerciseInstructions
          exercise={selectedExercise}
          onStartAssessment={handleStartAssessment}
          onStartVideoAssessment={handleStartVideoAssessment}
        />
      </div>
    </div>
  );
}
