// Vercel Serverless Function: /api/sms-inbound
// Twilio Inbound SMS & MMS Webhook:
// - Verifies X-Twilio-Signature
// - Handles STOP/START/HELP compliance keywords immediately
// - Matches ticket by explicit ticket code (6S-XXXX) or normalized phone number
// - Downloads MMS attachments to Supabase Storage (ticket-attachments) & creates ticket_files
// - Auto-links to Required Resource if RES-X is mentioned in message body
// - Logs Communication event in Service Progress Log, posts to Realtime Ticket Chat, and notifies tech

import { createServerSupabase, getSupabaseConfig } from './_lib/supabaseAdmin.js';
import {
  parseFormBody,
  verifyTwilioSignature,
  normalizePhoneE164,
  formatPhoneDisplay,
  fetchTwilioMedia,
  buildTwimlResponse,
} from './_lib/smsProvider.js';

const STOP_KEYWORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT']);
const START_KEYWORDS = new Set(['START', 'UNSTOP', 'YES']);
const HELP_KEYWORDS = new Set(['HELP', 'INFO']);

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

function getLocalDateStr(dt = new Date()) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalTimeStr(dt = new Date()) {
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

async function sendTechEmailAlert({ title, message, ticketCode, clientName, clientPhone, mediaItems = [] }) {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) return;
  const techEmail = process.env.TECH_NOTIFY_EMAIL || 'jmcc5271@gmail.com';
  const fromAddr = process.env.MAIL_FROM || process.env.RESEND_FROM_EMAIL || '6th Sense Personal Alerts <onboarding@resend.dev>';
  const displayCode = ticketCode ? `[${ticketCode}]` : '[UNMATCHED SMS]';
  const mediaHtml =
    mediaItems.length > 0
      ? `<p style="margin: 12px 0 6px; font-size: 13px; color: #93c5fd;"><strong>Attachments (${mediaItems.length}):</strong></p><ul style="margin: 0; padding-left: 18px; font-size: 13px;">${mediaItems
          .map((m) => `<li><a href="${m.url}" style="color: #ff8c2b;">${m.fileName}</a></li>`)
          .join('')}</ul>`
      : '';

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [techEmail],
        subject: `📱 ${title} ${displayCode} — 6th Sense Personal`,
        html: `
          <div style="font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px; border-radius: 8px;">
            <h2 style="color: #ff6b00; margin-top: 0;">Inbound Client SMS / MMS</h2>
            <p style="font-size: 14px; color: #cbd5e1;"><strong>From:</strong> ${clientName || 'Client'} (${formatPhoneDisplay(clientPhone)})</p>
            <div style="background: rgba(255, 107, 0, 0.1); border-left: 4px solid #ff6b00; padding: 12px 16px; margin: 14px 0;">
              <p style="margin: 0; color: #ffffff; font-size: 14px; white-space: pre-wrap;">${message || '(No text body — media only)'}</p>
            </div>
            ${mediaHtml}
            <div style="margin-top: 20px;">
              <a href="https://6th-sense-personal.vercel.app/tech" style="background: #ff6b00; color: #fff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 13px; display: inline-block;">Open Tech Portal</a>
            </div>
          </div>
        `,
      }),
    });
  } catch (err) {
    console.warn('Tech email alert for inbound SMS failed:', err?.message);
  }
}

async function resolveTicketForInbound(sb, fromE164, body) {
  // 1. Explicit ticket code in body (e.g. 6S-A3K7)
  const codeMatch = String(body || '').match(/\b(6S-[A-Z0-9]{4,8})\b/i);
  if (codeMatch) {
    const code = codeMatch[1].toUpperCase();
    const { data: byCode } = await sb
      .from('tickets')
      .select('*')
      .eq('ticket_code', code)
      .maybeSingle();
    if (byCode) return byCode;
  }

  // 2. Most recent outbound/inbound SMS on sms_messages with a matched ticket
  if (fromE164) {
    try {
      const { data: recentSms } = await sb
        .from('sms_messages')
        .select('ticket_id')
        .or(`to_phone.eq.${fromE164},from_phone.eq.${fromE164}`)
        .not('ticket_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(5);

      for (const row of recentSms || []) {
        if (!row?.ticket_id) continue;
        const { data: tRow } = await sb
          .from('tickets')
          .select('*')
          .eq('id', row.ticket_id)
          .maybeSingle();
        if (tRow && tRow.status !== 'Cancelled') {
          return tRow;
        }
      }
    } catch {
      // ignore if sms_messages doesn't exist yet
    }
  }

  // 3. Scan tickets and match normalized phone
  if (fromE164) {
    const { data: allTickets } = await sb
      .from('tickets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);

    const matching = (allTickets || []).filter((t) => {
      const p1 = normalizePhoneE164(t.phone);
      const p2 = normalizePhoneE164(t.intake?.notificationPrefs?.smsPhone);
      return p1 === fromE164 || p2 === fromE164;
    });

    const openMatch = matching.find((t) => !['Completed', 'Cancelled'].includes(t.status));
    if (openMatch) return openMatch;
    if (matching.length > 0) return matching[0];
  }

  return null;
}

async function applyKeywordConsentUpdate(sb, fromE164, authorized, method) {
  const nowIso = new Date().toISOString();
  const prefsPatch = {
    smsClientAuthorized: authorized,
    smsPhoneE164: fromE164,
    smsConsentMethod: method,
    smsOptedOut: !authorized,
    ...(authorized ? { smsConsentAt: nowIso, smsOptedOutAt: null } : { smsOptedOutAt: nowIso }),
  };

  // Find matching tickets by phone
  const { data: allTickets } = await sb
    .from('tickets')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  const matchingTickets = (allTickets || []).filter((t) => {
    const p1 = normalizePhoneE164(t.phone);
    const p2 = normalizePhoneE164(t.intake?.notificationPrefs?.smsPhone);
    return p1 === fromE164 || p2 === fromE164;
  });

  for (const t of matchingTickets) {
    const existingIntake = t.intake && typeof t.intake === 'object' ? t.intake : {};
    const existingPrefs = existingIntake.notificationPrefs || {};
    await sb
      .from('tickets')
      .update({
        intake: {
          ...existingIntake,
          notificationPrefs: {
            ...existingPrefs,
            ...prefsPatch,
          },
        },
      })
      .eq('id', t.id);
  }

  // Update matching client_profiles
  try {
    const { data: profiles } = await sb.from('client_profiles').select('id, email, phone, sms_phone_e164');
    for (const p of profiles || []) {
      if (normalizePhoneE164(p.sms_phone_e164 || p.phone) === fromE164) {
        await sb
          .from('client_profiles')
          .update({
            sms_authorized: authorized,
            sms_phone_e164: fromE164,
            sms_consent_method: method,
            ...(authorized ? { sms_consent_at: nowIso, sms_opted_out_at: null } : { sms_opted_out_at: nowIso }),
            updated_at: nowIso,
          })
          .eq('id', p.id);
      }
    }
  } catch {
    // ignore missing columns
  }

  const primaryTicket = matchingTickets[0] || null;
  try {
    await sb.from('sms_consents').insert({
      ticket_id: primaryTicket?.id || null,
      client_email: primaryTicket?.email || null,
      client_name: primaryTicket?.name || null,
      phone_raw: fromE164,
      phone_e164: fromE164,
      status: authorized ? 'opted_in' : 'opted_out',
      consent_method: method,
      recorded_by: 'Client (SMS Keyword)',
      notes: `Client texted ${authorized ? 'START' : 'STOP'} keyword.`,
    });
  } catch {
    // ignore if table not migrated
  }

  if (primaryTicket) {
    try {
      await sb.from('ticket_events').insert({
        ticket_id: primaryTicket.id,
        event_type: 'Client Authorization',
        note: authorized
          ? `Auth Scope: SMS/MMS Client Updates Resumed\nMethod: SMS START Keyword\n- Client replied START from ${fromE164} to resume SMS updates.`
          : `Auth Scope: SMS/MMS Client Updates Opted Out\nMethod: SMS STOP Keyword\n- Client replied STOP from ${fromE164} to opt out of SMS updates.`,
        status: 'Successful',
        metadata: {
          authScope: authorized ? 'SMS/MMS Client Updates Resumed' : 'SMS/MMS Client Updates Opted Out',
          authMethod: 'SMS / Email Confirmation',
          partiesPresent: primaryTicket.name || fromE164,
          smsConsentStatus: authorized ? 'opted_in' : 'opted_out',
          smsConsentMethod: method,
          smsPhoneE164: fromE164,
          includeInSummary: false,
        },
        include_in_summary: false,
      });
    } catch {
      // non-fatal
    }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const params = await parseFormBody(req);
    const sigCheck = verifyTwilioSignature(req, params);
    if (!sigCheck.valid) {
      return res.status(403).send(sigCheck.error || 'Invalid Twilio signature');
    }

    const { serviceRoleKey } = getSupabaseConfig();
    if (!serviceRoleKey) {
      res.setHeader('Content-Type', 'text/xml');
      return res.status(200).send(
        buildTwimlResponse('6th Sense Personal: Server storage is not fully configured yet. Please contact us via the Client Portal.')
      );
    }

    const sb = createServerSupabase({ mode: 'service' });
    const fromE164 = normalizePhoneE164(params.From) || String(params.From || '').trim();
    const toE164 = normalizePhoneE164(params.To) || String(params.To || '').trim();
    const body = String(params.Body || '').trim();
    const providerSid = String(params.MessageSid || params.SmsSid || '').trim();
    const numMedia = Math.min(parseInt(params.NumMedia || '0', 10) || 0, 10);

    const upperFirstWord = body.toUpperCase().split(/\s+/)[0] || '';
    if (STOP_KEYWORDS.has(upperFirstWord)) {
      await applyKeywordConsentUpdate(sb, fromE164, false, 'sms_keyword_stop');
      res.setHeader('Content-Type', 'text/xml');
      return res.status(200).send(buildTwimlResponse(''));
    }

    if (START_KEYWORDS.has(upperFirstWord)) {
      await applyKeywordConsentUpdate(sb, fromE164, true, 'sms_keyword_start');
      res.setHeader('Content-Type', 'text/xml');
      return res.status(200).send(
        buildTwimlResponse('6th Sense Personal: You are re-subscribed to SMS/MMS ticket updates. Reply STOP anytime to opt out.')
      );
    }

    if (HELP_KEYWORDS.has(upperFirstWord)) {
      res.setHeader('Content-Type', 'text/xml');
      return res.status(200).send(
        buildTwimlResponse('6th Sense Personal Support: Reply with your ticket code (e.g. 6S-A3K7) and any message, photo, or document. Visit /portal for full history. Reply STOP to opt out.')
      );
    }

    const matchedTicket = await resolveTicketForInbound(sb, fromE164, body);

    // Download & store inbound MMS attachments
    const mediaItems = [];
    for (let i = 0; i < numMedia; i += 1) {
      const mUrl = params[`MediaUrl${i}`];
      const mType = params[`MediaContentType${i}`] || '';
      if (!mUrl) continue;
      try {
        const downloaded = await fetchTwilioMedia(mUrl, mType);
        const fileName = `sms_${Date.now()}_${i + 1}.${downloaded.extension}`;
        const storagePath = `${matchedTicket?.id || 'unmatched'}/${fileName}`;
        const { error: upErr } = await sb.storage
          .from('ticket-attachments')
          .upload(storagePath, downloaded.buffer, {
            contentType: downloaded.contentType,
            cacheControl: '3600',
            upsert: false,
          });
        if (upErr) {
          console.warn('Inbound MMS storage upload failed:', upErr.message);
          continue;
        }
        const { data: pub } = sb.storage.from('ticket-attachments').getPublicUrl(storagePath);
        const publicUrl = pub?.publicUrl || '';
        let fileId = null;

        if (matchedTicket && publicUrl) {
          let fileRes = await sb
            .from('ticket_files')
            .insert({
              ticket_id: matchedTicket.id,
              file_name: fileName,
              storage_path: publicUrl,
              source: 'sms_inbound',
            })
            .select()
            .single();
          if (fileRes.error && isMissingSchemaError(fileRes.error)) {
            fileRes = await sb
              .from('ticket_files')
              .insert({
                ticket_id: matchedTicket.id,
                file_name: fileName,
                storage_path: publicUrl,
              })
              .select()
              .single();
          }
          fileId = fileRes.data?.id || null;
        }

        mediaItems.push({
          id: fileId,
          fileName,
          url: publicUrl,
          contentType: downloaded.contentType,
          sizeBytes: downloaded.sizeBytes,
        });
      } catch (mediaErr) {
        console.warn(`Inbound MMS media #${i} skipped:`, mediaErr?.message);
      }
    }

    // Optional explicit resource linking if RES-X is mentioned in body
    let linkedResourceCode = '';
    if (matchedTicket && mediaItems.length > 0 && body) {
      const resMatch = body.match(/\b(RES-\d+)\b/i);
      if (resMatch) {
        const targetCode = resMatch[1].toUpperCase();
        const existingIntake = matchedTicket.intake && typeof matchedTicket.intake === 'object' ? matchedTicket.intake : {};
        const resources = Array.isArray(existingIntake.resources) ? [...existingIntake.resources] : [];
        const resIdx = resources.findIndex((r) => String(r?.code || '').toUpperCase() === targetCode);
        if (resIdx >= 0) {
          const prevAtts = Array.isArray(resources[resIdx].attachments) ? resources[resIdx].attachments : [];
          resources[resIdx] = {
            ...resources[resIdx],
            attachments: [
              ...prevAtts,
              ...mediaItems.map((m) => ({ id: m.id, fileName: m.fileName, url: m.url })),
            ],
          };
          await sb
            .from('tickets')
            .update({ intake: { ...existingIntake, resources } })
            .eq('id', matchedTicket.id);
          linkedResourceCode = targetCode;
        }
      }
    }

    let createdEventId = null;
    if (matchedTicket) {
      const now = new Date();
      const noteText = body || (mediaItems.length > 0 ? `Client sent ${mediaItems.length} attachment(s) via SMS/MMS.` : 'Inbound SMS received.');
      const evMeta = {
        entryDate: getLocalDateStr(now),
        entryTime: getLocalTimeStr(now),
        contactMethod: 'SMS / Text',
        contactTarget: fromE164,
        agentType: 'Client / Direct',
        communicationSuccessful: 'Yes',
        direction: 'Inbound',
        smsInbound: true,
        smsSid: providerSid,
        smsFrom: fromE164,
        smsDeliveryStatus: 'received',
        smsAttachmentCount: mediaItems.length,
        ...(linkedResourceCode ? { linkedResourceCode } : {}),
        notes: noteText,
        attachments: mediaItems.map((m) => ({ id: m.id, fileName: m.fileName, url: m.url })),
        includeInSummary: false,
      };
      const readableNote = [
        `Method: SMS / Text`,
        `Phone Number: ${fromE164}`,
        `Agent: Client / Direct`,
        `Successful: Yes`,
        noteText,
        mediaItems.length > 0 ? `Attachments: ${mediaItems.map((m) => m.fileName).join(', ')}` : '',
      ].filter(Boolean).join('\n');

      try {
        const { data: evRow } = await sb
          .from('ticket_events')
          .insert({
            ticket_id: matchedTicket.id,
            event_type: 'Communication',
            note: readableNote,
            status: 'Successful',
            metadata: evMeta,
            include_in_summary: false,
          })
          .select()
          .single();
        createdEventId = evRow?.id || null;
      } catch (evErr) {
        console.warn('Could not insert inbound SMS Communication event:', evErr?.message);
      }

      // Post into real-time ticket chat
      try {
        const chatText = body || `Sent ${mediaItems.length} attachment(s) via SMS/MMS`;
        const senderLabel = `${matchedTicket.name || 'Client'} (SMS)`;
        const chatRes = await sb
          .from('messages')
          .insert({
            ticket_id: matchedTicket.id,
            sender: senderLabel,
            text: chatText,
            is_tech: false,
            channel: 'sms',
            attachments: mediaItems,
          })
          .select()
          .single();
        if (chatRes.error && isMissingSchemaError(chatRes.error)) {
          await sb.from('messages').insert({
            ticket_id: matchedTicket.id,
            sender: senderLabel,
            text: chatText,
            is_tech: false,
          });
        }
      } catch (chatErr) {
        console.warn('Could not insert inbound SMS chat message:', chatErr?.message);
      }
    }

    // Store in sms_messages regardless of match status (unmatched goes to Unmatched SMS Inbox)
    try {
      await sb.from('sms_messages').insert({
        ticket_id: matchedTicket?.id || null,
        event_id: createdEventId,
        direction: 'inbound',
        from_phone: fromE164,
        to_phone: toE164,
        body,
        media_items: mediaItems,
        has_ics: mediaItems.some((m) => m.fileName.endsWith('.ics')),
        provider: 'twilio',
        provider_sid: providerSid || null,
        delivery_status: 'received',
        metadata: {
          numMedia,
          matchedBy: matchedTicket ? (body.match(/\b6S-[A-Z0-9]{4,8}\b/i) ? 'ticket_code' : 'phone') : 'unmatched',
          linkedResourceCode: linkedResourceCode || null,
        },
      });
    } catch (smsErr) {
      console.warn('Could not persist inbound sms_messages row:', smsErr?.message);
    }

    await sendTechEmailAlert({
      title: matchedTicket ? 'Client SMS/MMS Update' : 'Unmatched Inbound SMS/MMS',
      message: body,
      ticketCode: matchedTicket?.ticket_code || '',
      clientName: matchedTicket?.name || '',
      clientPhone: fromE164,
      mediaItems,
    });

    const ticketCode = matchedTicket?.ticket_code || '';
    const replyText = matchedTicket
      ? `6th Sense Personal: Received your update${mediaItems.length ? ` and ${mediaItems.length} file(s)` : ''}${ticketCode ? ` for ticket ${ticketCode}` : ''}${linkedResourceCode ? ` (linked to ${linkedResourceCode})` : ''}. Jonathan has been notified.`
      : `6th Sense Personal: We received your message${mediaItems.length ? ` and ${mediaItems.length} file(s)` : ''}, but couldn't match your phone number to an open ticket. Please reply with your ticket code (e.g. 6S-A3K7) so we can attach it.`;

    res.setHeader('Content-Type', 'text/xml');
    return res.status(200).send(buildTwimlResponse(replyText));
  } catch (err) {
    console.error('[sms-inbound error]', err);
    res.setHeader('Content-Type', 'text/xml');
    return res.status(200).send(
      buildTwimlResponse('6th Sense Personal: We encountered a temporary issue processing your message. Please try again or use your Client Portal.')
    );
  }
}
