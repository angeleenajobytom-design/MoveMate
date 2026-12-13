import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Activity,
  Dumbbell,
  Video,
  UploadCloud,
  ClipboardCheck,
  TrendingUp,
  Menu,
  X,
} from 'lucide-react';
import './Navbar.css';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Activity, end: true },
  { to: '/exercises', label: 'Exercises', icon: Dumbbell },
  { to: '/assessment', label: 'Live Webcam', icon: Video },
  { to: '/video-assessment', label: 'Video Upload', icon: UploadCloud },
  { to: '/results', label: 'Results', icon: ClipboardCheck },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeMenu = () => setMobileOpen(false);

  return (
    <header className="mm-navbar">
      <div className="container mm-navbar__inner">
        <Link to="/" className="mm-brand" onClick={closeMenu}>
          <span className="mm-brand__mark" aria-hidden="true">
            <Activity size={20} strokeWidth={2.4} />
          </span>
          <span className="mm-brand__text">
            <span className="mm-brand__name">MoveMate</span>
            <span className="mm-brand__tag">AI Movement Screen</span>
          </span>
        </Link>

        <nav className="mm-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `mm-nav__link ${isActive ? 'is-active' : ''}`
              }
            >
              <Icon size={16} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mm-navbar__actions">
          <Link to="/exercises" className="mm-btn mm-btn--primary mm-btn--sm">
            Start Screen
          </Link>
          <button
            type="button"
            className="mm-menu-toggle"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="mm-mobile-nav" aria-label="Mobile navigation">
          <div className="container mm-mobile-nav__inner">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={closeMenu}
                className={({ isActive }) =>
                  `mm-mobile-nav__link ${isActive ? 'is-active' : ''}`
                }
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
