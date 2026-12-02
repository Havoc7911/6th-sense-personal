import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield, Smartphone, Signal, Zap, Users, Tag, X, ArrowRight, Check
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import './Home.css';

export default function Home() {
  const [promotions, setPromotions] = useState([]);
  const [promoOpen, setPromoOpen] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from('promotions')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setPromotions(data);
      });
  }, []);

  const highlights = [
    {
      icon: Smartphone,
      title: 'Device Setup & Optimization',
      desc: 'Onboarding, backups, OS upgrades & speed tune-ups for any platform.',
      price: 'From $25',
    },
    {
      icon: Signal,
      title: 'Mobile & Carrier Switching',
      desc: 'Number porting, pSIM/eSIM installs & carrier eligibility unlocking.',
      price: 'From $10',
    },
    {
      icon: Shield,
      title: 'Identity, Vaults & Cloud',
      desc: 'Password managers, SSO accounts & cross-device file synchronization.',
      price: 'From $30',
    },
    {
      icon: Zap,
      title: 'Custom Consulting & AI',
      desc: 'Workflow automation, prompt engineering & bespoke app projects.',
      price: 'Custom',
    },
  ];

  return (
    <div className="home-page animate-fade-in">
      <div className="page-container home-stack">

        {/* ═══ UNIFIED SINGLE OBSIDIAN HERO CARD (TRUE 2/3 + 1/3 SPLIT) ═══ */}
        <section className="hero-wrapper">
          {/* Foreground Frosted Acrylic Pop-Out Badge */}
          <div className="hero-pop-badge acrylic-panel" aria-hidden="true">
            <span className="hero-pop-dot pulse-beacon" />
            <span className="hero-pop-label">AVG SAVINGS</span>
            <span className="hero-pop-value">$80/MO</span>
          </div>

          <div className="home-hero-card glass-panel">
            {/* Restrained Pale-Blue / Silver Anamorphic Lens Flare on Top Specular Seam */}
            <div className="lens-flare hero-top-flare" aria-hidden="true">
              <div className="lens-flare-streak" />
              <div className="lens-flare-core" />
              <div className="lens-flare-bokeh" />
            </div>

            {/* LEFT 2/3: Dot-Matrix Command Copy */}
            <div className="hero-left">
              <div className="hero-left-body">
                <div className="hero-status-chip">
                  <span className="hero-status-dot pulse-beacon" />
                  <span>SYS.ONLINE // CONFLUENCE, PA · LOCAL TECH SPECIALIST</span>
                </div>

                <h1 className="hero-headline">
                  Your Personal Tech
                  <br />
                  <span className="hero-accent-blue">Command</span>{' '}
                  <span className="hero-accent-orange">Center.</span>
                </h1>

                <p className="hero-subtitle">
                  Device setup, carrier switching, cost-saving bill audits, and custom digital consulting—delivered with calm paramedic-grade care.
                </p>

                <div className="hero-actions">
                  <Link to="/services" className="button">
                    Explore Services
                  </Link>
                  <Link
                    to="/intake?service=cost-saving-audit"
                    className="button secondary"
                  >
                    Free Savings Audit{' '}
                    <span className="hero-cta-mono">($80/mo avg)</span>
                  </Link>
                  {promotions.length > 0 && (
                    <button
                      type="button"
                      className="promo-hero-btn"
                      onClick={() => setPromoOpen(true)}
                    >
                      <Tag size={15} />
                      <span>Current Promotions ({promotions.length})</span>
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="hero-telemetry-strip">
                <span>
                  <Check size={13} className="telemetry-ok" /> Avg Savings $80/mo
                </span>
                <span>
                  <Check size={13} className="telemetry-blue" /> Hardship Pricing Support
                </span>
                <span>
                  <Check size={13} className="telemetry-orange" /> Same-Day 911 Triage
                </span>
              </div>
            </div>

            {/* RIGHT 1/3: Satin Obsidian Emblem Recess */}
            <div className="hero-right corner-brackets">
              <span className="cb cb-tl" />
              <span className="cb cb-tr" />
              <span className="cb cb-bl" />
              <span className="cb cb-br" />

              {/* Warm Anamorphic Lens Flare Behind Emblem */}
              <div className="lens-flare lens-flare-warm hero-emblem-flare" aria-hidden="true">
                <div className="lens-flare-streak" />
                <div className="lens-flare-core" />
              </div>

              <div className="hero-reticle-stage">
                <svg className="reticle-cw" viewBox="0 0 220 220" fill="none" aria-hidden="true">
                  <circle cx="110" cy="110" r="102" stroke="#93C5FD" strokeWidth="1" strokeDasharray="6 8" />
                  <circle cx="110" cy="110" r="88" stroke="#3B82F6" strokeWidth="1" strokeDasharray="28 16" />
                </svg>
                <svg className="reticle-ccw" viewBox="0 0 200 200" fill="none" aria-hidden="true">
                  <circle cx="100" cy="100" r="76" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="16 22" />
                </svg>
                <div className="hero-emblem-halo" aria-hidden="true" />
                <img
                  src="/logo.png"
                  alt="6th Sense Personal"
                  className="hero-logo-emblem"
                />
              </div>

              <div className="hero-right-caption">
                <strong>6TH SENSE PERSONAL</strong>
                <span>Confluence, PA · Local Care</span>
              </div>
            </div>
          </div>
        </section>

        {/* ═══ MIDDLE BENTO ROW: 3 GROUNDED SATIN TILES ═══ */}
        <section className="home-bento-row">
          {/* Tile 1: Live Audit Meter */}
          <div className="glass-panel bento-audit-card">
            <div className="bento-audit-copy">
              <span className="bento-eyebrow">Audit Meter</span>
              <h3>Cut Monthly Bills</h3>
              <p>
                Identify unused plans, carrier promos &amp; hidden fees in 2 minutes.
              </p>
              <Link to="/intake?service=cost-saving-audit" className="bento-link-orange">
                Launch 2-Min Audit →
              </Link>
            </div>
            <div className="audit-gauge-wrap" aria-hidden="true">
              <svg className="audit-gauge-svg" viewBox="0 0 120 120">
                <defs>
                  <linearGradient id="homeAuditGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#93C5FD" />
                  </linearGradient>
                </defs>
                <circle cx="60" cy="60" r="46" stroke="rgba(191,219,254,0.14)" strokeWidth="8" fill="none" />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  stroke="url(#homeAuditGrad)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray="289"
                  strokeDashoffset="68"
                  fill="none"
                />
              </svg>
              <div className="audit-gauge-center">
                <strong>$80</strong>
                <span>AVG/MO</span>
              </div>
            </div>
          </div>

          {/* Tile 2: Urgent 911 & Hardship (Floating Foreground Pill) */}
          <div className="bento-priority-wrap">
            <span className="priority-pop-pill">⚡ 911 Priority</span>
            <div className="glass-panel bento-priority-card">
              <div>
                <h3>Urgent Triage &amp; Hardship</h3>
                <p>
                  Rapid same-day response for critical lockouts, plus sliding-scale hardship plans with special consideration for children&apos;s devices.
                </p>
              </div>
              <div className="bento-card-footer">
                <span className="bento-mono-note">Case-by-case flexibility</span>
                <Link to="/policies" className="bento-link-blue">
                  Details →
                </Link>
              </div>
            </div>
          </div>

          {/* Tile 3: Paramedic-Grade Care Summary */}
          <div className="glass-panel bento-trust-card">
            <div className="bento-metallic-bar" aria-hidden="true" />
            <div className="bento-trust-body">
              <div>
                <span className="bento-eyebrow-muted">Local Trust</span>
                <h3>Paramedic-Grade Care</h3>
                <p>
                  Built on years serving Confluence in EMS—calm troubleshooting, clear communication, and transparent flat rates.
                </p>
              </div>
              <div className="bento-trust-footer">
                <span className="bento-tag-blue">LOCAL</span>
                <span>·</span>
                <span>TRANSPARENT</span>
                <span>·</span>
                <span className="bento-tag-green">VERIFIED</span>
              </div>
            </div>
          </div>
        </section>

        {/* ═══ BOTTOM 4 COMPACT SATIN HIGHLIGHTS ═══ */}
        <section className="home-highlights-grid">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.title} to="/services" className="glass-panel highlight-card">
                <div className="highlight-top">
                  <div className="highlight-icon-box">
                    <Icon size={17} />
                  </div>
                  <span className="highlight-price">{item.price}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </Link>
            );
          })}
        </section>

        {/* ═══ FOUNDER MISSION SECTION ═══ */}
        <section className="glass-panel founder-story-card">
          <div className="founder-accent-bar" aria-hidden="true" />
          <div className="founder-bg-shield" aria-hidden="true">
            <Shield size={180} />
          </div>
          <div className="founder-story-content">
            <h2>
              <Users size={24} className="founder-icon" />
              From Paramedicine to Personal Tech
            </h2>
            <p>
              Many of you in Confluence already know me from my years serving as a local paramedic. As I transition into this new career, my core mission hasn&apos;t changed:{' '}
              <strong>supporting my neighbors when they need it most.</strong>
            </p>
            <p>
              The skills I utilized in EMS—rapid problem-solving, calm troubleshooting, and genuine care—transfer directly to resolving your tech issues. While 6th Sense Personal is about standardizing my services and pricing for consistency, I remain committed to our community. I still offer the same local, familiar, and trustworthy support, always considering individual cases and extenuating circumstances.
            </p>
          </div>
        </section>
      </div>

      {/* ─── Frosted Acrylic Promo Flyout ─── */}
      {promoOpen && (
        <div className="promo-flyout-overlay" onClick={() => setPromoOpen(false)}>
          <div className="promo-flyout acrylic-panel" onClick={(e) => e.stopPropagation()}>
            <div className="promo-flyout-header">
              <h2>
                <Tag size={20} style={{ color: 'var(--primary)' }} /> Current Promotions
              </h2>
              <button
                type="button"
                className="promo-close-btn"
                onClick={() => setPromoOpen(false)}
                aria-label="Close promotions"
              >
                <X size={20} />
              </button>
            </div>
            <div className="promo-flyout-list">
              {promotions.map((p) => {
                const parts = (p.description || '').split('|||');
                const desc = parts[0].trim();
                const price = parts.length > 1 ? parts[1].trim() : null;
                return (
                  <div key={p.id} className="promo-flyout-card">
                    <div className="promo-flyout-card-header">
                      <h3>{p.title}</h3>
                      {price && <span className="promo-price-tag">{price}</span>}
                    </div>
                    <p className="promo-flyout-desc">{desc}</p>
                    {p.code && (
                      <div className="promo-code-row">
                        <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                          Use code:
                        </span>
                        <span className="home-promo-code">{p.code}</span>
                      </div>
                    )}
                    <Link
                      to={
                        p.title.toLowerCase().includes('audit')
                          ? '/intake?promo=audit'
                          : p.title.toLowerCase().includes('landline')
                          ? '/intake?promo=landline'
                          : `/request-info?service=promo-${encodeURIComponent(p.title)}`
                      }
                      className="button promo-cta"
                      onClick={() => setPromoOpen(false)}
                    >
                      Request This Service <ArrowRight size={14} />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
