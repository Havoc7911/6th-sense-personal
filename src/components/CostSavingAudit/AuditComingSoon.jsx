import { Link } from 'react-router-dom';
import { Sparkles, ArrowRight } from 'lucide-react';
import './AuditWizard.css';

const COVERAGE_AREAS = ['Wireless', 'Internet', 'Subscriptions', 'Benefits'];

export default function AuditComingSoon({ onSwitchToStandardIntake }) {
  return (
    <div className="audit-coming-soon-wrap animate-fade-in">
      <div className="glass-panel audit-coming-soon-card">
        <div className="audit-coming-soon-orb" aria-hidden="true">
          <Sparkles size={30} />
        </div>

        <span className="audit-coming-soon-badge">
          COMING SOON // COST-SAVING AUDIT
        </span>

        <h1 className="audit-coming-soon-title">
          Guided Cost-Saving Audit &mdash; Coming Soon
        </h1>

        <p className="audit-coming-soon-copy">
          We&apos;re putting the finishing touches on our interactive 2-minute screening tool that automatically checks{' '}
          <strong>Wireless Plans</strong>, <strong>Home Internet</strong>,{' '}
          <strong>Subscriptions</strong>, and <strong>Eligible Benefits</strong> for hidden savings.
        </p>

        <div className="audit-coming-soon-chips" aria-label="Upcoming audit coverage areas">
          {COVERAGE_AREAS.map((area) => (
            <span key={area} className="audit-coming-soon-chip">
              {area}
            </span>
          ))}
        </div>

        <div className="audit-coming-soon-actions">
          <Link to="/request-info?service=cost-saving-audit" className="button">
            Request a Manual Bill Review <ArrowRight size={15} />
          </Link>
          <Link to="/services" className="button secondary">
            Explore Services
          </Link>
        </div>

        {onSwitchToStandardIntake && (
          <button
            type="button"
            className="audit-coming-soon-link"
            onClick={onSwitchToStandardIntake}
          >
            Looking for another service? Switch to Standard Intake &rarr;
          </button>
        )}
      </div>
    </div>
  );
}
