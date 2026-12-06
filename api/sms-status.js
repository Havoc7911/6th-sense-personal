// Vercel Serverless Function: /api/sms-status
// Twilio StatusCallback webhook: updates delivery_status on sms_messages and linked ticket_events.

import { createServerSupabase, getSupabaseConfig } from './_lib/supabaseAdmin.js';
import { parseFormBody, verifyTwilioSignature } from './_lib/smsProvider.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const params = await parseFormBody(req);
    const sigCheck = verifyTwilioSignature(req, params);
    if (!sigCheck.valid) {
      return res.status(403).json({ error: sigCheck.error || 'Invalid signature' });
    }

    const messageSid = String(params.MessageSid || params.SmsSid || '').trim();
    const messageStatus = String(params.MessageStatus || params.SmsStatus || '').trim().toLowerCase();
    const errorCode = String(params.ErrorCode || '').trim();
    const errorMessage = String(params.ErrorMessage || '').trim();

    if (!messageSid || !messageStatus) {
      return res.status(400).json({ error: 'Missing MessageSid or MessageStatus' });
    }

    const { serviceRoleKey } = getSupabaseConfig();
    if (!serviceRoleKey) {
      return res.status(200).json({ ok: true, skipped: 'Service role key unavailable' });
    }

    const sb = createServerSupabase({ mode: 'service' });
    const formattedErr = [errorCode ? `Code ${errorCode}` : '', errorMessage].filter(Boolean).join(': ');

    const { data: updatedRows, error: updErr } = await sb
      .from('sms_messages')
      .update({
        delivery_status: messageStatus,
        error_message: formattedErr || null,
        updated_at: new Date().toISOString(),
      })
      .eq('provider_sid', messageSid)
      .select('id, event_id');

    if (!updErr && Array.isArray(updatedRows)) {
      for (const row of updatedRows) {
        if (!row?.event_id) continue;
        const { data: evRow } = await sb
          .from('ticket_events')
          .select('id, metadata')
          .eq('id', row.event_id)
          .maybeSingle();
        if (evRow) {
          const nextMeta = {
            ...(evRow.metadata && typeof evRow.metadata === 'object' ? evRow.metadata : {}),
            smsDeliveryStatus: messageStatus,
            ...(formattedErr ? { smsError: formattedErr } : {}),
          };
          await sb
            .from('ticket_events')
            .update({ metadata: nextMeta })
            .eq('id', evRow.id);
        }
      }
    }

    return res.status(200).json({ ok: true, sid: messageSid, status: messageStatus });
  } catch (err) {
    console.error('[sms-status error]', err);
    return res.status(500).json({ error: err?.message || 'Internal error updating SMS status' });
  }
}
