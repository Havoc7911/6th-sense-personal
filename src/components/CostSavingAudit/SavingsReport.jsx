import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  Lock,
  Unlock,
  CheckCircle2,
  Copy,
  Check,
  Key,
  ExternalLink,
  Sparkles,
  Printer,
  Gift,
  Video,
  CreditCard,
  ChevronLeft,
  FileCheck,
} from 'lucide-react';
import { calculateAuditSavings } from '../../lib/auditSchema';
import {
  insertTicket,
  updateTicketInfo,
  insertTicketEvent,
  generateCostSavingAuditPrint,
} from '../../api/data';
import { fetchAuditPrograms, AUDIT_PILLARS } from '../../lib/auditPrograms';
import { loadAuditPortalSettings } from '../../lib/auditCatalogSeed';
import { generateTicketCode } from '../../lib/ticketCode';
import { formatPhone } from '../../lib/formatPhone';
import { getSupabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext.jsx';
import EmbeddedScheduler from './EmbeddedScheduler';
import './AuditWizard.css';

export default function SavingsReport({
  answers,
  programs: propPrograms = null,
  initialPaidUnlock = false,
  initialTicketCode = '',
  onEditAnswers = null,
  onActionRequested = null,
}) {
  const { user } = useAuth();
  const auditSettings = useMemo(() => loadAuditPortalSettings(), []);
  const serviceFee = Number(auditSettings.auditServicePrice) || 35;

  const [auditPrograms, setAuditPrograms] = useState(propPrograms || []);
  const [leadForm, setLeadForm] = useState({
    name: user?.user_metadata?.full_name || '',
    email: user?.email || '',
    phone: '',
  });
  const [submittingMode, setSubmittingMode] = useState(''); // '' | 'meet' | 'direct_pay'
  const [createdTicket, setCreatedTicket] = useState(
    initialTicketCode ? { id: null, code: initialTicketCode } : null
  );
  const [flowStage, setFlowStage] = useState(() =>
    initialPaidUnlock ? 'unlocked_report' : 'teaser'
  ); // 'teaser' | 'meet_booking' | 'direct_pay_checkout' | 'unlocked_report'
  const [paymentMethodChoice, setPaymentMethodChoice] = useState('card_checkout');
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    if (Array.isArray(propPrograms) && propPrograms.length > 0) {
      setAuditPrograms(propPrograms);
      return;
    }
    fetchAuditPrograms().then(setAuditPrograms).catch(() => {});
  }, [propPrograms]);

  const screening = useMemo(
    () => calculateAuditSavings(answers, auditPrograms, auditSettings),
    [answers, auditPrograms, auditSettings]
  );

  const {
    matchedPrograms,
    runnerUpAlternatives,
    unlockedReferralMatches,
    lockedTeaserMatches,
    breakdown,
    totalMonthlyRecurring,
    totalAnnualRecurring,
    totalUpfrontAndHardware,
    totalFirstYearImpact,
  } = screening;

  const handleCopyText = (key, text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedCode(key);
    setTimeout(() => setCopiedCode(''), 2200);
  };

  const handlePrintFullReport = (codeOverride = null) => {
    const code = codeOverride || createdTicket?.code || 'PAID-UNLOCK';
    const reportTicket = {
      id: createdTicket?.id || null,
      ticket_code: code,
      name: leadForm.name || 'Valued Client',
      client: leadForm.name || 'Valued Client',
      email: leadForm.email || '',
      phone: leadForm.phone || '',
      service: 'cost-saving-audit',
      intake: {
        auditAnswers: answers,
        breakdown,
        matchedPrograms,
        totalAnnual: totalFirstYearImpact,
        totalMonthly: totalMonthlyRecurring,
        totalAnnualRecurring,
        totalUpfrontAndHardware,
        reportUnlocked: true,
      },
    };
    generateCostSavingAuditPrint(
      reportTicket,
      {
        answers,
        breakdown,
        matchedPrograms,
        totalAnnual: totalFirstYearImpact,
        totalMonthly: totalMonthlyRecurring,
        totalAnnualRecurring,
        totalUpfrontAndHardware,
      },
      auditPrograms
    );
  };

  /**
   * Creates the real Service Ticket in `tickets` (so it appears directly in the
   * Tech Portal Service Queue) and dispatches magic-link + confirmation email.
   */
  const createAuditServiceTicket = async (mode = 'meet_consultation') => {
    const cleanName = leadForm.name.trim();
    const cleanEmail = leadForm.email.trim().toLowerCase();
    const cleanPhone = leadForm.phone.trim();

    if (!cleanName || !cleanEmail) {
      throw new Error('Please enter your name and email address above to continue.');
    }

    if (createdTicket?.code && createdTicket?.id) {
      return createdTicket;
    }

    const ticketCode = createdTicket?.code || generateTicketCode();
    const summaryLines = [
      `--- Cost-Saving Audit v2 Screening (${mode === 'direct_pay' ? 'Direct Pay — No Meeting' : 'Google Meet Consultation'}) ---`,
      `State: ${answers.state || 'PA'} | Lines: ${answers.lines_count || 1} | Carrier: ${answers.current_carrier || 'Unspecified'}`,
      `Ongoing Monthly Savings: $${totalMonthlyRecurring.toFixed(0)}/mo ($${totalAnnualRecurring.toLocaleString()}/yr)`,
      `Immediate Bonuses & Hardware Subsidies: +$${totalUpfrontAndHardware.toLocaleString()}`,
      `Matched Programs (${matchedPrograms.length}):`,
      ...matchedPrograms.map(
        (m) => `• [${m.program_code}] ${m.name} — ${m.benefit_amount} (${m.matchReason})`
      ),
    ];

    // Collect required client verification docs across matched programs
    const docSet = new Set();
    matchedPrograms.forEach((m) => {
      (m.required_client_docs || []).forEach((d) => docSet.add(d));
    });
    const suggestedResources = Array.from(docSet).map((docName, idx) => ({
      id: `res-audit-${idx + 1}`,
      code: `RES-${idx + 1}`,
      name: docName,
      category: 'Document / ID',
      assignedTo: cleanName,
      status: 'Needed',
    }));

    let insertedRow = null;
    if (isSupabaseConfigured()) {
      insertedRow = await insertTicket({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || 'Not provided',
        job_type: 'cost-saving-audit',
        service: 'cost-saving-audit',
        device_type: 'None / Consulting',
        brand: 'N/A',
        os: 'N/A',
        provider: answers.current_carrier || null,
        snap_medicaid:
          Array.isArray(answers.assistance_programs) &&
          answers.assistance_programs.some((a) => ['snap', 'medicaid'].includes(a))
            ? 'yes'
            : 'no',
        notes: summaryLines.join('\n'),
        status: mode === 'direct_pay' ? 'Needs Authorization' : 'Pending',
        invoice_status:
          mode === 'direct_pay'
            ? `Awaiting $${serviceFee} Direct Report Unlock Payment`
            : 'Pending Google Meet Consultation',
        estimate_amount: serviceFee,
        priority: 'Normal',
        ticket_code: ticketCode,
        intake: {
          hasDevices: false,
          deviceType: 'None / Consulting',
          fulfillmentMode: mode,
          auditAnswers: answers,
          totalMonthly: totalMonthlyRecurring,
          totalAnnual: totalFirstYearImpact,
          totalAnnualRecurring,
          totalUpfrontAndHardware,
          breakdown,
          matchedProgramCodes: matchedPrograms.map((m) => m.program_code),
          matchedProgramsSnapshot: matchedPrograms,
          runnerUpSnapshot: runnerUpAlternatives,
          resources: suggestedResources,
          reportUnlocked: false,
          submittedAt: new Date().toISOString(),
        },
      });

      // Dispatch magic link for passwordless Client Portal access
      try {
        const sb = getSupabase();
        if (sb?.auth?.signInWithOtp) {
          await sb.auth.signInWithOtp({
            email: cleanEmail,
            options: {
              emailRedirectTo: `${window.location.origin}/portal?email=${encodeURIComponent(cleanEmail)}&code=${encodeURIComponent(ticketCode)}`,
              data: { ticket_code: ticketCode, full_name: cleanName },
            },
          });
        }
      } catch {
        // non-fatal OTP rate-limit notice
      }
    }

    // Dispatch summary confirmation email
    fetch('/api/send-audit-confirmation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        ticketCode,
        totalAnnual: totalFirstYearImpact,
        totalMonthly: totalMonthlyRecurring,
        breakdown,
      }),
    }).catch(() => {});

    const ticketRef = { id: insertedRow?.id || null, code: ticketCode, raw: insertedRow };
    setCreatedTicket(ticketRef);
    if (onActionRequested) onActionRequested(ticketCode);
    return ticketRef;
  };

  // Flow 1: Primary Button "Get Discounts and Benefits" -> Creates Ticket + Opens Google Meet Scheduler
  const handleGetDiscountsAndBenefits = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setSubmittingMode('meet');
    try {
      await createAuditServiceTicket('meet_consultation');
      setFlowStage('meet_booking');
      window.scrollTo({ top: 100, behavior: 'smooth' });
    } catch (err) {
      setError(err?.message || 'Could not create service ticket. Please check your details.');
    } finally {
      setSubmittingMode('');
    }
  };

  // Flow 2: Direct-Pay Link -> Creates Ticket + Opens Direct-Pay Instant Unlock Checkout
  const handleStartDirectPay = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setSubmittingMode('direct_pay');
    try {
      await createAuditServiceTicket('direct_pay');
      setFlowStage('direct_pay_checkout');
      window.scrollTo({ top: 100, behavior: 'smooth' });
    } catch (err) {
      setError(err?.message || 'Please enter your Name and Email first so we can create your ticket and deliver your report.');
    } finally {
      setSubmittingMode('');
    }
  };

  // Complete Direct-Pay & Unlock Full Unredacted Report Immediately (No Meeting Required)
  const handleCompleteDirectPaymentUnlock = async (e) => {
    e.preventDefault();
    setProcessingPayment(true);
    setError('');
    try {
      const nowIso = new Date().toISOString();
      const payLabel =
        paymentMethodChoice === 'card_checkout'
          ? 'Online Card / Checkout'
          : paymentMethodChoice === 'paypal'
            ? 'PayPal'
            : paymentMethodChoice === 'cashapp'
              ? 'Cash App'
              : 'Venmo';

      if (createdTicket?.id && isSupabaseConfigured()) {
        const currentIntake = createdTicket.raw?.intake || {
          auditAnswers: answers,
          breakdown,
          matchedProgramsSnapshot: matchedPrograms,
        };
        await updateTicketInfo(createdTicket.id, {
          status: 'Authorized',
          accepted_at: nowIso,
          invoice_status: 'Paid — Full Audit Report Unlocked (No Meeting)',
          invoice_items: [
            {
              description: 'Cost-Saving Audit — Full Report & Step-by-Step Benefit Playbook (Direct Unlock)',
              qty: 1,
              price: `$${serviceFee.toFixed(2)}`,
            },
            {
              __isPayment: true,
              name: leadForm.name.trim(),
              paymentType: payLabel,
              account: paymentRefInput.trim() || 'Online Instant Unlock',
              amount: `${serviceFee.toFixed(2)}`,
              date: nowIso,
            },
          ],
          intake: {
            ...currentIntake,
            fulfillmentMode: 'direct_pay_no_meeting',
            reportUnlocked: true,
            reportUnlockedAt: nowIso,
            directPayment: {
              amount: serviceFee,
              method: payLabel,
              reference: paymentRefInput.trim() || 'Confirmed Online',
              paidAt: nowIso,
            },
          },
        }).catch(() => {});

        await insertTicketEvent(
          createdTicket.id,
          'Payment',
          `💳 Direct Audit Report Payment ($${serviceFee}) confirmed via ${payLabel}${paymentRefInput ? ` (Ref: ${paymentRefInput.trim()})` : ''}. Full unredacted report unlocked immediately without a meeting.`,
          'Paid',
          {
            amount: serviceFee,
            paymentMethod: payLabel,
            reference: paymentRefInput.trim(),
          },
          true
        ).catch(() => {});
      }

      setFlowStage('unlocked_report');
      window.scrollTo({ top: 80, behavior: 'smooth' });
    } catch (err) {
      setError(err?.message || 'Could not finalize payment confirmation.');
    } finally {
      setProcessingPayment(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 3: FULL UNLOCKED REPORT (NO MEETING REQUIRED — PAID DIRECTLY)
  // ═══════════════════════════════════════════════════════════════════════════
  if (flowStage === 'unlocked_report') {
    return (
      <div className="savings-report-container animate-fade-in">
        <div className="glass-panel p-6 sm:p-8 mb-6 border border-emerald-500/40">
          <div className="flex items-start justify-between flex-wrap gap-4 pb-4 border-b border-white/10">
            <div>
              <span className="hero-eyebrow" style={{ background: 'rgba(52,211,153,0.16)', borderColor: 'rgba(52,211,153,0.4)', color: '#34D399' }}>
                <Unlock size={12} style={{ display: 'inline', marginRight: '5px', verticalAlign: '-1px' }} />
                Full Report Unlocked · Ticket {createdTicket?.code || 'CONFIRMED'}
              </span>
              <h2 className="text-2xl font-bold text-white m-0 mt-1">
                Your Complete Cost-Saving &amp; Benefits Action Plan
              </h2>
              <p className="text-xs text-muted mt-1">
                Every matched subsidy, carrier rate cut, bundle consolidation, and referral bonus is unlocked below. You can also access this anytime in your Client Portal.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                className="button small-btn flex items-center gap-2"
                onClick={() => handlePrintFullReport()}
              >
                <Printer size={15} /> Print / Save Full PDF Report
              </button>
              <a
                href={`/portal?email=${encodeURIComponent(leadForm.email || '')}${createdTicket?.code ? `&code=${encodeURIComponent(createdTicket.code)}` : ''}`}
                className="button secondary small-btn flex items-center gap-1.5"
              >
                Client Portal <ExternalLink size={14} />
              </a>
            </div>
          </div>

          <div className="dual-bucket-grid mt-5">
            <div className="bucket-stat-box emerald">
              <span className="bucket-eyebrow">Ongoing Monthly Savings</span>
              <div className="bucket-main-val">
                ${Math.round(totalMonthlyRecurring).toLocaleString()}
                <span className="bucket-unit">/mo</span>
              </div>
              <span className="bucket-sub">
                ${totalAnnualRecurring.toLocaleString()}/year recurring bill reduction
              </span>
            </div>
            <div className="bucket-stat-box orange">
              <span className="bucket-eyebrow">Immediate Bonuses &amp; Device Subsidies</span>
              <div className="bucket-main-val orange">
                +${totalUpfrontAndHardware.toLocaleString()}
              </div>
              <span className="bucket-sub">
                One-time referral payouts, utility grants &amp; carrier device payoffs
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {matchedPrograms.map((prog) => (
            <div key={prog.id} className="category-savings-card" style={{ borderLeft: '3px solid #34D399' }}>
              <div className="category-header-row">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="step-counter-badge" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                      {AUDIT_PILLARS[prog.pillar] || prog.pillar}
                    </span>
                    <span className="text-xs font-mono text-muted">{prog.program_code}</span>
                  </div>
                  <h4 className="category-title text-lg">{prog.name}</h4>
                  <p className="category-insight" style={{ color: '#E2E8F0' }}>
                    <strong>Why You Qualify:</strong> {prog.matchReason}
                  </p>
                  {prog.description && (
                    <p className="text-xs text-muted mt-1.5 leading-relaxed">{prog.description}</p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                    {prog.verification_channel && (
                      <span className="pill-btn" style={{ padding: '3px 10px', fontSize: '0.73rem', cursor: 'default' }}>
                        <FileCheck size={12} className="text-primary" /> Verify via: <strong>{prog.verification_channel}</strong>
                      </span>
                    )}
                    {Array.isArray(prog.required_client_docs) &&
                      prog.required_client_docs.map((doc, i) => (
                        <span key={i} className="pill-btn" style={{ padding: '3px 10px', fontSize: '0.73rem', cursor: 'default' }}>
                          📄 {doc}
                        </span>
                      ))}
                  </div>
                  {prog.tc_notes && (
                    <p className="text-xs text-muted italic mt-2">Note: {prog.tc_notes}</p>
                  )}

                  {(prog.referral_url || prog.promo_code) && (
                    <div className="mt-3 flex items-center gap-2 flex-wrap">
                      {prog.referral_url && (
                        <a
                          href={prog.referral_url}
                          target="_blank"
                          rel="noreferrer"
                          className="button small-btn flex items-center gap-1.5"
                          style={{ padding: '0.42rem 0.9rem', fontSize: '0.78rem' }}
                        >
                          Open Official Claim / Referral Link <ExternalLink size={13} />
                        </a>
                      )}
                      {prog.promo_code && (
                        <button
                          type="button"
                          className="button secondary small-btn flex items-center gap-1.5"
                          style={{ padding: '0.42rem 0.85rem', fontSize: '0.78rem' }}
                          onClick={() => handleCopyText(prog.id, prog.promo_code)}
                        >
                          {copiedCode === prog.id ? <Check size={13} /> : <Copy size={13} />}
                          Code: <strong className="font-mono">{prog.promo_code}</strong>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="text-right pl-3">
                  <span className="category-amount-annual">{prog.benefit_amount}</span>
                  <span className="category-amount-monthly">{prog.timeframe}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 2A: GOOGLE MEET BOOKING SCREEN (AFTER CLICKING "GET DISCOUNTS AND BENEFITS")
  // ═══════════════════════════════════════════════════════════════════════════
  if (flowStage === 'meet_booking' && createdTicket) {
    return (
      <div className="report-success-panel glass-panel animate-fade-in p-6 sm:p-8">
        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 mb-3">
            <CheckCircle2 size={32} />
          </div>
          <h2 className="text-2xl font-bold text-white m-0">
            Service Ticket Created — Book Your Google Meet Call
          </h2>
          <p className="text-muted text-sm max-w-lg mx-auto mt-1">
            Pick a time on the embedded calendar below so we can review your{' '}
            <strong className="text-white">{matchedPrograms.length} matched programs</strong>, answer questions, and process payment during your call.
          </p>
        </div>

        <div className="glass-panel p-4 mb-5 border border-emerald-500/30 bg-emerald-500/5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <div>
              <span className="text-xs text-muted block uppercase tracking-wider font-semibold">
                Assigned Service Ticket
              </span>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xl font-bold font-mono text-primary">
                  {createdTicket.code}
                </span>
                <button
                  type="button"
                  className="button secondary small-btn"
                  style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                  onClick={() => handleCopyText('ticket', createdTicket.code)}
                >
                  {copiedCode === 'ticket' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedCode === 'ticket' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
            <div>
              <span className="text-xs text-muted block uppercase tracking-wider font-semibold">
                Portal Login Sent
              </span>
              <div className="flex items-center gap-2 mt-1 text-xs text-gray-200">
                <Key size={14} className="text-emerald-400" />
                <span>
                  Magic link dispatched to <strong className="text-white">{leadForm.email}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        <EmbeddedScheduler
          user={leadForm}
          ticketId={createdTicket.id}
          ticketCode={createdTicket.code}
        />

        {/* Option to skip waiting for the meeting & pay right now for immediate full report */}
        <div className="text-center mt-5 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => setFlowStage('direct_pay_checkout')}
            className="text-xs text-sky-400 hover:text-primary underline font-semibold inline-flex items-center gap-1.5"
          >
            <CreditCard size={14} /> Want the full report right now without waiting for a meeting? Pay ${serviceFee} &amp; unlock immediately →
          </button>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 2B: DIRECT PAYMENT & INSTANT REPORT UNLOCK (NO MEETING REQUIRED)
  // ═══════════════════════════════════════════════════════════════════════════
  if (flowStage === 'direct_pay_checkout' && createdTicket) {
    const checkoutUrl = auditSettings.directPayCheckoutUrl
      ? `${auditSettings.directPayCheckoutUrl}${auditSettings.directPayCheckoutUrl.includes('?') ? '&' : '?'}client_reference_id=${encodeURIComponent(createdTicket.code)}&prefilled_email=${encodeURIComponent(leadForm.email)}`
      : '';

    return (
      <div className="savings-report-container animate-fade-in">
        <div className="lead-capture-card">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <button
              type="button"
              className="button secondary small-btn"
              onClick={() => setFlowStage('teaser')}
            >
              <ChevronLeft size={15} /> Back to Summary
            </button>
            <span className="step-counter-badge">
              Ticket #{createdTicket.code} · Instant Unlock
            </span>
          </div>

          <h2 className="text-xl font-bold text-white mb-1 flex items-center gap-2">
            <CreditCard size={22} className="text-primary" /> Pay ${serviceFee} &amp; Unlock Full Report Immediately
          </h2>
          <p className="text-xs text-muted mb-5 leading-relaxed">
            No phone or video meeting required. Complete your ${serviceFee} flat audit fee below to unlock all{' '}
            <strong className="text-white">{matchedPrograms.length} unredacted programs</strong>, verification links, stacking instructions, and printable PDF action plan right now.
          </p>

          {error && (
            <div className="p-3 bg-red-900/30 border border-red-500/40 text-red-200 text-xs rounded mb-4">
              {error}
            </div>
          )}

          {/* External One-Click Payment Links (if configured in Tech Portal Settings) */}
          {(checkoutUrl ||
            auditSettings.paypalMeUrl ||
            auditSettings.cashAppHandle ||
            auditSettings.venmoHandle) && (
            <div className="glass-panel p-4 mb-5 border border-white/10">
              <span className="text-xs uppercase tracking-wider font-bold text-muted block mb-2.5">
                Step 1: Send ${serviceFee} Audit Fee Using Your Preferred Payment Option
              </span>
              <div className="flex flex-wrap gap-2.5">
                {checkoutUrl && (
                  <a
                    href={checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setPaymentMethodChoice('card_checkout')}
                    className="button small-btn flex items-center gap-1.5"
                  >
                    <CreditCard size={14} /> Pay ${serviceFee} by Card / Stripe <ExternalLink size={13} />
                  </a>
                )}
                {auditSettings.paypalMeUrl && (
                  <a
                    href={auditSettings.paypalMeUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setPaymentMethodChoice('paypal')}
                    className="button secondary small-btn flex items-center gap-1.5"
                  >
                    PayPal (${serviceFee}) <ExternalLink size={13} />
                  </a>
                )}
                {auditSettings.cashAppHandle && (
                  <a
                    href={`https://cash.app/${auditSettings.cashAppHandle.replace(/^\$/, '$')}/${serviceFee}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setPaymentMethodChoice('cashapp')}
                    className="button secondary small-btn flex items-center gap-1.5"
                  >
                    Cash App ({auditSettings.cashAppHandle}) <ExternalLink size={13} />
                  </a>
                )}
                {auditSettings.venmoHandle && (
                  <a
                    href={`https://venmo.com/${auditSettings.venmoHandle.replace(/^@/, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setPaymentMethodChoice('venmo')}
                    className="button secondary small-btn flex items-center gap-1.5"
                  >
                    Venmo ({auditSettings.venmoHandle}) <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleCompleteDirectPaymentUnlock}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              <div className="form-group mb-0">
                <label className="form-label text-xs">Payment Method Used</label>
                <select
                  className="form-input text-sm"
                  value={paymentMethodChoice}
                  onChange={(e) => setPaymentMethodChoice(e.target.value)}
                >
                  <option value="card_checkout">Credit / Debit Card (${serviceFee}.00)</option>
                  <option value="paypal">PayPal (${serviceFee}.00)</option>
                  <option value="cashapp">Cash App (${serviceFee}.00)</option>
                  <option value="venmo">Venmo (${serviceFee}.00)</option>
                </select>
              </div>
              <div className="form-group mb-0">
                <label className="form-label text-xs">
                  Payment Confirmation / Handle / Last 4 Digits *
                </label>
                <input
                  type="text"
                  required
                  className="form-input text-sm"
                  placeholder="e.g. Receipt #, @handle, or Card last 4"
                  value={paymentRefInput}
                  onChange={(e) => setPaymentRefInput(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={processingPayment}
              className="button w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2"
            >
              <Unlock size={16} />
              {processingPayment
                ? 'Unlocking Your Full Report...'
                : `Confirm $${serviceFee} Payment & Unlock Full Report Immediately`}
            </button>
          </form>

          <div className="text-center mt-4">
            <button
              type="button"
              onClick={() => setFlowStage('meet_booking')}
              className="text-xs text-muted hover:text-primary underline"
            >
              Prefer to discuss on a Google Meet call first before paying? Switch to Google Meet booking →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 1: INITIAL TEASER SUMMARY + IMMEDIATELY UNLOCKED REFERRAL LINKS
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="savings-report-container animate-fade-in">
      {/* ── Dual-Bucket Hero Summary Card ── */}
      <div className="savings-hero-card">
        <div className="flex justify-between items-center flex-wrap gap-2 mb-2">
          {onEditAnswers ? (
            <button
              type="button"
              onClick={onEditAnswers}
              className="text-xs text-muted hover:text-white inline-flex items-center gap-1"
            >
              <ChevronLeft size={14} /> Edit Answers
            </button>
          ) : (
            <span />
          )}
          <span className="hero-eyebrow" style={{ marginBottom: 0 }}>
            <Sparkles size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} />
            {matchedPrograms.length} Qualified Programs Found ({answers.state || 'PA'})
          </span>
          <span />
        </div>

        <div className="dual-bucket-grid mt-4">
          <div className="bucket-stat-box emerald">
            <span className="bucket-eyebrow">Ongoing Monthly Bill Cuts</span>
            <div className="bucket-main-val">
              ${Math.round(totalMonthlyRecurring).toLocaleString()}
              <span className="bucket-unit">/mo</span>
            </div>
            <span className="bucket-sub">
              <strong>${totalAnnualRecurring.toLocaleString()}/yr</strong> recurring rate &amp; bundle savings
            </span>
          </div>

          <div className="bucket-stat-box orange">
            <span className="bucket-eyebrow">Immediate Cash &amp; Device Subsidies</span>
            <div className="bucket-main-val orange">
              +${totalUpfrontAndHardware.toLocaleString()}
            </div>
            <span className="bucket-sub">
              Instant fintech referral bonuses, utility grants &amp; phone buyouts
            </span>
          </div>
        </div>

        <p className="hero-subtext" style={{ marginTop: '1rem' }}>
          Combined Year-1 Value: <strong style={{ color: '#F8FAFC' }}>${totalFirstYearImpact.toLocaleString()}</strong> across verified subsidies, service-agreement hardware deals, bundles, and new-user bonuses.
        </p>
      </div>

      {/* ── UNLOCKED IMMEDIATELY: Referral Bonus Links (SoFi, Cash App, PayPal, Chime, Venmo, Instacart, Uber, Samsung Wallet) ── */}
      {unlockedReferralMatches.length > 0 && (
        <div className="report-category-list">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <h3 className="text-sm font-bold text-emerald-400 uppercase tracking-wider m-0 flex items-center gap-2">
              <Gift size={16} /> Unlocked Instant Referral Bonuses — Claim Free Right Now ({unlockedReferralMatches.length})
            </h3>
            <span className="text-xs text-muted">
              No fee required — direct new-user referral links unlocked immediately
            </span>
          </div>

          <div className="referral-unlocked-grid">
            {unlockedReferralMatches.map((refProg) => (
              <div key={refProg.id} className="referral-unlocked-card">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="referral-bonus-pill">{refProg.benefit_amount}</span>
                    <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                      <Unlock size={12} /> Unlocked
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-white m-0 leading-snug">
                    {refProg.name}
                  </h4>
                  <p className="text-xs text-muted mt-1.5 leading-relaxed">
                    {refProg.description || refProg.matchReason}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center gap-2 flex-wrap">
                  {refProg.referral_url ? (
                    <a
                      href={refProg.referral_url}
                      target="_blank"
                      rel="noreferrer"
                      className="button small-btn flex-1 flex items-center justify-center gap-1.5"
                      style={{ padding: '0.48rem 0.85rem', fontSize: '0.78rem' }}
                    >
                      Claim Bonus <ExternalLink size={13} />
                    </a>
                  ) : (
                    <span className="text-xs text-muted italic">
                      Link provided in portal
                    </span>
                  )}

                  {refProg.promo_code && (
                    <button
                      type="button"
                      className="button secondary small-btn flex items-center gap-1"
                      style={{ padding: '0.45rem 0.75rem', fontSize: '0.75rem' }}
                      onClick={() => handleCopyText(refProg.id, refProg.promo_code)}
                      title="Copy referral promo code"
                    >
                      {copiedCode === refProg.id ? <Check size={12} /> : <Copy size={12} />}
                      <span className="font-mono">{refProg.promo_code}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── GENERAL SUMMARY TEASER: Locked Subsidies, Device Agreements, Student/First-Responder & Bundles ── */}
      <div className="report-category-list">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <h3 className="text-xs font-bold text-gray-200 uppercase tracking-wider m-0 flex items-center gap-1.5">
            <Lock size={14} className="text-primary" /> Matched Discounts, Subsidies &amp; Bundles Summary ({lockedTeaserMatches.length})
          </h3>
          <span className="text-xs text-muted">
            Exact provider playbooks &amp; enrollment steps unlocked upon service booking or payment
          </span>
        </div>

        {lockedTeaserMatches.length === 0 ? (
          <div className="glass-panel p-5 text-muted text-sm text-center">
            Your core monthly subscriptions are already lean! Claim your unlocked referral bonuses above, or book a review for custom bill negotiation.
          </div>
        ) : (
          lockedTeaserMatches.map((item) => {
            const isRecurring = item.value_bucket === 'recurring_monthly';
            const mainAmount = isRecurring
              ? `+$${Math.round(item.monthlySavings * 12).toLocaleString()}/yr`
              : `+$${(item.oneTimeCash + item.hardwareSubsidy).toLocaleString()}`;
            const subAmount = isRecurring
              ? `~$${Math.round(item.monthlySavings)}/mo ongoing`
              : item.value_bucket === 'hardware_subsidy'
                ? 'Device Subsidy / Payoff'
                : 'Annual / One-Time Grant';

            return (
              <div key={item.id} className="category-savings-card">
                <div className="category-header-row">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="step-counter-badge" style={{ fontSize: '0.66rem', padding: '2px 8px' }}>
                        {AUDIT_PILLARS[item.pillar] || item.pillar}
                      </span>
                      <span className="text-xs text-amber-400/90 inline-flex items-center gap-1 font-medium">
                        <Lock size={11} /> Provider &amp; Steps Locked
                      </span>
                    </div>
                    <h4 className="category-title">{item.public_teaser_title || item.category}</h4>
                    <p className="category-insight">{item.teaserSummary}</p>
                  </div>
                  <div className="text-right pl-3">
                    <span className="category-amount-annual">{mainAmount}</span>
                    <span className="category-amount-monthly">{subAmount}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── CONVERSION CARD: "Get Discounts and Benefits" (Ticket + Google Meet) OR Direct Pay Without Meeting ── */}
      <form onSubmit={handleGetDiscountsAndBenefits} className="lead-capture-card mt-8">
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck size={22} className="text-primary" />
          <h3 className="text-lg font-bold text-white m-0">
            Ready to Claim Your Matched Discounts &amp; Subsidies?
          </h3>
        </div>
        <p className="text-xs text-muted mb-5 leading-relaxed">
          Enter your contact details below to open your service ticket. Book a quick{' '}
          <strong className="text-white">Google Meet call</strong> to review your benefits and take payment (${serviceFee} flat {auditSettings.auditContingencyLabel}), or pay directly to unlock the full report right away without a meeting.
        </p>

        {error && (
          <div className="p-3 bg-red-900/30 border border-red-500/40 text-red-200 text-xs rounded mb-4 animate-fade-in">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
          <div className="form-group mb-0">
            <label className="form-label text-xs">Your Full Name *</label>
            <input
              type="text"
              className="form-input text-sm"
              placeholder="e.g. Alex Morgan"
              value={leadForm.name}
              onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Email Address *</label>
            <input
              type="email"
              className="form-input text-sm"
              placeholder="alex@example.com"
              value={leadForm.email}
              onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
              required
            />
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Mobile Phone (Optional)</label>
            <input
              type="tel"
              className="form-input text-sm"
              placeholder="(724) 555-0199"
              value={leadForm.phone}
              onChange={(e) =>
                setLeadForm({ ...leadForm, phone: formatPhone(e.target.value) })
              }
            />
          </div>
        </div>

        {/* Primary CTA requested by user: "Get Discounts and Benefits" */}
        <button
          type="submit"
          disabled={Boolean(submittingMode)}
          className="button w-full py-3.5 text-base font-bold flex items-center justify-center gap-2"
        >
          <Video size={18} />
          {submittingMode === 'meet'
            ? 'Creating Service Ticket & Opening Google Meet Calendar...'
            : 'Get Discounts and Benefits'}
          <ArrowRight size={17} />
        </button>

        {/* Secondary Direct-Pay Link (No Meeting Required) */}
        <div className="text-center mt-4 pt-3.5 border-t border-white/10">
          <button
            type="button"
            disabled={Boolean(submittingMode)}
            onClick={handleStartDirectPay}
            className="direct-pay-link-btn"
          >
            <CreditCard size={14} />
            {submittingMode === 'direct_pay'
              ? 'Preparing Instant Report Checkout...'
              : `Prefer no meeting? Pay $${serviceFee} & receive your full step-by-step report immediately →`}
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-xs text-muted mt-3">
          <Lock size={12} className="text-emerald-400" />
          <span>100% confidential · Serving PA, WV, MD &amp; remote clients nationwide.</span>
        </div>
      </form>
    </div>
  );
}
