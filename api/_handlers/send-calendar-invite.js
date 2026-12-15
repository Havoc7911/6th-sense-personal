// Vercel Serverless Function: /api/send-calendar-invite
// Dispatches a calendar invitation (.ics attachment + email summary) for Meeting / Consult events
// via Resend when configured, or logs cleanly in fallback mode so portal workflows remain resilient.

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const {
      to,
      clientName,
      ticketCode,
      eventType = 'Meeting',
      title,
      scheduledDisplay,
      durationMinutes = 60,
      location = '',
      meetingStatus = 'Confirmed',
      notes = '',
      googleCalendarUrl = '',
      portalUrl = '',
      icsContent = '',
      icsFilename = '6th-sense-event.ics',
    } = body;

    if (!to) {
      return res.status(400).json({ error: 'Missing recipient email address (to)' });
    }

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || '6th Sense Concierge <onboarding@resend.dev>';
    const eventTitle = title || `${eventType} — ${ticketCode || '6th Sense'}`;
    const subject = `[6th Sense${ticketCode ? ` · ${ticketCode}` : ''}] ${eventType} (${meetingStatus}): ${eventTitle}`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', 'Segoe UI', Roboto, sans-serif; background:#F4F2EE; color:#1E242B; padding:28px; border-radius:12px;">
        <div style="max-width:600px; margin:0 auto; background:#FFFFFF; border:1px solid #C8C2B8; border-top:3px solid #F97316; border-radius:12px; padding:24px;">
          <div style="font-size:11px; font-family:'IBM Plex Mono', monospace; text-transform:uppercase; letter-spacing:0.1em; color:#2563EB; font-weight:700;">
            6th Sense Personal · ${escapeHtml(eventType)} ${escapeHtml(meetingStatus)}
          </div>
          <h2 style="margin:8px 0 12px; color:#1E242B; font-size:20px;">${escapeHtml(eventTitle)}</h2>
          <p style="margin:0 0 16px; color:#5B6470; font-size:14px;">
            Hello ${escapeHtml(clientName || 'Client')}, your ${escapeHtml(eventType.toLowerCase())} has been logged with status <strong style="color:#1E242B;">${escapeHtml(meetingStatus)}</strong>.
          </p>
          <div style="background:#F8F6F2; border:1px solid #C8C2B8; border-radius:10px; padding:14px 16px; margin-bottom:16px; font-size:13px; color:#1E242B;">
            <div style="margin-bottom:6px;"><strong style="color:#2563EB;">When:</strong> ${escapeHtml(scheduledDisplay || 'Scheduled')} (${escapeHtml(durationMinutes)} mins)</div>
            ${location ? `<div style="margin-bottom:6px;"><strong style="color:#2563EB;">Location / Link:</strong> ${escapeHtml(location)}</div>` : ''}
            ${ticketCode ? `<div style="margin-bottom:6px;"><strong style="color:#2563EB;">Ticket:</strong> ${escapeHtml(ticketCode)}</div>` : ''}
            ${notes ? `<div style="margin-top:8px; color:#5B6470; white-space:pre-wrap;">${escapeHtml(notes)}</div>` : ''}
          </div>
          <div style="margin-top:18px;">
            ${googleCalendarUrl ? `<a href="${escapeHtml(googleCalendarUrl)}" style="display:inline-block; background:#2563EB; color:#FFFFFF; text-decoration:none; padding:10px 16px; border-radius:8px; font-weight:600; font-size:13px; margin-right:10px;">Add to Google Calendar</a>` : ''}
            ${portalUrl ? `<a href="${escapeHtml(portalUrl)}" style="display:inline-block; background:#1E242B; color:#FFFFFF; text-decoration:none; padding:10px 16px; border-radius:8px; font-weight:600; font-size:13px;">Open Client Portal</a>` : ''}
          </div>
          <p style="margin:18px 0 0; font-size:11px; color:#5B6470;">
            An .ics calendar attachment is included with this email when supported by your mail provider.
          </p>
        </div>
      </div>
    `;

    if (!resendKey) {
      console.log('[send-calendar-invite fallback]', { to, subject, eventType, meetingStatus, scheduledDisplay });
      return res.status(200).json({
        success: true,
        provider: 'logged',
        sentTo: to,
      });
    }

    const payload = {
      from: fromEmail,
      to: [to],
      subject,
      html,
    };

    if (icsContent) {
      payload.attachments = [
        {
          filename: icsFilename,
          content: Buffer.from(icsContent, 'utf8').toString('base64'),
        },
      ];
    }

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
      return res.status(resp.status).json({ error: data?.message || 'Resend API failed', details: data });
    }

    return res.status(200).json({
      success: true,
      provider: 'resend',
      id: data?.id || null,
      sentTo: to,
    });
  } catch (err) {
    console.error('[send-calendar-invite error]', err);
    return res.status(500).json({ error: err?.message || 'Internal error sending calendar invite' });
  }
}
