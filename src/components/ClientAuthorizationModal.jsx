import { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  X,
  PenTool,
  Type,
  RotateCcw,
  FileCheck,
  ReceiptText,
  Target,
  CheckCircle,
  MessageSquare,
  Mail,
  Eye,
  Printer,
  Send,
  Smartphone,
} from 'lucide-react';
import {
  calculateInvoiceTotals,
  extractPaymentSchedule,
  computeRetainerAmount,
  computeMilestoneBreakdown,
} from '../lib/invoiceSchedule';
import { getTicketObjectives, getTicketResources } from '../lib/consultingSchema';
import { formatJobType } from '../lib/formatJobType';
import { generateInvoicePrint, sendSignedDocumentsEmail, sendClientSmsUpdate } from '../api/data';
import { generateConsultingActionPlanPrint } from '../lib/consultingExport';
import { formatPhone } from '../lib/formatPhone';
import { normalizePhoneE164, getTicketSmsConsent, SMS_CONSENT_DISCLOSURE_PORTAL } from '../lib/smsUtils';
import './PortalComponents.css';

export default function ClientAuthorizationModal({
  open,
  ticket = null,
  quote = null,
  mode = 'client-portal', // 'client-portal' | 'tech-assisted'
  onClose,
  onAuthorized,
  onRequestChanges = null,
}) {
  const isTechAssisted = mode === 'tech-assisted';
  const rawTarget = ticket || quote;
  const target = rawTarget
    ? {
        ...rawTarget,
        name: rawTarget.name || rawTarget.client || rawTarget.raw?.name || '',
        email: rawTarget.email || rawTarget.raw?.email || '',
        job_type: rawTarget.job_type || rawTarget.rawService || rawTarget.service || rawTarget.raw?.job_type || rawTarget.raw?.service || '',
        invoice_items: rawTarget.invoice_items || rawTarget.invoiceItems || rawTarget.raw?.invoice_items || [],
        estimate_amount: rawTarget.estimate_amount ?? rawTarget.raw?.estimate_amount ?? null,
        intake: rawTarget.intake?.rawIntake || rawTarget.raw?.intake || rawTarget.intake || {},
      }
    : null;
  const isQuote = Boolean(!ticket && quote);
  const defaultName = String(target?.name || '').trim();
  const defaultEmail = String(target?.email || '').trim();
  const defaultPhone = String(target?.phone || target?.raw?.phone || '').trim();
  const existingSmsConsent = getTicketSmsConsent(target);

  const [signedBy, setSignedBy] = useState(defaultName);
  const [signerEmail, setSignerEmail] = useState(defaultEmail);
  const [smsPhone, setSmsPhone] = useState(defaultPhone);
  const [authorizeSms, setAuthorizeSms] = useState(Boolean(existingSmsConsent.authorized));
  const [signatureType, setSignatureType] = useState(isTechAssisted ? 'drawn' : 'typed'); // 'typed' | 'drawn'
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [agreeScope, setAgreeScope] = useState(false);
  const [agreeElectronicSig, setAgreeElectronicSig] = useState(false);
  const [clientNotes, setClientNotes] = useState('');
  const [emailSignedInvoice, setEmailSignedInvoice] = useState(Boolean(defaultEmail));
  const [emailSignedActionPlan, setEmailSignedActionPlan] = useState(Boolean(defaultEmail));
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedResult, setCompletedResult] = useState(null);
  const [postEmailTo, setPostEmailTo] = useState(defaultEmail);
  const [sendingDocKind, setSendingDocKind] = useState('');
  const [postEmailStatus, setPostEmailStatus] = useState('');
  const [sendingSmsCopy, setSendingSmsCopy] = useState(false);

  const canvasRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const initEmail = String(target?.email || '').trim();
    const initPhone = String(target?.phone || target?.raw?.phone || '').trim();
    const smsCur = getTicketSmsConsent(target);
    setSignedBy(String(target?.name || '').trim());
    setSignerEmail(initEmail);
    setPostEmailTo(initEmail);
    setSmsPhone(formatPhone(initPhone) || initPhone);
    setAuthorizeSms(Boolean(smsCur.authorized));
    setEmailSignedInvoice(Boolean(initEmail));
    setEmailSignedActionPlan(Boolean(initEmail));
    setSignatureType(isTechAssisted ? 'drawn' : 'typed');
    setHasDrawnStroke(false);
    setIsDrawing(false);
    setAgreeScope(false);
    setAgreeElectronicSig(false);
    setClientNotes('');
    setErrorMsg('');
    setCompletedResult(null);
    setSendingDocKind('');
    setPostEmailStatus('');
    setSendingSmsCopy(false);
  }, [open, target?.id, isTechAssisted]);

  useEffect(() => {
    if (!open || signatureType !== 'drawn') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setHasDrawnStroke(false);
  }, [open, signatureType]);

  if (!open || !target) return null;

  const totals = ticket
    ? calculateInvoiceTotals(target.invoice_items || [])
    : {
        billableItems: quote?.estimate_amount
          ? [{ description: formatJobType(quote.service) || 'Quoted Service', qty: 1, price: `$${quote.estimate_amount}` }]
          : [],
        subtotal: Number(quote?.estimate_amount) || 0,
        hasHourly: false,
      };

  const paymentSchedule = ticket ? extractPaymentSchedule(target) : { retainer: { enabled: false }, milestones: [], paymentPlan: { enabled: false, schedule: [] } };
  const retainerAmount = ticket ? computeRetainerAmount(paymentSchedule, totals.subtotal) : 0;
  const milestoneBreakdown = ticket ? computeMilestoneBreakdown(paymentSchedule, totals.subtotal) : { rows: [] };
  const visibleObjectives = getTicketObjectives(target).filter((o) => o.clientVisible !== false);
  const resources = getTicketResources(target);

  const amountDisplay =
    totals.subtotal > 0
      ? `$${totals.subtotal.toFixed(2)}`
      : target.estimate_amount
        ? `$${Number(target.estimate_amount).toFixed(2)}`
        : totals.hasHourly
          ? 'Hourly / Per Estimate'
          : 'Per Approved Scope';

  const getPointerPos = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    setIsDrawing(true);
  };

  const handlePointerMove = (e) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    if (!hasDrawnStroke) setHasDrawnStroke(true);
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawnStroke(false);
  };

  const canSubmit =
    !submitting &&
    signedBy.trim().length >= 2 &&
    agreeScope &&
    agreeElectronicSig &&
    (signatureType === 'typed' || hasDrawnStroke);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (signedBy.trim().length < 2) {
      setErrorMsg('Please enter your full legal name to sign.');
      return;
    }
    if (signatureType === 'drawn' && !hasDrawnStroke) {
      setErrorMsg('Please draw your signature in the signature box or switch to Type Signature.');
      return;
    }
    if (!agreeScope || !agreeElectronicSig) {
      setErrorMsg('Please check both authorization consent boxes to continue.');
      return;
    }

    let signatureDataUrl = '';
    if (signatureType === 'drawn' && canvasRef.current) {
      signatureDataUrl = canvasRef.current.toDataURL('image/png');
    }

    setSubmitting(true);
    try {
      const resolvedEmail = (signerEmail || defaultEmail || '').trim().toLowerCase();
      const normalizedSmsPhone = normalizePhoneE164(smsPhone);
      const authPayload = {
        signedBy: signedBy.trim(),
        signedEmail: resolvedEmail,
        signatureType,
        typedSignature: signatureType === 'typed' ? signedBy.trim() : '',
        signatureDataUrl,
        authorizedAmount: amountDisplay,
        agreedTerms: true,
        clientNotes: clientNotes.trim(),
        emailSignedInvoice: Boolean(emailSignedInvoice && resolvedEmail),
        emailSignedActionPlan: Boolean(emailSignedActionPlan && resolvedEmail),
        recipientEmail: resolvedEmail,
        authorizeSms: Boolean(authorizeSms && normalizedSmsPhone),
        smsPhone: normalizedSmsPhone || smsPhone.trim(),
        ...(isTechAssisted
          ? {
              source: 'tech-portal',
              method: 'In-Person Digital Signature (Tech Portal)',
              authMethod: 'In-Person Digital Signature',
            }
          : {}),
      };
      const result = await onAuthorized(authPayload);
      setPostEmailTo(resolvedEmail);
      setCompletedResult({
        ticket: result?.ticket || {
          ...target,
          accepted_at: new Date().toISOString(),
          status: 'Authorized',
          intake: {
            ...(target.intake || {}),
            authorizationStatus: 'Authorized',
            clientAuthorization: result?.authorization || {
              authorizationId: 'CONFIRMED',
              signedBy: signedBy.trim(),
              signedEmail: resolvedEmail,
              signatureType,
              typedSignature: signatureType === 'typed' ? signedBy.trim() : '',
              signatureDataUrl,
              signedAt: new Date().toISOString(),
            },
          },
        },
        authorization: result?.authorization || null,
        signedDocuments: Array.isArray(result?.signedDocuments) ? result.signedDocuments : [],
        emailResult: result?.emailResult || null,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Could not complete authorization. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendPostEmail = async (kind) => {
    const recipient = String(postEmailTo || '').trim();
    if (!recipient) {
      setPostEmailStatus('Please enter an email address first.');
      return;
    }
    if (!completedResult?.ticket) return;
    setSendingDocKind(kind);
    setPostEmailStatus('');
    try {
      const sendInv = kind === 'invoice' || kind === 'both';
      const sendPlan = kind === 'action-plan' || kind === 'both';
      const res = await sendSignedDocumentsEmail({
        ticket: completedResult.ticket,
        to: recipient,
        sendInvoice: sendInv,
        sendActionPlan: sendPlan,
        logEvent: true,
        existingSignedDocs: completedResult.signedDocuments,
      });
      if (res?.success) {
        setPostEmailStatus(
          `✔ Emailed ${(res.documentsSent || []).join(' & ')} to ${res.sentTo}${res.provider === 'logged' ? ' (logged — configure RESEND_API_KEY in Vercel for live inbox delivery)' : ''}.`
        );
      } else {
        setPostEmailStatus(`Could not send email: ${res?.error || 'Unknown error'}`);
      }
    } catch (err) {
      setPostEmailStatus(`Could not send email: ${err?.message || 'Send failed'}`);
    } finally {
      setSendingDocKind('');
    }
  };

  return (
    <div className="auth-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="auth-modal-card animate-fade-in">
        <div className="auth-modal-header">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="dev-badge orange" style={{ fontFamily: 'var(--font-mono)' }}>
                {target.ticket_code || (isQuote ? 'INFO REQUEST' : 'SERVICE TICKET')}
              </span>
              <span className="dev-badge blue">
                {isTechAssisted ? 'In-Person Client Authorization' : 'Digital Authorization'}
              </span>
            </div>
            <h3 id="auth-modal-title" style={{ margin: 0, fontSize: '1.25rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldCheck size={20} style={{ color: '#34d399' }} />
              {completedResult ? 'Authorization Complete — Signed Copies Ready' : 'Review & Authorize Service'}
            </h3>
            <p className="text-xs text-muted" style={{ margin: '0.25rem 0 0 0' }}>
              {formatJobType(target.job_type || target.service) || 'Technology Support & Consulting'}
            </p>
          </div>
          <button
            type="button"
            className="slog-icon-btn"
            onClick={onClose}
            disabled={submitting}
            title="Close"
            aria-label="Close authorization modal"
          >
            <X size={16} />
          </button>
        </div>

        {completedResult ? (
          <div className="auth-modal-body">
            <div className="auth-docs-strip" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.55rem' }}>
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: '#6ee7b7' }}>
                <CheckCircle size={17} />
                Service Authorized &amp; Digitally Signed by {completedResult.authorization?.signedBy || signedBy}
              </div>
              <div className="text-xs text-muted">
                Authorization Ref:{' '}
                <strong style={{ color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                  {completedResult.authorization?.authorizationId || 'CONFIRMED'}
                </strong>
              </div>
              <div className="auth-docs-pills">
                <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>
                  ✔ Attached Files Updated ({completedResult.signedDocuments?.length || 2})
                </span>
                <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>✔ Service Event Log Updated</span>
                <span className="dev-badge blue" style={{ fontSize: '0.7rem' }}>✔ Client Portal Synced</span>
                {completedResult.emailResult?.success && (
                  <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>
                    ✔ Emailed to {completedResult.emailResult.sentTo}
                  </span>
                )}
              </div>
            </div>

            <div className="auth-sig-section">
              <div className="form-group" style={{ marginBottom: '0.65rem' }}>
                <label className="form-label text-xs" htmlFor="post-auth-email-to">
                  Email Signed Copies To
                </label>
                <div className="flex gap-2 flex-wrap">
                  <input
                    id="post-auth-email-to"
                    type="email"
                    className="form-input text-sm"
                    style={{ flex: '1 1 240px' }}
                    placeholder="client@example.com"
                    value={postEmailTo}
                    onChange={(e) => setPostEmailTo(e.target.value)}
                  />
                  <button
                    type="button"
                    className="button accept-btn small-btn"
                    disabled={Boolean(sendingDocKind) || !postEmailTo.trim()}
                    onClick={() => handleSendPostEmail('both')}
                  >
                    <Send size={13} />
                    {sendingDocKind === 'both' ? 'Sending Both...' : 'Email Both Signed Copies'}
                  </button>
                </div>
              </div>
              {postEmailStatus && (
                <div className="text-xs" style={{ color: postEmailStatus.startsWith('✔') ? '#6ee7b7' : '#fca5a5', marginTop: '0.35rem' }}>
                  {postEmailStatus}
                </div>
              )}
              {isTechAssisted && getTicketSmsConsent(completedResult.ticket).authorized && (
                <div style={{ marginTop: '0.65rem', paddingTop: '0.65rem', borderTop: '1px dashed rgba(191,219,254,0.16)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span className="text-xs text-muted">
                    <Smartphone size={12} style={{ verticalAlign: 'middle', marginRight: '0.3rem', color: '#6ee7b7' }} />
                    SMS Authorized ({getTicketSmsConsent(completedResult.ticket).phoneDisplay})
                  </span>
                  <button
                    type="button"
                    className="button secondary small-btn"
                    disabled={sendingSmsCopy}
                    onClick={async () => {
                      setSendingSmsCopy(true);
                      setPostEmailStatus('');
                      try {
                        const signedDocs = completedResult.signedDocuments || [];
                        const attachments = signedDocs
                          .filter((d) => d?.url)
                          .map((d) => ({ id: d.id, fileName: d.fileName, url: d.url }));
                        const code = completedResult.ticket?.ticket_code || '';
                        const res = await sendClientSmsUpdate({
                          ticket: completedResult.ticket,
                          toPhone: getTicketSmsConsent(completedResult.ticket).phoneE164,
                          body: `[6th Sense${code ? ` · ${code}` : ''}] Thank you for authorizing service! Here are your signed documents:`,
                          attachments,
                          postToChat: true,
                        });
                        setPostEmailStatus(
                          `✔ Signed document links ${res?.provider === 'logged' ? 'logged for SMS' : `sent via SMS to ${res?.to}`}.`
                        );
                      } catch (err) {
                        setPostEmailStatus(`Could not send SMS: ${err?.message || 'Send failed'}`);
                      } finally {
                        setSendingSmsCopy(false);
                      }
                    }}
                  >
                    <Smartphone size={13} /> {sendingSmsCopy ? 'Texting...' : 'Text Signed Document Links via SMS'}
                  </button>
                </div>
              )}
            </div>

            <div className="auth-summary-grid">
              <div className="auth-summary-panel">
                <div className="auth-panel-title">
                  <ReceiptText size={14} style={{ color: 'var(--primary)' }} /> Signed Invoice / Estimate
                </div>
                <p className="text-xs text-muted" style={{ margin: '0 0 0.75rem 0' }}>
                  Includes line items, authorized total ({amountDisplay}), representative signature, and client digital signature.
                </p>
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="button secondary small-btn"
                    onClick={() => generateInvoicePrint(completedResult.ticket, completedResult.ticket?.estimate_amount)}
                  >
                    <Printer size={13} /> View / Print Signed Invoice
                  </button>
                  <button
                    type="button"
                    className="button small-btn"
                    disabled={Boolean(sendingDocKind) || !postEmailTo.trim()}
                    onClick={() => handleSendPostEmail('invoice')}
                  >
                    <Mail size={13} /> {sendingDocKind === 'invoice' ? 'Sending...' : 'Email Signed Invoice'}
                  </button>
                </div>
              </div>

              <div className="auth-summary-panel">
                <div className="auth-panel-title">
                  <Target size={14} style={{ color: '#60a5fa' }} /> Signed Full Action Plan &amp; Guide
                </div>
                <p className="text-xs text-muted" style={{ margin: '0 0 0.75rem 0' }}>
                  Includes objectives, step-by-step instructions, required resources, and both signatures.
                </p>
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="button secondary small-btn"
                    onClick={() => {
                      const objs = getTicketObjectives(completedResult.ticket);
                      const resList = getTicketResources(completedResult.ticket);
                      generateConsultingActionPlanPrint(completedResult.ticket, objs, resList, {
                        clientOnly: !isTechAssisted,
                      });
                    }}
                  >
                    <Printer size={13} /> View / Print Signed Plan
                  </button>
                  <button
                    type="button"
                    className="button small-btn"
                    disabled={Boolean(sendingDocKind) || !postEmailTo.trim()}
                    onClick={() => handleSendPostEmail('action-plan')}
                  >
                    <Mail size={13} /> {sendingDocKind === 'action-plan' ? 'Sending...' : 'Email Signed Plan'}
                  </button>
                </div>
              </div>
            </div>

            <div className="auth-modal-footer">
              <span className="text-xs text-muted">
                Signed copies are stored in this ticket&apos;s Files section, logged in Service Events, and visible in the Client Portal.
              </span>
              <button type="button" className="button accept-btn small-btn" onClick={onClose}>
                <CheckCircle size={14} /> Done &amp; Close
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="auth-modal-body">
          {isTechAssisted && (
            <div className="auth-assisted-banner">
              <PenTool size={16} style={{ color: '#60a5fa', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>In-Person / Direct Screen Signing Mode:</strong> The client can review the scope and sign
                directly on this screen without creating or logging into a Client Portal account.
              </div>
            </div>
          )}

          {/* Scope & Estimate Summary */}
          <div className="auth-summary-grid">
            <div className="auth-summary-panel">
              <div className="auth-panel-title">
                <ReceiptText size={14} style={{ color: 'var(--primary)' }} /> Estimate / Invoice Summary
              </div>
              {totals.billableItems.length > 0 ? (
                <div className="auth-items-list">
                  {totals.billableItems.map((it, idx) => (
                    <div key={idx} className="auth-item-row">
                      <span>{it.qty || 1}× {it.description}</span>
                      <strong>{it.price || 'TBD'}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted" style={{ margin: '0.35rem 0' }}>
                  Authorized scope per ticket notes and action plan.
                </p>
              )}
              <div className="auth-total-row">
                <span>Authorized Total</span>
                <strong>{amountDisplay}</strong>
              </div>
              {paymentSchedule.retainer?.enabled && (
                <div className="text-xs" style={{ color: '#fdba74', marginTop: '0.35rem' }}>
                  Retainer ({paymentSchedule.retainer.dueTiming || 'Due Immediately'}): <strong>${retainerAmount.toFixed(2)}</strong>
                </div>
              )}
              {milestoneBreakdown.rows.length > 0 && (
                <div className="text-xs text-muted" style={{ marginTop: '0.25rem' }}>
                  Includes {milestoneBreakdown.rows.length} milestone payment stage{milestoneBreakdown.rows.length > 1 ? 's' : ''}.
                </div>
              )}
              <div style={{ marginTop: '0.65rem' }}>
                <button
                  type="button"
                  className="button secondary small-btn"
                  style={{ fontSize: '0.73rem', padding: '0.32rem 0.65rem' }}
                  onClick={() => generateInvoicePrint(target, target.estimate_amount)}
                >
                  <Eye size={12} /> View Full Invoice
                </button>
              </div>
            </div>

            <div className="auth-summary-panel">
              <div className="auth-panel-title">
                <Target size={14} style={{ color: '#60a5fa' }} /> Action Plan &amp; Guide Scope
              </div>
              {visibleObjectives.length > 0 ? (
                <ul className="auth-obj-list">
                  {visibleObjectives.slice(0, 5).map((obj) => (
                    <li key={obj.id}>
                      <strong>{obj.code}:</strong> {obj.title}
                      {(obj.steps || []).length > 0 && (
                        <span className="text-muted"> ({obj.steps.length} step{obj.steps.length === 1 ? '' : 's'})</span>
                      )}
                    </li>
                  ))}
                  {visibleObjectives.length > 5 && (
                    <li className="text-muted">+ {visibleObjectives.length - 5} more objective(s)</li>
                  )}
                </ul>
              ) : (
                <p className="text-xs text-muted" style={{ margin: '0.35rem 0' }}>
                  Covers all requested service tasks and technician recommendations on this ticket.
                </p>
              )}
              {resources.length > 0 && (
                <div className="text-xs" style={{ color: '#93c5fd', marginTop: '0.35rem' }}>
                  {resources.length} required resource{resources.length === 1 ? '' : 's'} tracked in Action Plan.
                </div>
              )}
              <div style={{ marginTop: '0.65rem' }}>
                <button
                  type="button"
                  className="button secondary small-btn"
                  style={{ fontSize: '0.73rem', padding: '0.32rem 0.65rem' }}
                  onClick={() =>
                    generateConsultingActionPlanPrint(target, visibleObjectives, resources, {
                      clientOnly: !isTechAssisted,
                    })
                  }
                >
                  <Eye size={12} /> View Full Action Plan
                </button>
              </div>
            </div>
          </div>

          {/* Documents Digitally Signed Strip */}
          <div className="auth-docs-strip">
            <span className="text-xs font-bold" style={{ color: '#6ee7b7' }}>
              <FileCheck size={13} style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
              Signing this authorization automatically updates:
            </span>
            <div className="auth-docs-pills">
              <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>Invoice / Estimate</span>
              <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>Action Plan &amp; Guide</span>
              <span className="dev-badge blue" style={{ fontSize: '0.7rem' }}>Service Event Log</span>
              <span className="dev-badge orange" style={{ fontSize: '0.7rem' }}>Status → Authorized</span>
            </div>
          </div>

          {/* Digital Signature Capture */}
          <div className="auth-sig-section">
            <div className="auth-summary-grid" style={{ marginBottom: '0.75rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label text-xs" htmlFor="auth-signer-name">
                  Full Legal Name (Signer) *
                </label>
                <input
                  id="auth-signer-name"
                  type="text"
                  className="form-input text-sm"
                  placeholder="Enter your full name"
                  value={signedBy}
                  onChange={(e) => setSignedBy(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label text-xs" htmlFor="auth-signer-email">
                  {isTechAssisted ? 'Client Email (for signed copies — optional)' : 'Email for Signed Copies'}
                </label>
                <input
                  id="auth-signer-email"
                  type="email"
                  className="form-input text-sm"
                  placeholder="client@example.com"
                  value={signerEmail}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSignerEmail(val);
                    if (val.trim() && !emailSignedInvoice && !emailSignedActionPlan) {
                      setEmailSignedInvoice(true);
                      setEmailSignedActionPlan(true);
                    }
                  }}
                />
              </div>
            </div>

            <div className="auth-sig-tabs">
              <button
                type="button"
                className={`auth-sig-tab ${signatureType === 'typed' ? 'active' : ''}`}
                onClick={() => setSignatureType('typed')}
              >
                <Type size={14} /> Type Signature
              </button>
              <button
                type="button"
                className={`auth-sig-tab ${signatureType === 'drawn' ? 'active' : ''}`}
                onClick={() => setSignatureType('drawn')}
              >
                <PenTool size={14} /> Draw Signature
              </button>
            </div>

            {signatureType === 'typed' ? (
              <div className="auth-sig-preview">
                <div className="auth-sig-cursive">
                  {signedBy.trim() || 'Your Signature Preview'}
                </div>
                <div className="auth-sig-caption">
                  Electronic Signature · {new Date().toLocaleDateString()}{' '}
                  {(isTechAssisted ? signerEmail : defaultEmail)
                    ? `· ${isTechAssisted ? signerEmail : defaultEmail}`
                    : ''}
                </div>
              </div>
            ) : (
              <div className="auth-sig-canvas-wrap">
                <canvas
                  ref={canvasRef}
                  width={560}
                  height={140}
                  className="auth-sig-canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                />
                <div className="auth-sig-canvas-bar">
                  <span className="text-xs text-muted">
                    {hasDrawnStroke ? 'Signature captured.' : 'Sign inside the white box using mouse, trackpad, or finger.'}
                  </span>
                  <button type="button" className="slog-mini-btn" onClick={clearCanvas}>
                    <RotateCcw size={11} /> Clear
                  </button>
                </div>
              </div>
            )}

            <div className="form-group" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
              <label className="form-label text-xs" htmlFor="auth-client-notes">
                {isTechAssisted ? 'Optional Client Notes' : 'Optional Notes for Technician'}
              </label>
              <textarea
                id="auth-client-notes"
                className="form-input text-xs"
                rows={2}
                placeholder="Any scheduling preferences, questions, or authorization notes..."
                value={clientNotes}
                onChange={(e) => setClientNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Post-Signing Email Delivery Options */}
          <div className="auth-consent-box" style={{ background: 'rgba(37, 99, 235, 0.08)', borderColor: 'rgba(96, 165, 250, 0.25)' }}>
            <div className="text-xs font-bold" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Mail size={13} /> Post-Signing Signed Copies (Archived to Files, Event Log &amp; Client Portal)
            </div>
            <label className="auth-consent-row">
              <input
                type="checkbox"
                checked={emailSignedInvoice}
                disabled={!signerEmail.trim()}
                onChange={(e) => setEmailSignedInvoice(e.target.checked)}
              />
              <span>
                Email a signed copy of the <strong>Invoice / Estimate</strong>{signerEmail.trim() ? ` to ${signerEmail.trim()}` : ' (enter email above)'}
              </span>
            </label>
            <label className="auth-consent-row">
              <input
                type="checkbox"
                checked={emailSignedActionPlan}
                disabled={!signerEmail.trim()}
                onChange={(e) => setEmailSignedActionPlan(e.target.checked)}
              />
              <span>
                Email a signed copy of the <strong>Full Action Plan &amp; Step-by-Step Guide</strong>{signerEmail.trim() ? ` to ${signerEmail.trim()}` : ' (enter email above)'}
              </span>
            </label>
          </div>

          {/* Optional SMS/MMS Authorization */}
          <div className="auth-consent-box" style={{ background: 'rgba(16, 185, 129, 0.06)', borderColor: 'rgba(52, 211, 153, 0.25)' }}>
            <div className="text-xs font-bold" style={{ color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Smartphone size={13} /> Optional: SMS &amp; MMS Ticket Updates
            </div>
            <label className="auth-consent-row">
              <input
                type="checkbox"
                checked={authorizeSms}
                onChange={(e) => setAuthorizeSms(e.target.checked)}
              />
              <span>
                Also authorize SMS/MMS updates, calendar invites (.ics), and file sharing to{' '}
                <strong>{smsPhone || 'my mobile number'}</strong>.{' '}
                <span className="text-muted" style={{ fontSize: '0.72rem' }}>({SMS_CONSENT_DISCLOSURE_PORTAL})</span>
              </span>
            </label>
            {authorizeSms && (
              <div className="form-group" style={{ marginBottom: 0, maxWidth: '280px' }}>
                <label className="form-label text-xs" htmlFor="auth-sms-phone">Mobile Number for SMS</label>
                <input
                  id="auth-sms-phone"
                  type="tel"
                  className="form-input text-xs"
                  placeholder="(724) 555-0199"
                  value={smsPhone}
                  onChange={(e) => setSmsPhone(formatPhone(e.target.value))}
                />
              </div>
            )}
          </div>

          {/* Legal / Authorization Checkboxes */}
          <div className="auth-consent-box">
            <label className="auth-consent-row">
              <input
                type="checkbox"
                checked={agreeScope}
                onChange={(e) => setAgreeScope(e.target.checked)}
              />
              <span>
                I have reviewed the estimate/invoice and action plan scope above and authorize{' '}
                <strong>6th Sense Personal</strong> to proceed with service.
              </span>
            </label>
            <label className="auth-consent-row">
              <input
                type="checkbox"
                checked={agreeElectronicSig}
                onChange={(e) => setAgreeElectronicSig(e.target.checked)}
              />
              <span>
                I agree that submitting this form applies my legally binding electronic signature to the{' '}
                <strong>Invoice</strong> and <strong>Action Plan &amp; Step-by-Step Guide</strong>, logs this
                authorization in the Service Event Log, and updates the ticket status to <strong>Authorized</strong>.
              </span>
            </label>
          </div>

          {errorMsg && (
            <div className="text-xs" style={{ color: '#fca5a5', padding: '0.5rem 0.75rem', background: 'rgba(239,68,68,0.12)', borderRadius: '8px', border: '1px solid rgba(248,113,113,0.3)' }}>
              {errorMsg}
            </div>
          )}

          <div className="auth-modal-footer">
            {onRequestChanges && (
              <button
                type="button"
                className="button secondary small-btn"
                onClick={() => {
                  onClose();
                  onRequestChanges();
                }}
                disabled={submitting}
              >
                <MessageSquare size={14} /> Ask Question / Request Changes
              </button>
            )}
            <div style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto', flexWrap: 'wrap' }}>
              <button type="button" className="button secondary small-btn" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="button accept-btn" disabled={!canSubmit} style={{ padding: '0.65rem 1.25rem', fontSize: '0.88rem' }}>
                <CheckCircle size={16} />
                {submitting ? 'Signing & Authorizing...' : 'Approve, Digitally Sign & Authorize'}
              </button>
            </div>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
