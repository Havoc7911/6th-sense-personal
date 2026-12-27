import { sha256Hex } from './businessSettings.js';

export function escapeHtmlAuth(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatAuthorizationDateTime(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  const datePart = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} at ${timePart}`;
}

export function getTicketAuthorizationStatus(ticket) {
  if (!ticket) return 'Not Required';
  const explicit =
    ticket?.intake?.rawIntake?.authorizationStatus ||
    ticket?.raw?.intake?.authorizationStatus ||
    ticket?.intake?.authorizationStatus;
  if (explicit) return explicit;
  if (ticket?.accepted_at || ticket?.raw?.accepted_at || ticket?.acceptedAt || ticket?.status === 'Authorized') {
    return 'Authorized';
  }
  if (ticket?.status === 'Needs Authorization' || ticket?.status === 'Estimated') {
    return 'Pending Authorization';
  }
  return 'Not Required';
}

export function getTicketClientAuthorization(ticket) {
  if (!ticket) return null;
  const rawAuth =
    ticket?.intake?.rawIntake?.clientAuthorization ||
    ticket?.raw?.intake?.clientAuthorization ||
    ticket?.intake?.clientAuthorization ||
    null;

  const clientName = ticket?.client || ticket?.name || ticket?.raw?.name || 'Client';
  const clientEmail = ticket?.email || ticket?.raw?.email || '';

  if (rawAuth && typeof rawAuth === 'object' && (rawAuth.signedAt || rawAuth.signedBy)) {
    return {
      authorizationId: rawAuth.authorizationId || 'PORTAL-AUTH',
      status: rawAuth.status || 'Authorized',
      method: rawAuth.method || 'Client Portal Digital Signature',
      signedBy: rawAuth.signedBy || clientName,
      signedEmail: rawAuth.signedEmail || clientEmail,
      signatureType: rawAuth.signatureType === 'drawn' ? 'drawn' : 'typed',
      typedSignature: rawAuth.typedSignature || rawAuth.signedBy || clientName,
      signatureDataUrl: rawAuth.signatureDataUrl || '',
      signedAt: rawAuth.signedAt || ticket?.accepted_at || ticket?.raw?.accepted_at || ticket?.acceptedAt || '',
      authorizedAmount: rawAuth.authorizedAmount || '',
      documentsSigned: Array.isArray(rawAuth.documentsSigned) && rawAuth.documentsSigned.length > 0
        ? rawAuth.documentsSigned
        : ['Invoice / Estimate', 'Action Plan & Step-by-Step Guide'],
      agreedTerms: rawAuth.agreedTerms !== false,
      clientNotes: rawAuth.clientNotes || '',
      isLegacy: Boolean(rawAuth.isLegacy),
    };
  }

  const acceptedAt = ticket?.accepted_at || ticket?.raw?.accepted_at || ticket?.acceptedAt || null;
  if (acceptedAt) {
    return {
      authorizationId: 'PORTAL-AUTH',
      status: 'Authorized',
      method: 'Client Portal Approval',
      signedBy: clientName,
      signedEmail: clientEmail,
      signatureType: 'typed',
      typedSignature: clientName,
      signatureDataUrl: '',
      signedAt: acceptedAt,
      authorizedAmount: '',
      documentsSigned: ['Invoice / Estimate', 'Action Plan & Step-by-Step Guide'],
      agreedTerms: true,
      clientNotes: '',
      isLegacy: true,
    };
  }

  return null;
}

export function ticketRequiresAuthorization(ticket) {
  if (!ticket) return false;
  if (['Completed', 'Cancelled'].includes(ticket.status)) return false;
  if (Boolean(ticket.accepted_at || ticket.raw?.accepted_at || ticket.acceptedAt)) return false;
  const authStatus = getTicketAuthorizationStatus(ticket);
  if (authStatus === 'Authorized' || authStatus === 'Declined') return false;
  return ['Estimated', 'Needs Authorization'].includes(ticket.status) || authStatus === 'Pending Authorization';
}

export function renderAuthorizationBannerHtml(ticket) {
  const auth = getTicketClientAuthorization(ticket);
  if (!auth) return '';
  const dateDisplay = formatAuthorizationDateTime(auth.signedAt) || 'Recorded';
  return `<div class="auth-signed-banner" style="margin: 16px 0; padding: 12px 16px; background: #ecfdf5; border: 1.5px solid #6ee7b7; border-radius: 8px; color: #065f46; font-size: 13px; font-weight: 600;">✔ Digitally Authorized &amp; Signed by ${escapeHtmlAuth(auth.signedBy)} on ${escapeHtmlAuth(dateDisplay)} · Ref: <span style="font-family: monospace;">${escapeHtmlAuth(auth.authorizationId)}</span></div>`;
}

export function renderClientDigitalSignatureHtml(ticket, options = {}) {
  const {
    sectionLabel = 'Client Acceptance / Authorization',
    emptyLineLabel = 'Client Signature / Acknowledgement • Date: ________',
    documentRef = '',
    documentTitle = '',
  } = options || {};

  const clientName = ticket?.client || ticket?.name || ticket?.raw?.name || 'Client';
  const clientEmail = ticket?.email || ticket?.raw?.email || '';
  const auth = getTicketClientAuthorization(ticket);

  if (auth) {
    const sigGraphic =
      auth.signatureType === 'drawn' && auth.signatureDataUrl
        ? `<div style="min-height: 50px; max-height: 62px; display: flex; align-items: flex-end;"><img src="${escapeHtmlAuth(auth.signatureDataUrl)}" alt="Client Digital Signature" style="max-height: 58px; min-height: 36px; max-width: 100%; display: block; object-fit: contain;" /></div>`
        : `<div style="min-height: 50px; max-height: 62px; display: flex; align-items: flex-end; font-family: 'Brush Script MT', 'Segoe Script', 'Lucida Handwriting', cursive; font-size: 28px; color: #0f172a; line-height: 1.05; padding: 2px 0;">${escapeHtmlAuth(auth.typedSignature || auth.signedBy || clientName)}</div>`;

    const signedWhen = formatAuthorizationDateTime(auth.signedAt);
    const isInPerson = String(auth.method || '').toLowerCase().includes('in-person') || auth.source === 'tech-portal';
    const badgeTag = isInPerson ? 'DIGITALLY SIGNED (IN-PERSON)' : 'DIGITALLY SIGNED';
    const ticketCode =
      ticket?.ticket_code || ticket?.raw?.ticket_code || ticket?.displayId || ticket?.id || '';
    const clientDigest = sha256Hex(
      [
        documentRef,
        documentTitle,
        ticketCode,
        auth.authorizationId,
        auth.signedBy || clientName,
        auth.signedEmail || clientEmail,
        auth.signedAt || '',
      ].join('|')
    );
    const docDigestShort = `${clientDigest.slice(0, 12).toUpperCase()}…${clientDigest.slice(-8).toUpperCase()}`;

    return `
      <div>
        <div class="section-title" style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; margin-bottom: 6px; font-weight: 700;">${escapeHtmlAuth(sectionLabel)}</div>
        <div style="font-size: 15px; font-weight: 700; color: #1e293b;">${escapeHtmlAuth(clientName)}</div>
        ${clientEmail ? `<div style="font-size: 12px; color: #64748b;">${escapeHtmlAuth(clientEmail)}</div>` : ''}
        <div class="signature-box" style="margin-top: 8px; width: 100%;">
          ${sigGraphic}
          <div style="border-top: 1px solid #94a3b8; width: 100%; padding-top: 3px; font-size: 10px; color: #475569; margin-top: 3px;">
            Digitally Signed by ${escapeHtmlAuth(auth.signedBy || clientName)}${signedWhen ? ` • ${escapeHtmlAuth(signedWhen)}` : ''}
          </div>
          <div style="margin-top: 6px; padding: 4px 8px; border-radius: 5px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; font-size: 8.5px; line-height: 1.35;">
            <div style="font-family: monospace; font-weight: 700; letter-spacing: 0.2px;">
              ✔ ${escapeHtmlAuth(badgeTag)}<span style="font-family: inherit; font-weight: 500; color: #334155;"> · Auth ID: <span style="font-family: monospace;">${escapeHtmlAuth(auth.authorizationId)}</span> · ${escapeHtmlAuth(auth.method || 'Digital Signature')}</span>
            </div>
            <div style="color: #475569; font-family: monospace; font-size: 8px; word-break: break-all;">
              Doc SHA-256: ${escapeHtmlAuth(docDigestShort)}${signedWhen ? ` · ${escapeHtmlAuth(signedWhen)}` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div>
      <div class="section-title" style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; margin-bottom: 6px; font-weight: 700;">${escapeHtmlAuth(sectionLabel)}</div>
      <div style="font-size: 15px; font-weight: 700; color: #1e293b;">${escapeHtmlAuth(clientName)}</div>
      ${clientEmail ? `<div style="font-size: 12px; color: #64748b;">${escapeHtmlAuth(clientEmail)}</div>` : ''}
      <div class="signature-box" style="margin-top: 8px; min-height: 50px; display: flex; flex-direction: column; justify-content: flex-end;">
        <div style="border-top: 1px solid #94a3b8; width: 100%; padding-top: 3px; font-size: 10px; color: #64748b; margin-top: 48px;">
          ${escapeHtmlAuth(emptyLineLabel)}
        </div>
      </div>
    </div>
  `;
}
