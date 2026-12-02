import { Link } from 'react-router-dom';
import { Lock, Phone, Mail, MapPin } from 'lucide-react';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-content">
        <div className="footer-brand-col">
          <Link to="/" className="footer-brand-link">
            <img src="/logo.png" alt="6th Sense Personal Emblem" className="footer-emblem" />
            <div className="footer-brand-text">
              <strong>
                6th <span>SENSE</span> PERSONAL
              </strong>
              <small>CONFLUENCE, PA · LOCAL TECH SPECIALIST</small>
            </div>
          </Link>
          <p className="footer-tagline">
            Precision tech support, benefit navigation, and custom digital consulting delivered with paramedic-grade care.
          </p>
        </div>

        <div className="footer-links-col">
          <h4>Explore</h4>
          <Link to="/services">Services &amp; Pricing</Link>
          <Link to="/intake?service=cost-saving-audit">Cost-Saving Audit</Link>
          <Link to="/request-info">Request Information</Link>
          <Link to="/portal">Client Portal</Link>
        </div>

        <div className="footer-contact-col">
          <h4>Contact &amp; Policies</h4>
          <a href="mailto:jmcc5271@gmail.com" className="footer-contact-row">
            <Mail size={14} /> jmcc5271@gmail.com
          </a>
          <a href="tel:7247803223" className="footer-contact-row">
            <Phone size={14} /> (724) 780-3223
          </a>
          <span className="footer-contact-row">
            <MapPin size={14} /> Serving Confluence, PA &amp; Surrounding Areas
          </span>
          <Link to="/policies" className="footer-policy-link">
            Client Guidelines &amp; Policies →
          </Link>
        </div>
      </div>

      <div className="footer-bottom">
        <p>&copy; {new Date().getFullYear()} 6th Sense Personal. All rights reserved.</p>
        <Link to="/tech" className="staff-access-link" title="Technician Portal (Authorized Staff Only)">
          <Lock size={12} />
          <span>Staff Access</span>
        </Link>
      </div>
    </footer>
  );
}
