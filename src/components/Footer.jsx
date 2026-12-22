import { Link } from 'react-router-dom';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-bg-graphic" aria-hidden="true">
        <div className="footer-bg-left" />
        <div className="footer-circuit-right">
          <svg
            viewBox="0 0 520 112"
            preserveAspectRatio="xMaxYMid slice"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="ftCyan" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.65" />
                <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="ftOrange" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#FB923C" stopOpacity="0.58" />
                <stop offset="58%" stopColor="#F97316" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
              </linearGradient>
              <filter id="ftGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <g fill="none" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
              <path d="M520 20 H340 L312 42 H176 L152 24 H60" stroke="url(#ftCyan)" />
              <path d="M520 48 H378 L348 70 H218 L194 52 H96" stroke="url(#ftOrange)" />
              <path d="M520 82 H302 L274 62 H130" stroke="url(#ftCyan)" opacity="0.72" />
              <path d="M460 112 L424 74 H318" stroke="url(#ftOrange)" opacity="0.62" />
            </g>

            <g filter="url(#ftGlow)">
              <circle cx="312" cy="42" r="2.6" fill="#7DD3FC" opacity="0.82" />
              <circle cx="348" cy="70" r="2.5" fill="#FB923C" opacity="0.8" />
              <circle cx="218" cy="70" r="2.2" fill="#F97316" opacity="0.72" />
              <circle cx="176" cy="42" r="2.1" fill="#7DD3FC" opacity="0.66" />
              <circle cx="274" cy="62" r="2.2" fill="#BAE6FD" opacity="0.72" />
            </g>

            <g fill="#7DD3FC" opacity="0.34">
              <rect x="410" y="16" width="3.5" height="3.5" rx="0.8" />
              <rect x="418" y="16" width="3.5" height="3.5" rx="0.8" />
              <rect x="426" y="16" width="3.5" height="3.5" rx="0.8" />
              <rect x="410" y="24" width="3.5" height="3.5" rx="0.8" />
              <rect x="418" y="24" width="3.5" height="3.5" rx="0.8" />
              <rect x="426" y="24" width="3.5" height="3.5" rx="0.8" />
            </g>
          </svg>
        </div>
      </div>

      <div className="footer-center">
        <p className="footer-copyright">
          &copy; {new Date().getFullYear()} 6th Sense Personal. All rights reserved.
        </p>
        <p className="footer-meta">
          Practical Tech Support · Confluence, PA
        </p>
        <nav className="footer-inline-links" aria-label="Footer navigation">
          <Link to="/services">Services</Link>
          <span aria-hidden="true">·</span>
          <Link to="/intake?service=cost-saving-audit">Audit</Link>
          <span aria-hidden="true">·</span>
          <Link to="/request-info">Request Info</Link>
          <span aria-hidden="true">·</span>
          <Link to="/portal">Client Portal</Link>
          <span aria-hidden="true">·</span>
          <Link to="/policies">Policies</Link>
          <span aria-hidden="true">·</span>
          <a href="tel:7247803223">(724) 780-3223</a>
        </nav>
      </div>
    </footer>
  );
}
