/**
 * Vercel Serverless Function: /api/send-assignment-notification
 * Sends email notifications via Resend for objective/resource/step assignments.
 * - Always notifies Jonathan McCulley when assigned to Technician or Joint.
 * - Notifies client email ONLY when clientEmailAuthorized === true.
 */

function escapeHtml(val = '') {
  return String(val ?? '')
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
    const {
      ticketCode = '',
      itemType = 'objective',
      itemCode = '',
      itemTitle = '',
      details = '',
      dueDate = '',
      assigneeRole = 'technician',
      assigneeName = 'Jonathan McCulley',
      clientName = '',
      clientEmail = '',
      clientEmailAuthorized = false,
      techEmail = '',
    } = req.body || {};

    const resolvedTechEmail = techEmail || process.env.TECH_NOTIFY_EMAIL || 'jmcc5271@gmail.com';
    const resendApiKey = process.env.RESEND_API_KEY;
    const fromAddr = process.env.MAIL_FROM || '6th Sense Personal <no-reply@6th-sense-personal.vercel.app>';

    const recipients = [];
    if (assigneeRole === 'technician' || assigneeRole === 'joint') {
      recipients.push({ email: resolvedTechEmail, role: 'technician', name: 'Jonathan McCulley' });
    }
    if (
      (assigneeRole === 'client' || assigneeRole === 'joint') &&
      clientEmailAuthorized === true &&
      clientEmail
    ) {
      recipients.push({ email: clientEmail, role: 'client', name: clientName || 'Valued Client' });
    }

    if (recipients.length === 0) {
      return res.status(200).json({
        success: true,
        sentTo: [],
        skippedReason: clientEmailAuthorized ? 'No matching recipient email' : 'Client email notifications not authorized; handled via ticket chat',
      });
    }

    const typeLabel =
      itemType === 'resource' ? 'Required Resource' : itemType === 'step' ? 'Action Step' : 'Objective';
    const codeDisplay = itemCode ? `[${itemCode}] ` : '';
    const ticketDisplay = ticketCode ? `[${ticketCode}] ` : '';

    const sentTo = [];
    if (resendApiKey) {
      for (const recipient of recipients) {
        const portalUrl =
          recipient.role === 'client'
            ? `https://6th-sense-personal.vercel.app/portal?email=${encodeURIComponent(recipient.email)}`
            : 'https://6th-sense-personal.vercel.app/tech';

        const html = `
          <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #F4F2EE; color: #1E242B; padding: 28px; border-radius: 12px;">
            <div style="max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 1px solid #C8C2B8; border-top: 3px solid #F97316; border-radius: 12px; padding: 24px;">
              <div style="font-size: 11px; font-family: 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: 0.1em; color: #2563EB; font-weight: 600;">
                6th Sense Personal · Assignment Update
              </div>
              <p style="font-size: 14px; color: #5B6470; margin: 12px 0;">Hello <strong style="color: #1E242B;">${escapeHtml(recipient.name)}</strong>,</p>
              <div style="background: #F8F6F2; border-left: 4px solid #F97316; padding: 14px 16px; margin: 16px 0; border-radius: 6px;">
                <div style="font-size: 11px; font-family: 'IBM Plex Mono', monospace; text-transform: uppercase; color: #C2410C; font-weight: 700;">
                  ${escapeHtml(typeLabel)} ${escapeHtml(itemCode)} ${ticketCode ? `• Ticket ${escapeHtml(ticketCode)}` : ''}
                </div>
                <div style="font-size: 16px; font-weight: bold; color: #1E242B; margin-top: 4px;">
                  ${escapeHtml(itemTitle)}
                </div>
                <div style="font-size: 13px; color: #5B6470; margin-top: 6px;">
                  Assigned to: <strong style="color: #1E242B;">${escapeHtml(assigneeName)}</strong>
                  ${dueDate ? ` • Target Date: <strong style="color: #1E242B;">${escapeHtml(dueDate)}</strong>` : ''}
                </div>
                ${details ? `<p style="margin: 10px 0 0 0; font-size: 13px; color: #1E242B; white-space: pre-line;">${escapeHtml(details)}</p>` : ''}
              </div>
              <div style="margin-top: 20px;">
                <a href="${portalUrl}" style="background: #1E242B; color: #FFFFFF; padding: 10px 18px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 13px; display: inline-block;">
                  Open ${recipient.role === 'client' ? 'Client Portal' : 'Tech Portal'}
                </a>
              </div>
            </div>
          </div>
        `;

        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromAddr,
              to: [recipient.email],
              subject: `${ticketDisplay}${typeLabel} Assigned: ${codeDisplay}${itemTitle}`,
              html,
            }),
          });
          sentTo.push(recipient.email);
        } catch (sendErr) {
          console.warn('Assignment email dispatch failed for', recipient.email, sendErr?.message);
        }
      }
      return res.status(200).json({ success: true, provider: 'resend', sentTo });
    }

    console.log(
      `[Assignment Notification Log] ${ticketDisplay}${typeLabel} ${codeDisplay}"${itemTitle}" -> ${assigneeName} (Recipients: ${recipients.map((r) => r.email).join(', ')})`
    );
    return res.status(200).json({
      success: true,
      provider: 'logged',
      sentTo: recipients.map((r) => r.email),
    });
  } catch (err) {
    console.error('send-assignment-notification error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
