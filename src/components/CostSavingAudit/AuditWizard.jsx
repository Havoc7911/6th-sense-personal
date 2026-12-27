import React, { useState, useEffect } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  TrendingUp,
  Sparkles,
  Check,
  RefreshCw,
  Smartphone,
  Gift,
  Users,
} from 'lucide-react';
import { AUDIT_STEPS, calculateAuditSavings } from '../../lib/auditSchema';
import { fetchAuditPrograms } from '../../lib/auditPrograms';
import { getIncomeBracketsForHousehold } from '../../lib/fplLookup';
import SavingsReport from './SavingsReport';
import './AuditWizard.css';

const DEFAULT_WIZARD_ANSWERS = {
  state: 'PA',
  pa_local_area: 'confluence_somerset',
  in_somerset_county: true,
  household_size: 1,
  lines_count: 1,
  device_ecosystem: 'samsung_android',
  accepts_service_agreement: true,
};

const OTHER_US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut',
  'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa',
  'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Massachusetts', 'Michigan', 'Minnesota',
  'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey',
  'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon',
  'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont',
  'Virginia', 'Washington', 'Wisconsin', 'Wyoming',
];

const SUBSCRIPTION_BUNDLE_PRESETS = [
  {
    label: 'Basic Streaming',
    keys: ['netflix', 'hulu_disney'],
  },
  {
    label: 'Heavy Streaming + Music',
    keys: ['netflix', 'hulu_disney', 'max', 'paramount_plus', 'spotify'],
  },
  {
    label: 'Apple Household',
    keys: ['icloud_plus', 'apple_music', 'apple_tv'],
  },
  {
    label: 'AI + Cloud Power User',
    keys: ['chatgpt_plus', 'claude_pro', 'google_one', 'microsoft_365'],
  },
];

export default function AuditWizard({ onComplete, onSwitchToStandardIntake }) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [programs, setPrograms] = useState(null);
  const [answers, setAnswers] = useState(() => {
    try {
      const saved = sessionStorage.getItem('cost_saving_audit_answers_v2');
      return saved
        ? { ...DEFAULT_WIZARD_ANSWERS, ...JSON.parse(saved) }
        : { ...DEFAULT_WIZARD_ANSWERS };
    } catch {
      return { ...DEFAULT_WIZARD_ANSWERS };
    }
  });

  // Auto-open results screen if returning from external direct-pay checkout URL
  const [paidReturnParams] = useState(() => {
    if (typeof window === 'undefined') return null;
    const p = new URLSearchParams(window.location.search);
    if (p.get('audit_paid') === '1') {
      return {
        paid: true,
        ticketCode: p.get('ticket') || '',
      };
    }
    return null;
  });

  const [isFinished, setIsFinished] = useState(() => Boolean(paidReturnParams?.paid));

  useEffect(() => {
    let active = true;
    fetchAuditPrograms()
      .then((list) => {
        if (active && Array.isArray(list)) setPrograms(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('cost_saving_audit_answers_v2', JSON.stringify(answers));
    } catch {
      // ignore sessionStorage quota notices
    }
  }, [answers]);

  const currentStep = AUDIT_STEPS[currentStepIndex] || AUDIT_STEPS[0];
  const screening = calculateAuditSavings(answers, programs);
  const progressPercent = Math.round(((currentStepIndex + 1) / AUDIT_STEPS.length) * 100);

  const handleSelectOption = (questionId, value, isMulti = false) => {
    setAnswers((prev) => {
      if (isMulti) {
        const currentArr = Array.isArray(prev[questionId]) ? prev[questionId] : [];
        if (value === 'none') {
          return { ...prev, [questionId]: ['none'] };
        }
        const withoutNone = currentArr.filter((v) => v !== 'none');
        const nextArr = withoutNone.includes(value)
          ? withoutNone.filter((v) => v !== value)
          : [...withoutNone, value];
        return { ...prev, [questionId]: nextArr.length === 0 ? ['none'] : nextArr };
      }
      return { ...prev, [questionId]: value };
    });
  };

  const handleResetAudit = () => {
    if (window.confirm('Reset all audit selections and start fresh?')) {
      setAnswers({ ...DEFAULT_WIZARD_ANSWERS });
      setCurrentStepIndex(0);
      setIsFinished(false);
      try {
        sessionStorage.removeItem('cost_saving_audit_answers_v2');
      } catch {}
    }
  };

  const handleNext = () => {
    if (currentStepIndex < AUDIT_STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
      window.scrollTo({ top: 120, behavior: 'smooth' });
    } else {
      setIsFinished(true);
      window.scrollTo({ top: 80, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  if (isFinished) {
    return (
      <div className="audit-wizard-wrapper">
        <SavingsReport
          answers={answers}
          programs={programs}
          initialPaidUnlock={Boolean(paidReturnParams?.paid)}
          initialTicketCode={paidReturnParams?.ticketCode || ''}
          onEditAnswers={() => setIsFinished(false)}
          onActionRequested={onComplete}
        />
      </div>
    );
  }

  return (
    <div className="audit-wizard-wrapper animate-fade-in">
      <div className="audit-wizard-card">
        {/* ── Top Progress & Live Dual-Bucket Savings Ticker ── */}
        <div className="audit-progress-container">
          <div className="audit-progress-track">
            <div className="audit-progress-bar" style={{ width: `${progressPercent}%` }} />
          </div>

          <div className="audit-header-stats">
            <div className="flex items-center gap-2">
              <span className="step-counter-badge">
                Step {currentStepIndex + 1} of {AUDIT_STEPS.length} · ~60s Screener
              </span>
              <button
                type="button"
                className="icon-button text-muted hover:text-white"
                onClick={handleResetAudit}
                title="Restart Audit"
                style={{ padding: '2px 6px', fontSize: '0.75rem' }}
              >
                <RefreshCw size={12} />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="live-savings-hud">
                <TrendingUp size={14} className="text-primary" />
                <span>
                  Monthly Cuts:{' '}
                  <strong>${Math.round(screening.totalMonthlyRecurring).toLocaleString()}/mo</strong>
                </span>
              </div>
              {screening.totalUpfrontAndHardware > 0 && (
                <div
                  className="live-savings-hud"
                  style={{
                    background: 'rgba(249, 115, 22, 0.14)',
                    borderColor: 'rgba(249, 115, 22, 0.4)',
                  }}
                >
                  <Gift size={14} className="text-primary" />
                  <span>
                    Bonuses &amp; Subsidies:{' '}
                    <strong style={{ color: '#FB923C' }}>
                      +${screening.totalUpfrontAndHardware.toLocaleString()}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Step Heading ── */}
        <div className="step-info">
          <h2 className="step-title">
            <Sparkles size={20} className="text-primary" />
            {currentStep.title}
          </h2>
          <p className="step-subtitle">{currentStep.subtitle}</p>
        </div>

        {/* ── Adaptive Zero-Typing Questions ── */}
        <div className="questions-container">
          {currentStep.questions.map((q) => {
            if (typeof q.showWhen === 'function' && !q.showWhen(answers)) {
              return null;
            }

            const val = answers[q.id] !== undefined ? answers[q.id] : q.defaultValue;

            // 1. Numeric Stepper
            if (q.type === 'stepper') {
              const count = val !== undefined ? Number(val) : q.defaultValue || 1;
              return (
                <div key={q.id} className="audit-q-block">
                  <label className="q-label">{q.label}</label>
                  <div className="stepper-control" style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="stepper-btn"
                      disabled={count <= q.min}
                      onClick={() => handleSelectOption(q.id, Math.max(q.min, count - 1))}
                      aria-label="Decrease count"
                    >
                      –
                    </button>
                    <span className="stepper-value">{count}</span>
                    <button
                      type="button"
                      className="stepper-btn"
                      disabled={count >= q.max}
                      onClick={() => handleSelectOption(q.id, Math.min(q.max, count + 1))}
                      aria-label="Increase count"
                    >
                      +
                    </button>
                    <select
                      className="form-input text-xs"
                      style={{ width: 'auto', minWidth: '115px', padding: '0.35rem 0.6rem' }}
                      aria-label={`Select ${q.label}`}
                      value={count}
                      onChange={(e) => handleSelectOption(q.id, Number(e.target.value))}
                    >
                      {Array.from({ length: q.max - q.min + 1 }, (_, i) => q.min + i).map((num) => (
                        <option key={num} value={num}>
                          {num} {num === 1 ? 'line' : 'lines'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            }

            // 2. Conditional Federal Poverty Level (FPL) Income Branch
            if (q.type === 'fpl-income-branch') {
              const hhSize = Number(answers.household_size) || 1;
              const brackets = getIncomeBracketsForHousehold(hhSize);
              return (
                <div
                  key={q.id}
                  className="audit-q-block animate-fade-in"
                  style={{
                    background: 'rgba(59, 130, 246, 0.08)',
                    border: '1px solid rgba(96, 165, 250, 0.3)',
                    borderRadius: '12px',
                    padding: '1.15rem 1.25rem',
                  }}
                >
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
                    <label className="q-label" style={{ marginBottom: 0 }}>
                      <Users size={15} style={{ display: 'inline', marginRight: '6px', verticalAlign: '-2px' }} />
                      People in Household (auto-calculates PA/WV/MD income caps):
                    </label>
                    <div className="stepper-control" style={{ padding: '0.25rem 0.65rem', gap: '0.85rem' }}>
                      <button
                        type="button"
                        className="stepper-btn"
                        style={{ width: '32px', height: '32px', fontSize: '1rem' }}
                        disabled={hhSize <= 1}
                        onClick={() => handleSelectOption('household_size', Math.max(1, hhSize - 1))}
                      >
                        –
                      </button>
                      <span className="stepper-value" style={{ fontSize: '1.2rem', minWidth: '28px' }}>
                        {hhSize}
                      </span>
                      <button
                        type="button"
                        className="stepper-btn"
                        style={{ width: '32px', height: '32px', fontSize: '1rem' }}
                        disabled={hhSize >= 10}
                        onClick={() => handleSelectOption('household_size', Math.min(10, hhSize + 1))}
                      >
                        +
                      </button>
                      <select
                        className="form-input text-xs"
                        style={{ width: 'auto', minWidth: '105px', padding: '0.28rem 0.5rem' }}
                        aria-label="Select household size"
                        value={hhSize}
                        onChange={(e) => handleSelectOption('household_size', Number(e.target.value))}
                      >
                        {Array.from({ length: 10 }, (_, i) => i + 1).map((num) => (
                          <option key={num} value={num}>
                            {num} {num === 1 ? 'person' : 'people'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="q-label text-xs text-muted">
                    Select your approximate gross household income range:
                  </label>
                  <div className="tactile-options-grid">
                    {brackets.map((b) => {
                      const isSelected = answers.income_bracket === b.value;
                      return (
                        <button
                          key={b.value}
                          type="button"
                          className={`tactile-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectOption('income_bracket', b.value)}
                        >
                          <div className="card-title-row">
                            <span>{b.label}</span>
                            {isSelected && (
                              <div className="check-indicator">
                                <Check size={14} />
                              </div>
                            )}
                          </div>
                          <div className="card-sublabel">{b.sublabel}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }

            // 3. Single-Select Tactile Cards
            if (q.type === 'cards') {
              return (
                <div key={q.id} className="audit-q-block">
                  <label className="q-label">{q.label}</label>
                  <div className="tactile-options-grid">
                    {q.options.map((opt) => {
                      const isSelected = val === opt.value;
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          className={`tactile-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectOption(q.id, opt.value)}
                        >
                          <div className="card-title-row">
                            <span>{opt.label}</span>
                            {isSelected && (
                              <div className="check-indicator">
                                <Check size={14} />
                              </div>
                            )}
                          </div>
                          {opt.sublabel && <div className="card-sublabel">{opt.sublabel}</div>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }

            // 4. Multi-Select Tactile Cards
            if (q.type === 'multi-cards' || q.type === 'multi-select') {
              const selectedList = Array.isArray(val) ? val : [];
              return (
                <div key={q.id} className="audit-q-block">
                  <label className="q-label">{q.label}</label>
                  <div className="tactile-options-grid">
                    {q.options.map((opt) => {
                      const isSelected = selectedList.includes(opt.value);
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          className={`tactile-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectOption(q.id, opt.value, true)}
                        >
                          <div className="card-title-row">
                            <span>{opt.label}</span>
                            {isSelected && (
                              <div className="check-indicator">
                                <Check size={14} />
                              </div>
                            )}
                          </div>
                          {opt.sublabel && <div className="card-sublabel">{opt.sublabel}</div>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }

            // 5. Single-Select Pills
            if (q.type === 'pills') {
              return (
                <div key={q.id} className="audit-q-block">
                  <label className="q-label">{q.label}</label>
                  <div className="pills-flex">
                    {q.options.map((opt) => {
                      const isSelected = val === opt.value;
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          className={`pill-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectOption(q.id, opt.value)}
                        >
                          {isSelected && <Check size={14} className="text-primary" />}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {q.id === 'state' && val === 'OTHER' && (
                    <div className="animate-fade-in" style={{ marginTop: '0.75rem', maxWidth: '300px' }}>
                      <label className="form-label text-xs">Choose your US state:</label>
                      <select
                        className="form-input text-sm"
                        value={answers.other_state || ''}
                        onChange={(e) => handleSelectOption('other_state', e.target.value)}
                      >
                        <option value="">Select state...</option>
                        {OTHER_US_STATES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            }

            // 6. Multi-Select Pills
            if (q.type === 'multi-pills') {
              const selectedList = Array.isArray(val) ? val : [];
              return (
                <div key={q.id} className="audit-q-block">
                  <label className="q-label">{q.label}</label>
                  {q.id === 'active_subscriptions' && (
                    <div className="quick-pick-chips" style={{ marginBottom: '0.65rem' }}>
                      <span className="text-xs text-muted" style={{ alignSelf: 'center', marginRight: '0.25rem' }}>
                        Quick bundles:
                      </span>
                      {SUBSCRIPTION_BUNDLE_PRESETS.map((preset) => {
                        const allActive = preset.keys.every((k) => selectedList.includes(k));
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            className={`quick-pick-chip${allActive ? ' active' : ''}`}
                            onClick={() => {
                              setAnswers((prev) => {
                                const cur = (Array.isArray(prev[q.id]) ? prev[q.id] : []).filter((v) => v !== 'none');
                                const next = allActive
                                  ? cur.filter((v) => !preset.keys.includes(v))
                                  : Array.from(new Set([...cur, ...preset.keys]));
                                return { ...prev, [q.id]: next.length === 0 ? ['none'] : next };
                              });
                            }}
                          >
                            {allActive ? '✓ ' : '+ '}{preset.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="pills-flex">
                    {q.options.map((opt) => {
                      const isSelected = selectedList.includes(opt.value);
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          className={`pill-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectOption(q.id, opt.value, true)}
                        >
                          {isSelected && <Check size={14} className="text-primary" />}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>

        {/* ── Wizard Navigation Controls ── */}
        <div className="wizard-nav-footer">
          <button
            type="button"
            onClick={handleBack}
            disabled={currentStepIndex === 0}
            className="button secondary small-btn"
          >
            <ChevronLeft size={16} /> Back
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="button small-btn flex items-center gap-2"
          >
            {currentStepIndex === AUDIT_STEPS.length - 1 ? (
              <>
                See Matched Discounts &amp; Bonuses <Sparkles size={16} />
              </>
            ) : (
              <>
                Next ({currentStepIndex + 1}/{AUDIT_STEPS.length}) <ChevronRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── Secondary Route to Standard Device Form ── */}
      {onSwitchToStandardIntake && (
        <div className="text-center mt-4">
          <button
            type="button"
            onClick={onSwitchToStandardIntake}
            className="text-xs text-muted hover:text-primary transition-colors inline-flex items-center gap-1.5"
          >
            <Smartphone size={13} /> Need device setup, repair, or consulting intake instead? Switch to standard intake form
          </button>
        </div>
      )}
    </div>
  );
}
