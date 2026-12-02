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

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <Link to="/" className="navbar-logo" onClick={() => setMobileOpen(false)}>
          <img src="/logo.png" alt="6th Sense Personal Emblem" className="navbar-emblem" />
          <span className="brand-lockup">
            <strong>
              6th <span>SENSE</span>
            </strong>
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
