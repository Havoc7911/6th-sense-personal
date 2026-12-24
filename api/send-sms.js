// Vercel Serverless Function: /api/send-sms
// Admin-authenticated outbound SMS & MMS dispatcher with TCPA consent enforcement,
// .ics calendar upload + MMS/link delivery, attachment routing, and Supabase logging.

import { authenticateTechRequest, createServerSupabase } from './_lib/supabaseAdmin.js';
import {
  getSmsProviderConfig,
  resolvePublicBaseUrl,
  sendProviderSms,
  normalizePhoneE164,
  classifySmsAttachmentDelivery,
} from './_lib/smsProvider.js';

function isMissingSchemaError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = await authenticateTechRequest(req);
  if (!auth.ok) {
    return res.status(auth.status || 401).json({ error: auth.error || 'Unauthorized' });
  }

  let sb;
  try {
    sb = createServerSupabase(auth);
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Supabase server client unavailable.' });
  }

  try {
    const reqBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const {
      ticketId = null,
      eventId = null,
      toPhone = '',
      body = '',
      attachments = [],
      icsContent = '',
      icsFilename = '6th-sense-event.ics',
      googleCalendarUrl = '',
      postToChat = true,
      updateEventMetadata = true,
      testMode = false,
    } = reqBody;

    let ticketRow = null;
    if (ticketId) {
      const { data: tData, error: tErr } = await sb
        .from('tickets')
        .select('*')
        .eq('id', ticketId)
        .maybeSingle();
      if (tErr) {
        return res.status(500).json({ error: tErr.message || 'Could not load ticket.' });
      }
      if (!tData) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }
      ticketRow = tData;
    }

    const rawDestPhone =
      String(toPhone || '').trim() ||
      ticketRow?.intake?.notificationPrefs?.smsPhone ||
      ticketRow?.phone ||
      '';
    const destE164 = normalizePhoneE164(rawDestPhone);
    if (!destE164) {
      return res.status(400).json({ error: 'Valid destination phone number is required.' });
    }

    // Enforce SMS consent & opt-out status unless running an explicit tech testMode message
    if (!testMode) {
      let latestConsent = null;
      try {
        const { data: cData } = await sb
          .from('sms_consents')
          .select('*')
          .eq('phone_e164', destE164)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        latestConsent = cData || null;
      } catch {
        // tolerate missing sms_consents table before migration
      }

      const prefs = ticketRow?.intake?.notificationPrefs || {};
      if (latestConsent?.status === 'opted_out' || prefs.smsOptedOut) {
        return res.status(403).json({
          error: 'Recipient has opted out of SMS updates (STOP). Cannot send SMS until they reply START or re-authorize.',
          code: 'SMS_OPTED_OUT',
        });
      }

      const isAuthorized = Boolean(prefs.smsClientAuthorized || latestConsent?.status === 'opted_in');
      if (!isAuthorized) {
        return res.status(403).json({
          error: 'Client has not authorized SMS updates. Record verbal consent or have the client authorize in the Client Portal first.',
          code: 'SMS_NOT_AUTHORIZED',
        });
      }
    }

    const providerCfg = getSmsProviderConfig();
    const publicBaseUrl = resolvePublicBaseUrl(req);
    const mediaUrls = [];
    const linkLines = [];
    const mediaItems = [];

    // 1. Upload .ics calendar invite if provided
    let icsFileRecord = null;
    const hasIcs = Boolean(icsContent && String(icsContent).trim());
    if (hasIcs) {
      const safeIcsName = String(icsFilename || 'event.ics')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/^_+/, '') || 'event.ics';
      const storagePath = `${ticketId || 'calendar'}/${Date.now()}_${safeIcsName}`;
      const icsBytes = Buffer.from(String(icsContent), 'utf8');

      const { error: upErr } = await sb.storage
        .from('ticket-attachments')
        .upload(storagePath, icsBytes, {
          contentType: 'text/calendar; charset=utf-8',
          cacheControl: '3600',
          upsert: false,
        });

      if (!upErr) {
        const { data: pubData } = sb.storage.from('ticket-attachments').getPublicUrl(storagePath);
        const icsUrl = pubData?.publicUrl || '';
        if (icsUrl) {
          if (ticketId) {
            let fileRow = null;
            const { data: fData, error: fErr } = await sb
              .from('ticket_files')
              .insert({ ticket_id: ticketId, file_name: safeIcsName, storage_path: icsUrl, source: 'ics' })
              .select()
              .single();
            if (fErr && isMissingSchemaError(fErr)) {
              const fallback = await sb
                .from('ticket_files')
                .insert({ ticket_id: ticketId, file_name: safeIcsName, storage_path: icsUrl })
                .select()
                .single();
              fileRow = fallback.data || null;
            } else {
              fileRow = fData || null;
            }
            icsFileRecord = fileRow || { file_name: safeIcsName, storage_path: icsUrl };
          }

          if (providerCfg.enableIcsMms) {
            mediaUrls.push(icsUrl);
          }
          linkLines.push(`Calendar (.ics): ${icsUrl}`);
          mediaItems.push({
            fileName: safeIcsName,
            url: icsUrl,
            contentType: 'text/calendar',
            delivery: providerCfg.enableIcsMms ? 'mms+link' : 'link',
          });
        }
      }
      if (googleCalendarUrl) {
        linkLines.push(`Google Calendar: ${googleCalendarUrl}`);
      }
    }

    // 2. Process selected ticket attachments
    const list = Array.isArray(attachments) ? attachments : [];
    for (const att of list) {
      const url = String(att?.url || att?.storage_path || '').trim();
      const fileName = String(att?.fileName || att?.file_name || att?.name || 'Attachment').trim();
      if (!url) continue;

      const classification = classifySmsAttachmentDelivery({
        fileName,
        url,
        contentType: att?.contentType,
        sizeBytes: att?.sizeBytes,
      });
      const mode = att?.deliveryMode || classification.mode;

      if (providerCfg.provider === 'twilio' && mode === 'mms' && /^https?:\/\//i.test(url) && mediaUrls.length < 10) {
        mediaUrls.push(url);
        mediaItems.push({
          id: att?.id || null,
          fileName,
          url,
          contentType: classification.mimeType,
          delivery: 'mms',
        });
      } else {
        linkLines.push(`${fileName}: ${url}`);
        mediaItems.push({
          id: att?.id || null,
          fileName,
          url,
          contentType: classification.mimeType,
          delivery: 'link',
        });
      }
    }

    const bodyParts = [String(body || '').trim(), ...linkLines].filter(Boolean);
    const finalBody = bodyParts.join('\n\n').trim();
    if (!finalBody && mediaUrls.length === 0) {
      return res.status(400).json({ error: 'Message text or attachment is required.' });
    }

    const statusCallback =
      publicBaseUrl && /^https:\/\//i.test(publicBaseUrl)
        ? `${publicBaseUrl}/api/sms-status`
        : '';

    const sendRes = await sendProviderSms({
      to: destE164,
      body: finalBody,
      mediaUrls,
      statusCallback,
    });

    if (!sendRes.ok) {
      return res.status(502).json({
        error: sendRes.error || 'SMS provider failed to dispatch message.',
        provider: sendRes.provider,
        errorCode: sendRes.errorCode || null,
      });
    }

    // 3. Persist sms_messages row
    let smsMessageRow = null;
    try {
      const { data: smsInserted, error: smsErr } = await sb
        .from('sms_messages')
        .insert({
          ticket_id: ticketId || null,
          event_id: eventId || null,
          direction: 'outbound',
          from_phone: sendRes.from || providerCfg.fromNumber || 'LOGGED_MODE',
          to_phone: destE164,
          body: finalBody,
          media_items: mediaItems,
          has_ics: hasIcs,
          provider: sendRes.provider,
          provider_sid: sendRes.sid,
          delivery_status: sendRes.status || 'queued',
          metadata: {
            sentBy: auth.email,
            testMode: Boolean(testMode),
          },
        })
        .select()
        .single();
      if (!smsErr && smsInserted) {
        smsMessageRow = smsInserted;
      }
    } catch (err) {
      console.warn('Could not persist sms_messages row:', err?.message);
    }

    // 4. Update linked ticket_events metadata
    let updatedEventMetadata = null;
    if (eventId && updateEventMetadata) {
      try {
        const { data: evRow } = await sb
          .from('ticket_events')
          .select('id, metadata')
          .eq('id', eventId)
          .maybeSingle();

        if (evRow) {
          const nextMeta = {
            ...(evRow.metadata && typeof evRow.metadata === 'object' ? evRow.metadata : {}),
            smsSent: true,
            smsMessageId: smsMessageRow?.id || null,
            smsSid: sendRes.sid || null,
            smsProvider: sendRes.provider,
            smsDeliveryStatus: sendRes.status || 'queued',
            smsSentAt: new Date().toISOString(),
            smsTo: destE164,
            smsHasIcs: hasIcs,
            smsAttachmentCount: mediaItems.length,
          };
          const { data: updatedEv } = await sb
            .from('ticket_events')
            .update({ metadata: nextMeta })
            .eq('id', eventId)
            .select()
            .single();
          updatedEventMetadata = updatedEv?.metadata || nextMeta;
        }
      } catch (evErr) {
        console.warn('Could not update ticket_events SMS metadata:', evErr?.message);
      }
    }

    // 5. Mirror into ticket portal chat
    let chatMessage = null;
    if (postToChat && ticketId && !testMode) {
      try {
        const fullMsgPayload = {
          ticket_id: ticketId,
          sender: 'Jonathan McCulley (SMS)',
          text: finalBody,
          is_tech: true,
          channel: 'sms',
          attachments: mediaItems,
        };
        let { data: msgData, error: msgErr } = await sb
          .from('messages')
          .insert(fullMsgPayload)
          .select()
          .single();
        if (msgErr && isMissingSchemaError(msgErr)) {
          ({ data: msgData, error: msgErr } = await sb
            .from('messages')
            .insert({
              ticket_id: ticketId,
              sender: 'Jonathan McCulley (SMS)',
              text: finalBody,
              is_tech: true,
            })
            .select()
            .single());
        }
        if (!msgErr && msgData) chatMessage = msgData;
      } catch (chatErr) {
        console.warn('Could not mirror outbound SMS to ticket chat:', chatErr?.message);
      }
    }

    return res.status(200).json({
      success: true,
      provider: sendRes.provider,
      sid: sendRes.sid,
      deliveryStatus: sendRes.status,
      to: destE164,
      smsMessage: smsMessageRow,
      icsFile: icsFileRecord,
      mediaItems,
      chatMessage,
      updatedEventMetadata,
    });
  } catch (err) {
    console.error('[send-sms error]', err);
    return res.status(500).json({ error: err?.message || 'Internal error sending SMS' });
  }
}
