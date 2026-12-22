import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Wrench, FileText, User, Menu, X, ArrowRight } from 'lucide-react';
import './Navbar.css';

export default function Navbar() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { name: 'Home', path: '/', icon: Home },
    { name: 'Services', path: '/services', icon: Wrench },
    { name: 'Request Info', path: '/request-info', icon: FileText },
    { name: 'Client Portal', path: '/portal', icon: User },
  ];

  const isRouteActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const handleNavPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <nav className="navbar">
      <div className="navbar-shell" onPointerMove={handleNavPointerMove}>
        <div className="navbar-sheen" aria-hidden="true" />
        <div className="navbar-circuit-bg" aria-hidden="true">
        <svg viewBox="0 0 1440 84" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="navFadeLeft" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.6" />
              <stop offset="55%" stopColor="#7DD3FC" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="navFadeLeftOrange" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.58" />
              <stop offset="60%" stopColor="#FB923C" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="navFadeRight" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.62" />
              <stop offset="55%" stopColor="#7DD3FC" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="navFadeRightOrange" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.58" />
              <stop offset="60%" stopColor="#FB923C" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </linearGradient>
            <filter id="navGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Left PCB Circuit Traces */}
          <g fill="none" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
            <path d="M0 18 H180 L212 36 H360 L388 18 H470" stroke="url(#navFadeLeft)" />
            <path d="M0 30 H120 L146 52 H290 L318 38 H440" stroke="url(#navFadeLeftOrange)" />
            <path d="M0 58 H220 L256 72 H390 L422 58 H510" stroke="url(#navFadeLeft)" />
            <path d="M18 74 H140 L170 46 H260" stroke="url(#navFadeLeftOrange)" />
            <path d="M238 0 L264 26 H342" stroke="url(#navFadeLeft)" opacity="0.7" />
            <path d="M292 84 L322 56 H410" stroke="url(#navFadeLeftOrange)" opacity="0.65" />
          </g>
          <g filter="url(#navGlow)">
            <circle cx="212" cy="36" r="2.6" fill="#7DD3FC" opacity="0.78" />
            <circle cx="290" cy="52" r="2.4" fill="#FB923C" opacity="0.82" />
            <circle cx="342" cy="26" r="2.2" fill="#7DD3FC" opacity="0.7" />
            <circle cx="360" cy="36" r="2" fill="#F8FAFC" opacity="0.55" />
            <circle cx="256" cy="72" r="2.1" fill="#7DD3FC" opacity="0.68" />
            <circle cx="170" cy="46" r="2.2" fill="#F97316" opacity="0.7" />
          </g>
          {/* Left micro-dot pads */}
          <g fill="#7DD3FC" opacity="0.28">
            <rect x="330" y="62" width="3" height="3" rx="0.8" />
            <rect x="337" y="62" width="3" height="3" rx="0.8" />
            <rect x="344" y="62" width="3" height="3" rx="0.8" />
            <rect x="330" y="69" width="3" height="3" rx="0.8" />
            <rect x="337" y="69" width="3" height="3" rx="0.8" />
            <rect x="344" y="69" width="3" height="3" rx="0.8" />
          </g>

          {/* Right PCB Circuit Traces */}
          <g fill="none" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1440 20 H1250 L1214 40 H1075 L1046 22 H960" stroke="url(#navFadeRight)" />
            <path d="M1440 38 H1300 L1266 60 H1118 L1088 44 H980" stroke="url(#navFadeRightOrange)" />
            <path d="M1440 62 H1210 L1178 76 H1030 L998 62 H920" stroke="url(#navFadeRight)" />
            <path d="M1410 74 H1285 L1254 50 H1160" stroke="url(#navFadeRightOrange)" />
            <path d="M1200 0 L1170 28 H1088" stroke="url(#navFadeRight)" opacity="0.7" />
            <path d="M1146 84 L1116 58 H1028" stroke="url(#navFadeRightOrange)" opacity="0.65" />
          </g>
          <g filter="url(#navGlow)">
            <circle cx="1214" cy="40" r="2.6" fill="#7DD3FC" opacity="0.8" />
            <circle cx="1118" cy="60" r="2.5" fill="#FB923C" opacity="0.82" />
            <circle cx="1088" cy="28" r="2.2" fill="#7DD3FC" opacity="0.7" />
            <circle cx="1075" cy="40" r="2" fill="#F8FAFC" opacity="0.55" />
            <circle cx="1178" cy="76" r="2.1" fill="#7DD3FC" opacity="0.68" />
            <circle cx="1254" cy="50" r="2.2" fill="#F97316" opacity="0.72" />
          </g>
          {/* Right micro-dot pads */}
          <g fill="#7DD3FC" opacity="0.28">
            <rect x="1096" y="12" width="3" height="3" rx="0.8" />
            <rect x="1103" y="12" width="3" height="3" rx="0.8" />
            <rect x="1110" y="12" width="3" height="3" rx="0.8" />
            <rect x="1096" y="19" width="3" height="3" rx="0.8" />
            <rect x="1103" y="19" width="3" height="3" rx="0.8" />
            <rect x="1110" y="19" width="3" height="3" rx="0.8" />
          </g>
        </svg>
      </div>
      <div className="navbar-container">
        <Link to="/" className="navbar-logo" onClick={() => setMobileOpen(false)}>
          <img src="/logo.png" alt="6th Sense Personal Emblem" className="navbar-emblem" />
          <span className="brand-lockup">
            <strong>6th Sense</strong>
            <small>PERSONAL</small>
          </span>
        </Link>

        {/* Desktop Nav Links (Public Routes Only) */}
        <div className="nav-links">
          {navLinks.map((link) => {
            const isActive = isRouteActive(link.path);
            return (
              <Link
                key={link.path}
                to={link.path}
                className={`nav-link ${isActive ? 'active' : ''}`}
              >
                <span>{link.name}</span>
              </Link>
            );
          })}
        </div>

        {/* Desktop Primary CTA & Mobile Hamburger */}
        <div className="navbar-right">
          <Link to="/intake" className="button navbar-cta">
            Start Intake
          </Link>
            <button
              type="button"
              className="mobile-menu-toggle"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="mobile-nav-drawer animate-fade-in">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = isRouteActive(link.path);
            return (
              <Link
                key={link.path}
                to={link.path}
                className={`mobile-nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={17} />
                <span>{link.name}</span>
              </Link>
            );
          })}
          <Link
            to="/intake"
            className="button mobile-nav-cta"
            onClick={() => setMobileOpen(false)}
          >
            Start Intake <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </nav>
  );
}
