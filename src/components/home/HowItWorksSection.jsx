import { Camera, Cpu, ClipboardList, Dumbbell } from 'lucide-react';
import './HowItWorksSection.css';

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: Dumbbell,
    title: 'Choose Movement Screen',
    description:
      'Select an assessment such as the Bodyweight Squat and review camera framing and stance instructions.',
  },
  {
    step: '02',
    icon: Camera,
    title: 'Capture Live Pose',
    description:
      'Your webcam feed streams to the MediaPipe pose-detection layer to map body landmarks in real time.',
  },
  {
    step: '03',
    icon: Cpu,
    title: 'Analyse Biomechanics',
    description:
      'The movement-analysis engine measures joint angles, counts repetitions, and flags risky movement patterns.',
  },
  {
    step: '04',
    icon: ClipboardList,
    title: 'Get Corrective Guidance',
    description:
      'Review personalised corrective exercises and track your movement quality across future sessions.',
  },
];

export function HowItWorksSection() {
  return (
    <section className="mm-how-it-works">
      <div className="mm-how-it-works__head">
        <span className="mm-section-header__eyebrow">How MoveMate Works</span>
        <h2 className="mm-how-it-works__title">
          Four Steps From Camera Frame to Corrective Action
        </h2>
        <p className="mm-how-it-works__subtitle">
          Built with modular computer vision, biomechanical analysis, and
          targeted exercise guidance.
        </p>
      </div>

      <div className="grid-4">
        {WORKFLOW_STEPS.map(({ step, icon: Icon, title, description }) => (
          <article key={step} className="mm-card mm-card--interactive mm-step-card">
            <div className="mm-step-card__top">
              <span className="mm-step-card__icon" aria-hidden="true">
                <Icon size={20} />
              </span>
              <span className="mm-step-card__num mono-value">{step}</span>
            </div>
            <h3 className="mm-step-card__title">{title}</h3>
            <p className="mm-step-card__desc">{description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
