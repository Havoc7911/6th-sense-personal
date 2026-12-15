// Vercel Serverless Function: /api/send-signed-documents
// Dispatches signed Invoice and/or signed Action Plan & Step-by-Step Guide HTML copies
// to the client after digital authorization via Resend (or logs cleanly in fallback mode).

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const {
      to,
      clientName = 'Client',
      ticketCode = '',
      authorizationId = '',
      signedAt = '',
      signedBy = '',
      sendInvoice = false,
      sendActionPlan = false,
      invoiceHtml = '',
      actionPlanHtml = '',
      invoiceFilename = 'Signed_Invoice.html',
      actionPlanFilename = 'Signed_Action_Plan.html',
      invoiceFileUrl = '',
      actionPlanFileUrl = '',
      portalUrl = '',
    } = body;

    if (!to) {
      return res.status(400).json({ error: 'Missing recipient email address (to)' });
    }
    if (!sendInvoice && !sendActionPlan) {
      return res.status(400).json({ error: 'Select at least one signed document to email.' });
    }

    const documentsSent = [];
    const attachments = [];

    if (sendInvoice && invoiceHtml) {
      documentsSent.push('Signed Invoice');
      attachments.push({
        filename: invoiceFilename || 'Signed_Invoice.html',
        content: Buffer.from(String(invoiceHtml), 'utf8').toString('base64'),
      });
    } else if (sendInvoice) {
      documentsSent.push('Signed Invoice');
    }

    if (sendActionPlan && actionPlanHtml) {
      documentsSent.push('Signed Action Plan & Guide');
      attachments.push({
        filename: actionPlanFilename || 'Signed_Action_Plan.html',
        content: Buffer.from(String(actionPlanHtml), 'utf8').toString('base64'),
      });
    } else if (sendActionPlan) {
      documentsSent.push('Signed Action Plan & Guide');
    }

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail =
      process.env.MAIL_FROM ||
      process.env.RESEND_FROM_EMAIL ||
      '6th Sense Personal <onboarding@resend.dev>';

    const codeTag = ticketCode ? `[${ticketCode}] ` : '';
    const subject = `${codeTag}Signed Copy: ${documentsSent.join(' & ')} — 6th Sense Personal`;

    const signedDateText = signedAt
      ? new Date(signedAt).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : 'Recorded';

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', 'Segoe UI', Roboto, sans-serif; background:#F4F2EE; color:#1E242B; padding:28px; border-radius:12px;">
        <div style="max-width:620px; margin:0 auto; background:#FFFFFF; border:1px solid #C8C2B8; border-top:3px solid #F97316; border-radius:12px; padding:24px;">
          <div style="font-size:11px; font-family:'IBM Plex Mono', monospace; text-transform:uppercase; letter-spacing:0.1em; color:#047857; font-weight:700;">
            6th Sense Personal · Signed Authorization Copies
          </div>
          <h2 style="margin:8px 0 12px; color:#1E242B; font-size:20px;">
            Your Signed Service Document${documentsSent.length > 1 ? 's' : ''}
          </h2>
          <p style="margin:0 0 16px; color:#5B6470; font-size:14px;">
            Hello ${escapeHtml(clientName || 'Client')}, attached ${documentsSent.length > 1 ? 'are your signed copies' : 'is your signed copy'} for ${ticketCode ? `ticket <strong style="color:#1E242B;">${escapeHtml(ticketCode)}</strong>` : 'your service'}.
          </p>
          <div style="background:#F8F6F2; border:1px solid rgba(5,150,105,0.3); border-radius:10px; padding:14px 16px; margin-bottom:16px; font-size:13px; color:#1E242B;">
            <div style="margin-bottom:6px;"><strong style="color:#047857;">Signed By:</strong> ${escapeHtml(signedBy || clientName || 'Client')}</div>
            <div style="margin-bottom:6px;"><strong style="color:#047857;">Signed At:</strong> ${escapeHtml(signedDateText)}</div>
            ${authorizationId ? `<div style="margin-bottom:6px;"><strong style="color:#047857;">Authorization Ref:</strong> <span style="font-family:'IBM Plex Mono', monospace;">${escapeHtml(authorizationId)}</span></div>` : ''}
            <div><strong style="color:#047857;">Included:</strong> ${escapeHtml(documentsSent.join(', '))}</div>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:16px;">
            ${invoiceFileUrl && sendInvoice ? `<a href="${escapeHtml(invoiceFileUrl)}" style="display:inline-block; background:#2563EB; color:#FFFFFF; text-decoration:none; padding:10px 16px; border-radius:8px; font-weight:600; font-size:13px; margin-right:8px;">View Signed Invoice</a>` : ''}
            ${actionPlanFileUrl && sendActionPlan ? `<a href="${escapeHtml(actionPlanFileUrl)}" style="display:inline-block; background:#059669; color:#FFFFFF; text-decoration:none; padding:10px 16px; border-radius:8px; font-weight:600; font-size:13px; margin-right:8px;">View Signed Action Plan</a>` : ''}
            ${portalUrl ? `<a href="${escapeHtml(portalUrl)}" style="display:inline-block; background:#1E242B; color:#FFFFFF; text-decoration:none; padding:10px 16px; border-radius:8px; font-weight:600; font-size:13px;">Open Client Portal</a>` : ''}
          </div>
          <p style="margin:18px 0 0; font-size:11px; color:#5B6470;">
            The signed HTML document${attachments.length > 1 ? 's are' : ' is'} attached directly to this email for offline viewing and printing.
          </p>
        </div>
      </div>
    `;

    if (!resendKey) {
      console.log('[send-signed-documents fallback]', {
        to,
        subject,
        documentsSent,
        authorizationId,
        attachmentCount: attachments.length,
      });
      return res.status(200).json({
        success: true,
        provider: 'logged',
        sentTo: to,
        documentsSent,
      });
    }

    const payload = {
      from: fromEmail,
      to: [to],
      subject,
      html,
      ...(attachments.length > 0 ? { attachments } : {}),
    };

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({
        error: data?.message || 'Resend API failed',
        details: data,
      });
    }

    return res.status(200).json({
      success: true,
      provider: 'resend',
      id: data?.id || null,
      sentTo: to,
      documentsSent,
    });
  } catch (err) {
    console.error('[send-signed-documents error]', err);
    return res.status(500).json({ error: err?.message || 'Internal error sending signed documents' });
  }
}
