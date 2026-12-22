import { Link } from 'react-router-dom';
import { ShieldAlert, HeartHandshake, AlertCircle } from 'lucide-react';
import './Policies.css';

export default function Policies() {
  return (
    <div className="page-container animate-fade-in policies-page">
      <div className="policies-header">
        <span className="policies-eyebrow">01 // Transparency &amp; Terms</span>
        <h1 className="section-title" style={{ marginBottom: '0.75rem' }}>
          Client Support &amp; Guidelines
        </h1>
        <p className="policies-subtitle">
          Please review the following policies regarding financial support, service requirements, and exclusions.
        </p>
      </div>

      <div className="policies-grid">
        {/* Left Column */}
        <div className="policies-col">
          <div className="glass-panel policy-card policy-card-amber">
            <h2 className="policy-heading policy-heading-amber">
              <span className="orb-medallion orb-orange orb-sm"><HeartHandshake size={16} /></span>
              Community Support &amp; Financial Flexibility
            </h2>
            <p className="policy-copy">
              I understand that financial situations vary. While the prices listed are standard, I am committed to supporting my neighbors in Confluence.
            </p>
            <div className="policy-highlight-box">
              <p>
                If you are experiencing hardship, please let me know; payment plans and other adjustments are available on a case-by-case basis.{' '}
                <strong>Special consideration will be given for cases where the device is used by a child.</strong>
              </p>
            </div>
          </div>

          <div className="glass-panel policy-card">
            <h2 className="policy-heading policy-heading-blue">
              <span className="orb-medallion orb-cyan orb-sm"><ShieldAlert size={16} /></span>
              Service Requirements
            </h2>
            <ul className="policy-list">
              <li>
                <span className="policy-bullet policy-bullet-blue">◦</span>
                <span>
                  All unlocking services require <strong>proof of ownership</strong>.
                </span>
              </li>
              <li>
                <span className="policy-bullet policy-bullet-blue">◦</span>
                <span>
                  Your device must be eligible for carrier unlocking (60 days of consecutive service and currently active).
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Column */}
        <div className="policies-col">
          <div className="glass-panel policy-card policy-card-red">
            <h2 className="policy-heading policy-heading-red">
              <span className="orb-medallion orb-danger orb-sm"><AlertCircle size={16} /></span>
              Excluded Services
            </h2>
            <ul className="policy-list">
              <li>
                <span className="policy-bullet policy-bullet-red">◦</span>
                <span>Mobile device hardware repair (screens/batteries).</span>
              </li>
              <li>
                <span className="policy-bullet policy-bullet-red">◦</span>
                <span>Any activities involving spyware, remote monitoring, or violations of Terms of Service.</span>
              </li>
              <li>
                <span className="policy-bullet policy-bullet-red">◦</span>
                <span>Service options for managed devices (school or work devices) may be limited due to device policy.</span>
              </li>
            </ul>
          </div>

          <div className="glass-panel policy-card">
            <h2 className="policy-heading">Custom Service Pricing</h2>
            <p className="policy-copy muted">
              For any issues not listed above, or if you&apos;re not sure what service you require, please fill out a request form and I will get back to you.
            </p>
            <Link to="/request-info" className="button policy-cta">
              Submit Information Request
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
