// Vercel Serverless Function: /api/ticket-files-zip
// Packages all attached documents & files for a ticket into a single .zip archive
// so both printed Service Summaries and the Client Portal can offer one-click Download All Files (.zip).

import { createServerSupabase } from './_lib/supabaseAdmin.js';
import { buildZipBytes } from '../src/lib/zipBuilder.js';

function addUniqueAttachment(map, entry) {
  const url = String(entry?.url || entry?.storage_path || '').trim();
  const fileName = String(entry?.fileName || entry?.file_name || entry?.name || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) return;
  const key = url.toLowerCase();
  if (map.has(key)) return;
  map.set(key, {
    fileName: fileName || url.split('/').pop()?.split('?')[0] || 'Attachment',
    url,
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const ticketId = String(req.query?.ticketId || parsedUrl.searchParams.get('ticketId') || '').trim();
    const ticketCodeParam = String(req.query?.code || parsedUrl.searchParams.get('code') || '').trim();

    if (!ticketId) {
      return res.status(400).json({ error: 'Missing required ticketId parameter.' });
    }

    const sb = createServerSupabase({ mode: 'service' });
    const { data: ticket, error: ticketErr } = await sb
      .from('tickets')
      .select('id, ticket_code, intake')
      .eq('id', ticketId)
      .maybeSingle();

    if (ticketErr) {
      throw ticketErr;
    }
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    const actualCode = String(ticket.ticket_code || '').trim();
    const fallbackCode = String(ticket.id || '').slice(0, 8);
    if (actualCode) {
      if (!ticketCodeParam || ticketCodeParam.toLowerCase() !== actualCode.toLowerCase()) {
        return res.status(403).json({ error: 'Ticket code verification failed.' });
      }
    } else if (ticketCodeParam && ticketCodeParam.toLowerCase() !== fallbackCode.toLowerCase()) {
      return res.status(403).json({ error: 'Ticket reference verification failed.' });
    }

    const [{ data: fileRows }, { data: eventRows }] = await Promise.all([
      sb
        .from('ticket_files')
        .select('file_name, storage_path')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true }),
      sb
        .from('ticket_events')
        .select('metadata')
        .eq('ticket_id', ticketId),
    ]);

    const attachmentMap = new Map();
    (Array.isArray(fileRows) ? fileRows : []).forEach((f) => addUniqueAttachment(attachmentMap, f));

    (Array.isArray(eventRows) ? eventRows : []).forEach((ev) => {
      const m = ev?.metadata || {};
      if (Array.isArray(m.attachments)) {
        m.attachments.forEach((a) => addUniqueAttachment(attachmentMap, a));
      }
      if (m.transcriptFile) {
        addUniqueAttachment(attachmentMap, m.transcriptFile);
      }
    });

    const intakeResources = [
      ...(Array.isArray(ticket?.intake?.resources) ? ticket.intake.resources : []),
      ...(Array.isArray(ticket?.intake?.rawIntake?.resources) ? ticket.intake.rawIntake.resources : []),
    ];
    intakeResources.forEach((r) => {
      if (Array.isArray(r?.attachments)) {
        r.attachments.forEach((a) => addUniqueAttachment(attachmentMap, a));
      }
    });

    const attachments = Array.from(attachmentMap.values());
    if (attachments.length === 0) {
      return res.status(404).json({ error: 'No downloadable attachments found for this ticket.' });
    }

    const zipEntries = [];
    for (const att of attachments) {
      try {
        const resp = await fetch(att.url);
        if (!resp.ok) continue;
        const arrBuf = await resp.arrayBuffer();
        zipEntries.push({
          name: att.fileName,
          data: new Uint8Array(arrBuf),
        });
      } catch {
        // skip unreachable individual files so remaining documents still bundle cleanly
      }
    }

    if (zipEntries.length === 0) {
      return res.status(502).json({ error: 'Could not retrieve attached files from storage.' });
    }

    const zipBytes = buildZipBytes(zipEntries);
    const safeCode = (actualCode || fallbackCode || 'Ticket').replace(/[^A-Za-z0-9_-]+/g, '_');

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeCode}_Documents.zip"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(Buffer.from(zipBytes));
  } catch (err) {
    console.error('[ticket-files-zip error]', err);
    return res.status(500).json({ error: err?.message || 'Failed to build document archive' });
  }
}
