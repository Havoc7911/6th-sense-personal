import { useState, useEffect } from 'react';
import { Smartphone, ShieldCheck, X, CheckCircle, AlertTriangle, Ban } from 'lucide-react';
import { formatPhone } from '../lib/formatPhone';
import {
  normalizePhoneE164,
  getTicketSmsConsent,
  SMS_CONSENT_DISCLOSURE_PORTAL,
  SMS_CONSENT_DISCLOSURE_VERBAL,
} from '../lib/smsUtils';
import { recordSmsConsent } from '../api/data';
import './PortalComponents.css';

export default function SmsConsentModal({
  open,
  mode = 'client-portal', // 'client-portal' | 'tech-verbal'
  ticket = null,
  clientProfile = null,
  initialPhone = '',
  clientEmail = '',
  clientName = '',
  onClose,
  onSaved,
}) {
  const isTechVerbal = mode === 'tech-verbal';
  const existing = getTicketSmsConsent(ticket, clientProfile);

  const [phone, setPhone] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [notes, setNotes] = useState('');
  const [sendWelcomeSms, setSendWelcomeSms] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const basePhone =
      initialPhone ||
      existing.phoneRaw ||
      ticket?.raw?.phone ||
      ticket?.phone ||
      clientProfile?.phone ||
      '';
    setPhone(formatPhone(basePhone) || basePhone);
    setConsentChecked(false);
    setNotes('');
    setSendWelcomeSms(true);
    setErrorMsg('');
  }, [open, ticket?.id, mode, initialPhone]);

  if (!open) return null;

  const e164 = normalizePhoneE164(phone);
  const disclosureText = isTechVerbal ? SMS_CONSENT_DISCLOSURE_VERBAL : SMS_CONSENT_DISCLOSURE_PORTAL;
  const resolvedEmail = String(clientEmail || ticket?.email || clientProfile?.email || '').trim().toLowerCase();
  const resolvedName = String(clientName || ticket?.client || ticket?.name || ticket?.raw?.name || clientProfile?.name || 'Client').trim();

  const handleAuthorize = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!e164) {
      setErrorMsg('Please enter a valid 10-digit US or international mobile phone number.');
      return;
    }
    if (!consentChecked) {
      setErrorMsg(
        isTechVerbal
          ? 'Please confirm that the client gave verbal consent in person and heard the SMS disclosure.'
          : 'Please check the SMS consent box to authorize text updates.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await recordSmsConsent({
        ticketId: ticket?.id || null,
        clientEmail: resolvedEmail,
        clientName: resolvedName,
        phone: e164,
        authorized: true,
        consentMethod: isTechVerbal ? 'in_person_verbal' : 'client_portal',
        notes: notes.trim(),
        recordedBy: isTechVerbal ? 'Jonathan McCulley' : (resolvedEmail || resolvedName),
        sendWelcomeSms,
        isTech: isTechVerbal,
      });
      if (onSaved) await onSaved({ authorized: true, phoneE164: e164, ...res });
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not save SMS consent.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async () => {
    setErrorMsg('');
    const targetPhone = e164 || existing.phoneE164;
    if (!targetPhone) {
      setErrorMsg('A phone number is required to record revocation.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await recordSmsConsent({
        ticketId: ticket?.id || null,
        clientEmail: resolvedEmail,
        clientName: resolvedName,
        phone: targetPhone,
        authorized: false,
        consentMethod: isTechVerbal ? 'tech_revoked' : 'client_portal',
        notes: notes.trim() || 'SMS updates revoked via portal',
        recordedBy: isTechVerbal ? 'Jonathan McCulley' : (resolvedEmail || resolvedName),
        sendWelcomeSms: false,
        isTech: isTechVerbal,
      });
      if (onSaved) await onSaved({ authorized: false, phoneE164: targetPhone, ...res });
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not revoke SMS authorization.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="sms-consent-title">
      <div className="auth-modal-card animate-fade-in" style={{ maxWidth: '580px' }}>
        <div className="auth-modal-header">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              {ticket?.ticket_code && (
                <span className="dev-badge orange" style={{ fontFamily: 'var(--font-mono)' }}>
                  {ticket.ticket_code}
                </span>
              )}
              <span className="dev-badge blue">
                {isTechVerbal ? 'In-Person Verbal SMS Consent' : 'Client Portal SMS Authorization'}
              </span>
            </div>
            <h3 id="sms-consent-title" style={{ margin: 0, fontSize: '1.18rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Smartphone size={19} style={{ color: '#34d399' }} />
              {isTechVerbal ? 'Record Verbal SMS/MMS Consent' : 'Authorize SMS & MMS Ticket Updates'}
            </h3>
            <p className="text-xs text-muted" style={{ margin: '0.25rem 0 0 0' }}>
              {isTechVerbal
                ? `Log in-person verbal authorization for ${resolvedName} to receive text updates, calendar invites (.ics), and file links.`
                : 'Receive real-time service updates, calendar invites (.ics), and reply with photos or documents via text message.'}
            </p>
          </div>
          <button
            type="button"
            className="slog-icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close SMS consent modal"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleAuthorize} className="auth-modal-body">
          {/* Current Status Strip */}
          <div className="auth-docs-strip" style={{
            background: existing.optedOut
              ? 'rgba(239, 68, 68, 0.1)'
              : existing.authorized
                ? 'rgba(16, 185, 129, 0.1)'
                : 'rgba(148, 163, 184, 0.08)',
            borderColor: existing.optedOut
              ? 'rgba(248, 113, 113, 0.35)'
              : existing.authorized
                ? 'rgba(52, 211, 153, 0.3)'
                : 'rgba(148, 163, 184, 0.25)',
          }}>
            <span className="text-xs font-bold" style={{ color: existing.optedOut ? '#fca5a5' : existing.authorized ? '#6ee7b7' : '#cbd5e1', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {existing.optedOut ? <Ban size={14} /> : existing.authorized ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
              Current Status:{' '}
              {existing.optedOut
                ? 'Opted Out (STOP)'
                : existing.authorized
                  ? `Authorized (${existing.methodLabel})`
                  : 'Not Authorized'}
            </span>
            {existing.phoneDisplay && (
              <span className="text-xs text-muted" style={{ fontFamily: 'var(--font-mono)' }}>
                {existing.phoneDisplay}
              </span>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label text-xs" htmlFor="sms-consent-phone">
              Mobile Phone Number (SMS / MMS) *
            </label>
            <input
              id="sms-consent-phone"
              type="tel"
              className="form-input text-sm"
              placeholder="(724) 555-0199"
              value={phone}
              onChange={(e) => setPhone(formatPhone(e.target.value))}
              required
            />
            <div className="text-xs text-muted mt-1">
              {e164
                ? `Normalized E.164: ${e164}`
                : 'Enter a valid 10-digit US number or +country code.'}
            </div>
          </div>

          <div className="auth-consent-box" style={{ background: 'rgba(15, 23, 42, 0.72)' }}>
            <div className="text-xs font-bold" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldCheck size={14} /> {isTechVerbal ? 'Verbal Disclosure Script & Audit Record' : 'SMS Terms & Disclosure'}
            </div>
            <p className="text-xs" style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.5 }}>
              {disclosureText}
            </p>
            <label className="auth-consent-row" style={{ marginTop: '0.25rem' }}>
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span>
                {isTechVerbal
                  ? `I confirm ${resolvedName} verbally consented in person to receive SMS/MMS ticket updates and was informed of msg/data rates and STOP opt-out.`
                  : 'I agree to the disclosure above and authorize 6th Sense Personal to send SMS/MMS updates to this number.'}
              </span>
            </label>
          </div>

          {isTechVerbal && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs" htmlFor="sms-consent-notes">
                In-Person Context / Notes (optional)
              </label>
              <input
                id="sms-consent-notes"
                type="text"
                className="form-input text-xs"
                placeholder="e.g. Client consented in person during intake at Confluence office"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          )}

          <label className="auth-consent-row">
            <input
              type="checkbox"
              checked={sendWelcomeSms}
              onChange={(e) => setSendWelcomeSms(e.target.checked)}
            />
            <span className="text-xs">
              Send automatic confirmation SMS with reply instructions (photos/docs) and <code>STOP</code> opt-out notice
            </span>
          </label>

          {errorMsg && (
            <div className="text-xs" style={{ color: '#fca5a5', padding: '0.5rem 0.75rem', background: 'rgba(239,68,68,0.12)', borderRadius: '8px', border: '1px solid rgba(248,113,113,0.3)' }}>
              {errorMsg}
            </div>
          )}

          <div className="auth-modal-footer">
            {existing.authorized && (
              <button
                type="button"
                className="button secondary small-btn"
                style={{ borderColor: 'rgba(248,113,113,0.4)', color: '#fca5a5' }}
                disabled={submitting}
                onClick={handleRevoke}
              >
                <Ban size={13} /> Revoke SMS
              </button>
            )}
            <div style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto', flexWrap: 'wrap' }}>
              <button type="button" className="button secondary small-btn" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button
                type="submit"
                className="button accept-btn small-btn"
                disabled={submitting || !e164 || !consentChecked}
              >
                <CheckCircle size={14} />
                {submitting
                  ? 'Saving...'
                  : isTechVerbal
                    ? 'Confirm Verbal SMS Consent'
                    : 'Authorize SMS Updates'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
