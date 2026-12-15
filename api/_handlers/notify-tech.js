/**
 * Vercel Serverless Function: /api/notify-tech
 * Sends real-time notifications (email / SMS gateway) to the technician
 * for new service tickets, info/quote requests, and client messages.
 */

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { type, title, message, ticketCode, clientName, clientEmail, clientPhone } = req.body || {};

    const techEmail = process.env.TECH_NOTIFY_EMAIL || 'jmcc5271@gmail.com';
    const techPhone = process.env.TECH_NOTIFY_PHONE || '7247803223';
    const resendApiKey = process.env.RESEND_API_KEY;

    const eventTitle = title || (type === 'quote' ? 'New Information / Quote Request' : type === 'message' ? 'New Client Message' : 'New Service Ticket');
    const displayCode = ticketCode ? `[${ticketCode}]` : '';

    console.log(`[Tech Notification] ${eventTitle} ${displayCode} for ${clientName || 'Client'}: ${message || ''}`);

    if (resendApiKey) {
      try {
        const emailHtml = `
          <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #F4F2EE; color: #1E242B; padding: 28px; border-radius: 12px;">
            <div style="max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 1px solid #C8C2B8; border-top: 3px solid #F97316; border-radius: 12px; padding: 24px;">
              <div style="font-size: 11px; font-family: 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: 0.1em; color: #2563EB; font-weight: 600;">
                6th Sense Personal · Tech Alert
              </div>
              <h2 style="color: #1E242B; margin: 8px 0 14px 0; font-size: 20px;">${eventTitle} ${displayCode}</h2>
              <div style="background: #F8F6F2; border-left: 4px solid #F97316; padding: 12px 16px; margin: 16px 0; border-radius: 6px;">
                <p style="margin: 0; color: #1E242B; font-size: 14px;">${message || 'A new action was submitted on the portal.'}</p>
              </div>
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #5B6470; margin-top: 16px;">
                ${clientName ? `<tr><td style="padding: 6px 0; color: #5B6470;">Client:</td><td style="color: #1E242B; font-weight: bold;">${clientName}</td></tr>` : ''}
                ${clientEmail ? `<tr><td style="padding: 6px 0; color: #5B6470;">Email:</td><td style="color: #2563EB;">${clientEmail}</td></tr>` : ''}
                ${clientPhone ? `<tr><td style="padding: 6px 0; color: #5B6470;">Phone:</td><td style="color: #1E242B;">${clientPhone}</td></tr>` : ''}
                ${ticketCode ? `<tr><td style="padding: 6px 0; color: #5B6470;">Ref Code:</td><td style="font-family: 'IBM Plex Mono', monospace; color: #C2410C; font-weight: 600;">${ticketCode}</td></tr>` : ''}
              </table>
              <div style="margin-top: 24px;">
                <a href="https://6th-sense-personal.vercel.app/tech" style="background: #1E242B; color: #FFFFFF; padding: 10px 18px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 13px; display: inline-block;">Open Tech Portal</a>
              </div>
            </div>
          </div>
        `;

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: '6th Sense Personal Alerts <system@resend.dev>',
            to: [techEmail],
            subject: `🚨 ${eventTitle} ${displayCode} - 6th Sense Personal`,
            html: emailHtml
          })
        });

        const resData = await resendRes.json();
        return res.status(200).json({ success: true, provider: 'resend', id: resData.id });
      } catch (sendErr) {
        console.warn('Resend send failed, falling back to logged dispatch:', sendErr?.message);
      }
    }

    return res.status(200).json({
      success: true,
      logged: true,
      notification: { eventTitle, displayCode, clientName, clientPhone, clientEmail }
    });
  } catch (error) {
    console.error('notify-tech error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
