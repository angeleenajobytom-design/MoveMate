import { Camera, Cpu, ClipboardList, Dumbbell } from 'lucide-react';
import './HowItWorksSection.css';

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: Dumbbell,
    title: 'Choose Exercise Screen',
    description:
      'Pick Squat, Bicep Curl, Lunge, or Push-Up and review clear camera framing setup tips.',
  },
  {
    step: '02',
    icon: Camera,
    title: 'Record via Phone or Webcam',
    description:
      'Stream live from your webcam or upload a clip recorded on your phone camera.',
  },
  {
    step: '03',
    icon: Cpu,
    title: 'Spot Potential Risks',
    description:
      'AI-powered pose analysis tracks joint angles and form control to flag potential movement risks.',
  },
  {
    step: '04',
    icon: ClipboardList,
    title: 'Follow Corrective Guidance',
    description:
      'Understand why issues matter and follow plain-language corrective exercises with sets, reps, and cues.',
  },
];

export function HowItWorksSection() {
  return (
    <section className="mm-how-it-works">
      <div className="mm-how-it-works__head">
        <span className="mm-section-header__eyebrow">How MoveMate Works</span>
        <h2 className="mm-how-it-works__title">
          Accessible Screening for Every Training Environment
        </h2>
        <p className="mm-how-it-works__subtitle">
          Designed for students, athletes, gym-goers, and physiotherapists to
          catch risky movement habits early and improve technique safely.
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
