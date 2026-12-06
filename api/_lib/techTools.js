import {
  normalizeObjectives,
  normalizeResources,
  createObjective,
  createResource,
  createObjectiveStep,
  OBJECTIVE_TIERS,
  OBJECTIVE_STATUSES,
  RESOURCE_CATEGORIES,
  RESOURCE_STATUSES,
  TECHNICIAN_NAME,
} from '../../src/lib/consultingSchema.js';
import { buildReadableNote, getCurrentLocalDate, getCurrentLocalTime } from '../../src/lib/serviceLogSchema.js';
import { getDefaultGeminiModel } from './supabaseAdmin.js';

export const TOOL_DECLARATIONS = [
  {
    name: 'list_tickets',
    description:
      'List service tickets from the 6th Sense Personal Tech Portal. Supports filtering by status, priority, client email, or search keyword.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Optional status filter (e.g. Pending, Authorized, In Progress, Completed).' },
        priority: { type: 'string', description: 'Optional priority filter (Normal, High, Urgent).' },
        email: { type: 'string', description: 'Optional client email filter.' },
        search: { type: 'string', description: 'Search by ticket code, client name, email, phone, service, or notes.' },
        limit: { type: 'integer', description: 'Max tickets to return (default 25, max 100).' },
      },
    },
  },
  {
    name: 'get_ticket_details',
    description:
      'Get complete details for a service ticket by ticket_id (UUID) or ticket_code (e.g. 6SP-XXXX), including devices, objectives, resources, invoice items, service log events, files, messages, and credential summaries.',
    parameters: {
      type: 'object',
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket reference code (e.g. 6SP-XXXX).' },
        include_secrets: { type: 'boolean', description: 'Set true only if raw credential passwords/PINs are explicitly requested.' },
      },
    },
  },
  {
    name: 'list_info_requests',
    description:
      'List Information & Quote Requests submitted on the website, with status, request type, service, estimate amount, and notes.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Optional status filter (Pending, Estimated, Replied, Authorized, Converted, On Hold, Cancelled).' },
        request_type: { type: 'string', description: 'Optional request_type filter (price_quote, general_info, status_update).' },
        search: { type: 'string', description: 'Keyword filter for name, email, code, or description.' },
        limit: { type: 'integer', description: 'Max items to return (default 25, max 100).' },
      },
    },
  },
  {
    name: 'update_info_request',
    description:
      'Update an Information / Quote Request status, estimate amount, or technician reply.',
    parameters: {
      type: 'object',
      properties: {
        quote_id: { type: 'string', description: 'Quote UUID.' },
        ticket_code: { type: 'string', description: 'Request ticket_code.' },
        status: { type: 'string', description: 'New status (Pending, Estimated, Replied, Authorized, Converted, On Hold, Cancelled).' },
        estimate_amount: { type: 'number', description: 'Estimated price in USD.' },
        tech_response: { type: 'string', description: 'Technician reply text.' },
      },
    },
  },
  {
    name: 'list_clients',
    description:
      'List all clients aggregated from client_profiles, tickets, and info requests with contact details, device counts, and ticket counts.',
    parameters: {
      type: 'object',
      properties: {
        search: { type: 'string', description: 'Filter clients by name, email, phone, or address.' },
        limit: { type: 'integer', description: 'Max clients to return (default 50, max 200).' },
      },
    },
  },
  {
    name: 'upsert_client_contact',
    description:
      'Create or update a client profile and contact info (name, email, phone, address, SNAP/Medicaid, hardship financing) and optionally sync contact details to open tickets for that email.',
    parameters: {
      type: 'object',
      required: ['email'],
      properties: {
        email: { type: 'string', description: 'Client email address (unique identifier).' },
        name: { type: 'string', description: 'Client full name.' },
        phone: { type: 'string', description: 'Client phone number.' },
        address: { type: 'string', description: 'Client physical or mailing address.' },
        snap_medicaid: { type: 'string', description: 'SNAP/Medicaid status (yes/no or note).' },
        hardship_financing: { type: 'boolean', description: 'Whether hardship financing applies.' },
        hardship_details: { type: 'string', description: 'Hardship financing notes.' },
        sync_open_tickets: { type: 'boolean', description: 'Also update matching open tickets with name/phone/address (default true).' },
      },
    },
  },
  {
    name: 'list_devices',
    description:
      'List tracked devices across service tickets and client profiles, filterable by client email, ticket code, or keyword.',
    parameters: {
      type: 'object',
      properties: {
        email: { type: 'string', description: 'Optional client email filter.' },
        ticket_code: { type: 'string', description: 'Optional ticket code filter.' },
        search: { type: 'string', description: 'Search brand, model, type, OS, IMEI, or carrier.' },
      },
    },
  },
  {
    name: 'list_upcoming_meetings',
    description:
      'List scheduled Meeting and Consult events from the service logs, enriched with ticket code and client name.',
    parameters: {
      type: 'object',
      properties: {
        ticket_code: { type: 'string', description: 'Optional ticket code filter.' },
        from_date: { type: 'string', description: 'Optional YYYY-MM-DD start date filter.' },
        limit: { type: 'integer', description: 'Max meetings to return (default 30).' },
      },
    },
  },
  {
    name: 'create_meeting',
    description:
      'Create a scheduled Meeting or Consult entry in a ticket Service Event Log.',
    parameters: {
      type: 'object',
      required: ['entry_date', 'entry_time'],
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket reference code (e.g. 6SP-XXXX).' },
        event_type: { type: 'string', description: 'Meeting or Consult (default Meeting).' },
        title: { type: 'string', description: 'Meeting subject/title.' },
        entry_date: { type: 'string', description: 'Date in YYYY-MM-DD format.' },
        entry_time: { type: 'string', description: 'Start time in HH:MM (24h) format.' },
        duration_minutes: { type: 'integer', description: 'Duration in minutes (default 60).' },
        location: { type: 'string', description: 'Location or video meeting link.' },
        attendees: { type: 'string', description: 'Comma-separated attendees.' },
        meeting_status: { type: 'string', description: 'Confirmed, Tentative, Completed, or Cancelled (default Confirmed).' },
        notes: { type: 'string', description: 'Agenda or meeting notes.' },
        include_in_summary: { type: 'boolean', description: 'Include in Service Summary (default true).' },
      },
    },
  },
  {
    name: 'log_service_event',
    description:
      'Log a structured event in a ticket Service Progress Log (Note, Troubleshooting, Repair, Call, Client Communication, Account, Outcome, Recommendations, etc.).',
    parameters: {
      type: 'object',
      required: ['event_type', 'notes'],
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket reference code.' },
        event_type: { type: 'string', description: 'Event type (e.g. Note, Troubleshooting, Repair, Call, Client Communication, Outcome, Recommendations).' },
        title: { type: 'string', description: 'Optional headline/summary for the event.' },
        notes: { type: 'string', description: 'Detailed event notes.' },
        status: { type: 'string', description: 'Successful, In Progress, Pending, Failed, or Info (default Successful).' },
        entry_date: { type: 'string', description: 'Optional YYYY-MM-DD date (defaults to today).' },
        entry_time: { type: 'string', description: 'Optional HH:MM time (defaults to now).' },
        include_in_summary: { type: 'boolean', description: 'Whether to include in printed Service Summary (default true).' },
      },
    },
  },
  {
    name: 'create_objective',
    description:
      'Create a new consulting/service objective (with optional action steps) on a ticket.',
    parameters: {
      type: 'object',
      required: ['title'],
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket code.' },
        title: { type: 'string', description: 'Objective title.' },
        description: { type: 'string', description: 'Objective description and context.' },
        tier: { type: 'string', description: 'Primary, Secondary, or Tertiary (default Primary).' },
        origin: { type: 'string', description: 'Client-Specified or Technician-Identified (default Technician-Identified).' },
        status: { type: 'string', description: 'Not Started, In Progress, Waiting on Client, Blocked, Completed, Deferred.' },
        assigned_to: { type: 'string', description: 'Assignee name (defaults to Jonathan McCulley or Client).' },
        due_date: { type: 'string', description: 'Target date (YYYY-MM-DD).' },
        parent_objective_code: { type: 'string', description: 'Optional parent OBJ-# code.' },
        client_visible: { type: 'boolean', description: 'Visible in Client Portal (default true).' },
        steps: {
          type: 'array',
          description: 'Optional initial action steps for this objective.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              instructions: { type: 'string' },
              assigned_to: { type: 'string' },
            },
          },
        },
      },
    },
  },
  {
    name: 'create_resource',
    description:
      'Create a Required Resource (RES-#) on a ticket, optionally linking it to objective codes and existing uploaded ticket files.',
    parameters: {
      type: 'object',
      required: ['name'],
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket code.' },
        name: { type: 'string', description: 'Resource name (e.g. Photo ID, Library Card Application).' },
        category: { type: 'string', description: `One of: ${RESOURCE_CATEGORIES.join(', ')}.` },
        status: { type: 'string', description: `One of: ${RESOURCE_STATUSES.join(', ')} (default Needed).` },
        assigned_to: { type: 'string', description: 'Responsible person (default Client).' },
        contact_or_location: { type: 'string', description: 'Address, URL, phone, or contact info.' },
        notes: { type: 'string', description: 'Preparation notes.' },
        linked_objective_codes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of objective codes (e.g. ["OBJ-1"]) this resource supports.',
        },
        linked_file_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional ticket_files UUIDs to link directly to this resource.',
        },
        linked_file_names: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional existing ticket file names to link directly to this resource.',
        },
      },
    },
  },
  {
    name: 'attach_file_to_ticket',
    description:
      'Upload and attach a file (from text content, base64 bytes, or a source URL) to a ticket Files section, and optionally cross-link it to a resource code (RES-#) or service log event ID.',
    parameters: {
      type: 'object',
      required: ['file_name'],
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket code.' },
        file_name: { type: 'string', description: 'File name with extension (e.g. notes.md, guide.html, form.pdf).' },
        content_type: { type: 'string', description: 'MIME type (auto-inferred if omitted).' },
        text_content: { type: 'string', description: 'Plain text / Markdown / HTML / JSON content to upload as a file.' },
        base64_content: { type: 'string', description: 'Base64-encoded binary content to upload.' },
        source_url: { type: 'string', description: 'Public HTTP/HTTPS URL to fetch and attach to the ticket.' },
        link_to_resource_code: { type: 'string', description: 'Optional RES-# code to auto-link this uploaded file to.' },
        link_to_event_id: { type: 'string', description: 'Optional ticket_events UUID to auto-link this uploaded file to.' },
      },
    },
  },
  {
    name: 'link_file_to_resource',
    description:
      'Cross-link an existing uploaded ticket file (by file_id or file_name) with an existing Required Resource (by resource_code or resource_id) on a ticket.',
    parameters: {
      type: 'object',
      required: [],
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket code.' },
        file_id: { type: 'string', description: 'ticket_files UUID.' },
        file_name: { type: 'string', description: 'File name (exact or partial match).' },
        resource_id: { type: 'string', description: 'Resource ID.' },
        resource_code: { type: 'string', description: 'Resource code (e.g. RES-1).' },
      },
    },
  },
  {
    name: 'summarize_ticket_file',
    description:
      'Read and summarize a file attached to a ticket (supports text, Markdown, CSV, JSON, HTML, PDFs, and images via Gemini multimodal when GEMINI_API_KEY is configured). Optionally logs the summary in the Service Event Log.',
    parameters: {
      type: 'object',
      properties: {
        ticket_id: { type: 'string', description: 'Ticket UUID.' },
        ticket_code: { type: 'string', description: 'Ticket code.' },
        file_id: { type: 'string', description: 'ticket_files UUID.' },
        file_name: { type: 'string', description: 'File name to locate on the ticket.' },
        focus_prompt: { type: 'string', description: 'Optional specific question or focus area for the summary.' },
        save_to_log: { type: 'boolean', description: 'If true, also writes a Note entry in the ticket Service Log with the summary.' },
      },
    },
  },
];

async function resolveTicketRow(supabase, { ticket_id, ticket_code } = {}) {
  if (ticket_id) {
    const { data, error } = await supabase.from('tickets').select('*').eq('id', ticket_id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error(`Ticket not found for id "${ticket_id}".`);
    return data;
  }
  if (ticket_code) {
    const code = String(ticket_code).trim().toUpperCase();
    const { data, error } = await supabase.from('tickets').select('*').eq('ticket_code', code).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error(`Ticket not found for code "${code}".`);
    return data;
  }
  throw new Error('Provide either ticket_id or ticket_code.');
}

function summarizeTicketCompact(row) {
  const intake = row.intake && typeof row.intake === 'object' ? row.intake : {};
  const objectives = normalizeObjectives(intake.objectives || []);
  const resources = normalizeResources(intake.resources || []);
  const devices = Array.isArray(intake.lines) && intake.lines.length > 0
    ? intake.lines
    : row.device_type && row.device_type !== 'None / Consulting'
      ? [{ type: row.device_type, brand: row.brand, model: intake.model || '', os: row.os }]
      : [];

  return {
    id: row.id,
    ticket_code: row.ticket_code,
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    service: row.service || row.job_type,
    status: row.status,
    priority: row.priority,
    created_at: row.created_at,
    accepted_at: row.accepted_at,
    authorization_status: intake.authorizationStatus || (row.accepted_at ? 'Authorized' : 'Pending'),
    estimate_amount: row.estimate_amount,
    invoice_status: row.invoice_status,
    device_count: devices.length,
    objective_count: objectives.length,
    resource_count: resources.length,
  };
}

function inferMimeType(fileName = '', explicit = '') {
  if (explicit) return explicit;
  const ext = String(fileName).split('.').pop()?.toLowerCase() || '';
  const map = {
    pdf: 'application/pdf',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json',
    html: 'text/html',
    htm: 'text/html',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
  };
  return map[ext] || 'application/octet-stream';
}

function isTextLike(fileName = '', mime = '') {
  const ext = String(fileName).split('.').pop()?.toLowerCase() || '';
  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    ['txt', 'md', 'csv', 'log', 'json', 'xml', 'html', 'htm'].includes(ext)
  );
}

function stripHtmlForSummary(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export async function executeTechTool(name, rawArgs = {}, { supabase, geminiApiKey = '' } = {}) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  switch (name) {
    case 'list_tickets': {
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 25));
      let query = supabase.from('tickets').select('*').order('created_at', { ascending: false }).limit(200);
      if (args.status) query = query.eq('status', args.status);
      if (args.priority) query = query.eq('priority', args.priority);
      if (args.email) query = query.ilike('email', String(args.email).trim());
      const { data, error } = await query;
      if (error) throw error;
      let rows = data || [];
      if (args.search) {
        const s = String(args.search).trim().toLowerCase();
        rows = rows.filter((r) =>
          [r.ticket_code, r.name, r.email, r.phone, r.service, r.job_type, r.notes, r.brand, r.device_type]
            .some((v) => String(v || '').toLowerCase().includes(s))
        );
      }
      return {
        count: Math.min(rows.length, limit),
        totalMatched: rows.length,
        tickets: rows.slice(0, limit).map(summarizeTicketCompact),
      };
    }

    case 'get_ticket_details': {
      const row = await resolveTicketRow(supabase, args);
      const intake = row.intake && typeof row.intake === 'object' ? row.intake : {};
      const [eventsRes, filesRes, msgsRes] = await Promise.all([
        supabase.from('ticket_events').select('*').eq('ticket_id', row.id).order('created_at', { ascending: true }),
        supabase.from('ticket_files').select('*').eq('ticket_id', row.id).order('created_at', { ascending: false }),
        supabase.from('messages').select('*').eq('ticket_id', row.id).order('created_at', { ascending: true }),
      ]);

      const includeSecrets = Boolean(args.include_secrets);
      const credentials = (Array.isArray(row.credentials) ? row.credentials : []).map((c) => {
        if (includeSecrets) return c;
        return {
          ...c,
          password: c.password ? '••••••••' : '',
          securityPin: c.securityPin ? '••••' : '',
          cardPin: c.cardPin ? '••••' : '',
          cvv: c.cvv ? '•••' : '',
        };
      });

      return {
        ticket: {
          ...summarizeTicketCompact(row),
          notes: row.notes,
          summary: row.summary,
          snap_medicaid: row.snap_medicaid,
          hardship_financing: row.hardship_financing,
          hardship_details: row.hardship_details,
          invoice_items: row.invoice_items || [],
          payment_schedule: intake.paymentSchedule || null,
          client_authorization: intake.clientAuthorization || null,
          signed_documents: intake.signedDocuments || [],
          devices: Array.isArray(intake.lines) ? intake.lines : [],
          objectives: normalizeObjectives(intake.objectives || []),
          resources: normalizeResources(intake.resources || []),
          credentials,
        },
        events: eventsRes.data || [],
        files: filesRes.data || [],
        messages: msgsRes.data || [],
      };
    }

    case 'list_info_requests': {
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 25));
      let query = supabase.from('quotes').select('*').order('created_at', { ascending: false }).limit(200);
      if (args.status) query = query.eq('status', args.status);
      if (args.request_type) query = query.eq('request_type', args.request_type);
      const { data, error } = await query;
      if (error) throw error;
      let rows = data || [];
      if (args.search) {
        const s = String(args.search).trim().toLowerCase();
        rows = rows.filter((r) =>
          [r.ticket_code, r.name, r.email, r.phone, r.service, r.description, r.status]
            .some((v) => String(v || '').toLowerCase().includes(s))
        );
      }
      return {
        count: Math.min(rows.length, limit),
        totalMatched: rows.length,
        requests: rows.slice(0, limit),
      };
    }

    case 'update_info_request': {
      let quoteRow = null;
      if (args.quote_id) {
        const { data, error } = await supabase.from('quotes').select('*').eq('id', args.quote_id).maybeSingle();
        if (error) throw error;
        quoteRow = data;
      } else if (args.ticket_code) {
        const { data, error } = await supabase
          .from('quotes')
          .select('*')
          .eq('ticket_code', String(args.ticket_code).trim().toUpperCase())
          .maybeSingle();
        if (error) throw error;
        quoteRow = data;
      }
      if (!quoteRow) throw new Error('Info/Quote request not found. Provide quote_id or ticket_code.');
      const updates = {};
      if (args.status !== undefined) updates.status = args.status;
      if (args.estimate_amount !== undefined) updates.estimate_amount = Number(args.estimate_amount);
      if (args.tech_response !== undefined) updates.tech_response = String(args.tech_response);
      const { data: updated, error } = await supabase
        .from('quotes')
        .update(updates)
        .eq('id', quoteRow.id)
        .select()
        .single();
      if (error) throw error;
      return { updated };
    }

    case 'list_clients': {
      const limit = Math.min(200, Math.max(1, Number(args.limit) || 50));
      const [profilesRes, ticketsRes, quotesRes] = await Promise.all([
        supabase.from('client_profiles').select('*').order('updated_at', { ascending: false }),
        supabase.from('tickets').select('id, ticket_code, name, email, phone, address, status, snap_medicaid, hardship_financing, intake, device_type, brand').order('created_at', { ascending: false }),
        supabase.from('quotes').select('id, ticket_code, name, email, phone, address, status').order('created_at', { ascending: false }),
      ]);

      const map = new Map();
      const ensure = (emailRaw, seed = {}) => {
        const email = String(emailRaw || '').trim().toLowerCase();
        if (!email) return null;
        if (!map.has(email)) {
          map.set(email, {
            email,
            name: seed.name || '',
            phone: seed.phone || '',
            address: seed.address || '',
            snap_medicaid: seed.snap_medicaid || '',
            hardship_financing: Boolean(seed.hardship_financing),
            has_portal_profile: false,
            devices_count: 0,
            ticket_count: 0,
            quote_count: 0,
            ticket_codes: [],
          });
        }
        return map.get(email);
      };

      (profilesRes.data || []).forEach((p) => {
        const entry = ensure(p.email, p);
        if (!entry) return;
        entry.has_portal_profile = true;
        entry.name = entry.name || p.name || '';
        entry.phone = entry.phone || p.phone || '';
        entry.address = entry.address || p.address || '';
        entry.snap_medicaid = entry.snap_medicaid || p.snap_medicaid || '';
        entry.hardship_financing = entry.hardship_financing || Boolean(p.hardship_financing);
        entry.devices_count = Array.isArray(p.devices) ? p.devices.length : 0;
      });

      (ticketsRes.data || []).forEach((t) => {
        const entry = ensure(t.email, t);
        if (!entry) return;
        entry.name = entry.name || t.name || '';
        entry.phone = entry.phone || t.phone || '';
        entry.address = entry.address || t.address || '';
        entry.ticket_count += 1;
        if (t.ticket_code) entry.ticket_codes.push(t.ticket_code);
        if (!entry.devices_count && Array.isArray(t.intake?.lines)) {
          entry.devices_count = t.intake.lines.length;
        }
      });

      (quotesRes.data || []).forEach((q) => {
        const entry = ensure(q.email, q);
        if (!entry) return;
        entry.name = entry.name || q.name || '';
        entry.phone = entry.phone || q.phone || '';
        entry.address = entry.address || q.address || '';
        entry.quote_count += 1;
      });

      let clients = Array.from(map.values());
      if (args.search) {
        const s = String(args.search).trim().toLowerCase();
        clients = clients.filter((c) =>
          [c.name, c.email, c.phone, c.address, ...(c.ticket_codes || [])]
            .some((v) => String(v || '').toLowerCase().includes(s))
        );
      }

      return {
        count: Math.min(clients.length, limit),
        totalMatched: clients.length,
        clients: clients.slice(0, limit),
      };
    }

    case 'upsert_client_contact': {
      const email = String(args.email || '').trim().toLowerCase();
      if (!email) throw new Error('Client email is required.');

      const { data: existing } = await supabase
        .from('client_profiles')
        .select('*')
        .ilike('email', email)
        .maybeSingle();

      const payload = {
        email,
        name: args.name !== undefined ? args.name : existing?.name || null,
        phone: args.phone !== undefined ? args.phone : existing?.phone || null,
        address: args.address !== undefined ? args.address : existing?.address || null,
        snap_medicaid: args.snap_medicaid !== undefined ? args.snap_medicaid : existing?.snap_medicaid || null,
        hardship_financing:
          args.hardship_financing !== undefined
            ? Boolean(args.hardship_financing)
            : Boolean(existing?.hardship_financing),
        hardship_details:
          args.hardship_details !== undefined ? args.hardship_details : existing?.hardship_details || null,
        child_info: Array.isArray(existing?.child_info) ? existing.child_info : [],
        devices: Array.isArray(existing?.devices) ? existing.devices : [],
        accounts: Array.isArray(existing?.accounts) ? existing.accounts : [],
        updated_at: new Date().toISOString(),
      };

      const { data: profile, error } = await supabase
        .from('client_profiles')
        .upsert(payload, { onConflict: 'email' })
        .select()
        .single();
      if (error) throw error;

      let syncedTickets = 0;
      if (args.sync_open_tickets !== false) {
        const ticketUpdates = {};
        if (args.name !== undefined) ticketUpdates.name = args.name;
        if (args.phone !== undefined) ticketUpdates.phone = args.phone;
        if (args.address !== undefined) ticketUpdates.address = args.address;
        if (Object.keys(ticketUpdates).length > 0) {
          const { data: updatedRows } = await supabase
            .from('tickets')
            .update(ticketUpdates)
            .ilike('email', email)
            .not('status', 'in', '("Completed","Cancelled")')
            .select('id');
          syncedTickets = Array.isArray(updatedRows) ? updatedRows.length : 0;
        }
      }

      return { profile, syncedOpenTickets: syncedTickets };
    }

    case 'list_devices': {
      const [ticketsRes, profilesRes] = await Promise.all([
        supabase.from('tickets').select('id, ticket_code, name, email, device_type, brand, os, provider, imei, intake').order('created_at', { ascending: false }),
        supabase.from('client_profiles').select('email, name, devices'),
      ]);

      const devices = [];
      (ticketsRes.data || []).forEach((t) => {
        if (args.email && String(t.email || '').toLowerCase() !== String(args.email).trim().toLowerCase()) return;
        if (args.ticket_code && String(t.ticket_code || '').toUpperCase() !== String(args.ticket_code).trim().toUpperCase()) return;
        const lines = Array.isArray(t.intake?.lines) && t.intake.lines.length > 0
          ? t.intake.lines
          : t.device_type && t.device_type !== 'None / Consulting'
            ? [{ type: t.device_type, brand: t.brand, model: t.intake?.model || '', os: t.os, provider: t.provider, imei: t.imei }]
            : [];
        lines.forEach((d, idx) => {
          devices.push({
            source: 'ticket',
            ticket_code: t.ticket_code,
            client_name: t.name,
            client_email: t.email,
            line_number: idx + 1,
            ...d,
          });
        });
      });

      if (!args.ticket_code) {
        (profilesRes.data || []).forEach((p) => {
          if (args.email && String(p.email || '').toLowerCase() !== String(args.email).trim().toLowerCase()) return;
          (Array.isArray(p.devices) ? p.devices : []).forEach((d, idx) => {
            devices.push({
              source: 'client_profile',
              client_name: p.name,
              client_email: p.email,
              line_number: idx + 1,
              ...d,
            });
          });
        });
      }

      let filtered = devices;
      if (args.search) {
        const s = String(args.search).trim().toLowerCase();
        filtered = devices.filter((d) =>
          [d.type, d.brand, d.model, d.os, d.provider, d.imei, d.client_name, d.client_email, d.ticket_code]
            .some((v) => String(v || '').toLowerCase().includes(s))
        );
      }

      return { count: filtered.length, devices: filtered.slice(0, 100) };
    }

    case 'list_upcoming_meetings': {
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 30));
      const { data: evRows, error } = await supabase
        .from('ticket_events')
        .select('*')
        .in('event_type', ['Meeting', 'Consult'])
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;

      const ticketIds = [...new Set((evRows || []).map((e) => e.ticket_id).filter(Boolean))];
      const ticketMap = new Map();
      if (ticketIds.length > 0) {
        const { data: tRows } = await supabase
          .from('tickets')
          .select('id, ticket_code, name, email')
          .in('id', ticketIds);
        (tRows || []).forEach((t) => ticketMap.set(t.id, t));
      }

      let meetings = (evRows || []).map((e) => {
        const t = ticketMap.get(e.ticket_id) || {};
        const m = e.metadata || {};
        return {
          id: e.id,
          ticket_id: e.ticket_id,
          ticket_code: t.ticket_code || '',
          client_name: t.name || '',
          client_email: t.email || '',
          event_type: e.event_type,
          title: m.title || '',
          entry_date: m.entryDate || '',
          entry_time: m.entryTime || '',
          duration_minutes: m.durationMinutes || 60,
          location: m.location || '',
          meeting_status: m.meetingStatus || e.status || 'Confirmed',
          attendees: m.attendees || '',
          notes: m.notes || e.note || '',
        };
      });

      if (args.ticket_code) {
        const code = String(args.ticket_code).trim().toUpperCase();
        meetings = meetings.filter((m) => m.ticket_code === code);
      }
      if (args.from_date) {
        meetings = meetings.filter((m) => !m.entry_date || m.entry_date >= String(args.from_date));
      }

      return { count: Math.min(meetings.length, limit), meetings: meetings.slice(0, limit) };
    }

    case 'create_meeting': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const eventType = args.event_type === 'Consult' ? 'Consult' : 'Meeting';
      const now = new Date();
      const entryDate = String(args.entry_date || getCurrentLocalDate(now)).trim();
      const entryTime = String(args.entry_time || getCurrentLocalTime(now)).trim();
      const metadata = {
        entryDate,
        entryTime,
        title: String(args.title || `${eventType} — ${ticketRow.ticket_code || ticketRow.name}`).trim(),
        durationMinutes: Number(args.duration_minutes) || 60,
        location: String(args.location || '').trim(),
        attendees: String(args.attendees || `${ticketRow.name || 'Client'}, ${TECHNICIAN_NAME}`).trim(),
        meetingStatus: String(args.meeting_status || 'Confirmed').trim(),
        notes: String(args.notes || '').trim(),
        includeInSummary: args.include_in_summary !== false,
      };
      const note = buildReadableNote(eventType, metadata);
      const { data: created, error } = await supabase
        .from('ticket_events')
        .insert({
          ticket_id: ticketRow.id,
          event_type: eventType,
          note,
          status: metadata.meetingStatus,
          metadata,
          include_in_summary: metadata.includeInSummary,
        })
        .select()
        .single();
      if (error) throw error;
      return { ticket_code: ticketRow.ticket_code, event: created };
    }

    case 'log_service_event': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const now = new Date();
      const eventType = String(args.event_type || 'Note').trim();
      const metadata = {
        entryDate: String(args.entry_date || getCurrentLocalDate(now)).trim(),
        entryTime: String(args.entry_time || getCurrentLocalTime(now)).trim(),
        ...(args.title ? { title: String(args.title).trim(), summary: String(args.title).trim() } : {}),
        notes: String(args.notes || '').trim(),
        includeInSummary: args.include_in_summary !== false,
      };
      const note = buildReadableNote(eventType, metadata);
      const status = String(args.status || 'Successful').trim();
      const { data: created, error } = await supabase
        .from('ticket_events')
        .insert({
          ticket_id: ticketRow.id,
          event_type: eventType,
          note,
          status,
          metadata,
          include_in_summary: metadata.includeInSummary,
        })
        .select()
        .single();
      if (error) throw error;
      return { ticket_code: ticketRow.ticket_code, event: created };
    }

    case 'create_objective': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const intake = ticketRow.intake && typeof ticketRow.intake === 'object' ? { ...ticketRow.intake } : {};
      const existingObjs = normalizeObjectives(intake.objectives || []);
      let parentObjectiveId = '';
      if (args.parent_objective_code) {
        const parent = existingObjs.find(
          (o) => o.code.toUpperCase() === String(args.parent_objective_code).trim().toUpperCase()
        );
        if (parent) parentObjectiveId = parent.id;
      }
      const steps = Array.isArray(args.steps)
        ? args.steps.map((s, idx) =>
            createObjectiveStep(
              {
                order: idx + 1,
                title: String(s.title || '').trim(),
                instructions: String(s.instructions || '').trim(),
                assignedTo: String(s.assigned_to || TECHNICIAN_NAME).trim(),
              },
              []
            )
          )
        : [];
      const obj = createObjective(
        {
          title: String(args.title || '').trim(),
          description: String(args.description || '').trim(),
          tier: OBJECTIVE_TIERS.includes(args.tier) ? args.tier : 'Primary',
          origin: args.origin === 'Client-Specified' ? 'Client-Specified' : 'Technician-Identified',
          status: OBJECTIVE_STATUSES.includes(args.status) ? args.status : 'Not Started',
          assignedTo: String(args.assigned_to || TECHNICIAN_NAME).trim(),
          dueDate: String(args.due_date || '').trim(),
          parentObjectiveId,
          clientVisible: args.client_visible !== false,
          steps,
        },
        existingObjs
      );
      const nextObjs = [...existingObjs, obj];
      const nextIntake = { ...intake, objectives: nextObjs };
      const { error } = await supabase.from('tickets').update({ intake: nextIntake }).eq('id', ticketRow.id);
      if (error) throw error;
      return { ticket_code: ticketRow.ticket_code, objective: obj };
    }

    case 'create_resource': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const intake = ticketRow.intake && typeof ticketRow.intake === 'object' ? { ...ticketRow.intake } : {};
      const existingObjs = normalizeObjectives(intake.objectives || []);
      const existingRes = normalizeResources(intake.resources || []);

      const linkedObjectiveIds = [];
      if (Array.isArray(args.linked_objective_codes)) {
        args.linked_objective_codes.forEach((code) => {
          const matched = existingObjs.find((o) => o.code.toUpperCase() === String(code).trim().toUpperCase());
          if (matched) linkedObjectiveIds.push(matched.id);
        });
      }

      const attachments = [];
      if (
        (Array.isArray(args.linked_file_ids) && args.linked_file_ids.length > 0) ||
        (Array.isArray(args.linked_file_names) && args.linked_file_names.length > 0)
      ) {
        const { data: ticketFiles } = await supabase
          .from('ticket_files')
          .select('*')
          .eq('ticket_id', ticketRow.id);
        (ticketFiles || []).forEach((f) => {
          const matchById = Array.isArray(args.linked_file_ids) && args.linked_file_ids.includes(f.id);
          const matchByName =
            Array.isArray(args.linked_file_names) &&
            args.linked_file_names.some((fn) =>
              String(f.file_name || '').toLowerCase().includes(String(fn).trim().toLowerCase())
            );
          if (matchById || matchByName) {
            attachments.push({ id: f.id, fileName: f.file_name, url: f.storage_path });
          }
        });
      }

      const resItem = createResource(
        {
          name: String(args.name || '').trim(),
          category: RESOURCE_CATEGORIES.includes(args.category) ? args.category : 'Document / ID',
          status: RESOURCE_STATUSES.includes(args.status) ? args.status : 'Needed',
          assignedTo: String(args.assigned_to || 'Client').trim(),
          contactOrLocation: String(args.contact_or_location || '').trim(),
          notes: String(args.notes || '').trim(),
          linkedObjectiveIds,
          attachments,
        },
        existingRes
      );

      const nextRes = [...existingRes, resItem];
      const nextIntake = { ...intake, resources: nextRes };
      const { error } = await supabase.from('tickets').update({ intake: nextIntake }).eq('id', ticketRow.id);
      if (error) throw error;
      return { ticket_code: ticketRow.ticket_code, resource: resItem };
    }

    case 'attach_file_to_ticket': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const fileName = String(args.file_name || 'attachment.txt').trim();
      const mime = inferMimeType(fileName, args.content_type);

      let bytes;
      if (args.base64_content) {
        bytes = Buffer.from(String(args.base64_content), 'base64');
      } else if (args.text_content !== undefined) {
        bytes = Buffer.from(String(args.text_content), 'utf8');
      } else if (args.source_url) {
        const resp = await fetch(String(args.source_url));
        if (!resp.ok) throw new Error(`Could not fetch source_url (HTTP ${resp.status})`);
        bytes = Buffer.from(await resp.arrayBuffer());
      } else {
        throw new Error('Provide text_content, base64_content, or source_url.');
      }

      const storagePath = `${ticketRow.id}/${Date.now()}_${fileName}`;
      const { error: uploadErr } = await supabase.storage
        .from('ticket-attachments')
        .upload(storagePath, bytes, { contentType: mime, upsert: false });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('ticket-attachments').getPublicUrl(storagePath);
      const publicUrl = urlData?.publicUrl || '';

      const { data: fileRow, error: insErr } = await supabase
        .from('ticket_files')
        .insert({ ticket_id: ticketRow.id, file_name: fileName, storage_path: publicUrl })
        .select()
        .single();
      if (insErr) throw insErr;

      let linkedResource = null;
      if (args.link_to_resource_code) {
        const intake = ticketRow.intake && typeof ticketRow.intake === 'object' ? { ...ticketRow.intake } : {};
        const resources = normalizeResources(intake.resources || []);
        const targetCode = String(args.link_to_resource_code).trim().toUpperCase();
        const nextResources = resources.map((r) => {
          if (r.code.toUpperCase() === targetCode) {
            const updated = {
              ...r,
              attachments: [...(r.attachments || []), { id: fileRow.id, fileName: fileRow.file_name, url: publicUrl }],
            };
            linkedResource = updated;
            return updated;
          }
          return r;
        });
        if (linkedResource) {
          await supabase.from('tickets').update({ intake: { ...intake, resources: nextResources } }).eq('id', ticketRow.id);
        }
      }

      let linkedEvent = null;
      if (args.link_to_event_id) {
        const { data: evRow } = await supabase
          .from('ticket_events')
          .select('*')
          .eq('id', args.link_to_event_id)
          .maybeSingle();
        if (evRow) {
          const meta = evRow.metadata && typeof evRow.metadata === 'object' ? { ...evRow.metadata } : {};
          const atts = Array.isArray(meta.attachments) ? meta.attachments : [];
          meta.attachments = [...atts, { id: fileRow.id, fileName: fileRow.file_name, url: publicUrl }];
          const { data: upEv } = await supabase
            .from('ticket_events')
            .update({ metadata: meta })
            .eq('id', evRow.id)
            .select()
            .single();
          linkedEvent = upEv || evRow;
        }
      }

      return {
        ticket_code: ticketRow.ticket_code,
        file: fileRow,
        linkedResource,
        linkedEventId: linkedEvent?.id || null,
      };
    }

    case 'link_file_to_resource': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const { data: ticketFiles, error: filesErr } = await supabase
        .from('ticket_files')
        .select('*')
        .eq('ticket_id', ticketRow.id);
      if (filesErr) throw filesErr;

      const targetFile = (ticketFiles || []).find((f) => {
        if (args.file_id && String(f.id) === String(args.file_id)) return true;
        if (args.file_name && String(f.file_name || '').toLowerCase().includes(String(args.file_name).trim().toLowerCase())) {
          return true;
        }
        return false;
      });
      if (!targetFile) throw new Error('Matching file not found in ticket_files.');

      const intake = ticketRow.intake && typeof ticketRow.intake === 'object' ? { ...ticketRow.intake } : {};
      const resources = normalizeResources(intake.resources || []);
      let matchedResource = null;

      const nextResources = resources.map((r) => {
        const isMatch =
          (args.resource_id && String(r.id) === String(args.resource_id)) ||
          (args.resource_code && r.code.toUpperCase() === String(args.resource_code).trim().toUpperCase());
        if (!isMatch) return r;
        const already = (r.attachments || []).some(
          (a) => (a.id && String(a.id) === String(targetFile.id)) || a.url === targetFile.storage_path
        );
        matchedResource = already
          ? r
          : {
              ...r,
              attachments: [
                ...(r.attachments || []),
                { id: targetFile.id, fileName: targetFile.file_name, url: targetFile.storage_path },
              ],
            };
        return matchedResource;
      });

      if (!matchedResource) {
        throw new Error('Matching resource not found on ticket (provide resource_code or resource_id).');
      }

      const { error: upErr } = await supabase
        .from('tickets')
        .update({ intake: { ...intake, resources: nextResources } })
        .eq('id', ticketRow.id);
      if (upErr) throw upErr;

      return {
        ticket_code: ticketRow.ticket_code,
        resource: matchedResource,
        linkedFile: targetFile,
      };
    }

    case 'summarize_ticket_file': {
      const ticketRow = await resolveTicketRow(supabase, args);
      const { data: ticketFiles, error: filesErr } = await supabase
        .from('ticket_files')
        .select('*')
        .eq('ticket_id', ticketRow.id);
      if (filesErr) throw filesErr;

      const targetFile = (ticketFiles || []).find((f) => {
        if (args.file_id && String(f.id) === String(args.file_id)) return true;
        if (args.file_name && String(f.file_name || '').toLowerCase().includes(String(args.file_name).trim().toLowerCase())) {
          return true;
        }
        return false;
      });
      if (!targetFile) throw new Error('Matching file not found on ticket.');

      const resp = await fetch(targetFile.storage_path);
      if (!resp.ok) throw new Error(`Could not download file (HTTP ${resp.status})`);
      const arrBuf = await resp.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      const mime = inferMimeType(targetFile.file_name, resp.headers.get('content-type') || '');
      const focusPrompt = args.focus_prompt
        ? `Focus specifically on: ${args.focus_prompt}`
        : 'Provide a concise, practical summary of key facts, action items, dates, and account/service details.';

      const geminiModel = getDefaultGeminiModel();
      let summaryText = '';
      if (isTextLike(targetFile.file_name, mime)) {
        const rawText = buf.toString('utf8');
        const cleanText = /html/i.test(targetFile.file_name) || mime.includes('html')
          ? stripHtmlForSummary(rawText)
          : rawText;
        if (geminiApiKey) {
          const gResp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `Summarize this attached ticket file "${targetFile.file_name}" for ticket ${ticketRow.ticket_code || ticketRow.id}.\n${focusPrompt}\n\nFile Content:\n${cleanText.slice(0, 45000)}`,
                      },
                    ],
                  },
                ],
              }),
            }
          );
          if (gResp.ok) {
            const gData = await gResp.json();
            summaryText = (gData?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
          }
        }
        if (!summaryText) {
          summaryText = cleanText.slice(0, 1500) + (cleanText.length > 1500 ? '…' : '');
        }
      } else if (geminiApiKey && (mime === 'application/pdf' || mime.startsWith('image/'))) {
        const gResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Summarize this attached ticket file "${targetFile.file_name}" for ticket ${ticketRow.ticket_code || ticketRow.id}.\n${focusPrompt}`,
                    },
                    {
                      inlineData: {
                        mimeType: mime,
                        data: buf.toString('base64'),
                      },
                    },
                  ],
                },
              ],
            }),
          }
        );
        if (gResp.ok) {
          const gData = await gResp.json();
          summaryText = (gData?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
        }
      }

      if (!summaryText) {
        summaryText = `File "${targetFile.file_name}" (${mime}, ${buf.length} bytes) downloaded. Configure GEMINI_API_KEY on Vercel to generate AI summaries of PDFs and images.`;
      }

      let loggedEvent = null;
      if (args.save_to_log) {
        const now = new Date();
        const evMeta = {
          entryDate: getCurrentLocalDate(now),
          entryTime: getCurrentLocalTime(now),
          title: `File Summary: ${targetFile.file_name}`,
          notes: summaryText,
          attachments: [{ id: targetFile.id, fileName: targetFile.file_name, url: targetFile.storage_path }],
          includeInSummary: true,
        };
        const { data: evRow } = await supabase
          .from('ticket_events')
          .insert({
            ticket_id: ticketRow.id,
            event_type: 'Note',
            note: buildReadableNote('Note', evMeta),
            status: 'Successful',
            metadata: evMeta,
            include_in_summary: true,
          })
          .select()
          .single();
        loggedEvent = evRow || null;
      }

      return {
        ticket_code: ticketRow.ticket_code,
        file_name: targetFile.file_name,
        mime_type: mime,
        size_bytes: buf.length,
        summary: summaryText,
        loggedEventId: loggedEvent?.id || null,
      };
    }

    default:
      throw new Error(`Unknown tool "${name}".`);
  }
}
