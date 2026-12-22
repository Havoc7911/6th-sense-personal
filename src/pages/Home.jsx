import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Tag, X, ArrowRight, Clock, MessageSquare,
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import './Home.css';

function handleCardPointerMove(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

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

  const auditChips = ['Wireless', 'Internet', 'Subscriptions', 'Benefits'];

  return (
    <div className="home-page animate-fade-in">
      {/* ═══ SEAMLESS FULL-BLEED ATMOSPHERIC HERO (CONCEPT A) ═══ */}
      <section className="hero-wrapper">
        <div className="home-hero-stage">
          <div className="hero-stage-media" aria-hidden="true">
            <img
              src="/hero-circuit-horizon.jpg"
              alt=""
              className="hero-backdrop-img"
            />
            <div className="hero-backdrop-scrim" />
          </div>

          <div className="hero-stage-inner">
            <div className="hero-main-grid">
              {/* LEFT: Editorial Copy */}
              <div className="hero-left">
                <div className="hero-status-chip">
                  <span className="hero-status-dot pulse-beacon" />
                  <span>CONFLUENCE, PA · TECH SUPPORT &amp; CONSULTING</span>
                </div>

                <h1 className="hero-headline">
                  Practical Tech Support.
                  <br />
                  <span className="hero-accent-blue">Built Around</span>{' '}
                  <span className="hero-accent-orange">You.</span>
                </h1>

                <p className="hero-subtitle">
                  Clear, patient home tech support, setup, and bill savings for families and small businesses.
                </p>

                <div className="hero-actions">
                  <Link to="/services" className="button">
                    Explore Services
                  </Link>
                  <Link
                    to="/intake?service=cost-saving-audit"
                    className="button secondary"
                  >
                    Cost Saving Audit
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

              {/* RIGHT: Balanced Stage for Desktop Grounded Emblem + Framed Mobile Window */}
              <div className="hero-right-spacer">
                <div className="hero-mobile-circuit-window">
                  <img
                    src="/hero-circuit-horizon.jpg"
                    alt="6th Sense Personal 3D Home mark over illuminated circuits"
                    className="hero-mobile-circuit-img"
                  />
                </div>
              </div>
            </div>

            {/* FLOATING PRECISION GLASS TRUST STRIP (CONCEPT A) */}
            <div className="hero-trust-strip" role="list" aria-label="Service guarantees">
              <span role="listitem">Local Confluence, PA</span>
              <span className="hero-trust-dot" aria-hidden="true">·</span>
              <span role="listitem">Flat-Rate Pricing</span>
              <span className="hero-trust-dot" aria-hidden="true">·</span>
              <span role="listitem">No Upsells</span>
              <span className="hero-trust-dot" aria-hidden="true">·</span>
              <span role="listitem">Same-Day Help</span>
            </div>
          </div>
        </div>
      </section>

      <div className="page-container home-stack">
        {/* Strictly page-contained localized blue & orange glow behind glass cards */}
        <div className="home-contained-lights" aria-hidden="true">
          <div className="hcl-blue-top" />
          <div className="hcl-orange-lower" />
        </div>

        {/* ═══ ASYMMETRIC PRECISION GLASS BENTO SHOWCASE (IMAGE 1 EXACT) ═══ */}
        <section className="home-bento-asymmetric">
          {/* Left Spotlight: Cost Saving Audit w/ Holographic Half-Ring Dial */}
          <div
            className="glass-panel home-sheen-card bento-spotlight-card"
            onPointerMove={handleCardPointerMove}
          >
            <div className="bento-spotlight-top">
              <span className="bento-index-label">COST SAVING AUDIT</span>
              <h3>Lower Your Monthly Bills</h3>
            </div>

            <div className="holo-gauge-wrap" aria-hidden="true">
              <svg className="holo-gauge-svg" viewBox="0 0 220 132">
                <defs>
                  <linearGradient id="holoArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="52%" stopColor="#E0F2FE" />
                    <stop offset="100%" stopColor="#F97316" />
                  </linearGradient>
                  <filter id="holoGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                {/* Outer subtle radial ticks */}
                <path
                  d="M20 118 A90 90 0 0 1 200 118"
                  stroke="rgba(186, 230, 253, 0.2)"
                  strokeWidth="2"
                  strokeDasharray="2 10"
                  fill="none"
                />
                {/* Track arc */}
                <path
                  d="M34 118 A76 76 0 0 1 186 118"
                  stroke="rgba(226, 232, 240, 0.14)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Glowing active progress arc */}
                <path
                  d="M34 118 A76 76 0 0 1 168 65"
                  stroke="url(#holoArcGrad)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  filter="url(#holoGlow)"
                  fill="none"
                />
                {/* Inner fine hairline */}
                <path
                  d="M50 118 A60 60 0 0 1 170 118"
                  stroke="rgba(125, 211, 252, 0.22)"
                  strokeWidth="1"
                  fill="none"
                />
              </svg>
              <div className="holo-gauge-center">
                <strong>2</strong>
                <span>MIN</span>
              </div>
            </div>

            <div className="bento-chip-row" aria-label="Audit coverage areas">
              {auditChips.map((chip) => (
                <span key={chip} className="bento-glass-chip">
                  {chip}
                </span>
              ))}
            </div>

            <Link to="/intake?service=cost-saving-audit" className="bento-spotlight-cta">
              Start Cost Saving Audit <ArrowRight size={15} />
            </Link>
          </div>

          {/* Right Stacked Pair: Clean Uncluttered Luminous Glass Orb Cards */}
          <div className="bento-right-stack">
            <Link
              to="/policies"
              className="glass-panel home-sheen-card bento-feature-card"
              onPointerMove={handleCardPointerMove}
            >
              <div className="bento-orb-medallion cyan" aria-hidden="true">
                <Clock size={28} />
              </div>
              <div className="bento-feature-body">
                <h3>Same-Day Local Response</h3>
                <p>
                  Fast, dependable help right when you need it.
                </p>
              </div>
            </Link>

            <Link
              to="/services"
              className="glass-panel home-sheen-card bento-feature-card orange-edge"
              onPointerMove={handleCardPointerMove}
            >
              <div className="bento-orb-medallion orange" aria-hidden="true">
                <MessageSquare size={28} />
              </div>
              <div className="bento-feature-body">
                <h3>Plain-Spoken Guidance</h3>
                <p>
                  Zero jargon, clear answers, and zero sales pressure.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* ═══ SLIM PRECISION GLASS CUSTOM PROJECT BAR (CONCEPT A) ═══ */}
        <section
          className="glass-panel home-sheen-card home-custom-cta"
          onPointerMove={handleCardPointerMove}
        >
          <span className="home-custom-cta-label">Have a Custom Project?</span>
          <Link to="/request-info" className="home-custom-cta-link">
            Request Info or Quote <ArrowRight size={15} />
          </Link>
        </section>

        {/* ═══ FOUNDER MISSION SECTION (IMAGE 1 EXACT) ═══ */}
        <section
          className="glass-panel home-sheen-card founder-story-card"
          onPointerMove={handleCardPointerMove}
        >
          <div className="founder-story-content">
            <h2>From Paramedicine to Personal Tech</h2>
            <p>
              Years of emergency care taught me how to stay calm, listen closely, and solve problems under pressure—bringing steady, trustworthy tech help directly to your home.
            </p>
          </div>
          <div className="founder-bg-shield" aria-hidden="true">
            <ShieldCheck size={92} strokeWidth={1.6} />
          </div>
        </section>
      </div>

      {/* ─── Frosted Daylight Promo Flyout ─── */}
      {promoOpen && (
        <div className="promo-flyout-overlay" onClick={() => setPromoOpen(false)}>
          <div className="promo-flyout acrylic-panel" onClick={(e) => e.stopPropagation()}>
            <div className="promo-flyout-header">
              <h2>
                <Tag size={20} style={{ color: 'var(--warm-amber-ink)' }} /> Current Promotions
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
                const desc = parts[0].replace(/\*\*/g, '').trim();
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
