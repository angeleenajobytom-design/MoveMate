import { HeroSection } from '../components/home/HeroSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';

export function HomePage() {
  return (
    <div className="container page-stack">
      <HeroSection />
      <HowItWorksSection />
    </div>
  );
}
