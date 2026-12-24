export const SMS_CONSENT_DISCLOSURE_PORTAL =
  'I agree to receive service updates, appointment reminders (.ics), and ticket notifications via SMS/MMS from 6th Sense Personal at the mobile number provided. Message & data rates may apply. Reply STOP to opt out or HELP for help.';

export const SMS_CONSENT_DISCLOSURE_VERBAL =
  'Client is present in person (or verified directly) and gave verbal consent to receive SMS/MMS ticket updates, calendar invites, and file attachments from 6th Sense Personal. Client was informed that message & data rates may apply and they can reply STOP anytime to opt out.';

const GSM7_REGEX =
  /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€\f]*$/;

const EXTENDED_GSM7_CHARS = new Set(['^', '{', '}', '\\', '[', '~', ']', '|', '€', '\f']);

export function normalizePhoneE164(rawPhone) {
  const raw = String(rawPhone ?? '').trim();
  if (!raw) return '';
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  if (hasPlus) {
    if (digits.length >= 10 && digits.length <= 15) {
      return `+${digits}`;
    }
    return '';
  }

  if (digits.length === 10) {
    return `+1${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function formatPhoneDisplay(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    const local = digits.slice(1);
    return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6, 10)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
  }
  return raw;
}

export function formatSmsConsentMethod(method = '') {
  const m = String(method || '').trim().toLowerCase();
  switch (m) {
    case 'client_portal':
      return 'Client Portal';
    case 'intake_form':
      return 'Intake Form';
    case 'in_person_verbal':
      return 'Verbal (In-Person)';
    case 'in_person_signed':
      return 'In-Person Signed';
    case 'sms_keyword_start':
      return 'SMS START';
    case 'sms_keyword_stop':
      return 'SMS STOP';
    case 'tech_revoked':
      return 'Revoked by Tech';
    default:
      return method ? String(method) : 'Portal';
  }
}

export function getTicketSmsConsent(ticket = null, clientProfile = null) {
  const rawPrefs =
    ticket?.raw?.intake?.notificationPrefs ||
    ticket?.intake?.rawIntake?.notificationPrefs ||
    ticket?.intake?.notificationPrefs ||
    {};

  const ticketPhoneRaw =
    rawPrefs.smsPhone ||
    ticket?.raw?.phone ||
    ticket?.phone ||
    clientProfile?.sms_phone_e164 ||
    clientProfile?.phone ||
    '';

  const phoneE164 =
    normalizePhoneE164(rawPrefs.smsPhoneE164 || ticketPhoneRaw) ||
    normalizePhoneE164(clientProfile?.sms_phone_e164 || clientProfile?.phone);

  const optedOut = Boolean(rawPrefs.smsOptedOut) || Boolean(clientProfile?.sms_opted_out_at && !clientProfile?.sms_authorized && !rawPrefs.smsClientAuthorized);
  const authorized = !optedOut && Boolean(rawPrefs.smsClientAuthorized ?? clientProfile?.sms_authorized);
  const method = rawPrefs.smsConsentMethod || clientProfile?.sms_consent_method || '';
  const consentAt = rawPrefs.smsConsentAt || clientProfile?.sms_consent_at || '';

  return {
    authorized,
    optedOut,
    phoneRaw: ticketPhoneRaw || phoneE164 || '',
    phoneE164,
    phoneDisplay: formatPhoneDisplay(ticketPhoneRaw || phoneE164),
    hasValidPhone: Boolean(phoneE164),
    method,
    methodLabel: formatSmsConsentMethod(method),
    consentAt,
    consentBy: rawPrefs.smsConsentBy || '',
    notes: rawPrefs.smsConsentNotes || '',
    optedOutAt: rawPrefs.smsOptedOutAt || clientProfile?.sms_opted_out_at || '',
  };
}

export function calculateSmsSegments(text = '') {
  const str = String(text ?? '');
  if (!str.length) {
    return { chars: 0, encoding: 'GSM-7', segments: 0, remaining: 160 };
  }
  const isGsm = GSM7_REGEX.test(str);
  if (isGsm) {
    let septets = 0;
    for (const ch of str) {
      septets += EXTENDED_GSM7_CHARS.has(ch) ? 2 : 1;
    }
    const perSeg = septets <= 160 ? 160 : 153;
    const segments = Math.ceil(septets / perSeg);
    const remaining = segments * perSeg - septets;
    return { chars: septets, encoding: 'GSM-7', segments, remaining };
  }
  const units = str.length;
  const perSeg = units <= 70 ? 70 : 67;
  const segments = Math.ceil(units / perSeg);
  const remaining = segments * perSeg - units;
  return { chars: units, encoding: 'UCS-2', segments, remaining };
}

const MMS_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
const LINK_ONLY_EXTS = new Set(['html', 'htm', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'rtf', 'odt', 'zip']);

export function classifySmsAttachmentDelivery(file = {}) {
  const fileName = String(file.fileName || file.file_name || file.name || '').trim();
  const url = String(file.url || file.storage_path || '').trim();
  const contentType = String(file.contentType || file.mimeType || '').trim().toLowerCase();
  const sizeBytes = Number(file.sizeBytes || file.size || 0);
  const ext = fileName.split('.').pop()?.toLowerCase() || url.split('?')[0].split('.').pop()?.toLowerCase() || '';

  if (ext === 'ics' || contentType.includes('text/calendar')) {
    return {
      mode: 'mms',
      reason: 'Calendar .ics sent as MMS + tap link',
      mimeType: 'text/calendar',
    };
  }

  if (contentType.startsWith('image/') || MMS_IMAGE_EXTS.has(ext)) {
    if (sizeBytes > 4.5 * 1024 * 1024) {
      return { mode: 'link', reason: 'Image > 4.5 MB sent as link', mimeType: contentType || 'image/jpeg' };
    }
    return { mode: 'mms', reason: 'Image sent via MMS', mimeType: contentType || `image/${ext === 'jpg' ? 'jpeg' : ext || 'jpeg'}` };
  }

  if (ext === 'pdf' || contentType === 'application/pdf') {
    if (sizeBytes > 600 * 1024) {
      return { mode: 'link', reason: 'PDF > 600 KB sent as link', mimeType: 'application/pdf' };
    }
    return { mode: 'mms', reason: 'Small PDF sent via MMS + link', mimeType: 'application/pdf' };
  }

  if (LINK_ONLY_EXTS.has(ext) || sizeBytes > 600 * 1024) {
    return {
      mode: 'link',
      reason: 'Sent as direct HTTPS download link',
      mimeType: contentType || 'application/octet-stream',
    };
  }

  return {
    mode: 'link',
    reason: 'Sent as direct HTTPS download link',
    mimeType: contentType || 'application/octet-stream',
  };
}

export function isSensitiveEventType(eventType = '') {
  return eventType === 'Account' || eventType === 'Credentials';
}

function formatShortDateTime(entryDate = '', entryTime = '') {
  const d = String(entryDate || '').trim();
  const t = String(entryTime || '').trim();
  if (!d) return '';
  let dateLabel = d;
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isNaN(dt.getTime())) {
      dateLabel = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
  }
  let timeLabel = '';
  const tm = t.match(/^(\d{1,2}):(\d{2})/);
  if (tm) {
    const h24 = Number(tm[1]);
    const min = tm[2];
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    timeLabel = `${h12}:${min} ${period}`;
  }
  return timeLabel ? `${dateLabel} at ${timeLabel}` : dateLabel;
}

export function buildEventSmsDraft(eventType, meta = {}, ticket = null, options = {}) {
  const ticketCode = String(
    ticket?.ticket_code || ticket?.displayId || ticket?.raw?.ticket_code || ''
  ).trim();
  const prefix = ticketCode ? `6th Sense Personal (${ticketCode}): ` : '6th Sense Personal: ';
  const includePortalLink = Boolean(options?.includePortalLink);

  if (isSensitiveEventType(eventType)) {
    const label =
      meta.accountCategory === 'Financial Account'
        ? meta.institution || meta.payAppProvider || 'Financial Account'
        : meta.appSite || meta.accountName || 'Account';
    const actionLabel = meta.accountStatus || meta.action || 'Updated';
    const base = includePortalLink && options.portalUrl
      ? `${prefix}Security & account update logged for ${label} (${actionLabel}). Sensitive details are stored securely in your Client Portal.`
      : `${prefix}Security & account update logged for ${label} (${actionLabel}). Check your Client Portal for details.`;
    return includePortalLink && options.portalUrl ? `${base}\nPortal: ${options.portalUrl}` : base;
  }

  if (eventType === 'Meeting' || eventType === 'Consult') {
    const title = meta.meetingTitle || meta.topic || `${eventType} Session`;
    const resolvedDate = meta.entryDate || (meta.scheduledDateTime ? String(meta.scheduledDateTime).split('T')[0] : '');
    const resolvedTime = meta.entryTime || (meta.scheduledDateTime ? String(meta.scheduledDateTime).split('T')[1]?.slice(0, 5) : '');
    const when = formatShortDateTime(resolvedDate, resolvedTime);
    const status = meta.meetingStatus || 'Confirmed';
    const parts = [
      `${prefix}${eventType} (${status}): ${title}`,
      when ? `When: ${when}${meta.durationMinutes ? ` (${meta.durationMinutes} min)` : ''}` : '',
      meta.location ? `Where: ${meta.location}` : '',
    ].filter(Boolean);
    const noteText = String(meta.notes || '').replace(/\s+/g, ' ').trim();
    if (noteText) {
      parts.push(noteText.length > 120 ? `${noteText.slice(0, 117)}...` : noteText);
    }
    return parts.join('\n');
  }

  const headlineCandidates = [
    meta.issueResolved,
    meta.headline,
    meta.recommendation,
    meta.issueTitle,
    meta.subject,
    meta.topic,
    meta.area,
    meta.target,
    meta.deliverable,
    meta.programOrPlan,
    meta.partName,
    meta.appName ? `${meta.action || 'App'}: ${meta.appName}` : '',
    meta.carrier ? `${meta.action || 'Mobile Service'} (${meta.carrier})` : '',
    meta.authScope,
    meta.label,
    meta.newStatus ? `Status: ${meta.newStatus}` : '',
  ].filter(Boolean);

  const headline = headlineCandidates[0] || `${eventType || 'Service'} Update`;
  const rawNotes = String(meta.notes || '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  const noteSnippet = rawNotes ? (rawNotes.length > 180 ? `${rawNotes.slice(0, 177)}...` : rawNotes) : '';
  const lines = [`${prefix}${headline}`, noteSnippet].filter(Boolean);
  if (includePortalLink && options.portalUrl) {
    lines.push(`Portal: ${options.portalUrl}`);
  }
  return lines.join('\n');
}

export function buildWelcomeSmsText({ ticketCode = '', businessName = '6th Sense Personal' } = {}) {
  const codePart = ticketCode ? ` for ticket ${ticketCode}` : '';
  return `${businessName}: SMS updates are now enabled${codePart}. Reply anytime with updates, photos, or documents${ticketCode ? ` (include ${ticketCode})` : ''} to update your ticket. Reply STOP to opt out.`;
}
