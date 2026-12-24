import { useState, useEffect, useMemo } from 'react';
import {
  Send,
  X,
  Smartphone,
  Paperclip,
  Calendar,
  AlertTriangle,
  CheckCircle,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import {
  getTicketSmsConsent,
  buildEventSmsDraft,
  calculateSmsSegments,
  classifySmsAttachmentDelivery,
  isSensitiveEventType,
} from '../lib/smsUtils';
import { isScheduledEventType } from '../lib/serviceLogSchema';
import { buildMeetingInterval, buildGoogleCalendarUrl } from '../lib/calendarUtils';
import { sendClientSmsUpdate } from '../api/data';
import './PortalComponents.css';

export default function SmsComposerModal({
  open,
  ticket = null,
  clientProfile = null,
  initialEvent = null,
  initialFiles = [],
  ticketFiles = [],
  initialBody = '',
  onClose,
  onSent,
  onOpenConsentModal = null,
}) {
  const consent = getTicketSmsConsent(ticket, clientProfile);
  const [body, setBody] = useState('');
  const [selectedFileKeys, setSelectedFileKeys] = useState([]);
  const [includeIcs, setIncludeIcs] = useState(false);
  const [postToChat, setPostToChat] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isScheduled = Boolean(initialEvent && isScheduledEventType(initialEvent.event_type));
  const isSensitive = Boolean(initialEvent && isSensitiveEventType(initialEvent.event_type));

  // Merge event attachments, initialFiles, and ticketFiles into a deduplicated selectable list
  const allAttachableFiles = useMemo(() => {
    const map = new Map();
    const put = (f, sourceLabel) => {
      const url = String(f?.url || f?.storage_path || '').trim();
      const fileName = String(f?.fileName || f?.file_name || f?.name || '').trim();
      if (!url && !fileName) return;
      const key = url || `${f?.id || fileName}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: f?.id || null,
          fileName: fileName || 'Attachment',
          url,
          contentType: f?.contentType || '',
          sizeBytes: f?.sizeBytes || 0,
          sourceLabel,
        });
      }
    };
    (Array.isArray(initialFiles) ? initialFiles : []).forEach((f) => put(f, 'Selected'));
    (Array.isArray(initialEvent?.metadata?.attachments) ? initialEvent.metadata.attachments : []).forEach((f) =>
      put(f, 'Event Attachment')
    );
    if (initialEvent?.metadata?.transcriptFile?.url) {
      put(initialEvent.metadata.transcriptFile, 'Transcript');
    }
    (Array.isArray(ticketFiles) ? ticketFiles : []).forEach((f) => put(f, 'Ticket File'));
    return Array.from(map.values());
  }, [initialEvent, initialFiles, ticketFiles]);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setPostToChat(true);
    setIncludeIcs(isScheduled);

    if (initialBody) {
      setBody(initialBody);
    } else if (initialEvent) {
      const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const code = ticket?.ticket_code || '';
      const portalUrl = portalOrigin ? `${portalOrigin}/portal${code ? `?code=${encodeURIComponent(code)}` : ''}` : '';
      setBody(buildEventSmsDraft(initialEvent.event_type, initialEvent.metadata || {}, ticket, { portalUrl, includePortalLink: false }));
    } else {
      const code = ticket?.ticket_code ? `6th Sense Personal (${ticket.ticket_code}): ` : '6th Sense Personal: ';
      setBody(
        initialFiles.length > 0
          ? `${code}Sharing ${initialFiles.length === 1 ? (initialFiles[0].fileName || initialFiles[0].file_name || 'a document') : `${initialFiles.length} files`} for your ticket.`
          : `${code}Ticket update: `
      );
    }

    const preselected = new Set();
    (Array.isArray(initialFiles) ? initialFiles : []).forEach((f) => {
      const k = String(f?.url || f?.storage_path || f?.id || f?.fileName || f?.file_name || '');
      if (k) preselected.add(k);
    });
    (Array.isArray(initialEvent?.metadata?.attachments) ? initialEvent.metadata.attachments : []).forEach((f) => {
      const k = String(f?.url || f?.storage_path || f?.id || f?.fileName || '');
      if (k) preselected.add(k);
    });
    setSelectedFileKeys(Array.from(preselected));
  }, [open, initialEvent?.id, initialBody, ticket?.id]);

  if (!open || !ticket) return null;

  const segInfo = calculateSmsSegments(body);
  const selectedAttachments = allAttachableFiles.filter((f) => selectedFileKeys.includes(f.key));

  const toggleFile = (key) => {
    setSelectedFileKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!consent.authorized || consent.optedOut) {
      setErrorMsg('Client SMS authorization is required before sending.');
      return;
    }
    if (!body.trim() && selectedAttachments.length === 0 && !includeIcs) {
      setErrorMsg('Enter an SMS message or select at least one attachment / .ics invite.');
      return;
    }

    let icsSpec = null;
    let googleCalendarUrl = '';
    if (includeIcs && isScheduled && initialEvent) {
      const m = initialEvent.metadata || {};
      const resolvedDate = m.entryDate || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[0] : '');
      const resolvedTime = m.entryTime || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[1]?.slice(0, 5) : '') || '09:00';
      const iv = buildMeetingInterval(resolvedDate, resolvedTime, m.durationMinutes || 60);
      if (iv.isValid) {
        const title = m.meetingTitle || m.topic || `6th Sense Personal ${initialEvent.event_type} — ${ticket.client || ticket.name || 'Client'}`;
        icsSpec = {
          uid: `${String(initialEvent.event_type).toLowerCase()}-${initialEvent.id}@6thsensepersonal`,
          title,
          start: iv.start,
          end: iv.end,
          location: m.location || '',
          description: m.notes || initialEvent.note || '',
          attendees: m.attendees || '',
          attendeeEmail: ticket.email || '',
          meetingStatus: m.meetingStatus || 'Confirmed',
        };
        googleCalendarUrl = buildGoogleCalendarUrl({
          title: `${title} (${m.meetingStatus || 'Confirmed'})`,
          start: iv.start,
          end: iv.end,
          location: m.location || '',
          description: m.notes || initialEvent.note || '',
          attendees: m.attendees || '',
        });
      }
    }

    setSending(true);
    try {
      const res = await sendClientSmsUpdate({
        ticket,
        eventId: initialEvent?.id || null,
        toPhone: consent.phoneE164,
        body: body.trim(),
        attachments: selectedAttachments,
        icsSpec,
        googleCalendarUrl,
        postToChat,
        updateEventMetadata: Boolean(initialEvent?.id),
      });
      if (onSent) await onSent(res);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not send SMS/MMS update.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="auth-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="sms-composer-title">
      <div className="auth-modal-card animate-fade-in" style={{ maxWidth: '640px' }}>
        <div className="auth-modal-header">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              {ticket.ticket_code && (
                <span className="dev-badge orange" style={{ fontFamily: 'var(--font-mono)' }}>
                  {ticket.ticket_code}
                </span>
              )}
              <span className="dev-badge blue">SMS / MMS Client Update</span>
            </div>
            <h3 id="sms-composer-title" style={{ margin: 0, fontSize: '1.15rem', color: '#F8FAFC', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Smartphone size={18} style={{ color: '#34D399' }} />
              Send Text &amp; Attachments to {ticket.client || ticket.name || 'Client'}
            </h3>
          </div>
          <button type="button" className="slog-icon-btn" onClick={onClose} disabled={sending} aria-label="Close SMS composer">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSend} className="auth-modal-body">
          {/* Consent Verification Banner */}
          <div className="auth-docs-strip" style={{
            background: consent.optedOut
              ? 'rgba(239, 68, 68, 0.12)'
              : consent.authorized
                ? 'rgba(16, 185, 129, 0.1)'
                : 'rgba(249, 115, 22, 0.12)',
            borderColor: consent.optedOut
              ? 'rgba(248, 113, 113, 0.4)'
              : consent.authorized
                ? 'rgba(52, 211, 153, 0.35)'
                : 'rgba(251, 146, 60, 0.4)',
          }}>
            <div className="text-xs" style={{ color: consent.optedOut ? '#FCA5A5' : consent.authorized ? '#34D399' : '#FB923C' }}>
              {consent.optedOut ? (
                <>
                  <strong>Opted Out (STOP):</strong> Client texted STOP and cannot receive SMS until they reply START.
                </>
              ) : consent.authorized ? (
                <>
                  <CheckCircle size={13} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} />
                  <strong>Authorized ({consent.methodLabel})</strong> · Sending to{' '}
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{consent.phoneDisplay || consent.phoneE164}</span>
                </>
              ) : (
                <>
                  <AlertTriangle size={13} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} />
                  <strong>SMS Not Authorized Yet:</strong> Record verbal consent or ask the client to enable SMS in the Client Portal.
                </>
              )}
            </div>
            {!consent.optedOut && onOpenConsentModal && (
              <button
                type="button"
                className="slog-mini-btn"
                onClick={onOpenConsentModal}
              >
                <ShieldCheck size={12} /> {consent.authorized ? 'Manage Consent' : 'Record Verbal Consent'}
              </button>
            )}
          </div>

          {isSensitive && (
            <div className="text-xs" style={{ padding: '0.55rem 0.75rem', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(248, 113, 113, 0.35)', color: '#FCA5A5' }}>
              <AlertTriangle size={13} style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
              <strong>Secret Protection Active:</strong> Passwords, PINs, card numbers, and bank routing numbers were automatically excluded from this SMS draft. Do not paste sensitive credentials into SMS.
            </div>
          )}

          {/* Message Body */}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
              <label className="form-label text-xs" htmlFor="sms-composer-body" style={{ marginBottom: 0 }}>
                SMS Message
              </label>
              <span className="sms-segment-meta">
                {segInfo.chars} chars · {segInfo.segments} {segInfo.encoding} segment{segInfo.segments === 1 ? '' : 's'}
              </span>
            </div>
            <textarea
              id="sms-composer-body"
              className="form-input text-xs"
              rows={4}
              placeholder="Write your update for the client..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          {/* .ics Calendar Invite Option */}
          {isScheduled && (
            <label className="auth-consent-row" style={{ padding: '0.55rem 0.75rem', borderRadius: '8px', background: 'rgba(217, 70, 239, 0.08)', border: '1px solid rgba(232, 121, 249, 0.25)' }}>
              <input
                type="checkbox"
                checked={includeIcs}
                onChange={(e) => setIncludeIcs(e.target.checked)}
              />
              <span className="text-xs">
                <Calendar size={12} style={{ verticalAlign: 'middle', marginRight: '0.3rem', color: '#e879f9' }} />
                <strong>Include Calendar Invite (.ics)</strong> — Sends `.ics` file via MMS + direct tap-to-add `.ics` &amp; Google Calendar links.
              </span>
            </label>
          )}

          {/* File Attachments Selector */}
          {allAttachableFiles.length > 0 && (
            <div className="auth-consent-box" style={{ background: 'rgba(8, 12, 22, 0.7)' }}>
              <div className="text-xs font-bold" style={{ color: '#C084FC', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Paperclip size={13} /> Attach Ticket Files / Resources ({selectedAttachments.length} selected)
              </div>
              <div style={{ maxHeight: '150px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {allAttachableFiles.map((f) => {
                  const checked = selectedFileKeys.includes(f.key);
                  const cls = classifySmsAttachmentDelivery(f);
                  return (
                    <label key={f.key} className="auth-consent-row" style={{ alignItems: 'center', fontSize: '0.76rem' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFile(f.key)}
                      />
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {f.fileName}
                      </span>
                      <span className={`dev-badge ${cls.mode === 'mms' ? 'emerald' : 'blue'}`} style={{ fontSize: '0.64rem' }}>
                        {cls.mode === 'mms' ? 'MMS' : 'Link'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <label className="auth-consent-row">
            <input
              type="checkbox"
              checked={postToChat}
              onChange={(e) => setPostToChat(e.target.checked)}
            />
            <span className="text-xs">
              <MessageSquare size={12} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} />
              Mirror this SMS in the Ticket Portal Chat thread
            </span>
          </label>

          {errorMsg && (
            <div className="text-xs" style={{ color: '#FCA5A5', padding: '0.5rem 0.75rem', background: 'rgba(239,68,68,0.12)', borderRadius: '8px', border: '1px solid rgba(248,113,113,0.3)' }}>
              {errorMsg}
            </div>
          )}

          <div className="auth-modal-footer">
            <span className="text-xs text-muted">
              Images &amp; small PDFs send as MMS; other docs send as secure links.
            </span>
            <div style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto' }}>
              <button type="button" className="button secondary small-btn" onClick={onClose} disabled={sending}>
                Cancel
              </button>
              <button
                type="submit"
                className="button accept-btn small-btn"
                disabled={sending || !consent.authorized || consent.optedOut}
              >
                <Send size={13} /> {sending ? 'Sending...' : 'Send SMS Update'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
