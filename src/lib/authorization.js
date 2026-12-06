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
  } = options || {};

  const clientName = ticket?.client || ticket?.name || ticket?.raw?.name || 'Client';
  const clientEmail = ticket?.email || ticket?.raw?.email || '';
  const auth = getTicketClientAuthorization(ticket);

  if (auth) {
    const sigGraphic =
      auth.signatureType === 'drawn' && auth.signatureDataUrl
        ? `<img src="${escapeHtmlAuth(auth.signatureDataUrl)}" alt="Client Digital Signature" style="max-height: 52px; max-width: 240px; display: block; object-fit: contain;" />`
        : `<div style="font-family: 'Brush Script MT', 'Segoe Script', 'Lucida Handwriting', cursive; font-size: 28px; color: #0f172a; line-height: 1.15; padding: 2px 0;">${escapeHtmlAuth(auth.typedSignature || auth.signedBy || clientName)}</div>`;

    const signedWhen = formatAuthorizationDateTime(auth.signedAt);
    const emailMeta = auth.signedEmail ? ` · ${escapeHtmlAuth(auth.signedEmail)}` : '';
    const isInPerson = String(auth.method || '').toLowerCase().includes('in-person') || auth.source === 'tech-portal';
    const badgeTag = isInPerson ? 'DIGITALLY SIGNED (IN-PERSON)' : 'DIGITALLY SIGNED';

    return `
      <div>
        <div class="section-title" style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; margin-bottom: 6px; font-weight: 700;">${escapeHtmlAuth(sectionLabel)}</div>
        <div style="font-size: 14px; font-weight: 600; color: #1e293b;">${escapeHtmlAuth(clientName)}</div>
        ${clientEmail ? `<div style="font-size: 12px; color: #64748b;">${escapeHtmlAuth(clientEmail)}</div>` : ''}
        <div class="signature-box" style="margin-top: 8px; min-height: 52px;">
          ${sigGraphic}
          <div style="border-top: 1px solid #94a3b8; width: 90%; padding-top: 4px; font-size: 11px; color: #334155; margin-top: 4px;">
            Digitally Signed by ${escapeHtmlAuth(auth.signedBy || clientName)}${signedWhen ? ` • ${escapeHtmlAuth(signedWhen)}` : ''}
          </div>
          <div style="display: inline-block; margin-top: 5px; padding: 2px 7px; border-radius: 4px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; font-family: monospace; font-size: 10px; font-weight: 700;">
            ${badgeTag} · ${escapeHtmlAuth(auth.authorizationId)}${emailMeta}
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div>
      <div class="section-title" style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; margin-bottom: 6px; font-weight: 700;">${escapeHtmlAuth(sectionLabel)}</div>
      <div style="font-size: 14px; font-weight: 600; color: #1e293b;">${escapeHtmlAuth(clientName)}</div>
      ${clientEmail ? `<div style="font-size: 12px; color: #64748b;">${escapeHtmlAuth(clientEmail)}</div>` : ''}
      <div class="signature-box" style="margin-top: 10px; min-height: 52px;">
        <div style="border-top: 1px solid #94a3b8; width: 85%; padding-top: 4px; font-size: 11px; color: #64748b; margin-top: 36px;">
          ${escapeHtmlAuth(emptyLineLabel)}
        </div>
      </div>
    </div>
  `;
}
