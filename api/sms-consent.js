// Vercel Serverless Function: /api/sms-consent
// - GET ?publicInfo=1 : returns public SMS availability & business number (no secrets)
// - GET ?health=1     : admin-authenticated SMS/Twilio health & webhook URLs for Tech Settings
// - POST              : dispatches fixed-template welcome SMS after Client Portal self-authorization

import {
  authenticateTechRequest,
  createServerSupabase,
  getIntegrationHealth,
  getSupabaseConfig,
} from './_lib/supabaseAdmin.js';
import {
  getSmsProviderConfig,
  resolvePublicBaseUrl,
  sendProviderSms,
  normalizePhoneE164,
  buildWelcomeSmsText,
} from './_lib/smsProvider.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const cfg = getSmsProviderConfig();
    const baseUrl = resolvePublicBaseUrl(req);
    const isPublicOnly = String(req.query?.publicInfo || '') === '1';

    if (isPublicOnly) {
      return res.status(200).json({
        configured: cfg.configured,
        publicSmsNumber: cfg.fromNumberDisplay || cfg.fromNumber || '',
        publicSmsNumberE164: cfg.fromNumber || '',
      });
    }

    const auth = await authenticateTechRequest(req);
    if (!auth.ok) {
      return res.status(auth.status || 401).json({ error: auth.error || 'Unauthorized' });
    }

    return res.status(200).json({
      ok: true,
      health: {
        ...getIntegrationHealth(),
        provider: cfg.provider,
        publicSmsNumber: cfg.fromNumberDisplay || cfg.fromNumber || '',
        enableIcsMms: cfg.enableIcsMms,
        inboundWebhookUrl: baseUrl ? `${baseUrl}/api/sms-inbound` : '/api/sms-inbound',
        statusWebhookUrl: baseUrl ? `${baseUrl}/api/sms-status` : '/api/sms-status',
      },
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const clientEmail = String(body.clientEmail || '').trim().toLowerCase();
    const ticketId = body.ticketId || null;
    const rawPhone = String(body.phone || '').trim();
    const phoneE164 = normalizePhoneE164(rawPhone);

    if (!clientEmail || !phoneE164) {
      return res.status(400).json({ error: 'Client email and valid phone number are required.' });
    }

    const { serviceRoleKey } = getSupabaseConfig();
    if (!serviceRoleKey) {
      // Gracefully log welcome SMS when server service key is not configured
      const cfg = getSmsProviderConfig();
      const welcomeText = buildWelcomeSmsText({ ticketCode: body.ticketCode || '' });
      return res.status(200).json({
        success: true,
        provider: cfg.configured ? 'skipped-no-service-key' : 'logged',
        welcomeText,
      });
    }

    const sb = createServerSupabase({ mode: 'service' });

    // Verify ownership: caller's email must match ticket (if provided) or have a valid opted_in consent
    let ticketRow = null;
    if (ticketId) {
      const { data } = await sb.from('tickets').select('*').eq('id', ticketId).maybeSingle();
      ticketRow = data || null;
      if (!ticketRow || String(ticketRow.email || '').trim().toLowerCase() !== clientEmail) {
        return res.status(403).json({ error: 'Email does not match ticket.' });
      }
      if (!ticketRow.intake?.notificationPrefs?.smsClientAuthorized) {
        return res.status(403).json({ error: 'SMS authorization not recorded on ticket.' });
      }
    } else {
      const { data: consentRow } = await sb
        .from('sms_consents')
        .select('*')
        .ilike('client_email', clientEmail)
        .eq('phone_e164', phoneE164)
        .eq('status', 'opted_in')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!consentRow) {
        return res.status(403).json({ error: 'No active SMS consent found for this client.' });
      }
    }

    const welcomeBody = buildWelcomeSmsText({ ticketCode: ticketRow?.ticket_code || body.ticketCode || '' });
    const baseUrl = resolvePublicBaseUrl(req);
    const statusCallback = baseUrl && /^https:\/\//i.test(baseUrl) ? `${baseUrl}/api/sms-status` : '';

    const sendRes = await sendProviderSms({
      to: phoneE164,
      body: welcomeBody,
      statusCallback,
    });

    if (sendRes.ok) {
      try {
        await sb.from('sms_messages').insert({
          ticket_id: ticketRow?.id || null,
          direction: 'outbound',
          from_phone: sendRes.from || 'LOGGED_MODE',
          to_phone: phoneE164,
          body: welcomeBody,
          media_items: [],
          has_ics: false,
          provider: sendRes.provider,
          provider_sid: sendRes.sid,
          delivery_status: sendRes.status || 'queued',
          metadata: { kind: 'welcome_confirmation' },
        });
      } catch {
        // non-fatal
      }
    }

    return res.status(200).json({
      success: Boolean(sendRes.ok),
      provider: sendRes.provider,
      sid: sendRes.sid || null,
      deliveryStatus: sendRes.status || 'logged',
    });
  } catch (err) {
    console.error('[sms-consent error]', err);
    return res.status(500).json({ error: err?.message || 'Internal error dispatching welcome SMS' });
  }
}
