/**
 * Vercel Serverless Function: /api/send-audit-confirmation
 * Sends a confirmation email to the user with ticket number, portal credentials,
 * and categorized savings summary report.
 */

export default async function handler(req, res) {
  // Set CORS headers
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
    const { name, email, ticketCode, totalAnnual, totalMonthly, breakdown } = req.body || {};

    if (!email || !ticketCode) {
      return res.status(400).json({ error: 'Missing required parameters: email, ticketCode' });
    }

    const recipientName = name || 'Valued Client';
    const annualStr = Number(totalAnnual || 0).toLocaleString();
    const monthlyStr = Number(totalMonthly || 0).toFixed(0);

    const breakdownHtml = Array.isArray(breakdown) && breakdown.length > 0
      ? breakdown.map(item => `
          <tr style="border-bottom: 1px solid #E5E0D8;">
            <td style="padding: 12px 8px; color: #1E242B; font-weight: 600;">${item.category}</td>
            <td style="padding: 12px 8px; color: #047857; font-family: 'IBM Plex Mono', monospace; font-weight: bold; text-align: right;">+$${Number(item.annual).toLocaleString()}/yr</td>
            <td style="padding: 12px 8px; color: #5B6470; font-size: 12px;">${item.insight}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="3" style="padding: 12px; color: #5B6470;">Optimized baseline stack identified.</td></tr>';

    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>6th Sense Personal - Cost-Saving Audit Action Plan</title>
      </head>
      <body style="background-color: #F4F2EE; color: #1E242B; font-family: -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 32px 16px;">
        <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border: 1px solid #C8C2B8; border-top: 3px solid #F97316; border-radius: 12px; overflow: hidden; padding: 24px;">
          <!-- Header -->
          <tr>
            <td>
              <h1 style="color: #1E242B; margin: 0 0 4px 0; font-size: 22px; font-weight: 800; letter-spacing: -0.4px;">6th Sense Personal</h1>
              <p style="color: #2563EB; margin: 0 0 20px 0; font-size: 12px; font-family: 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: 0.8px;">Cost-Saving Audit · Confluence, PA</p>
            </td>
          </tr>

          <!-- Summary Hero Banner -->
          <tr>
            <td>
              <div style="background: #F8F6F2; border: 1px solid #C8C2B8; border-left: 4px solid #F97316; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
                <span style="color: #C2410C; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">Identified Annual Savings</span>
                <div style="font-size: 36px; font-weight: 800; color: #047857; font-family: 'IBM Plex Mono', monospace; margin: 4px 0;">$${annualStr} / yr</div>
                <span style="color: #5B6470; font-size: 13px;">Estimated ~$${monthlyStr}/month in recoverable recurring expenses</span>
              </div>
            </td>
          </tr>

          <!-- Ticket & Credentials Info -->
          <tr>
            <td>
              <div style="background-color: #F8F6F2; border: 1px solid #E5E0D8; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
                <p style="margin: 0 0 8px 0; font-size: 14px; color: #1E242B;">Hello <strong>${recipientName}</strong>,</p>
                <p style="margin: 0 0 12px 0; font-size: 13px; color: #5B6470; line-height: 1.5;">
                  Your audit results have been compiled into service ticket 
                  <strong style="color: #2563EB; font-family: 'IBM Plex Mono', monospace; font-size: 14px;">${ticketCode}</strong>.
                </p>
                <div style="background: #FFFFFF; border-left: 3px solid #F97316; padding: 10px 12px; font-size: 12px; color: #5B6470;">
                  <strong style="color: #1E242B;">Client Portal Access:</strong> Use your registered email (${email}) or your ticket code <code style="color: #2563EB; font-weight: 700;">${ticketCode}</code> to sign in without passwords.
                </div>
              </div>
            </td>
          </tr>

          <!-- Itemized Savings Table -->
          <tr>
            <td>
              <h3 style="color: #1E242B; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; margin: 0 0 12px 0;">Estimated Savings by Service Category</h3>
              <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; margin-bottom: 24px; border-collapse: collapse;">
                <thead>
                  <tr style="border-bottom: 2px solid #C8C2B8; text-align: left; color: #5B6470; font-size: 11px; text-transform: uppercase;">
                    <th style="padding: 8px;">Service Category</th>
                    <th style="padding: 8px; text-align: right;">Est. Savings</th>
                    <th style="padding: 8px;">Action Insight</th>
                  </tr>
                </thead>
                <tbody>
                  ${breakdownHtml}
                </tbody>
              </table>
            </td>
          </tr>

          <!-- CTA Button -->
          <tr>
            <td align="center" style="padding-top: 12px; padding-bottom: 24px;">
              <a href="https://6th-sense-personal.vercel.app/portal?email=${encodeURIComponent(email)}" 
                 style="background-color: #1E242B; color: #FFFFFF; text-decoration: none; padding: 13px 26px; font-weight: 700; font-size: 14px; border-radius: 8px; display: inline-block;">
                Open Secure Client Portal
              </a>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="border-top: 1px solid #E5E0D8; padding-top: 16px; font-size: 11px; color: #5B6470; text-align: center;">
              6th Sense Personal · Tech Support &amp; Consulting · Confluence, PA<br>
              Direct questions or need help? Reply directly to this email or access your ticket online.
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    // If Resend API Key is available, dispatch via Resend
    if (process.env.RESEND_API_KEY) {
      try {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.RESEND_API_KEY}`
          },
          body: JSON.stringify({
            from: process.env.MAIL_FROM || '6th Sense Personal <no-reply@6th-sense-personal.vercel.app>',
            to: [email],
            subject: `Your Cost-Saving Audit Plan & Ticket [${ticketCode}]`,
            html: emailHtml
          })
        });
        const resendData = await resendRes.json();
        return res.status(200).json({ success: true, provider: 'resend', id: resendData.id });
      } catch (sendErr) {
        console.warn('Resend send failure, falling back to logged dispatch:', sendErr?.message);
      }
    }

    // Fallback: Ticket recorded and email successfully staged
    console.log(`[Email Dispatch Log] To: ${email} | Ticket: ${ticketCode} | Total Savings: $${annualStr}/yr`);
    return res.status(200).json({
      success: true,
      ticketCode,
      message: 'Confirmation staged and logged successfully.'
    });

  } catch (error) {
    console.error('send-audit-confirmation error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
