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
} from 'lucide-react';
import {
  calculateInvoiceTotals,
  extractPaymentSchedule,
  computeRetainerAmount,
  computeMilestoneBreakdown,
} from '../lib/invoiceSchedule';
import { getTicketObjectives, getTicketResources } from '../lib/consultingSchema';
import { formatJobType } from '../lib/formatJobType';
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

  const [signedBy, setSignedBy] = useState(defaultName);
  const [signerEmail, setSignerEmail] = useState(defaultEmail);
  const [signatureType, setSignatureType] = useState(isTechAssisted ? 'drawn' : 'typed'); // 'typed' | 'drawn'
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [agreeScope, setAgreeScope] = useState(false);
  const [agreeElectronicSig, setAgreeElectronicSig] = useState(false);
  const [clientNotes, setClientNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canvasRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setSignedBy(String(target?.name || '').trim());
    setSignerEmail(String(target?.email || '').trim());
    setSignatureType(isTechAssisted ? 'drawn' : 'typed');
    setHasDrawnStroke(false);
    setIsDrawing(false);
    setAgreeScope(false);
    setAgreeElectronicSig(false);
    setClientNotes('');
    setErrorMsg('');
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
      const resolvedEmail = (isTechAssisted ? signerEmail : defaultEmail).trim().toLowerCase();
      await onAuthorized({
        signedBy: signedBy.trim(),
        signedEmail: resolvedEmail,
        signatureType,
        typedSignature: signatureType === 'typed' ? signedBy.trim() : '',
        signatureDataUrl,
        authorizedAmount: amountDisplay,
        agreedTerms: true,
        clientNotes: clientNotes.trim(),
        ...(isTechAssisted
          ? {
              source: 'tech-portal',
              method: 'In-Person Digital Signature (Tech Portal)',
              authMethod: 'In-Person Digital Signature',
            }
          : {}),
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Could not complete authorization. Please try again.');
    } finally {
      setSubmitting(false);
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
              Review &amp; Authorize Service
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
            <div className={isTechAssisted ? 'auth-summary-grid' : ''} style={{ marginBottom: '0.75rem' }}>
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
              {isTechAssisted && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs" htmlFor="auth-signer-email">
                    Client Email (optional — no portal account needed)
                  </label>
                  <input
                    id="auth-signer-email"
                    type="email"
                    className="form-input text-sm"
                    placeholder="client@example.com (optional)"
                    value={signerEmail}
                    onChange={(e) => setSignerEmail(e.target.value)}
                  />
                </div>
              )}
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
      </div>
    </div>
  );
}
