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
          <div style="font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px; border-radius: 8px; max-width: 600px;">
            <h2 style="color: #ff6b00; margin-top: 0;">6th Sense Personal — Assignment Update</h2>
            <p style="font-size: 14px; color: #cbd5e1;">Hello <strong>${escapeHtml(recipient.name)}</strong>,</p>
            <div style="background: rgba(255, 107, 0, 0.1); border-left: 4px solid #ff6b00; padding: 14px 16px; margin: 16px 0; border-radius: 4px;">
              <div style="font-size: 12px; text-transform: uppercase; color: #fdba74; font-weight: bold;">
                ${escapeHtml(typeLabel)} ${escapeHtml(itemCode)} ${ticketCode ? `• Ticket ${escapeHtml(ticketCode)}` : ''}
              </div>
              <div style="font-size: 16px; font-weight: bold; color: #ffffff; margin-top: 4px;">
                ${escapeHtml(itemTitle)}
              </div>
              <div style="font-size: 13px; color: #cbd5e1; margin-top: 6px;">
                Assigned to: <strong>${escapeHtml(assigneeName)}</strong>
                ${dueDate ? ` • Target Date: <strong>${escapeHtml(dueDate)}</strong>` : ''}
              </div>
              ${details ? `<p style="margin: 10px 0 0 0; font-size: 13px; color: #e2e8f0; white-space: pre-line;">${escapeHtml(details)}</p>` : ''}
            </div>
            <div style="margin-top: 20px;">
              <a href="${portalUrl}" style="background: #ff6b00; color: #000000; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 13px; display: inline-block;">
                Open ${recipient.role === 'client' ? 'Client Portal' : 'Tech Portal'}
              </a>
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
