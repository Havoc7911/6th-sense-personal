import { getSupabase } from '../lib/supabase';
import { getServicePricing } from '../lib/services';
import { calculateAuditSavings } from '../lib/auditSchema';
import { screenUserAgainstPrograms, DEFAULT_PROGRAMS } from '../lib/auditPrograms';
import {
  extractAccountChangesForSummary,
  stripLegacyPrefixes,
  isEventIncludedInSummary,
  getEventTypeConfig,
  formatEntryDateTime,
  getEventStatus,
  deriveCardHeadline,
  getMetadataChips,
  parseMultiLevelBullets,
  getCurrentLocalDate,
  getCurrentLocalTime,
  buildReadableNote,
} from '../lib/serviceLogSchema';
import {
  renderClientDigitalSignatureHtml,
  renderAuthorizationBannerHtml,
} from '../lib/authorization';
import {
  renderClientPortalAccessPrintHtml,
  buildPublicBusinessRepSnapshot,
  resolveRepresentativeTitle,
} from '../lib/businessSettings';
import {
  PRINT_BASE_CSS,
  renderPrintHeaderHtml,
  renderPrintSignoffHtml,
  renderPrintFooterHtml,
} from '../lib/printDocumentChrome';
import { buildBenefitStepByStepGuides } from '../lib/auditStepGuide';
import { loadWirelessDealsCatalog, isTmobileDeal } from '../lib/wirelessDealsCatalog';
import { buildConsultingActionPlanHtml } from '../lib/consultingExport';
import { getTicketObjectives, getTicketResources } from '../lib/consultingSchema';
import {
  isFinancialCredential,
  getFinancialDisplayTitle,
  pickFinancialFields,
  buildCredentialDedupKey,
} from '../lib/credentialSchema';
import {
  mergeDeviceLists,
  extractChildList,
  isComputerDeviceType,
} from '../lib/deviceSchema';
import {
  collectTicketAttachments,
  fetchDocumentAppendixContent,
  formatDocumentTitle,
} from '../lib/filePreviewUtils';
import {
  buildMeetingInterval,
  buildGoogleCalendarUrl,
  buildIcsContent,
} from '../lib/calendarUtils';
import {
  calculateInvoiceTotals,
  extractPaymentSchedule,
  computeRetainerAmount,
  computeMilestoneBreakdown,
} from '../lib/invoiceSchedule';
import {
  normalizePhoneE164,
  SMS_CONSENT_DISCLOSURE_PORTAL,
  SMS_CONSENT_DISCLOSURE_VERBAL,
  buildWelcomeSmsText,
  buildEventSmsDraft,
} from '../lib/smsUtils';

function isMissingColumnError(err, colNames = []) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  if (code === 'PGRST204' || code === '42703') return true;
  return colNames.some((c) => msg.includes(c.toLowerCase()) && (msg.includes('column') || msg.includes('schema cache')));
}

function isMissingTableError(err, tableName = 'client_profiles') {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  if (code === '42P01' || code === 'PGRST205') return true;
  return msg.includes(tableName.toLowerCase()) && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find'));
}

export const BACKEND_NOT_CONFIGURED = 'BACKEND_NOT_CONFIGURED';

export function assertSupabase() {
  const sb = getSupabase();
  if (!sb) {
    const err = new Error('Supabase is not configured');
    err.code = BACKEND_NOT_CONFIGURED;
    throw err;
  }
  return sb;
}

export async function notifyTech({ type, title, message, ticketCode, clientName, clientEmail, clientPhone }) {
  try {
    await fetch('/api/notify-tech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, title, message, ticketCode, clientName, clientEmail, clientPhone })
    });
  } catch (err) {
    console.warn('Could not dispatch tech notification:', err);
  }
}

export async function insertQuote(row) {
  const sb = assertSupabase();
  const baseRow = {
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address || null,
    service: row.service,
    request_type: row.request_type || 'quote',
    device_type: row.device_type || null,
    brand: row.brand || null,
    model: row.model || null,
    os: row.os || null,
    priority: row.priority || 'Normal',
    preferred_contact: row.preferred_contact || 'Email',
    status: 'Pending',
    snap_medicaid: row.snap_medicaid || null,
    hardship_financing: row.hardship_financing || false,
    hardship_details: row.hardship_details || null,
    description: row.description,
    eligible_for_unlock: row.eligible_for_unlock || false,
    ticket_code: row.ticket_code || null,
  };
  let { data, error } = await sb
    .from('quotes')
    .insert(row.intake ? { ...baseRow, intake: row.intake } : baseRow)
    .select()
    .single();
  if (error && row.intake && isMissingColumnError(error, ['intake'])) {
    ({ data, error } = await sb.from('quotes').insert(baseRow).select().single());
  }
  if (error) throw error;
  notifyTech({
    type: 'quote',
    title: 'New Information / Quote Request',
    message: `${row.name} submitted a ${row.request_type || 'quote'} request for ${row.service || 'services'}.`,
    ticketCode: row.ticket_code,
    clientName: row.name,
    clientEmail: row.email,
    clientPhone: row.phone,
  });
  return data;
}

export async function updateQuote(quoteId, updates) {
  const sb = assertSupabase();
  let payload = { ...updates };
  let { data, error } = await sb.from('quotes').update(payload).eq('id', quoteId).select().single();
  for (const optionalCol of ['accepted_at', 'intake']) {
    if (error && payload[optionalCol] !== undefined && isMissingColumnError(error, [optionalCol])) {
      const { [optionalCol]: _dropped, ...nextPayload } = payload;
      payload = nextPayload;
      ({ data, error } = await sb.from('quotes').update(payload).eq('id', quoteId).select().single());
    }
  }
  if (error) throw error;
  return data;
}

export async function convertQuoteToTicket(quote, ticketCode, authInput = null) {
  const quoteIntake = quote.intake || {};
  const hasDevices = quoteIntake.hasDevices !== false && quote.device_type !== 'None / Consulting';
  const lines = !hasDevices
    ? []
    : Array.isArray(quoteIntake.lines) && quoteIntake.lines.length > 0
      ? quoteIntake.lines
      : [{
          type: quote.device_type || 'Smartphone',
          brand: quote.brand || '',
          model: quote.model || '',
          os: quote.os || '',
        }];
  const primary = lines[0] || {};
  const childInfo = extractChildList(lines, quoteIntake.childInfo || []);
  const now = new Date();
  const nowIso = now.toISOString();
  const isPortalSigned = Boolean(authInput && (authInput.signedBy || authInput.signatureType || authInput.agreedTerms));
  const isAuthorized = Boolean(isPortalSigned || quote.accepted_at);
  const signedBy = String(authInput?.signedBy || quote.name || 'Client').trim();
  const signedEmail = String(authInput?.signedEmail || quote.email || '').trim().toLowerCase();
  const authorizationId = `AUTH-${String(ticketCode || quote.id || 'QUOTE').replace(/[^A-Z0-9-]/gi, '').toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
  const amountDisplay =
    authInput?.authorizedAmount ||
    (quote.estimate_amount ? `$${Number(quote.estimate_amount).toFixed(2)}` : 'Per Estimate / Scope');

  const isTechAssisted = authInput?.source === 'tech-portal';
  const authMethodLabel = authInput?.method || (isTechAssisted ? 'In-Person Digital Signature (Tech Portal)' : 'Client Portal Digital Signature');
  const eventAuthMethod = authInput?.authMethod || (isTechAssisted ? 'In-Person Digital Signature' : 'Portal Approval');

  const clientAuthorization = isPortalSigned
    ? {
        authorizationId,
        status: 'Authorized',
        method: authMethodLabel,
        source: isTechAssisted ? 'tech-portal' : 'client-portal',
        signedBy,
        signedEmail,
        signatureType: authInput.signatureType === 'drawn' ? 'drawn' : 'typed',
        typedSignature: authInput.signatureType === 'drawn' ? '' : signedBy,
        signatureDataUrl: authInput.signatureType === 'drawn' ? (authInput.signatureDataUrl || '') : '',
        signedAt: nowIso,
        authorizedAmount: amountDisplay,
        documentsSigned: ['Invoice / Estimate', 'Action Plan & Step-by-Step Guide'],
        agreedTerms: true,
        clientNotes: String(authInput.clientNotes || '').trim(),
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 140) : '',
      }
    : undefined;

  const payload = {
    name: quote.name,
    email: quote.email,
    phone: quote.phone,
    address: quote.address || null,
    job_type: quote.service || null,
    service: quote.service || null,
    device_type: hasDevices ? (primary.type || quote.device_type || 'Unknown') : 'None / Consulting',
    brand: hasDevices ? (primary.brand || quote.brand || 'Unknown') : 'N/A',
    os: hasDevices ? (primary.os || quote.os || 'Unknown') : 'N/A',
    imei: hasDevices ? (primary.imei || null) : null,
    imei2: hasDevices ? (primary.imei2 || null) : null,
    iccid: hasDevices ? (primary.iccid || null) : null,
    iccid2: hasDevices ? (primary.iccid2 || null) : null,
    provider: hasDevices ? (primary.provider || null) : null,
    snap_medicaid: quote.snap_medicaid || null,
    hardship_financing: quote.hardship_financing || false,
    hardship_details: quote.hardship_details || null,
    eligible_for_unlock: hasDevices ? (quote.eligible_for_unlock || false) : false,
    notes: `Converted from Information Request (${quote.ticket_code || ''}). Original Description: ${quote.description || ''}`,
    credentials: [],
    status: isAuthorized ? 'Authorized' : 'Pending',
    accepted_at: isAuthorized ? (quote.accepted_at || nowIso) : null,
    estimate_amount: quote.estimate_amount || null,
    priority: quote.priority || 'Normal',
    ticket_code: ticketCode,
    intake: {
      ...quoteIntake,
      hasDevices,
      deviceType: hasDevices ? (primary.type || quote.device_type || 'Unknown') : 'None / Consulting',
      brand: hasDevices ? (primary.brand || quote.brand || '') : '',
      model: hasDevices ? (primary.model || quote.model || '') : '',
      os: hasDevices ? (primary.os || quote.os || '') : '',
      lines,
      childInfo,
      authorizationStatus: isAuthorized ? 'Authorized' : 'Pending Authorization',
      ...(clientAuthorization ? { clientAuthorization } : {}),
      ...(isTechAssisted ? { businessRepSnapshot: buildPublicBusinessRepSnapshot() } : {}),
    },
  };
  
  const ticket = await insertTicket(payload);
  await updateQuote(quote.id, { status: 'Converted', accepted_at: nowIso });
  
  // Log the authorization
  const eventMeta = {
    entryDate: getCurrentLocalDate(now),
    entryTime: getCurrentLocalTime(now),
    authScope: authInput?.authScope || 'Converted from Information Request · Invoice / Estimate & Action Plan',
    authMethod: eventAuthMethod,
    authorizedAmount: amountDisplay,
    partiesPresent: signedBy,
    digitalSignatureId: isPortalSigned ? authorizationId : '',
    signedBy,
    signedEmail,
    signedAt: nowIso,
    documentsSigned: ['Invoice / Estimate', 'Action Plan & Step-by-Step Guide'],
    notes: [
      isPortalSigned
        ? isTechAssisted
          ? `- Digitally authorized & signed in person via Tech Portal by ${signedBy} (${authorizationId})`
          : `- Digitally authorized & signed via Client Portal by ${signedBy} (${authorizationId})`
        : '- Quote/estimate accepted and converted to service ticket',
      '- Digitally signed documents: Invoice / Estimate, Action Plan & Step-by-Step Guide',
      `- Ticket status set to ${isAuthorized ? 'Authorized' : 'Pending'}`,
      authInput?.clientNotes ? `- Client note: ${String(authInput.clientNotes).trim()}` : '',
    ].filter(Boolean).join('\n'),
    includeInSummary: true,
  };
  const eventNote = buildReadableNote('Client Authorization', eventMeta);
  let createdEvent = null;
  try {
    createdEvent = await insertTicketEvent(ticket.id, 'Client Authorization', eventNote, 'Successful', eventMeta, true);
  } catch (e) { console.error('Failed to log authorization', e); }

  if (isPortalSigned) {
    if (authInput?.authorizeSms && (authInput?.smsPhone || quote.phone)) {
      try {
        await recordSmsConsent({
          ticketId: ticket.id,
          clientEmail: signedEmail || quote.email,
          clientName: signedBy || quote.name,
          phone: authInput.smsPhone || quote.phone,
          authorized: true,
          consentMethod: isTechAssisted ? 'in_person_signed' : 'client_portal',
          recordedBy: isTechAssisted ? 'Technician' : (signedEmail || signedBy),
          sendWelcomeSms: true,
          isTech: isTechAssisted,
        });
      } catch (smsErr) {
        console.warn('Could not record SMS consent during quote authorization:', smsErr);
      }
    }
    const archiveRes = await archiveAndEmailSignedAuthorizationDocs({
      ticket,
      authorization: clientAuthorization,
      event: createdEvent,
      emailSignedInvoice: Boolean(authInput?.emailSignedInvoice),
      emailSignedActionPlan: Boolean(authInput?.emailSignedActionPlan),
      recipientEmail: authInput?.recipientEmail || signedEmail,
    });
    return {
      ...(archiveRes.ticket || ticket),
      __authResult: {
        ticket: archiveRes.ticket || ticket,
        event: archiveRes.event || createdEvent,
        authorization: clientAuthorization,
        signedDocuments: archiveRes.signedDocuments || [],
        emailResult: archiveRes.emailResult || null,
      },
    };
  }

  return ticket;
}

export async function insertTicket(row) {
  const sb = assertSupabase();
  const serviceTarget = row.service || row.job_type;
  
  let initialInvoiceStatus = 'Estimate. Not final.';
  let initialInvoiceItems = [];

  if (serviceTarget) {
    const matchedService = getServicePricing(serviceTarget);
    if (matchedService) {
      const priceLower = String(matchedService.price || '').toLowerCase();
      if (priceLower.includes('/hr') || priceLower.includes('consult')) {
        initialInvoiceStatus = 'Awaiting Consult for Estimate.';
        initialInvoiceItems = [{ description: matchedService.title, qty: 1, price: matchedService.price }];
      } else {
        initialInvoiceStatus = 'Estimate. Not final.';
        initialInvoiceItems = [{ description: matchedService.title, qty: 1, price: matchedService.price }];
      }
      
      if (row.priority === 'Urgent') {
        const isHourly = typeof matchedService.price === 'string' && matchedService.price.includes('/hr');
        const surchargeTitle = 'Urgent Priority Service Charge';
        const surchargePrice = isHourly ? '$15/hr' : '$50';
        initialInvoiceItems.push({ description: surchargeTitle, qty: 1, price: surchargePrice });
      }
    } else if (row.priority === 'Urgent') {
       initialInvoiceItems.push({ description: 'Urgent Priority Service Charge', qty: 1, price: '$50' });
    }
  } else if (row.priority === 'Urgent') {
     initialInvoiceItems.push({ description: 'Urgent Priority Service Charge', qty: 1, price: '$50' });
  }

  // Explicit field mapping to prevent stray fields from causing insert errors
  const { data, error } = await sb.from('tickets').insert({
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address || null,
    job_type: row.job_type || serviceTarget || '',
    service: serviceTarget || null,
    device_type: row.device_type || 'Unknown',
    brand: row.brand || 'Unknown',
    os: row.os || 'Unknown',
    imei: row.imei || null,
    imei2: row.imei2 || null,
    iccid: row.iccid || null,
    iccid2: row.iccid2 || null,
    provider: row.provider || null,
    snap_medicaid: row.snap_medicaid || null,
    hardship_financing: row.hardship_financing || false,
    hardship_details: row.hardship_details || null,
    notes: row.notes || null,
    credentials: row.credentials || [],
    intake: row.intake || null,
    status: row.status || 'Pending',
    priority: row.priority || 'Normal',
    accepted_at: row.accepted_at || null,
    estimate_amount: row.estimate_amount ?? null,
    eligible_for_unlock: row.eligible_for_unlock || false,
    ticket_code: row.ticket_code || null,
    invoice_status: row.invoice_status || initialInvoiceStatus,
    invoice_items: initialInvoiceItems,
  }).select().single();
  if (error) throw error;
  notifyTech({
    type: 'ticket',
    title: 'New Service Ticket Created',
    message: `${row.name} submitted a ticket for ${row.service || row.job_type || 'tech services'}.`,
    ticketCode: row.ticket_code,
    clientName: row.name,
    clientEmail: row.email,
    clientPhone: row.phone,
  });
  return data;
}

export async function fetchAllTickets() {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('tickets')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchAllQuotes() {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('quotes')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchTicketsByEmail(email) {
  const sb = assertSupabase();
  const normalized = email.trim().toLowerCase();
  const { data, error } = await sb
    .from('tickets')
    .select('*')
    .eq('email', normalized)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchQuotesByEmail(email) {
  const sb = assertSupabase();
  const normalized = email.trim().toLowerCase();
  const { data, error } = await sb
    .from('quotes')
    .select('*')
    .eq('email', normalized)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

// ── Code-based lookups (public, no auth required) ─────────────────────────

export async function fetchQuoteByCode(code) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('quotes')
    .select('*')
    .eq('ticket_code', code.trim().toUpperCase())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchTicketByCode(code) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('tickets')
    .select('*')
    .eq('ticket_code', code.trim().toUpperCase())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function lookupByCode(code) {
  const normalized = code.trim().toUpperCase();
  // Try tickets first, then quotes
  const ticket = await fetchTicketByCode(normalized);
  if (ticket) return { type: 'ticket', data: ticket };
  const quote = await fetchQuoteByCode(normalized);
  if (quote) return { type: 'quote', data: quote };
  return null;
}

// ── Status/field updates ──────────────────────────────────────────────────

export async function updateTicketStatus(ticketId, status) {
  const sb = assertSupabase();
  const { error } = await sb.from('tickets').update({ status }).eq('id', ticketId);
  if (error) throw error;
}

export async function updateTicketPriority(ticketId, priority) {
  const sb = assertSupabase();
  const { error } = await sb.from('tickets').update({ priority }).eq('id', ticketId);
  if (error) throw error;
}

function isRlsOrPermissionError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42501' ||
    code === 'PGRST301' ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('violates row-level security')
  );
}

export async function authorizeTicketFromPortal(ticketOrId, authInput = {}) {
  const sb = assertSupabase();
  const isObj = ticketOrId && typeof ticketOrId === 'object';
  const ticketId = isObj ? ticketOrId.id : ticketOrId;
  if (!ticketId) throw new Error('Ticket ID is required for authorization.');

  // Fetch latest ticket row so concurrent technician edits to intake (objectives, resources, schedule) are preserved
  let currentTicket = null;
  try {
    const { data } = await sb.from('tickets').select('*').eq('id', ticketId).maybeSingle();
    if (data) currentTicket = data;
  } catch {
    // ignore and fallback to passed object
  }
  if (!currentTicket) {
    currentTicket = isObj ? (ticketOrId.raw || ticketOrId) : { id: ticketId };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const previousStatus = currentTicket.status || 'Pending';
  const ticketCode = currentTicket.ticket_code || (isObj ? ticketOrId.ticket_code : '') || '';
  const codeTag = String(ticketCode || ticketId).replace(/[^A-Z0-9-]/gi, '').slice(0, 12).toUpperCase();
  const authorizationId = `AUTH-${codeTag}-${Date.now().toString(36).toUpperCase()}`;

  const signedBy = String(authInput.signedBy || currentTicket.name || (isObj ? ticketOrId.client : '') || 'Client').trim();
  const signedEmail = String(authInput.signedEmail || currentTicket.email || '').trim().toLowerCase();
  const signatureType = authInput.signatureType === 'drawn' ? 'drawn' : 'typed';

  const invoiceTotals = calculateInvoiceTotals(currentTicket.invoice_items || []);
  const computedAmount = invoiceTotals.subtotal > 0
    ? `$${invoiceTotals.subtotal.toFixed(2)}`
    : (currentTicket.estimate_amount ? `$${Number(currentTicket.estimate_amount).toFixed(2)}` : 'Per Estimate / Scope');
  const authorizedAmountDisplay = String(authInput.authorizedAmount || computedAmount).trim();

  const isTechAssisted = authInput?.source === 'tech-portal';
  const authMethodLabel = authInput?.method || (isTechAssisted ? 'In-Person Digital Signature (Tech Portal)' : 'Client Portal Digital Signature');
  const eventAuthMethod = authInput?.authMethod || (isTechAssisted ? 'In-Person Digital Signature' : 'Portal Approval');

  const clientAuthorization = {
    authorizationId,
    status: 'Authorized',
    method: authMethodLabel,
    source: isTechAssisted ? 'tech-portal' : 'client-portal',
    signedBy,
    signedEmail,
    signatureType,
    typedSignature: signatureType === 'drawn' ? '' : (authInput.typedSignature || signedBy),
    signatureDataUrl: signatureType === 'drawn' ? (authInput.signatureDataUrl || '') : '',
    signedAt: nowIso,
    authorizedAmount: authorizedAmountDisplay,
    documentsSigned: ['Invoice / Estimate', 'Action Plan & Step-by-Step Guide'],
    agreedTerms: true,
    clientNotes: String(authInput.clientNotes || '').trim(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 140) : '',
  };

  const existingIntake =
    (currentTicket.intake && typeof currentTicket.intake === 'object' ? currentTicket.intake : null) ||
    (isObj && ticketOrId.intake?.rawIntake && typeof ticketOrId.intake.rawIntake === 'object' ? ticketOrId.intake.rawIntake : {}) ||
    {};

  const nextIntake = {
    ...existingIntake,
    authorizationStatus: 'Authorized',
    clientAuthorization,
    ...(isTechAssisted ? { businessRepSnapshot: buildPublicBusinessRepSnapshot() } : {}),
  };

  const eventMeta = {
    entryDate: getCurrentLocalDate(now),
    entryTime: getCurrentLocalTime(now),
    authScope: authInput.authScope || 'Service Scope, Invoice / Estimate, Action Plan & Step-by-Step Guide',
    authMethod: eventAuthMethod,
    authorizedAmount: authorizedAmountDisplay,
    partiesPresent: signedBy,
    digitalSignatureId: authorizationId,
    signedBy,
    signedEmail,
    signedAt: nowIso,
    documentsSigned: ['Invoice / Estimate', 'Action Plan & Step-by-Step Guide'],
    notes: [
      isTechAssisted
        ? `- Digitally authorized & signed in person via Tech Portal by ${signedBy} (${authorizationId})`
        : `- Digitally authorized & signed via Client Portal by ${signedBy} (${authorizationId})`,
      '- Digitally signed documents: Invoice / Estimate, Action Plan & Step-by-Step Guide',
      `- Ticket status updated from ${previousStatus} to Authorized`,
      authInput.clientNotes ? `- Client note: ${String(authInput.clientNotes).trim()}` : '',
    ].filter(Boolean).join('\n'),
    includeInSummary: true,
  };
  const eventNote = buildReadableNote('Client Authorization', eventMeta);

  let updatedTicket = null;
  let createdEvent = null;
  let eventWarning = '';

  const { data: directTicket, error: ticketErr } = await sb
    .from('tickets')
    .update({
      accepted_at: nowIso,
      status: 'Authorized',
      intake: nextIntake,
    })
    .eq('id', ticketId)
    .select()
    .single();

  if (!ticketErr && directTicket) {
    updatedTicket = directTicket;
    try {
      createdEvent = await insertTicketEvent(
        ticketId,
        'Client Authorization',
        eventNote,
        'Successful',
        eventMeta,
        true
      );
    } catch (evErr) {
      if (isRlsOrPermissionError(evErr)) {
        const { data: rpcRes } = await sb.rpc('authorize_ticket_from_portal', {
          p_ticket_id: ticketId,
          p_client_email: signedEmail,
          p_authorization: clientAuthorization,
          p_event_note: eventNote,
          p_event_metadata: eventMeta,
        });
        if (rpcRes?.ticket) updatedTicket = rpcRes.ticket;
        if (rpcRes?.event) createdEvent = rpcRes.event;
      }
      if (!createdEvent) {
        eventWarning = evErr?.message || 'Authorized ticket, but could not write service log event.';
        console.warn('Could not log client authorization event:', evErr);
      }
    }
  } else if (ticketErr && isRlsOrPermissionError(ticketErr)) {
    const { data: rpcRes, error: rpcErr } = await sb.rpc('authorize_ticket_from_portal', {
      p_ticket_id: ticketId,
      p_client_email: signedEmail,
      p_authorization: clientAuthorization,
      p_event_note: eventNote,
      p_event_metadata: eventMeta,
    });
    if (rpcErr) throw rpcErr;
    updatedTicket = rpcRes?.ticket || {
      ...currentTicket,
      status: 'Authorized',
      accepted_at: nowIso,
      intake: nextIntake,
    };
    createdEvent = rpcRes?.event || null;
  } else if (ticketErr) {
    throw ticketErr;
  }

  const archiveRes = await archiveAndEmailSignedAuthorizationDocs({
    ticket: updatedTicket,
    authorization: clientAuthorization,
    event: createdEvent,
    emailSignedInvoice: Boolean(authInput?.emailSignedInvoice),
    emailSignedActionPlan: Boolean(authInput?.emailSignedActionPlan),
    recipientEmail: authInput?.recipientEmail || signedEmail,
  });

  if (archiveRes.ticket) updatedTicket = archiveRes.ticket;
  if (archiveRes.event) createdEvent = archiveRes.event;

  if (authInput?.authorizeSms && (authInput?.smsPhone || updatedTicket?.phone || currentTicket?.phone)) {
    try {
      const smsRes = await recordSmsConsent({
        ticketId,
        clientEmail: signedEmail || updatedTicket?.email || currentTicket?.email,
        clientName: signedBy,
        phone: authInput.smsPhone || updatedTicket?.phone || currentTicket?.phone,
        authorized: true,
        consentMethod: isTechAssisted ? 'in_person_signed' : 'client_portal',
        recordedBy: isTechAssisted ? 'Technician' : (signedEmail || signedBy),
        sendWelcomeSms: true,
        isTech: isTechAssisted,
      });
      if (smsRes?.ticket) updatedTicket = smsRes.ticket;
    } catch (smsErr) {
      console.warn('Could not record SMS consent during authorization:', smsErr);
    }
  }

  if (!authInput?.skipTechNotify && !isTechAssisted) {
    notifyTech({
      type: 'authorization',
      title: 'Client Authorization Signed',
      message: `${signedBy} digitally authorized and signed (${authorizationId}) for ${authorizedAmountDisplay}.`,
      ticketCode,
      clientName: signedBy,
      clientEmail: signedEmail,
      clientPhone: currentTicket.phone || '',
    });
  }

  return {
    ticket: updatedTicket,
    event: createdEvent,
    authorization: clientAuthorization,
    signedDocuments: archiveRes.signedDocuments || [],
    emailResult: archiveRes.emailResult || null,
    eventWarning,
  };
}

export async function updateTicketAccepted(ticketId, authInput = {}) {
  const res = await authorizeTicketFromPortal(ticketId, authInput);
  return res.ticket;
}

export async function updateTicketSummary(ticketId, summary) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('tickets')
    .update({ summary })
    .eq('id', ticketId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteTicket(ticketId) {
  const sb = assertSupabase();
  const { error } = await sb.from('tickets').delete().eq('id', ticketId);
  if (error) throw error;
}

export async function deleteQuote(quoteId) {
  const sb = assertSupabase();
  const { error } = await sb.from('quotes').delete().eq('id', quoteId);
  if (error) throw error;
}

export async function updateTicketInfo(ticketId, payload) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('tickets')
    .update(payload)
    .eq('id', ticketId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function markMagicLinkRequested(email) {
  const sb = assertSupabase();
  const normalized = email.trim().toLowerCase();
  const { error } = await sb
    .from('tickets')
    .update({ magic_link_requested: true })
    .eq('email', normalized);
  if (error) throw error;
}

// ─── Ticket Events ───────────────────────────────────────────────────────

export async function fetchTicketEvents(ticketId) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('ticket_events')
    .select('*')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchTicketEventsForTickets(ticketIds = []) {
  if (!Array.isArray(ticketIds) || ticketIds.length === 0) return [];
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('ticket_events')
    .select('*')
    .in('ticket_id', ticketIds)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchAllScheduledMeetings() {
  const sb = getSupabase();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('ticket_events')
      .select('id, ticket_id, event_type, metadata, created_at')
      .in('event_type', ['Meeting', 'Consult']);
    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

export async function insertTicketEvent(
  ticketId,
  eventType,
  note,
  status = null,
  metadata = {},
  includeInSummary = true
) {
  const sb = assertSupabase();
  const basePayload = { ticket_id: ticketId, event_type: eventType, note };
  if (status && status !== 'None') {
    basePayload.status = status;
  }
  const fullPayload = {
    ...basePayload,
    metadata: metadata || {},
    include_in_summary: includeInSummary !== false,
  };
  let { data, error } = await sb
    .from('ticket_events')
    .insert(fullPayload)
    .select()
    .single();
  if (error && isMissingColumnError(error, ['metadata', 'include_in_summary'])) {
    ({ data, error } = await sb
      .from('ticket_events')
      .insert(basePayload)
      .select()
      .single());
  }
  if (error) throw error;
  return data;
}

export async function updateTicketEvent(eventId, updates) {
  const sb = assertSupabase();
  let { data, error } = await sb
    .from('ticket_events')
    .update(updates)
    .eq('id', eventId)
    .select()
    .single();
  if (error && isMissingColumnError(error, ['metadata', 'include_in_summary'])) {
    const { metadata: _m, include_in_summary: _inc, ...fallbackUpdates } = updates;
    ({ data, error } = await sb
      .from('ticket_events')
      .update(fallbackUpdates)
      .eq('id', eventId)
      .select()
      .single());
  }
  if (error) throw error;
  return data;
}

// ─── Client Profiles ─────────────────────────────────────────────────────

export async function fetchClientProfileByEmail(email) {
  if (!email) return null;
  const sb = assertSupabase();
  const normalized = email.trim().toLowerCase();
  const { data, error } = await sb
    .from('client_profiles')
    .select('*')
    .ilike('email', normalized)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error, 'client_profiles')) return null;
    throw error;
  }
  return data;
}

export async function upsertClientProfile(profile) {
  const sb = assertSupabase();
  const normalized = String(profile.email || '').trim().toLowerCase();
  if (!normalized) throw new Error('Email is required for client profile.');
  const payload = {
    email: normalized,
    ...(profile.user_id ? { user_id: profile.user_id } : {}),
    name: profile.name || null,
    phone: profile.phone || null,
    address: profile.address || null,
    snap_medicaid: profile.snap_medicaid || null,
    hardship_financing: Boolean(profile.hardship_financing),
    hardship_details: profile.hardship_details || null,
    child_info: Array.isArray(profile.child_info) ? profile.child_info : [],
    devices: Array.isArray(profile.devices) ? profile.devices : [],
    accounts: Array.isArray(profile.accounts) ? profile.accounts : [],
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await sb
    .from('client_profiles')
    .upsert(payload, { onConflict: 'email' })
    .select()
    .single();
  if (error) {
    if (isMissingTableError(error, 'client_profiles')) {
      throw new Error('Please run the 20261130_tech_portal_redesign.sql migration in Supabase SQL Editor to enable Client Profiles.');
    }
    throw error;
  }
  return data;
}

export async function syncDevicesToClientProfile(
  email,
  devices = [],
  contactFields = {},
  { createIfMissing = false, userId = null } = {}
) {
  if (!email) return null;
  try {
    const existing = await fetchClientProfileByEmail(email);
    if (!existing && !createIfMissing) return null;

    const mergedDevices = mergeDeviceLists(existing?.devices || [], devices);
    const mergedChildInfo = extractChildList(mergedDevices, [
      ...(Array.isArray(existing?.child_info) ? existing.child_info : []),
      ...(Array.isArray(contactFields.child_info) ? contactFields.child_info : []),
    ]);

    return await upsertClientProfile({
      email,
      user_id: userId || existing?.user_id || null,
      name: contactFields.name || existing?.name || null,
      phone: contactFields.phone || existing?.phone || null,
      address: contactFields.address || existing?.address || null,
      snap_medicaid: contactFields.snap_medicaid ?? existing?.snap_medicaid ?? null,
      hardship_financing: contactFields.hardship_financing ?? existing?.hardship_financing ?? false,
      hardship_details: contactFields.hardship_details ?? existing?.hardship_details ?? null,
      child_info: mergedChildInfo,
      devices: mergedDevices,
      accounts: existing?.accounts || [],
    });
  } catch (err) {
    if (isMissingTableError(err, 'client_profiles') || String(err?.message || '').includes('20261130_tech_portal_redesign')) {
      return null;
    }
    console.warn('Could not sync devices to client profile:', err);
    return null;
  }
}

export async function syncAccountsToClientProfile(email, incomingAccounts = []) {
  if (!email) return null;
  try {
    const existing = await fetchClientProfileByEmail(email);
    if (!existing) return null;

    const map = new Map();
    const put = (a) => {
      const isFin = isFinancialCredential(a);
      const appSite = isFin
        ? getFinancialDisplayTitle(a)
        : String(a.appSite || a.accountName || a.type || '').replace(/\s*\([^)]*\)\s*$/g, '').trim();
      const userId = String(a.userId || a.username || '').trim();
      if (!appSite && !userId && !isFin) return;
      const key = buildCredentialDedupKey({ ...a, appSite, userId });
      const prev = map.get(key) || {};
      const finFields = isFin ? pickFinancialFields(a) : {};
      map.set(key, {
        ...prev,
        ...finFields,
        ...(isFin ? { category: 'Financial' } : {}),
        appSite: appSite || 'Account',
        userId,
        password: a.password || prev.password || '',
        requires2FA: Boolean(a.requires2FA ?? prev.requires2FA),
        notes: a.notes || prev.notes || '',
        status: a.accountStatus || a.status || prev.status || 'Saved',
      });
    };

    (Array.isArray(existing.accounts) ? existing.accounts : []).forEach(put);
    (Array.isArray(incomingAccounts) ? incomingAccounts : []).forEach(put);

    return await upsertClientProfile({
      ...existing,
      accounts: Array.from(map.values()),
    });
  } catch (err) {
    console.warn('Could not sync accounts to client profile:', err);
    return null;
  }
}

export async function deleteTicketEvent(eventId) {
  const sb = assertSupabase();
  const { error } = await sb
    .from('ticket_events')
    .delete()
    .eq('id', eventId);
  if (error) throw error;
}

// ─── Ticket Files ────────────────────────────────────────────────────────

export async function fetchTicketFiles(ticketId) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('ticket_files')
    .select('*')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function uploadTicketFile(ticketId, file) {
  const sb = assertSupabase();
  const ext = file.name.split('.').pop();
  const path = `${ticketId}/${Date.now()}_${file.name}`;
  const { error: uploadError } = await sb.storage
    .from('ticket-attachments')
    .upload(path, file, { cacheControl: '3600', upsert: false });
  if (uploadError) throw uploadError;

  const { data: urlData } = sb.storage.from('ticket-attachments').getPublicUrl(path);

  const { data, error } = await sb
    .from('ticket_files')
    .insert({ ticket_id: ticketId, file_name: file.name, storage_path: urlData.publicUrl })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ─── Messages ────────────────────────────────────────────────────────────

export async function fetchMessages(ticketId) {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('messages')
    .select('*')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function insertMessage({ ticketId, sender, text, isTech, channel = 'portal', attachments = [] }) {
  const sb = assertSupabase();
  const baseRow = {
    ticket_id: ticketId,
    sender,
    text,
    is_tech: isTech,
  };
  const fullRow = {
    ...baseRow,
    channel: channel || 'portal',
    attachments: Array.isArray(attachments) ? attachments : [],
  };
  let { data, error } = await sb.from('messages').insert(fullRow).select().single();
  if (error && isMissingColumnError(error, ['channel', 'attachments'])) {
    ({ data, error } = await sb.from('messages').insert(baseRow).select().single());
  }
  if (error) throw error;
  if (!isTech) {
    notifyTech({
      type: 'message',
      title: 'New Client Message Received',
      message: `${sender || 'Client'}: "${text?.substring(0, 100)}${text?.length > 100 ? '...' : ''}"`,
      clientName: sender,
    });
  }
  return data;
}

export async function sendAssignmentNotification({
  ticketId,
  ticketCode,
  itemType = 'objective',
  itemCode = '',
  itemTitle = '',
  details = '',
  dueDate = '',
  assigneeRole = 'technician',
  assigneeName = 'Jonathan McCulley',
  clientName = '',
  clientEmail = '',
  clientPhone = '',
  clientEmailAuthorized = false,
  clientSmsAuthorized = false,
  inTicketChat = true,
  techEmail = 'jmcc5271@gmail.com',
}) {
  let chatMessage = null;
  let emailResult = null;
  let smsResult = null;

  const typeLabel = itemType === 'resource' ? 'Required Resource' : itemType === 'step' ? 'Action Step' : 'Objective';
  const duePart = dueDate ? ` (Target Date: ${dueDate})` : '';
  const chatText = `📌 ${typeLabel} Assigned${itemCode ? ` [${itemCode}]` : ''}: "${itemTitle}" → Assigned to ${assigneeName}${duePart}.${details ? `\n${details}` : ''}`;

  if (inTicketChat !== false && ticketId) {
    try {
      chatMessage = await insertMessage({
        ticketId,
        sender: 'Jonathan McCulley',
        text: chatText,
        isTech: true,
      });
    } catch (err) {
      console.warn('Could not post assignment message to ticket chat:', err);
    }
  }

  try {
    const res = await fetch('/api/send-assignment-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticketCode,
        itemType,
        itemCode,
        itemTitle,
        details,
        dueDate,
        assigneeRole,
        assigneeName,
        clientName,
        clientEmail,
        clientEmailAuthorized: Boolean(clientEmailAuthorized),
        techEmail,
      }),
    });
    if (res.ok) {
      emailResult = await res.json();
    }
  } catch (err) {
    console.warn('Could not dispatch email assignment notification:', err);
  }

  if (
    (assigneeRole === 'client' || assigneeRole === 'joint') &&
    clientSmsAuthorized &&
    clientPhone &&
    ticketId
  ) {
    try {
      const smsBody = `[6th Sense${ticketCode ? ` · ${ticketCode}` : ''}] ${typeLabel} Assigned${itemCode ? ` (${itemCode})` : ''}: ${itemTitle}${duePart}${details ? `\n${details.slice(0, 140)}` : ''}`;
      smsResult = await sendClientSmsUpdate({
        ticket: { id: ticketId, ticket_code: ticketCode, phone: clientPhone, name: clientName },
        toPhone: clientPhone,
        body: smsBody,
        postToChat: false,
      });
    } catch (smsErr) {
      console.warn('Could not dispatch SMS assignment notification:', smsErr);
    }
  }

  return { chatMessage, emailResult, smsResult };
}

/**
 * Automatically builds calendar artifacts (.ics + Google Calendar link) for a Meeting or Consult
 * event and dispatches notifications to the Client Portal thread, Client Email, and/or Client SMS.
 */
export async function dispatchCalendarEventInvite({
  ticketId,
  eventId = null,
  ticket = null,
  ticketCode = '',
  eventType = 'Meeting',
  title = '',
  scheduledDisplay = '',
  entryDate = '',
  entryTime = '',
  durationMinutes = 60,
  location = '',
  attendees = '',
  meetingStatus = 'Confirmed',
  notes = '',
  clientName = '',
  clientEmail = '',
  clientPhone = '',
  sendToClientEmail = true,
  sendToClientPortal = true,
  sendToClientSms = false,
}) {
  let chatMessage = null;
  let emailResult = null;
  let smsResult = null;

  const eventTitle = title || `${eventType}${ticketCode ? ` — ${ticketCode}` : ''}`;
  const interval = entryDate
    ? buildMeetingInterval(entryDate, entryTime || '09:00', Number(durationMinutes) || 60)
    : null;

  const fullDesc = [
    ticketCode ? `Ticket: ${ticketCode}` : '',
    `Type: ${eventType}`,
    `Status: ${meetingStatus}`,
    notes || '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const googleCalendarUrl = interval
    ? buildGoogleCalendarUrl({
        title: `${eventTitle} (${meetingStatus})`,
        start: interval.start,
        end: interval.end,
        location,
        description: fullDesc,
      })
    : '';

  const icsSpec = interval
    ? {
        uid: `${ticketCode || 'ticket'}-${entryDate}-${String(entryTime || '0900').replace(/[^0-9]/g, '')}@6thsensepersonal`,
        title: eventTitle,
        start: interval.start,
        end: interval.end,
        location,
        description: fullDesc,
        attendees,
        attendeeEmail: clientEmail || '',
        meetingStatus,
      }
    : null;

  const icsContent = icsSpec ? buildIcsContent(icsSpec) : '';

  const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const portalUrl = portalOrigin
    ? `${portalOrigin}/portal${ticketCode ? `?code=${encodeURIComponent(ticketCode)}` : ''}`
    : '';

  if (sendToClientPortal && ticketId) {
    const portalLines = [
      `📅 ${eventType} Scheduled [${meetingStatus}]: ${eventTitle}`,
      scheduledDisplay ? `When: ${scheduledDisplay} (${durationMinutes} mins)` : '',
      location ? `Where / Link: ${location}` : '',
      notes ? `Details: ${notes}` : '',
      googleCalendarUrl ? `Google Calendar: ${googleCalendarUrl}` : '',
    ].filter(Boolean);

    try {
      chatMessage = await insertMessage({
        ticketId,
        sender: 'Jonathan McCulley',
        text: portalLines.join('\n'),
        isTech: true,
      });
    } catch (err) {
      console.warn('Could not post calendar notification to client portal:', err);
    }
  }

  if (sendToClientEmail && clientEmail) {
    try {
      const res = await fetch('/api/send-calendar-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: clientEmail,
          clientName,
          ticketCode,
          eventType,
          title: eventTitle,
          scheduledDisplay: scheduledDisplay || `${entryDate} ${entryTime}`.trim(),
          durationMinutes,
          location,
          meetingStatus,
          notes,
          googleCalendarUrl,
          portalUrl,
          icsContent,
          icsFilename: `${String(eventType).toLowerCase()}-${ticketCode || 'event'}.ics`,
        }),
      });
      if (res.ok) {
        emailResult = await res.json();
      } else {
        const errPayload = await res.json().catch(() => ({}));
        emailResult = { success: false, error: errPayload?.error || `HTTP ${res.status}` };
      }
    } catch (err) {
      console.warn('Could not send calendar invite email:', err);
      emailResult = { success: false, error: err?.message || 'Network error' };
    }
  }

  if (sendToClientSms && (clientPhone || ticket?.phone) && ticketId) {
    try {
      const smsBody = buildEventSmsDraft(
        eventType,
        {
          meetingTitle: eventTitle,
          topic: eventTitle,
          entryDate,
          entryTime,
          durationMinutes,
          meetingStatus,
          location,
          notes,
        },
        ticket || { id: ticketId, ticket_code: ticketCode, name: clientName, phone: clientPhone }
      );
      smsResult = await sendClientSmsUpdate({
        ticket: ticket || { id: ticketId, ticket_code: ticketCode, name: clientName, phone: clientPhone },
        eventId,
        toPhone: clientPhone || ticket?.phone || '',
        body: smsBody,
        icsSpec,
        icsFilename: `${String(eventType).toLowerCase()}-${ticketCode || 'event'}.ics`,
        googleCalendarUrl,
        postToChat: false,
      });
    } catch (smsErr) {
      console.warn('Could not send calendar invite SMS:', smsErr);
      smsResult = { success: false, error: smsErr?.message || 'SMS error' };
    }
  }

  return {
    chatMessage,
    emailResult,
    smsResult,
    googleCalendarUrl,
    hasIcs: Boolean(icsContent),
  };
}

// ─── Promotions ──────────────────────────────────────────────────────────

export async function fetchAllPromotions() {
  const sb = assertSupabase();
  const { data, error } = await sb.from('promotions').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function insertPromotion(row) {
  const sb = assertSupabase();
  const { data, error } = await sb.from('promotions').insert({
    title: row.title,
    description: row.description,
    price: row.price || null,
    code: row.code || null,
    active: row.active !== false,
  }).select().single();
  if (error) throw error;
  return data;
}

export async function updatePromotion(id, updates) {
  const sb = assertSupabase();
  const { data, error } = await sb.from('promotions').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deletePromotion(id) {
  const sb = assertSupabase();
  const { error } = await sb.from('promotions').delete().eq('id', id);
  if (error) throw error;
}

// ─── Subscriptions ───────────────────────────────────────────────────────

export function subscribeQuotes(onChange) {
  const sb = getSupabase();
  if (!sb) return () => {};
  const channel = sb
    .channel('public:quotes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, onChange)
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export function subscribeTickets(onChange) {
  const sb = getSupabase();
  if (!sb) return () => {};
  const channel = sb
    .channel('public:tickets')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, onChange)
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export function subscribeMessages(ticketId, onInsert) {
  const sb = getSupabase();
  if (!sb || !ticketId) return () => {};
  const channel = sb
    .channel(`public:messages:${ticketId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `ticket_id=eq.${ticketId}`,
      },
      (payload) => onInsert(payload.new)
    )
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export function subscribeTicketEvents(ticketId, onChange) {
  const sb = getSupabase();
  if (!sb || !ticketId) return () => {};
  const channel = sb
    .channel(`public:ticket_events:${ticketId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ticket_events',
        filter: `ticket_id=eq.${ticketId}`,
      },
      onChange
    )
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export function subscribeTicketFiles(ticketId, onChange) {
  const sb = getSupabase();
  if (!sb || !ticketId) return () => {};
  const channel = sb
    .channel(`public:ticket_files:${ticketId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ticket_files',
        filter: `ticket_id=eq.${ticketId}`,
      },
      onChange
    )
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export function subscribeAllMessages(onInsert) {
  const sb = getSupabase();
  if (!sb) return () => {};
  const channel = sb
    .channel('public:messages:all')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
      },
      (payload) => onInsert(payload.new)
    )
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

// ─── Signed Authorization Document Archival & Email Dispatch ───────────────

export async function uploadSignedDocumentToTicket(ticketId, fileName, htmlContent) {
  const sb = assertSupabase();
  if (!ticketId) throw new Error('Ticket ID is required to store signed document.');
  const path = `${ticketId}/${Date.now()}_${fileName}`;
  const fileObj =
    typeof File !== 'undefined'
      ? new File([htmlContent], fileName, { type: 'text/html' })
      : new Blob([htmlContent], { type: 'text/html' });

  const { error: uploadError } = await sb.storage
    .from('ticket-attachments')
    .upload(path, fileObj, { cacheControl: '3600', upsert: false, contentType: 'text/html' });
  if (uploadError) throw uploadError;

  const { data: urlData } = sb.storage.from('ticket-attachments').getPublicUrl(path);
  const publicUrl = urlData?.publicUrl || '';

  try {
    const { data, error } = await sb
      .from('ticket_files')
      .insert({ ticket_id: ticketId, file_name: fileName, storage_path: publicUrl })
      .select()
      .single();
    if (!error && data) return data;
  } catch (err) {
    console.warn('Could not insert ticket_files row for signed document (non-fatal):', err);
  }

  return {
    id: null,
    ticket_id: ticketId,
    file_name: fileName,
    storage_path: publicUrl,
    storageOnly: true,
  };
}

function resolveSignedDocTargetMeta(ticket = {}, authorization = null) {
  const raw = ticket.raw || ticket;
  const codeTag = String(
    ticket.ticket_code ||
      raw.ticket_code ||
      ticket.displayId ||
      ticket.id?.slice(0, 8) ||
      'TICKET'
  )
    .replace(/[^A-Z0-9-]/gi, '')
    .toUpperCase();
  const auth = authorization || ticket.intake?.rawIntake?.clientAuthorization || raw.intake?.clientAuthorization || ticket.intake?.clientAuthorization || null;
  const authTag = String(auth?.authorizationId || 'SIGNED')
    .replace(/[^A-Z0-9-]/gi, '')
    .slice(-8)
    .toUpperCase();
  return { raw, codeTag, auth, authTag };
}

export async function sendSignedDocumentsEmail({
  ticket,
  to,
  sendInvoice = false,
  sendActionPlan = false,
  logEvent = true,
  existingSignedDocs = null,
} = {}) {
  const recipient = String(to || ticket?.email || ticket?.raw?.email || '').trim();
  if (!recipient) {
    return { success: false, error: 'Recipient email address is required.' };
  }
  if (!sendInvoice && !sendActionPlan) {
    return { success: false, error: 'Select at least one document to email.' };
  }

  const { raw, codeTag, auth, authTag } = resolveSignedDocTargetMeta(ticket);
  const ticketId = ticket?.id || raw?.id;
  const objectives = getTicketObjectives(ticket);
  const resources = getTicketResources(ticket);

  const invoiceFilename = `Signed_Invoice_${codeTag}_${authTag}.html`;
  const actionPlanFilename = `Signed_Action_Plan_${codeTag}_${authTag}.html`;

  const invoiceHtml = sendInvoice
    ? buildInvoicePrintHtml(ticket, ticket?.estimate_amount ?? raw?.estimate_amount ?? null, null, { autoPrint: false })
    : '';
  const actionPlanHtml = sendActionPlan
    ? buildConsultingActionPlanHtml(ticket, objectives, resources, { clientOnly: false, autoPrint: false })
    : '';

  const knownSignedDocs = Array.isArray(existingSignedDocs)
    ? existingSignedDocs
    : Array.isArray(raw?.intake?.signedDocuments)
      ? raw.intake.signedDocuments
      : Array.isArray(ticket?.intake?.rawIntake?.signedDocuments)
        ? ticket.intake.rawIntake.signedDocuments
        : [];

  let invoiceDoc = knownSignedDocs.find((d) => d.kind === 'invoice') || null;
  let planDoc = knownSignedDocs.find((d) => d.kind === 'action-plan') || null;
  const newlyUploaded = [];

  if (sendInvoice && !invoiceDoc?.url && ticketId) {
    try {
      const uploaded = await uploadSignedDocumentToTicket(ticketId, invoiceFilename, invoiceHtml);
      invoiceDoc = {
        kind: 'invoice',
        id: uploaded.id,
        fileName: uploaded.file_name || invoiceFilename,
        url: uploaded.storage_path || '',
        generatedAt: new Date().toISOString(),
      };
      newlyUploaded.push(invoiceDoc);
    } catch (err) {
      console.warn('Could not upload signed invoice copy before emailing:', err);
    }
  }

  if (sendActionPlan && !planDoc?.url && ticketId) {
    try {
      const uploaded = await uploadSignedDocumentToTicket(ticketId, actionPlanFilename, actionPlanHtml);
      planDoc = {
        kind: 'action-plan',
        id: uploaded.id,
        fileName: uploaded.file_name || actionPlanFilename,
        url: uploaded.storage_path || '',
        generatedAt: new Date().toISOString(),
      };
      newlyUploaded.push(planDoc);
    } catch (err) {
      console.warn('Could not upload signed action plan copy before emailing:', err);
    }
  }

  const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const portalUrl = portalOrigin
    ? `${portalOrigin}/portal${codeTag ? `?code=${encodeURIComponent(codeTag)}` : ''}`
    : '';

  let apiResult = null;
  try {
    const resp = await fetch('/api/send-signed-documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient,
        clientName: ticket?.client || ticket?.name || raw?.name || 'Client',
        ticketCode: codeTag,
        authorizationId: auth?.authorizationId || '',
        signedAt: auth?.signedAt || new Date().toISOString(),
        signedBy: auth?.signedBy || ticket?.client || ticket?.name || 'Client',
        sendInvoice,
        sendActionPlan,
        invoiceHtml,
        actionPlanHtml,
        invoiceFilename: invoiceDoc?.fileName || invoiceFilename,
        actionPlanFilename: planDoc?.fileName || actionPlanFilename,
        invoiceFileUrl: invoiceDoc?.url || '',
        actionPlanFileUrl: planDoc?.url || '',
        portalUrl,
      }),
    });
    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        success: false,
        error: payload?.error || `HTTP ${resp.status}`,
        uploadedDocs: newlyUploaded,
      };
    }
    apiResult = payload;
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Network error dispatching signed documents email',
      uploadedDocs: newlyUploaded,
    };
  }

  let createdEvent = null;
  if (logEvent && ticketId) {
    const now = new Date();
    const sentDocs = [
      sendInvoice ? 'Signed Invoice' : '',
      sendActionPlan ? 'Signed Action Plan & Guide' : '',
    ].filter(Boolean);
    const attachments = [invoiceDoc, planDoc]
      .filter((d) => d && d.url)
      .map((d) => ({ id: d.id, fileName: d.fileName, url: d.url }));

    const evMeta = {
      entryDate: getCurrentLocalDate(now),
      entryTime: getCurrentLocalTime(now),
      channel: 'Email',
      recipient,
      documentsSent: sentDocs,
      attachments,
      notes: `- Emailed signed copy (${sentDocs.join(', ')}) to ${recipient}`,
      includeInSummary: true,
    };
    const evNote = buildReadableNote('Client Communication', evMeta);
    try {
      createdEvent = await insertTicketEvent(
        ticketId,
        'Client Communication',
        evNote,
        'Successful',
        evMeta,
        true
      );
    } catch (evErr) {
      console.warn('Could not log signed documents email event:', evErr);
    }
  }

  return {
    success: true,
    provider: apiResult?.provider || 'sent',
    sentTo: recipient,
    documentsSent: apiResult?.documentsSent || [],
    uploadedDocs: newlyUploaded,
    event: createdEvent,
  };
}

export async function archiveAndEmailSignedAuthorizationDocs({
  ticket,
  authorization = null,
  event = null,
  emailSignedInvoice = false,
  emailSignedActionPlan = false,
  recipientEmail = '',
} = {}) {
  const ticketId = ticket?.id || ticket?.raw?.id;
  if (!ticketId) {
    return { signedDocuments: [], emailResult: null, ticket, event };
  }

  const { raw, codeTag, auth, authTag } = resolveSignedDocTargetMeta(ticket, authorization);
  const objectives = getTicketObjectives(ticket);
  const resources = getTicketResources(ticket);
  const nowIso = new Date().toISOString();

  const invoiceFilename = `Signed_Invoice_${codeTag}_${authTag}.html`;
  const actionPlanFilename = `Signed_Action_Plan_${codeTag}_${authTag}.html`;

  const invoiceHtml = buildInvoicePrintHtml(
    ticket,
    ticket?.estimate_amount ?? raw?.estimate_amount ?? null,
    null,
    { autoPrint: false }
  );
  const actionPlanHtml = buildConsultingActionPlanHtml(
    ticket,
    objectives,
    resources,
    { clientOnly: false, autoPrint: false }
  );

  const signedDocuments = [];

  for (const docSpec of [
    { kind: 'invoice', fileName: invoiceFilename, html: invoiceHtml },
    { kind: 'action-plan', fileName: actionPlanFilename, html: actionPlanHtml },
  ]) {
    try {
      const uploaded = await uploadSignedDocumentToTicket(ticketId, docSpec.fileName, docSpec.html);
      signedDocuments.push({
        kind: docSpec.kind,
        id: uploaded.id || null,
        fileName: uploaded.file_name || docSpec.fileName,
        url: uploaded.storage_path || '',
        generatedAt: nowIso,
      });
    } catch (err) {
      console.warn(`Could not archive ${docSpec.fileName} to ticket attachments:`, err);
    }
  }

  let updatedTicket = ticket;
  if (signedDocuments.length > 0) {
    const existingIntake =
      (raw?.intake && typeof raw.intake === 'object' ? raw.intake : null) ||
      (ticket?.intake && typeof ticket.intake === 'object' ? ticket.intake : {}) ||
      {};
    const nextIntake = {
      ...existingIntake,
      signedDocuments,
    };
    try {
      const sb = assertSupabase();
      const { data: savedRow } = await sb
        .from('tickets')
        .update({ intake: nextIntake })
        .eq('id', ticketId)
        .select()
        .single();
      if (savedRow) updatedTicket = savedRow;
    } catch (err) {
      console.warn('Could not save signedDocuments metadata on ticket intake (non-fatal):', err);
      updatedTicket = { ...raw, intake: nextIntake };
    }
  }

  const targetEmail = String(recipientEmail || auth?.signedEmail || ticket?.email || raw?.email || '').trim();
  let emailResult = null;
  if ((emailSignedInvoice || emailSignedActionPlan) && targetEmail) {
    emailResult = await sendSignedDocumentsEmail({
      ticket: updatedTicket,
      to: targetEmail,
      sendInvoice: Boolean(emailSignedInvoice),
      sendActionPlan: Boolean(emailSignedActionPlan),
      logEvent: false,
      existingSignedDocs: signedDocuments,
    });
  }

  let updatedEvent = event;
  if (event?.id && (signedDocuments.length > 0 || emailResult?.success)) {
    const existingMeta = event.metadata && typeof event.metadata === 'object' ? event.metadata : {};
    const existingAtts = Array.isArray(existingMeta.attachments) ? existingMeta.attachments : [];
    const mergedAtts = [
      ...existingAtts,
      ...signedDocuments
        .filter((d) => d.url)
        .map((d) => ({ id: d.id, fileName: d.fileName, url: d.url })),
    ];
    const extraNotes = [];
    if (signedDocuments.length > 0) {
      extraNotes.push(`- Archived signed copies to Files: ${signedDocuments.map((d) => d.fileName).join(', ')}`);
    }
    if (emailResult?.success && emailResult.documentsSent?.length) {
      extraNotes.push(`- Emailed signed copies to ${emailResult.sentTo}: ${emailResult.documentsSent.join(', ')}`);
    }
    const nextMeta = {
      ...existingMeta,
      attachments: mergedAtts,
      signedDocuments,
      notes: [existingMeta.notes || '', ...extraNotes].filter(Boolean).join('\n'),
    };
    const nextNote = buildReadableNote('Client Authorization', nextMeta);
    try {
      updatedEvent = await updateTicketEvent(event.id, {
        note: nextNote,
        metadata: nextMeta,
      });
    } catch (evUpErr) {
      console.warn('Could not attach signed docs to Client Authorization event:', evUpErr);
    }
  }

  return {
    signedDocuments,
    emailResult,
    ticket: updatedTicket,
    event: updatedEvent,
  };
}

// ─── Invoice Generation (client-side print) ──────────────────────────────

export function buildInvoicePrintHtml(
  ticket,
  runtimeEstimate = null,
  signatureOverride = null,
  options = {}
) {
  const { autoPrint = true, includePortalAccess = false } = options || {};
  const raw = ticket.raw || ticket;
  const invoiceNumber = `INV-${ticket.displayId || ticket.ticket_code || raw.ticket_code || ticket.id?.slice(0, 8).toUpperCase() || 'DRAFT'}`;
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const deviceInfo = [
    ticket.intake?.brand || raw.brand,
    ticket.intake?.deviceType || raw.device_type,
  ]
    .filter(Boolean)
    .join(' - ');

  // Extract all payment details if recorded
  const rawItems = ticket.invoiceItems || ticket.invoice_items || raw.invoice_items || [];
  const resolvedEstimate = runtimeEstimate ?? ticket.estimate_amount ?? raw.estimate_amount ?? null;
  let paymentItems = rawItems.filter(it => it.__isPayment || it.isPayment);
  if (ticket.invoicePayment && paymentItems.length === 0) {
    paymentItems = [ticket.invoicePayment];
  }

  // Filter out any metadata/payment records from billable line items
  let items = rawItems.filter(it => !it.__isPayment && !it.isPayment);
  if (items.length === 0) {
    items = [{
      description: ticket.service || ticket.intake?.service || raw.service || raw.job_type || 'Tech Support Services',
      qty: 1,
      price: resolvedEstimate ? `$${parseFloat(resolvedEstimate).toFixed(2)}` : 'TBD',
    }];
  }

  const totals = calculateInvoiceTotals(items, paymentItems);
  const subtotal = totals.subtotal;
  const totalAmountPaid = totals.totalPaid;
  const hasPendingOrHourly = totals.hasHourly;
  const paymentSchedule = extractPaymentSchedule(ticket);
  const retainerAmount = computeRetainerAmount(paymentSchedule, subtotal);
  const milestoneBreakdown = computeMilestoneBreakdown(paymentSchedule, subtotal);

  const itemsHtml = items.map(item => {
    let lineTotalDisplay = 'TBD';
    const rawPrice = String(item.price || '').trim();
    const isPct = /^([+-]?\d+(?:\.\d+)?)\s*%$/.test(rawPrice);
    const isNegative = rawPrice.includes('-') || String(item.description || '').toLowerCase().includes('discount');
    let lineAmount = null;

    if (isPct) {
      const pct = parseFloat(rawPrice.match(/^([+-]?\d+(?:\.\d+)?)\s*%$/)[1]);
      lineAmount = Number(((totals.positiveBase * pct) / 100).toFixed(2));
    } else {
      const cleanPrice = rawPrice.replace(/[^0-9.]/g, '');
      let numPrice = parseFloat(cleanPrice);
      if (!isNaN(numPrice) && !rawPrice.includes('/hr')) {
        if (isNegative && numPrice > 0) numPrice = -numPrice;
        const qty = parseFloat(item.qty) || 1;
        lineAmount = numPrice * qty;
      }
    }

    if (lineAmount !== null) {
      lineTotalDisplay = lineAmount < 0 ? `-$${Math.abs(lineAmount).toFixed(2)}` : '$' + lineAmount.toFixed(2);
    }

    const isDiscountRow = isNegative || (typeof lineTotalDisplay === 'string' && lineTotalDisplay.startsWith('-'));

    return `
      <tr style="${isDiscountRow ? 'color: #166534; font-weight: 500;' : ''}">
        <td>${item.description}</td>
        <td>${item.qty || 1}</td>
        <td>${item.price || 'TBD'}</td>
        <td class="amount-col" style="${isDiscountRow ? 'color: #166534; font-weight: 600;' : ''}">${lineTotalDisplay}</td>
      </tr>
    `;
  }).join('');

  const totalDisplay = hasPendingOrHourly && subtotal <= 0 ? 'TBD' : '$' + Math.max(0, subtotal).toFixed(2);
  const safeInvoiceStatus = ticket.invoiceStatus || ticket.invoice_status || raw.invoice_status || 'Estimate. Not final.';
  const balanceDue = Math.max(0, subtotal - totalAmountPaid);
  const isPaidInFull = (totalAmountPaid >= subtotal && subtotal > 0) || safeInvoiceStatus === 'Paid In Full';

  const scheduleSectionsHtml = `
    ${paymentSchedule.retainer.enabled ? `
      <div class="schedule-box" style="margin-top:24px; padding:16px 20px; border:1.5px solid #fdba74; background:#fff7ed; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.6px; color:#c2410c; font-weight:700;">Retainer (${paymentSchedule.retainer.dueTiming || 'Due Immediately'})</div>
            <div style="font-size:14px; font-weight:600; color:#1e293b; margin-top:2px;">${escapeHtmlPrint(paymentSchedule.retainer.label || 'Retainer due upon authorization')} (${paymentSchedule.retainer.mode === 'percent' ? `${paymentSchedule.retainer.value}%` : `$${paymentSchedule.retainer.value}`})</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:18px; font-weight:800; color:#ea580c;">$${retainerAmount.toFixed(2)}</div>
            <div style="font-size:11px; font-weight:700; color:${paymentSchedule.retainer.paid ? '#15803d' : '#b45309'};">${paymentSchedule.retainer.paid ? 'PAID' : 'DUE IMMEDIATELY'}</div>
          </div>
        </div>
      </div>
    ` : ''}
    ${milestoneBreakdown.rows.length > 0 ? `
      <div style="margin-top:22px; border:1px solid #cbd5e1; border-radius:8px; overflow:hidden;">
        <div style="background:#f8fafc; padding:10px 14px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#334155; display:flex; justify-content:space-between;">
          <span>Milestone Payment Schedule</span>
          <span>Allocated: ${milestoneBreakdown.totalPercent.toFixed(1)}% ($${milestoneBreakdown.totalAmount.toFixed(2)})</span>
        </div>
        <table style="margin-top:0; font-size:13px;">
          <thead>
            <tr>
              <th style="padding:8px 12px;">Milestone</th>
              <th style="padding:8px 12px;">Trigger Condition</th>
              <th style="padding:8px 12px;">Target Date</th>
              <th style="padding:8px 12px;">Status</th>
              <th style="padding:8px 12px; text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${milestoneBreakdown.rows.map(m => `
              <tr>
                <td style="padding:10px 12px; font-weight:600;">${escapeHtmlPrint(m.title)} (${m.mode === 'percent' ? `${m.value}%` : `$${m.value}`})</td>
                <td style="padding:10px 12px; color:#475569;">${escapeHtmlPrint(m.condition || '—')}</td>
                <td style="padding:10px 12px;">${escapeHtmlPrint(m.dueDate || 'Upon milestone')}</td>
                <td style="padding:10px 12px; font-weight:600; color:${m.status === 'Paid' ? '#15803d' : m.status === 'Due Now' ? '#c2410c' : '#475569'};">${escapeHtmlPrint(m.status)}</td>
                <td style="padding:10px 12px; text-align:right; font-weight:700;">$${m.computedAmount.toFixed(2)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : ''}
    ${paymentSchedule.paymentPlan.enabled && paymentSchedule.paymentPlan.schedule.length > 0 ? `
      <div style="margin-top:22px; border:1px solid #bfdbfe; border-radius:8px; overflow:hidden;">
        <div style="background:#eff6ff; padding:10px 14px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#1d4ed8; display:flex; justify-content:space-between;">
          <span>Payment Plan (${escapeHtmlPrint(paymentSchedule.paymentPlan.frequency)} · ${paymentSchedule.paymentPlan.schedule.length} Installments)</span>
          ${paymentSchedule.paymentPlan.downPayment ? `<span>Down Payment: $${Number(paymentSchedule.paymentPlan.downPayment).toFixed(2)}</span>` : ''}
        </div>
        <table style="margin-top:0; font-size:13px;">
          <thead>
            <tr>
              <th style="padding:8px 12px;">Installment</th>
              <th style="padding:8px 12px;">Due Date</th>
              <th style="padding:8px 12px;">Status</th>
              <th style="padding:8px 12px; text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${paymentSchedule.paymentPlan.schedule.map(row => `
              <tr>
                <td style="padding:9px 12px; font-weight:600;">Installment #${row.number}</td>
                <td style="padding:9px 12px;">${escapeHtmlPrint(row.dueDate || 'TBD')}</td>
                <td style="padding:9px 12px; font-weight:600; color:${row.status === 'Paid' ? '#15803d' : '#475569'};">${escapeHtmlPrint(row.status || 'Pending')}</td>
                <td style="padding:9px 12px; text-align:right; font-weight:700;">$${(parseFloat(row.amount) || 0).toFixed(2)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ${paymentSchedule.paymentPlan.notes ? `<div style="padding:10px 14px; font-size:12px; color:#475569; background:#f8fafc;">${escapeHtmlPrint(paymentSchedule.paymentPlan.notes)}</div>` : ''}
      </div>
    ` : ''}
  `;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${invoiceNumber}</title>
  <style>
    ${PRINT_BASE_CSS}
    .invoice-header { display: none; }
    .section { margin-bottom: 28px; }
    .section-title { font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #5B6470; margin-bottom: 10px; font-weight: 600; }
    .field-label { font-size: 12px; color: #5B6470; margin-bottom: 2px; }
    .field-value { font-size: 15px; font-weight: 600; color: #1E242B; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    thead th { background: #F1F5F9; padding: 11px 14px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; font-weight: 700; border-bottom: 2px solid #CBD5E1; }
    tbody td { padding: 13px 14px; border-bottom: 1px solid #E2E8F0; }
    .total-row { background: #F8F6F2; }
    .total-row td { font-weight: 700; font-size: 15.5px; color: #1E242B; border-top: 2px solid #CBD5E1; }
    .amount-col { text-align: right; }
    .payment-box { margin-top: 24px; padding: 16px 20px; background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; }
    .payment-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1px dashed #bbf7d0; padding-bottom: 8px; }
    .payment-badge { background: #15803d; color: #fff; font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 4px; text-transform: uppercase; }
    .status-row { margin-top: 22px; padding: 14px 18px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; color: #166534; font-size: 13.5px; }
    .status-row.estimate { background: #fffbeb; border-color: #fde68a; color: #92400e; }
  </style>
</head>
<body>
  ${renderPrintHeaderHtml({
    docTitle: 'Invoice',
    docRef: invoiceNumber,
    refLabel: 'Invoice #',
    dateLabel: 'Date',
    dateValue: today,
    badgeText: safeInvoiceStatus,
    badgeTone: isPaidInFull ? 'emerald' : 'amber',
  })}

  <div class="doc-info-grid">
    <div>
      <p class="doc-section-title">Bill To</p>
      <div class="doc-field-value">${ticket.client || ticket.name || '-'}</div>
      ${ticket.address ? `<div class="doc-field-label" style="margin-top:4px; font-size: 13px; color: #334155; font-weight: 500;">${ticket.address}</div>` : ''}
      <div class="doc-field-label" style="margin-top:4px;">${ticket.email || '-'}</div>
      <div class="doc-field-label">${ticket.phone || '-'}</div>
      ${renderClientPortalAccessPrintHtml(ticket, { includePortalAccess })}
    </div>
    <div>
      <p class="doc-section-title">Device &amp; Service</p>
      <div class="doc-field-value">${deviceInfo || '-'}</div>
      <div class="doc-field-label" style="margin-top:4px;">${ticket.service || ticket.job_type || 'General Support'}</div>
      ${ticket.intake?.os ? `<div class="doc-field-label">${ticket.intake.os}</div>` : ''}
      ${ticket.ticket_code ? `<div class="doc-field-label" style="margin-top:4px; font-family: 'IBM Plex Mono', monospace; font-weight: 600; color: #2563EB;">Ticket Code: ${ticket.ticket_code}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Qty</th>
        <th>Unit Price</th>
        <th class="amount-col">Total</th>
      </tr>
    </thead>
    <tbody>
      ${itemsHtml}
    </tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="3">Total Amount</td>
        <td class="amount-col">${totalDisplay}</td>
      </tr>
    </tfoot>
  </table>

  ${scheduleSectionsHtml}

  ${paymentItems.length > 0 ? `
    <div class="payment-box">
      <div class="payment-header">
        <span style="font-weight: 700; color: #166534; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">
          Payment & Settlement Details (${paymentItems.length} Payment${paymentItems.length > 1 ? 's' : ''})
        </span>
        <span class="payment-badge">${isPaidInFull ? 'Paid in Full' : 'Partial Payment Recorded'}</span>
      </div>
      <table style="width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px;">
        <thead>
          <tr style="background: rgba(22, 101, 52, 0.08); text-align: left; font-size: 11px; text-transform: uppercase;">
            <th style="padding: 8px 10px;">Date</th>
            <th style="padding: 8px 10px;">Payer Name</th>
            <th style="padding: 8px 10px;">Method</th>
            <th style="padding: 8px 10px;">Card / Ref #</th>
            <th style="padding: 8px 10px; text-align: right;">Amount Paid</th>
          </tr>
        </thead>
        <tbody>
          ${paymentItems.map(p => {
            const amt = parseFloat(String(p.amount || '').replace(/[^0-9.]/g, '')) || 0;
            const dateDisp = p.date ? new Date(p.date).toLocaleDateString() : today;
            return `
              <tr style="border-bottom: 1px dashed #bbf7d0;">
                <td style="padding: 10px;">${dateDisp}</td>
                <td style="padding: 10px; font-weight: 600;">${p.name || p.payerName || ticket.client || '-'}</td>
                <td style="padding: 10px; color: #15803d; font-weight: 600;">${p.paymentType || p.type || 'Card'}</td>
                <td style="padding: 10px; font-family: monospace;">${p.account || '—'}</td>
                <td style="padding: 10px; text-align: right; font-weight: 700; color: #166534;">$${amt.toFixed(2)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr style="font-weight: bold; background: rgba(22, 101, 52, 0.05);">
            <td colspan="4" style="padding: 10px; text-align: right;">Total Payments Applied:</td>
            <td style="padding: 10px; text-align: right; color: #166534; font-size: 14px;">$${totalAmountPaid.toFixed(2)}</td>
          </tr>
        </tfoot>
      </table>
      ${balanceDue > 0.01 && !isPaidInFull ? `
        <div style="margin-top: 14px; padding-top: 10px; border-top: 1.5px solid #86efac; font-size: 14px; font-weight: 700; color: #b45309; display: flex; justify-content: space-between;">
          <span>Remaining Balance Due:</span>
          <span>$${balanceDue.toFixed(2)}</span>
        </div>
      ` : ''}
    </div>
  ` : ''}

  ${!isPaidInFull && safeInvoiceStatus !== 'Paid In Full' ? `<div class="status-row estimate">ℹ Current Invoice Status: <strong>${safeInvoiceStatus}</strong></div>` : ''}
  ${renderAuthorizationBannerHtml(ticket)}

  <!-- Business Representative & Client Signatures -->
  ${renderPrintSignoffHtml({
    formType: 'invoice',
    ticket,
    signatureOverride,
    documentRef: invoiceNumber,
    documentTitle: 'Invoice',
    dateDisplay: today,
    clientSectionLabel: 'Client Acceptance & Signature',
    clientEmptyLineLabel: 'Client Signature / Date: ________________',
  })}

  ${renderPrintFooterHtml({
    extraNote: 'Payment is due upon completion of service unless otherwise noted in the schedule above.',
  })}

  ${autoPrint !== false ? '<script>window.print();</script>' : ''}
</body>
</html>`;
  return html;
}

export function generateInvoicePrint(ticket, runtimeEstimate, signatureOverride = null) {
  const html = buildInvoicePrintHtml(ticket, runtimeEstimate, signatureOverride, { autoPrint: true });
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}

// ─── Branded Service Summary Generation (client-side print/save) ───────────

function escapeHtmlPrint(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBulletTreeHtml(text) {
  const tree = parseMultiLevelBullets(text);
  if (!tree.length) return '';
  return `<ul class="slog-bullets-l1">${tree
    .map((l1) => {
      const l2Html = l1.children?.length
        ? `<ul class="slog-bullets-l2">${l1.children
            .map((l2) => {
              const l3Html = l2.children?.length
                ? `<ul class="slog-bullets-l3">${l2.children
                    .map((l3) => `<li>${escapeHtmlPrint(l3.text)}</li>`)
                    .join('')}</ul>`
                : '';
              return `<li><span>${escapeHtmlPrint(l2.text)}</span>${l3Html}</li>`;
            })
            .join('')}</ul>`
        : '';
      return `<li><span>${escapeHtmlPrint(l1.text)}</span>${l2Html}</li>`;
    })
    .join('')}</ul>`;
}

export function buildServiceSummaryPrintHtml(
  ticket,
  summaryText,
  events = [],
  signatureOverride = null,
  appendixDocs = [],
  options = {}
) {
  const { includePortalAccess = false } = options || {};
  const summaryRef = `SUM-${ticket.ticket_code || ticket.displayId || ticket.id?.slice(0, 8).toUpperCase()}`;
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const rawLines = ticket.intake?.rawIntake?.lines || ticket.raw?.intake?.lines || [];
  const primaryLine = rawLines[0] || {};
  const deviceType = primaryLine.type || ticket.intake?.deviceType || ticket.raw?.device_type || '';
  const deviceBrand = primaryLine.brand || ticket.intake?.brand || ticket.raw?.brand || '';
  const deviceModel = primaryLine.model || ticket.intake?.rawIntake?.model || '';
  const deviceInfo = [deviceBrand, deviceModel, deviceType].filter(Boolean).join(' - ') || 'Device Service';
  const isComputer = isComputerDeviceType(deviceType);

  // Section parsing from summaryText
  const cleanSummary = String(summaryText || '').trim();
  
  let serviceLogText = '';
  let outcomeText = '';
  let recsText = '';
  let accountsText = '';

  const logMatch = cleanSummary.match(/Service Log:\s*([\s\S]*?)(?=(Account & Credential Information:|Outcome:|Follow-Up Recommendations:|Issues Addressed:|$))/i);
  if (logMatch) serviceLogText = logMatch[1].trim();

  const acctMatch = cleanSummary.match(/Account & Credential Information:\s*([\s\S]*?)(?=(Outcome:|Follow-Up Recommendations:|Issues Addressed:|$))/i);
  if (acctMatch) accountsText = acctMatch[1].trim();

  const outcomeMatch = cleanSummary.match(/Outcome:\s*([\s\S]*?)(?=(Follow-Up Recommendations:|Issues Addressed:|$))/i);
  if (outcomeMatch) outcomeText = outcomeMatch[1].trim();

  const recsMatch = cleanSummary.match(/Follow-Up Recommendations:\s*([\s\S]*?)(?=(Issues Addressed:|$))/i);
  if (recsMatch) recsText = recsMatch[1].trim();

  // Extract ALL accounts & credentials (ticket credentials + service log events)
  const accountChanges = extractAccountChangesForSummary(ticket, events);

  // If sections weren't split cleanly via regex, format from events
  const outcomeEvents = events.filter(e => e.event_type === 'Outcome' || e.event_type === 'Resolution');
  const recEvents = events.filter(e => e.event_type === 'Recommendations');
  const flaggedWork = events.filter(e =>
    e.event_type !== 'Outcome' &&
    e.event_type !== 'Resolution' &&
    e.event_type !== 'Recommendations' &&
    isEventIncludedInSummary(e)
  );
  const workEvents = flaggedWork.length > 0
    ? flaggedWork
    : events.filter(e =>
        e.event_type !== 'Outcome' &&
        e.event_type !== 'Resolution' &&
        e.event_type !== 'Recommendations'
      );

  const displayOutcome = outcomeText || (outcomeEvents.length
    ? outcomeEvents.map(e => stripLegacyPrefixes(e.note)).join('\n')
    : 'All requested service procedures and diagnostics were completed successfully.');

  const displayRecs = recsText || (recEvents.length
    ? recEvents.map(e => stripLegacyPrefixes(e.note)).join('\n')
    : 'Maintain regular data backups and update passwords and software periodically.');

  const renderWorkEventCard = (ev) => {
    const cfg = getEventTypeConfig(ev.event_type);
    const status = getEventStatus(ev);
    const headline = deriveCardHeadline(ev);
    const chips = getMetadataChips(ev);
    const hasMetaNotes = Boolean(ev.metadata?.notes && String(ev.metadata.notes).trim());
    const nonMetaKeys = Object.keys(ev.metadata || {}).filter(
      (k) => !['includeInSummary', 'entryDate', 'entryTime', 'attachments', 'dateTime', 'links'].includes(k)
    );
    const bodyText = hasMetaNotes
      ? ev.metadata.notes
      : (nonMetaKeys.length > 0 ? '' : ev.note);
    const displayDateTime = formatEntryDateTime(
      ev.metadata?.entryDate,
      ev.metadata?.entryTime,
      ev.metadata?.dateTime,
      ev.created_at
    );
    const entryAttachments = Array.isArray(ev.metadata?.attachments) ? ev.metadata.attachments : [];
    const transcriptFile = ev.metadata?.transcriptFile;
    const transcriptText = ev.metadata?.transcriptText || '';

    return `
      <div class="summary-slog-card" style="border-left: 4px solid ${cfg.color}; border-color: ${cfg.border}; border-left-color: ${cfg.color}; background: ${cfg.bg};">
        <div class="summary-slog-main">
          <div class="summary-slog-header">
            <span class="summary-type-pill" style="color: ${cfg.color}; border-color: ${cfg.border};">
              ${escapeHtmlPrint(ev.event_type)}
            </span>
            ${headline ? `<span class="summary-entry-title">${escapeHtmlPrint(headline)}</span>` : ''}
            ${displayDateTime ? `<span class="summary-date-badge">${escapeHtmlPrint(displayDateTime)}</span>` : ''}
            ${status ? `<span class="summary-status-badge">${escapeHtmlPrint(status)}</span>` : ''}
          </div>
          ${chips.length > 0 ? `
            <div class="summary-meta-chips">
              ${chips.map((c) => `<span class="summary-chip"><strong>${escapeHtmlPrint(c.label)}:</strong> ${escapeHtmlPrint(c.value)}</span>`).join('')}
            </div>
          ` : ''}
          ${bodyText ? renderBulletTreeHtml(bodyText) : ''}
          ${(entryAttachments.length > 0 || transcriptFile?.fileName) ? `
            <div class="summary-att-row">
              ${entryAttachments.map((att) => `<span class="summary-att-chip">📎 ${escapeHtmlPrint(att.fileName)}</span>`).join('')}
              ${transcriptFile?.fileName ? `<span class="summary-att-chip">📎 Transcript: ${escapeHtmlPrint(transcriptFile.fileName)}</span>` : ''}
            </div>
          ` : ''}
          ${transcriptText ? `
            <div class="summary-transcript-box">
              <strong>Transcript / Summary:</strong> ${escapeHtmlPrint(transcriptText)}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  };

  const renderAccountCard = (a) => {
    const isFin = Boolean(a.isFinancial);
    return `
      <div class="summary-cred-card ${isFin ? 'financial' : ''}">
        <div class="summary-cred-header">
          <div>
            <div class="summary-cred-title">${escapeHtmlPrint(a.appSite || 'Account')}</div>
            ${isFin ? `<span class="summary-fin-tag">Financial${a.financialSubType ? ` • ${escapeHtmlPrint(a.financialSubType)}` : ''}</span>` : ''}
          </div>
          <div class="summary-cred-badges">
            <span class="summary-cred-status">${escapeHtmlPrint(a.status || 'On File')}</span>
            ${a.requires2FA ? '<span class="summary-2fa-badge">2FA</span>' : ''}
          </div>
        </div>
        <div class="summary-cred-fields">
          ${a.userId ? `<div class="summary-cred-row"><span class="summary-cred-label">Login / ID</span><span class="summary-cred-val mono">${escapeHtmlPrint(a.userId)}</span></div>` : ''}
          ${a.password ? `<div class="summary-cred-row"><span class="summary-cred-label">Password / PIN</span><span class="summary-cred-val mono">${escapeHtmlPrint(a.password)}</span></div>` : ''}
          ${a.notes ? `<div class="summary-cred-row"><span class="summary-cred-label">Notes</span><span class="summary-cred-val">${escapeHtmlPrint(a.notes)}</span></div>` : ''}
        </div>
      </div>
    `;
  };

  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://6th-sense-personal.vercel.app';
  const ticketRefParam = ticket.ticket_code || ticket.displayId || (ticket.id ? String(ticket.id).slice(0, 8) : '');
  const zipDownloadUrl = ticket.id
    ? `${baseOrigin}/api/ticket-files-zip?ticketId=${encodeURIComponent(ticket.id)}&code=${encodeURIComponent(ticketRefParam)}`
    : '';

  const renderAppendixDocCard = (doc, idx) => {
    const content = doc.content || {};
    const docTitle = content.title || doc.title || formatDocumentTitle(doc.fileName);
    let bodyHtml = '';
    if (content.error) {
      bodyHtml = `<div class="appendix-doc-note">${escapeHtmlPrint(content.error)}</div>`;
    } else if (content.kind === 'html') {
      const hasProse = Boolean(content.readableText && content.readableText.trim());
      bodyHtml = `
        ${content.sanitizedHtml ? `
          <div class="appendix-embed-wrap screen-only">
            <iframe sandbox="" srcdoc="${escapeHtmlPrint(content.sanitizedHtml)}" class="appendix-html-frame" title="${escapeHtmlPrint(docTitle)}"></iframe>
          </div>
        ` : ''}
        <div class="${content.sanitizedHtml ? 'print-only-note' : ''}">
          ${hasProse
            ? `<div class="appendix-doc-prose">${escapeHtmlPrint(content.readableText)}</div>`
            : `<div class="appendix-doc-note">Formatted HTML document attached — use the links above to view or download the full interactive document.</div>`}
        </div>
      `;
    } else if (content.kind === 'image') {
      bodyHtml = doc.url
        ? `<div style="text-align:center; padding:8px; background:#fff; border:1px solid #e2e8f0; border-radius:6px;"><img src="${escapeHtmlPrint(doc.url)}" alt="${escapeHtmlPrint(docTitle)}" style="max-width:100%; max-height:440px; object-fit:contain;" /></div>`
        : `<div class="appendix-doc-note">Image attached — open or download using the link above.</div>`;
    } else if (content.kind === 'text') {
      bodyHtml = content.text
        ? `<div class="appendix-doc-prose">${escapeHtmlPrint(content.text)}</div>`
        : `<div class="appendix-doc-note">Text file attached — open or download using the link above to view its formatted contents.</div>`;
    } else if (content.kind === 'pdf') {
      const hasText = Boolean(content.extractedText && content.extractedText.trim());
      bodyHtml = `
        ${hasText ? `<div class="appendix-doc-prose print-only-note">${escapeHtmlPrint(content.extractedText)}</div>` : ''}
        <div class="appendix-embed-wrap screen-only">
          <object data="${escapeHtmlPrint(doc.url)}" type="application/pdf" class="appendix-pdf-frame">
            <p class="appendix-doc-note">PDF preview unavailable inline. <a href="${escapeHtmlPrint(doc.url)}" target="_blank" rel="noreferrer">View ${escapeHtmlPrint(docTitle)}</a></p>
          </object>
        </div>
        ${!hasText ? `<div class="appendix-doc-note print-only-note">PDF document attached — use the clickable document link or Download All (.zip) link above to view or print the original PDF.</div>` : ''}
      `;
    } else if (content.kind === 'office') {
      bodyHtml = `
        <div class="appendix-doc-note">
          Office document attached — click the document title or Download link above for full formatting.
        </div>
        ${content.viewerUrl ? `
          <div class="appendix-embed-wrap screen-only">
            <iframe src="${escapeHtmlPrint(content.viewerUrl)}" class="appendix-pdf-frame" title="${escapeHtmlPrint(docTitle)}"></iframe>
          </div>
        ` : ''}
      `;
    } else {
      bodyHtml = `<div class="appendix-doc-note">File attached — click the document title or Download link above to open or save.</div>`;
    }

    return `
      <div class="appendix-doc-card">
        <div class="appendix-doc-header">
          <div class="appendix-doc-title-row">
            <span class="appendix-doc-badge">${escapeHtmlPrint(doc.label || 'DOC')}</span>
            <strong>${idx + 1}. ${
              doc.url
                ? `<a href="${escapeHtmlPrint(doc.url)}" target="_blank" rel="noreferrer" class="appendix-doc-title-link">${escapeHtmlPrint(docTitle)}</a>`
                : escapeHtmlPrint(docTitle)
            }</strong>
          </div>
          ${doc.url ? `
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <a href="${escapeHtmlPrint(doc.url)}" target="_blank" rel="noreferrer" class="appendix-doc-link">View ↗</a>
              <a href="${escapeHtmlPrint(doc.url)}" download="${escapeHtmlPrint(doc.fileName || docTitle)}" target="_blank" rel="noreferrer" class="appendix-doc-link">Download ↓</a>
            </div>
          ` : ''}
        </div>
        ${bodyHtml}
      </div>
    `;
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Service Summary - ${escapeHtmlPrint(summaryRef)}</title>
  <style>
    ${PRINT_BASE_CSS}
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin-bottom: 20px; }
    .card.outcome { background: #f0fdf4; border-color: #86efac; }
    .card.recs { background: #faf5ff; border-color: #d8b4fe; }
    .card.accounts { background: #eff6ff; border-color: #93c5fd; }
    .card-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px; display: flex; align-items: center; gap: 6px; }
    .card.outcome .card-title { color: #15803d; }
    .card.recs .card-title { color: #7e22ce; }
    .card.accounts .card-title { color: #1d4ed8; }
    .card-body { font-size: 14px; color: #334155; white-space: pre-line; line-height: 1.7; }
    /* Two-column Card Grid for Accounts & Credentials */
    .summary-cred-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .summary-cred-card { background: #ffffff; border: 1px solid #bfdbfe; border-left: 4px solid #3b82f6; border-radius: 8px; padding: 11px 13px; break-inside: avoid; page-break-inside: avoid; }
    .summary-cred-card.financial { border-color: #a7f3d0; border-left-color: #10b981; }
    .summary-cred-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px dashed #e2e8f0; }
    .summary-cred-title { font-size: 13px; font-weight: 700; color: #0f172a; }
    .summary-fin-tag { display: inline-block; font-size: 10px; font-weight: 700; color: #047857; background: #d1fae5; padding: 1px 6px; border-radius: 999px; margin-top: 2px; }
    .summary-cred-badges { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
    .summary-cred-status { font-size: 10px; font-weight: 700; background: #dbeafe; color: #1d4ed8; padding: 2px 7px; border-radius: 999px; text-transform: uppercase; }
    .summary-2fa-badge { font-size: 10px; font-weight: 700; background: #fee2e2; color: #b91c1c; padding: 2px 6px; border-radius: 4px; }
    .summary-cred-fields { display: flex; flex-direction: column; gap: 4px; }
    .summary-cred-row { display: flex; justify-content: space-between; gap: 10px; font-size: 12px; }
    .summary-cred-label { color: #64748b; font-weight: 600; flex-shrink: 0; }
    .summary-cred-val { color: #1e293b; text-align: right; word-break: break-word; }
    .summary-cred-val.mono { font-family: monospace; font-weight: 600; }
    /* Two-column Card Grid for Service Log matching Ticket View */
    .summary-slog-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; }
    .summary-slog-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 11px 13px; break-inside: avoid; page-break-inside: avoid; }
    .summary-slog-header { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
    .summary-type-pill { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #ffffff; border: 1px solid #cbd5e1; }
    .summary-entry-title { font-size: 13px; font-weight: 700; color: #0f172a; }
    .summary-date-badge { font-size: 10.5px; color: #475569; background: rgba(255,255,255,0.75); border: 1px solid #e2e8f0; padding: 1px 6px; border-radius: 999px; }
    .summary-status-badge { margin-left: auto; font-size: 10px; font-weight: 700; text-transform: uppercase; background: #e2e8f0; color: #334155; padding: 2px 7px; border-radius: 999px; }
    .summary-meta-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; }
    .summary-chip { font-size: 11px; background: rgba(255,255,255,0.85); border: 1px solid #cbd5e1; color: #334155; padding: 2px 7px; border-radius: 5px; }
    .slog-bullets-l1 { margin: 4px 0 0 16px; font-size: 12.5px; color: #334155; }
    .slog-bullets-l2 { margin: 2px 0 2px 16px; font-size: 11.5px; color: #475569; list-style-type: circle; }
    .slog-bullets-l3 { margin: 2px 0 2px 16px; font-size: 11.5px; color: #64748b; list-style-type: square; }
    .summary-att-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .summary-att-chip { font-size: 10.5px; background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; padding: 2px 7px; border-radius: 999px; }
    .summary-transcript-box { margin-top: 6px; padding: 7px 9px; background: rgba(255,255,255,0.8); border: 1px dashed #cbd5e1; border-radius: 6px; font-size: 11.5px; color: #475569; white-space: pre-wrap; }
    /* Appended Attached Documents Appendix */
    .appendix-section { margin-top: 36px; page-break-before: always; break-before: page; }
    .appendix-heading-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-bottom: 2px solid #F97316; padding-bottom: 8px; margin-bottom: 14px; }
    .appendix-heading { font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #1E242B; }
    .appendix-zip-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 6px; background: #1E242B; color: #ffffff; font-size: 12px; font-weight: 700; text-decoration: none; }
    .appendix-index-box { background: #F8F6F2; border: 1px solid #C8C2B8; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; }
    .appendix-index-list { list-style: none; display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
    .appendix-index-item { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 12.5px; padding: 5px 8px; background: #ffffff; border: 1px solid #E5E0D8; border-radius: 6px; }
    .appendix-doc-card { border: 1px solid #C8C2B8; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; background: #F8F6F2; break-inside: avoid; }
    .appendix-doc-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; padding-bottom: 6px; border-bottom: 1px solid #E5E0D8; }
    .appendix-doc-title-row { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: #1E242B; }
    .appendix-doc-badge { font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; font-weight: 700; background: #1E242B; color: #fff; padding: 2px 7px; border-radius: 4px; }
    .appendix-doc-title-link { color: #1E242B; text-decoration: underline; }
    .appendix-doc-link { font-size: 12px; color: #2563EB; text-decoration: none; font-weight: 600; }
    .appendix-doc-prose { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #1e293b; white-space: pre-wrap; word-break: break-word; line-height: 1.55; }
    .appendix-doc-note { font-size: 12px; color: #475569; padding: 6px 0; }
    .appendix-html-frame { width: 100%; height: 540px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; margin-top: 6px; }
    .appendix-pdf-frame { width: 100%; height: 520px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; margin-top: 8px; }
    .print-only-note { display: none; }
    .signoff-section { margin-top: 32px; padding-top: 20px; border-top: 1px solid #e2e8f0; display: grid; grid-template-columns: 1fr 1fr; gap: 28px; page-break-inside: avoid; }
    .footer { margin-top: 36px; padding-top: 18px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8; text-align: center; }
    @media screen and (max-width: 640px) {
      .summary-cred-grid, .summary-slog-list { grid-template-columns: 1fr; }
    }
    @media print {
      body { padding: 20px; }
      .screen-only { display: none !important; }
      .print-only-note { display: block; }
    }
  </style>
</head>
<body>
  ${renderPrintHeaderHtml({
    docTitle: 'Service Summary',
    docRef: summaryRef,
    refLabel: 'Summary Ref',
    dateLabel: 'Completion Date',
    dateValue: today,
    badgeText: 'Verified Completion',
    badgeTone: 'orange',
  })}

  <div class="doc-info-grid">
    <div>
      <p class="doc-section-title">Client Information</p>
      <div class="doc-field-value">${escapeHtmlPrint(ticket.client || ticket.name || '-')}</div>
      ${(ticket.address || ticket.raw?.address) ? `<div class="doc-field-label" style="margin-top:4px; font-size:13px; color:#334155; font-weight: 500;">${escapeHtmlPrint(ticket.address || ticket.raw?.address)}</div>` : ''}
      <div class="doc-field-label" style="margin-top:4px;">${escapeHtmlPrint(ticket.email || '-')}</div>
      <div class="doc-field-label">${escapeHtmlPrint(ticket.phone || '-')}</div>
      ${renderClientPortalAccessPrintHtml(ticket, { includePortalAccess })}
    </div>
    <div>
      <p class="doc-section-title">Device &amp; Service</p>
      <div class="doc-field-value">${escapeHtmlPrint(ticket.service || ticket.job_type || 'Tech Support')}</div>
      <div class="doc-field-label" style="margin-top:4px;">${escapeHtmlPrint(deviceInfo)}</div>
      ${!isComputer && ticket.intake?.imei ? `<div class="doc-field-label" style="font-family:monospace;">IMEI: ${escapeHtmlPrint(ticket.intake.imei)}</div>` : ''}
      ${isComputer && (primaryLine.cpu || primaryLine.ram) ? `<div class="doc-field-label">${escapeHtmlPrint([primaryLine.cpu, primaryLine.ram, primaryLine.storage].filter(Boolean).join(' • '))}</div>` : ''}
      ${ticket.ticket_code ? `<div class="doc-field-label" style="margin-top:4px; font-family:'IBM Plex Mono', monospace; color:#2563EB; font-weight:600;">Ticket Code: ${escapeHtmlPrint(ticket.ticket_code)}</div>` : ''}
    </div>
  </div>

  <!-- Outcome & Resolution -->
  <div class="card outcome">
    <div class="card-title">✔ Service Outcome &amp; Resolution</div>
    <div class="card-body">${escapeHtmlPrint(displayOutcome)}</div>
  </div>

  <!-- Follow-Up Recommendations -->
  <div class="card recs">
    <div class="card-title">💡 Follow-Up Recommendations &amp; Advice</div>
    <div class="card-body">${escapeHtmlPrint(displayRecs)}</div>
  </div>

  ${(accountChanges.length > 0 || accountsText) ? `
  <!-- Accounts & Credentials (Two-Column Card Layout, Below Outcome & Recommendations) -->
  <div class="card accounts">
    <div class="card-title">🔐 Accounts &amp; Credentials (${accountChanges.length})</div>
    ${accountChanges.length > 0 ? `
      <div class="summary-cred-grid">
        ${accountChanges.map(renderAccountCard).join('')}
      </div>
    ` : `<div class="card-body">${escapeHtmlPrint(accountsText)}</div>`}
  </div>
  ` : ''}

  <!-- Service Log & Actions (Two-Column Card Layout Matching Service Ticket View) -->
  <div class="card">
    <div class="card-title" style="color: #0284c7;">📋 Service Log &amp; Actions Performed</div>
    ${workEvents.length > 0 ? `
      <div class="summary-slog-list">
        ${workEvents.map(renderWorkEventCard).join('')}
      </div>
    ` : `
      <div class="card-body">${escapeHtmlPrint(serviceLogText || 'All diagnostic steps, hardware/software procedures, and configurations were performed according to industry standards.')}</div>
    `}
  </div>

  ${renderPrintSignoffHtml({
    formType: 'service-summary',
    ticket,
    signatureOverride,
    documentRef: summaryRef,
    documentTitle: 'Service Summary',
    dateDisplay: today,
    clientSectionLabel: 'Client Confirmation & Signature',
    clientEmptyLineLabel: 'Client Signature / Date: ________________',
  })}

  ${renderPrintFooterHtml()}

  ${appendixDocs.length > 0 ? `
  <div class="appendix-section">
    <div class="appendix-heading-row">
      <div class="appendix-heading">📎 Appendices: Attached Documents &amp; Files (${appendixDocs.length})</div>
      ${zipDownloadUrl ? `<a href="${escapeHtmlPrint(zipDownloadUrl)}" download target="_blank" rel="noreferrer" class="appendix-zip-btn">📦 Download All Files (.zip)</a>` : ''}
    </div>
    <div class="appendix-index-box">
      <div style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:#c2410c;">Document Directory</div>
      <ul class="appendix-index-list">
        ${appendixDocs
          .map((doc, idx) => {
            const docTitle = doc.content?.title || doc.title || formatDocumentTitle(doc.fileName);
            return `
              <li class="appendix-index-item">
                <span>
                  <span class="appendix-doc-badge" style="margin-right:6px;">${escapeHtmlPrint(doc.label || 'DOC')}</span>
                  <strong>${idx + 1}.</strong> ${
                    doc.url
                      ? `<a href="${escapeHtmlPrint(doc.url)}" target="_blank" rel="noreferrer" class="appendix-doc-title-link">${escapeHtmlPrint(docTitle)}</a>`
                      : escapeHtmlPrint(docTitle)
                  }
                </span>
                ${doc.url ? `
                  <span style="display:flex; gap:10px;">
                    <a href="${escapeHtmlPrint(doc.url)}" target="_blank" rel="noreferrer" class="appendix-doc-link">View ↗</a>
                    <a href="${escapeHtmlPrint(doc.url)}" download="${escapeHtmlPrint(doc.fileName || docTitle)}" target="_blank" rel="noreferrer" class="appendix-doc-link">Download ↓</a>
                  </span>
                ` : ''}
              </li>
            `;
          })
          .join('')}
      </ul>
    </div>
    ${appendixDocs.map((doc, idx) => renderAppendixDocCard(doc, idx)).join('')}
  </div>
  ` : ''}

  <script>window.print();</script>
</body>
</html>`;
}

export async function generateServiceSummaryPrint(
  ticket,
  summaryText,
  events = [],
  signatureOverride = null,
  ticketFiles = [],
  options = {}
) {
  // Open synchronously before awaiting document fetches so popup blockers don't block it
  const printWin = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  if (printWin) {
    printWin.document.open();
    printWin.document.write(
      '<!DOCTYPE html><html><body style="font-family:Segoe UI,Arial,sans-serif;padding:40px;color:#334155;">Preparing Service Summary &amp; attached documents...</body></html>'
    );
    printWin.document.close();
  }

  const resourcesList = ticket?.intake?.rawIntake?.resources || ticket?.raw?.intake?.resources || [];
  const docFiles = collectTicketAttachments(ticketFiles, events, resourcesList);
  const appendixDocs = await Promise.all(
    docFiles.map(async (f) => ({
      ...f,
      content: await fetchDocumentAppendixContent(f),
    }))
  );

  const html = buildServiceSummaryPrintHtml(ticket, summaryText, events, signatureOverride, appendixDocs, options);

  if (printWin && !printWin.closed) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    return;
  }

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}

// ─── Branded Cost-Saving Audit Report Generation (client-side print/save) ─

export function generateCostSavingAuditPrint(ticket, runtimeAuditData = null, programs = [], signatureOverride = null) {
  const auditRef = `AUD-${ticket.ticket_code || ticket.displayId || ticket.id?.slice(0, 8).toUpperCase() || 'DRAFT'}`;
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const clientName = ticket.client || ticket.name || ticket.client_name || 'Client';
  const clientEmail = ticket.email || '-';
  const clientPhone = ticket.phone || '-';

  // Extract audit answers and data
  const intakeObj = ticket.intake?.rawIntake || ticket.raw?.intake || ticket.intake || {};
  let answers = runtimeAuditData?.answers || intakeObj.auditAnswers || {};
  const candidatePrograms = (programs && programs.length > 0) ? programs : DEFAULT_PROGRAMS;
  const screened = calculateAuditSavings(answers, candidatePrograms);

  let matchedPrograms =
    runtimeAuditData?.matchedPrograms ||
    intakeObj.matchedProgramsSnapshot ||
    screened.matchedPrograms ||
    screenUserAgainstPrograms(answers, candidatePrograms);

  let totalMonthly = Number(
    runtimeAuditData?.totalMonthly ??
      intakeObj.totalMonthly ??
      screened.totalMonthlyRecurring ??
      0
  );
  let totalAnnualRecurring = Number(
    runtimeAuditData?.totalAnnualRecurring ??
      intakeObj.totalAnnualRecurring ??
      screened.totalAnnualRecurring ??
      Math.round(totalMonthly * 12)
  );
  let totalUpfrontAndHardware = Number(
    runtimeAuditData?.totalUpfrontAndHardware ??
      intakeObj.totalUpfrontAndHardware ??
      screened.totalUpfrontAndHardware ??
      0
  );
  let totalAnnual = Number(
    runtimeAuditData?.totalAnnual ??
      intakeObj.totalAnnual ??
      totalAnnualRecurring + totalUpfrontAndHardware
  );
  let breakdown =
    runtimeAuditData?.breakdown ||
    intakeObj.breakdown ||
    screened.breakdown ||
    [];

  const stepGuides = buildBenefitStepByStepGuides(matchedPrograms, answers);
  const wirelessDeals = loadWirelessDealsCatalog();
  const wantsNewPhone =
    answers.needs_new_phone === 'free_phone' ||
    answers.needs_new_phone === 'reduced_phone' ||
    answers.device_status === 'want_upgrade' ||
    matchedPrograms.some((p) => ['DEV-TOTAL-WIRELESS', 'DEV-NON-TMO-MVNO'].includes(p.program_code));
  const isComcastXfinitySubscriber =
    answers.home_internet_provider === 'comcast_xfinity' ||
    matchedPrograms.some((p) => p.program_code === 'XFIN-SUBSCRIBER-EXCL');
  const needsLaptopComputer =
    answers.needs_laptop_computer === 'yes_work_edu_health' ||
    answers.needs_laptop_computer === true ||
    matchedPrograms.some((p) => p.program_code === 'GOV-SOMERSET-LAPTOP');
  const wantsFreeMonthTrial =
    answers.wants_free_month_trial === 'yes_free_month' ||
    answers.wants_free_month_trial === true ||
    matchedPrograms.some((p) => p.program_code === 'OPT-USMOBILE-FREE-MONTH');
  const isConfluenceArea =
    (answers.state || 'PA') === 'PA' &&
    (answers.pa_local_area
      ? answers.pa_local_area === 'confluence_somerset'
      : answers.in_somerset_county !== false);
  const threeYearProjected = totalAnnualRecurring * 3 + totalUpfrontAndHardware;
  const assistanceLabel = Array.isArray(answers.assistance_programs) && answers.assistance_programs.length > 0
    ? answers.assistance_programs.map((a) => String(a).replace(/_/g, ' ')).join(', ')
    : (answers.snap_medicaid ? 'Yes' : 'Evaluated');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Cost-Saving Audit Report - ${escapeHtmlPrint(auditRef)}</title>
  <style>
    ${PRINT_BASE_CSS}
    .hero-banner { background: linear-gradient(135deg, #F8F6F2 0%, #ECFDF5 100%); border: 1.5px solid #C8C2B8; border-top: 3px solid #F97316; border-radius: 10px; padding: 20px 24px; margin-bottom: 24px; display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 18px; align-items: center; page-break-inside: avoid; break-inside: avoid; }
    .hero-stat-label { font-size: 10.5px; text-transform: uppercase; letter-spacing: 1px; color: #5B6470; font-weight: 700; margin-bottom: 4px; }
    .hero-stat-value { font-size: 28px; font-weight: 800; color: #047857; font-family: 'IBM Plex Mono', monospace; line-height: 1.15; }
    .hero-stat-value.primary { color: #C2410C; }
    .hero-stat-sub { font-size: 11.5px; color: #64748b; margin-top: 2px; }
    .section-title { font-size: 12px; text-transform: uppercase; letter-spacing: 1.4px; color: #475569; margin-bottom: 10px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
    .amount-col { text-align: right; font-family: 'IBM Plex Mono', monospace; font-weight: 700; color: #059669; white-space: nowrap; }
    .type-badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 10.5px; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .guide-steps { list-style: none; display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; }
    .guide-step-row { display: flex; gap: 7px; align-items: flex-start; font-size: 12px; color: #334155; line-height: 1.45; }
    .guide-step-num { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 999px; background: #0f172a; color: #fff; font-size: 10px; font-weight: 700; flex-shrink: 0; margin-top: 1px; }
    .doc-pill { display: inline-block; padding: 1px 6px; margin: 2px 3px 0 0; border-radius: 4px; font-size: 10.5px; background: #f1f5f9; border: 1px solid #cbd5e1; color: #334155; }
    .tc-notice-box { margin-top: 24px; padding: 16px 20px; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 11.5px; color: #475569; line-height: 1.6; page-break-inside: avoid; break-inside: avoid; }
    tr { page-break-inside: avoid; break-inside: avoid; }
  </style>
</head>
<body>
  ${renderPrintHeaderHtml({
    docTitle: 'Cost-Saving Audit',
    docRef: auditRef,
    refLabel: 'Report Ref',
    dateLabel: 'Audit Date',
    dateValue: today,
    badgeText: 'Verified Screening Results',
    badgeTone: 'emerald',
  })}

  <!-- Executive Savings Projection Hero -->
  <div class="hero-banner">
    <div>
      <div class="hero-stat-label">Ongoing Monthly Bill Cuts</div>
      <div class="hero-stat-value">~$${totalMonthly.toFixed(0)}<span style="font-size: 15px; font-weight: 600;"> / mo</span></div>
      <div class="hero-stat-sub">$${totalAnnualRecurring.toLocaleString()}/yr recurring savings</div>
    </div>
    <div>
      <div class="hero-stat-label">Immediate Cash &amp; Device Subsidies</div>
      <div class="hero-stat-value primary">+$${totalUpfrontAndHardware.toLocaleString()}</div>
      <div class="hero-stat-sub">Referral bonuses, utility grants &amp; phone buyouts</div>
    </div>
    <div>
      <div class="hero-stat-label">3-Year Compounded Value</div>
      <div class="hero-stat-value" style="color: #2563eb;">$${threeYearProjected.toLocaleString()}</div>
      <div class="hero-stat-sub">Year-1 Total: $${totalAnnual.toLocaleString()}</div>
    </div>
  </div>

  <div class="doc-info-grid">
    <div>
      <div class="doc-section-title">Client Information</div>
      <div class="doc-field-value">${escapeHtmlPrint(clientName)}</div>
      ${ticket.address ? `<div class="doc-field-label" style="color:#334155; font-weight:500;">${escapeHtmlPrint(ticket.address)}</div>` : ''}
      <div class="doc-field-label">${escapeHtmlPrint(clientEmail)}</div>
      <div class="doc-field-label">${escapeHtmlPrint(clientPhone)}</div>
      ${renderClientPortalAccessPrintHtml(ticket)}
    </div>
    <div>
      <div class="doc-section-title">Audit Scope &amp; Profile</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; font-size: 12.5px;">
        <div><span class="doc-field-label">State:</span> <strong>${escapeHtmlPrint(answers.state || 'PA')}</strong></div>
        <div><span class="doc-field-label">Mobile Lines:</span> <strong>${escapeHtmlPrint(answers.lines_count || 1)}</strong></div>
        <div><span class="doc-field-label">Current Carrier:</span> <strong style="text-transform:capitalize;">${escapeHtmlPrint(String(answers.current_carrier || answers.carrier_type || 'Postpaid').replace(/_/g, ' '))}</strong></div>
        <div><span class="doc-field-label">Device Status:</span> <strong style="text-transform:capitalize;">${escapeHtmlPrint(String(answers.device_status || answers.financing_status || 'Evaluated').replace(/_/g, ' '))}</strong></div>
        <div><span class="doc-field-label">Wireless Spend:</span> <strong style="text-transform:capitalize;">${escapeHtmlPrint(String(answers.wireless_spend_bracket || 'Evaluated').replace(/_/g, ' '))}</strong></div>
        <div><span class="doc-field-label">Assistance:</span> <strong style="text-transform:capitalize;">${escapeHtmlPrint(assistanceLabel)}</strong></div>
        <div><span class="doc-field-label">New Phone Need:</span> <strong>${escapeHtmlPrint(answers.needs_new_phone === 'free_phone' ? 'Free Phone ($0 / On Us)' : answers.needs_new_phone === 'reduced_phone' ? 'Reduced-Cost Upgrade' : wantsNewPhone ? 'Upgrade / Deal Screening' : 'Keeping Current Phone')}</strong></div>
        <div><span class="doc-field-label">Home Internet:</span> <strong>${escapeHtmlPrint(answers.home_internet_provider === 'comcast_xfinity' ? 'Comcast / Xfinity (Exclusives Unlocked)' : answers.home_internet_provider === 'verizon_fios_5g' ? 'Verizon Home / Fios' : answers.home_internet_provider === 'other_isp' ? 'Other Cable / ISP' : answers.has_home_internet ? 'Active Home Internet' : 'Evaluated')}</strong></div>
        <div style="grid-column: 1 / -1;"><span class="doc-field-label">Laptop Need:</span> <strong>${escapeHtmlPrint(needsLaptopComputer ? `Yes — Work / Education / Healthcare${answers.in_somerset_county !== false && (answers.state || 'PA') === 'PA' ? ' (Somerset County, PA Library Loan & PA Grant)' : ''}` : 'No / Already Covered')}</strong></div>
        <div style="grid-column: 1 / -1;"><span class="doc-field-label">Free Month Trial:</span> <strong>${escapeHtmlPrint(wantsFreeMonthTrial ? 'Yes — US Mobile 30-Day Free Trial (Unlimited Talk/Text + 30GB Data + 5GB Hotspot)' : 'Not Requested')}</strong></div>
      </div>
    </div>
  </div>

  <!-- Screened Programs & Qualified Credits -->
  <div style="margin-bottom: 26px;">
    <div class="section-title">🎯 Screened Programs, Coupons &amp; Credits Qualified (${matchedPrograms.length})</div>
    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 26%;">Program / Credit Name</th>
          <th style="width: 16%;">Benefit Type</th>
          <th style="width: 16%;">Benefit Amount &amp; Term</th>
          <th>Inclusion Criteria &amp; Qualification Status</th>
        </tr>
      </thead>
      <tbody>
        ${matchedPrograms.length > 0 ? matchedPrograms.map(p => `
          <tr>
            <td>
              <strong style="color: #1e293b; display: block;">${escapeHtmlPrint(p.name)}</strong>
              <span style="font-size: 11px; color: #64748b;">${escapeHtmlPrint(p.program_code ? `${p.program_code} • ` : '')}${escapeHtmlPrint(p.category || 'General Perk')}</span>
            </td>
            <td><span class="type-badge">${escapeHtmlPrint(p.benefit_type || 'Monthly Discount')}</span></td>
            <td>
              <span class="amount-col" style="display: block; text-align:left;">${escapeHtmlPrint(p.benefit_amount)}</span>
              <span style="font-size: 11px; color: #64748b;">${escapeHtmlPrint(p.timeframe || 'Ongoing')}</span>
            </td>
            <td>
              <div style="font-size: 12.5px; color: #334155;">${escapeHtmlPrint(p.matchReason || p.inclusion_criteria)}</div>
              ${p.verification_channel ? `<div style="font-size: 11px; color: #0369a1; margin-top: 3px; font-weight: 600;">✓ Verification: ${escapeHtmlPrint(p.verification_channel)}</div>` : ''}
              ${Array.isArray(p.required_client_docs) && p.required_client_docs.length > 0 ? `<div style="font-size: 11px; color: #475569; margin-top: 2px;">📄 Needed: ${escapeHtmlPrint(p.required_client_docs.join(' • '))}</div>` : ''}
              ${p.referral_url ? `<div style="font-size: 11px; color: #047857; margin-top: 3px; font-family: monospace; word-break: break-all;">🔗 <a href="${escapeHtmlPrint(p.referral_url)}" style="color:#047857;">${escapeHtmlPrint(p.referral_url)}</a>${p.promo_code ? ` (Code: <strong>${escapeHtmlPrint(p.promo_code)}</strong>)` : ''}</div>` : ''}
              ${p.tc_notes ? `<div style="font-size: 11px; color: #64748b; margin-top: 3px; font-style: italic;">Terms: ${escapeHtmlPrint(p.tc_notes)}</div>` : ''}
              ${p.document?.fileName ? `<div style="font-size: 11px; color: #ea580c; margin-top: 3px;">📎 Official T&amp;C on file: ${escapeHtmlPrint(p.document.fileName)}</div>` : ''}
            </td>
          </tr>
        `).join('') : `
          <tr><td colspan="4" style="text-align:center; color:#94a3b8; padding: 20px;">No custom program matches identified. General baseline heuristics applied below.</td></tr>
        `}
      </tbody>
    </table>
  </div>

  <!-- Categorized Savings Breakdown Table -->
  <div style="margin-bottom: 26px;">
    <div class="section-title">📊 Categorized Opportunity Breakdown</div>
    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 26%;">Service Category</th>
          <th style="width: 14%; text-align: right;">Est. Monthly</th>
          <th style="width: 14%; text-align: right;">Est. Annual</th>
          <th>Strategic Optimization &amp; Action Plan</th>
        </tr>
      </thead>
      <tbody>
        ${breakdown.map(item => `
          <tr>
            <td><strong style="color: #1e293b;">${escapeHtmlPrint(item.category)}</strong></td>
            <td class="amount-col">+$${Number(item.monthly || 0).toFixed(0)}/mo</td>
            <td class="amount-col" style="color: #ea580c;">+$${Number(item.annual || 0).toLocaleString()}/yr</td>
            <td style="font-size: 12.5px; color: #334155;">${escapeHtmlPrint(item.insight)}</td>
          </tr>
        `).join('')}
      </tbody>
      <tfoot>
        <tr>
          <td style="font-size: 13.5px;">Total Recoverable Value</td>
          <td class="amount-col" style="font-size: 14.5px; color: #059669;">+$${totalMonthly.toFixed(0)}/mo</td>
          <td class="amount-col" style="font-size: 15px; color: #ea580c;">+$${totalAnnual.toLocaleString()}/yr</td>
          <td style="font-size: 11.5px; color: #64748b; font-weight: 500;">Consolidated immediate + ongoing cost reduction</td>
        </tr>
      </tfoot>
    </table>
  </div>

  <!-- Live Free & Discounted Phone & MVNO Deals -->
  ${(wantsNewPhone || isComcastXfinitySubscriber) ? `
  <div style="margin-bottom: 26px;">
    <div class="section-title">📱 Current Free &amp; Discounted Phone &amp; MVNO Deals — Updated ${escapeHtmlPrint(wirelessDeals.lastUpdated)}</div>
    ${isConfluenceArea ? `<div style="margin: 0 0 10px; padding: 8px 12px; border-radius: 6px; background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; font-size: 11px; line-height: 1.45;"><strong>⚠ Confluence Area Coverage Note:</strong> T-Mobile does not have reliable service in the Confluence, PA area. Verizon and AT&amp;T network deals (Total Wireless, Straight Talk, Visible, Xfinity Mobile, Cricket, US Mobile Warp/Dark Star) are strongly recommended locally.</div>` : ''}
    ${wantsNewPhone ? `
      <div style="font-size: 12px; font-weight: 700; color: #0f172a; margin: 8px 0 6px;">Total Wireless — Available Free &amp; Reduced Phones &amp; Requirements (Verizon Network)</div>
      <table class="doc-table" style="margin-bottom: 16px;">
        <thead>
          <tr>
            <th style="width: 26%;">Phone / Offer</th>
            <th style="width: 14%;">Promo / Reg</th>
            <th style="width: 31%;">Eligibility Requirements</th>
            <th style="width: 18%;">Upfront Plan Cost</th>
            <th style="width: 11%;">Channel</th>
          </tr>
        </thead>
        <tbody>
          ${wirelessDeals.totalWireless.map(d => `
            <tr>
              <td>
                <strong style="color:#0f172a; display:block;">${escapeHtmlPrint(d.offerName)}</strong>
                <span style="font-size:10px; font-weight:700; color:${d.isFreePhone ? '#047857' : '#c2410c'};">${escapeHtmlPrint(d.isFreePhone ? 'FREE PHONE' : d.category)}</span>
                ${d.specs ? `<div style="font-size:10px; color:#64748b; margin-top:2px;">${escapeHtmlPrint(d.specs)}</div>` : ''}
              </td>
              <td>
                <strong style="font-family:'IBM Plex Mono',monospace; color:${d.isFreePhone ? '#047857' : '#c2410c'}; display:block;">${escapeHtmlPrint(d.promoPrice)}</strong>
                <span style="font-size:10px; color:#94a3b8; text-decoration:line-through;">${escapeHtmlPrint(d.regularPrice)}</span>
              </td>
              <td style="font-size:11px; color:#334155;">${escapeHtmlPrint(d.requirements)}${d.sourceUrl ? `<div style="margin-top:2px; font-family:'IBM Plex Mono',monospace; font-size:9.5px; color:#047857; word-break:break-all;">🔗 <a href="${escapeHtmlPrint(d.sourceUrl)}" style="color:#047857;">${escapeHtmlPrint(d.sourceUrl.replace(/^https?:\/\/(www\.)?/, ''))}</a></div>` : ''}</td>
              <td style="font-size:11px; color:#1e293b;">${escapeHtmlPrint(d.upfrontPlanCost)}</td>
              <td style="font-size:10.5px; color:#475569;">${escapeHtmlPrint(d.channel)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="font-size: 12px; font-weight: 700; color: #0f172a; margin: 10px 0 6px;">Other Recommended MVNO Deals (Verizon, AT&amp;T &amp; T-Mobile Networks)</div>
      <table class="doc-table" style="margin-bottom: 16px;">
        <thead>
          <tr>
            <th style="width: 22%;">Carrier &amp; Network</th>
            <th style="width: 28%;">Offer</th>
            <th style="width: 16%;">Promo Price</th>
            <th>Requirements &amp; Notes</th>
          </tr>
        </thead>
        <tbody>
          ${wirelessDeals.otherMvnos.map(d => {
            const tmoWarn = isConfluenceArea && isTmobileDeal(d);
            return `
            <tr>
              <td style="${tmoWarn ? 'border-left: 3px solid #f59e0b;' : ''}"><strong style="color:#0f172a; display:block;">${escapeHtmlPrint(d.carrier)}</strong><span style="font-size:10px; color:#0369a1; font-weight:700;">${escapeHtmlPrint(d.network)} Network</span>${tmoWarn ? `<div style="font-size:9.5px; color:#b45309; font-weight:700; margin-top:2px;">⚠ Unreliable in Confluence</div>` : ''}</td>
              <td style="font-size:11.5px; font-weight:600; color:#1e293b;">${escapeHtmlPrint(d.offerName)}</td>
              <td style="font-family:'IBM Plex Mono',monospace; font-weight:700; color:#047857; font-size:11px;">${escapeHtmlPrint(d.promoPrice)}</td>
              <td style="font-size:11px; color:#334155;">${escapeHtmlPrint(d.requirements)}${d.sourceUrl ? `<div style="margin-top:2px; font-family:'IBM Plex Mono',monospace; font-size:9.5px; color:#047857; word-break:break-all;">🔗 <a href="${escapeHtmlPrint(d.sourceUrl)}" style="color:#047857;">${escapeHtmlPrint(d.sourceUrl.replace(/^https?:\/\/(www\.)?/, ''))}</a></div>` : ''}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    ` : ''}

    ${isComcastXfinitySubscriber ? `
      <div style="font-size: 12px; font-weight: 700; color: #0f172a; margin: 10px 0 6px;">Comcast / Xfinity Internet Subscriber Exclusives (Verizon Network)</div>
      <table class="doc-table">
        <thead>
          <tr>
            <th style="width: 26%;">Exclusive Offer</th>
            <th style="width: 18%;">Promo Price</th>
            <th style="width: 20%;">Discount Value</th>
            <th>Requirements</th>
          </tr>
        </thead>
        <tbody>
          ${wirelessDeals.comcastXfinity.map(d => `
            <tr>
              <td><strong style="color:#0f172a; display:block;">${escapeHtmlPrint(d.offerName)}</strong><span style="font-size:10px; color:#0369a1; font-weight:700;">${escapeHtmlPrint(d.category)}</span></td>
              <td style="font-family:'IBM Plex Mono',monospace; font-weight:700; color:#047857; font-size:11px;">${escapeHtmlPrint(d.promoPrice)}</td>
              <td style="font-size:11px; color:#1e293b;">${escapeHtmlPrint(d.discountValue)}</td>
              <td style="font-size:11px; color:#334155;">${escapeHtmlPrint(d.requirements)}${d.sourceUrl ? `<div style="margin-top:2px; font-family:'IBM Plex Mono',monospace; font-size:9.5px; color:#047857; word-break:break-all;">🔗 <a href="${escapeHtmlPrint(d.sourceUrl)}" style="color:#047857;">${escapeHtmlPrint(d.sourceUrl.replace(/^https?:\/\/(www\.)?/, ''))}</a></div>` : ''}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : ''}
  </div>
  ` : ''}

  <!-- Auto-Generated Step-by-Step Implementation Guide -->
  ${stepGuides.length > 0 ? `
  <div style="margin-bottom: 26px;">
    <div class="section-title">🧭 How to Claim Your Confirmed Benefits — Instructions, Websites &amp; Requirements (${stepGuides.length})</div>
    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 20%;"># / Confirmed Benefit</th>
          <th style="width: 13%;">Benefit &amp; Value</th>
          <th style="width: 23%;">Website &amp; Requirements</th>
          <th>Brief Claim Instructions</th>
        </tr>
      </thead>
      <tbody>
        ${stepGuides.map(g => `
          <tr>
            <td>
              <span style="font-family:'IBM Plex Mono',monospace; font-size:10.5px; font-weight:700; color:#475569;">#${g.index} • ${escapeHtmlPrint(g.programCode)}</span>
              <strong style="display:block; color:#0f172a; margin-top:2px;">${escapeHtmlPrint(g.name)}</strong>
              <span style="font-size:10.5px; color:#64748b;">${escapeHtmlPrint(g.pillarLabel)}</span>
            </td>
            <td>
              <span class="amount-col" style="display:block; text-align:left;">${escapeHtmlPrint(g.benefitAmount)}</span>
              <span style="font-size:10.5px; color:#64748b; display:block;">${escapeHtmlPrint(g.timeframe)}</span>
            </td>
            <td>
              ${g.referralUrl ? `<div style="font-size:10.5px; margin-bottom:4px; word-break:break-all;"><strong style="color:#0f172a;">Website:</strong> <a href="${escapeHtmlPrint(g.referralUrl)}" style="color:#047857; font-family:'IBM Plex Mono',monospace;">${escapeHtmlPrint(g.referralUrl.replace(/^https?:\/\/(www\.)?/, ''))}</a></div>` : ''}
              ${g.promoCode ? `<div style="font-size:10.5px; margin-bottom:4px;"><strong style="color:#0f172a;">Promo Code:</strong> <span style="font-family:'IBM Plex Mono',monospace; background:#fef3c7; padding:1px 4px; border-radius:3px;">${escapeHtmlPrint(g.promoCode)}</span></div>` : ''}
              <div style="font-size:10.5px; color:#0369a1; font-weight:600; margin-bottom:4px;">Verify: ${escapeHtmlPrint(g.verificationChannel)}</div>
              <div>${g.requiredDocs.map(d => `<span class="doc-pill">${escapeHtmlPrint(d)}</span>`).join('')}</div>
            </td>
            <td>
              <ol class="guide-steps">
                ${g.steps.map(s => `
                  <li class="guide-step-row">
                    <span class="guide-step-num">${s.number}</span>
                    <div><strong>${escapeHtmlPrint(s.title)}:</strong> ${escapeHtmlPrint(s.detail)}</div>
                  </li>
                `).join('')}
              </ol>
              ${g.tcNotes ? `<div style="margin-top:6px; padding:4px 7px; border-radius:4px; background:#fffbeb; border:1px solid #fde68a; font-size:10px; color:#92400e;"><strong>Note:</strong> ${escapeHtmlPrint(g.tcNotes)}</div>` : ''}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  </div>
  ` : ''}

  <!-- Official Terms, Policy Caveats & Verification Notice -->
  <div class="tc-notice-box">
    <strong style="color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px; display: block; margin-bottom: 5px;">
      📋 Program Terms &amp; Compliance Notes
    </strong>
    All evaluated programs, autopay credits, government subsidies, and carrier promotions are subject to official provider terms and conditions, credit approvals, identity verifications, and regional tower availability. Line porting requires active account standing with current carriers prior to number transfer completion. Credit card cell phone insurance requires continuous monthly payment of the full cellular bill on the designated card. 6th Sense Personal does not represent or act as an agent of tier-1 carriers, third-party MVNOs, or streaming providers; all recommendations are independent technological cost containment strategies.
  </div>

  <!-- Signoff Section -->
  ${renderPrintSignoffHtml({
    formType: 'cost-saving-audit',
    ticket,
    signatureOverride,
    documentRef: auditRef,
    documentTitle: 'Cost-Saving Audit Report',
    dateDisplay: today,
    clientSectionLabel: 'Client Acknowledgement & Signature',
    clientEmptyLineLabel: 'Client Signature / Date: ________________',
  })}

  ${renderPrintFooterHtml()}

  <script>window.print();</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}

// ─── Two-Way SMS & MMS Helpers ─────────────────────────────────────────────

export async function getTechAccessToken() {
  const sb = getSupabase();
  if (!sb) return '';
  try {
    const { data } = await sb.auth.getSession();
    return data?.session?.access_token || '';
  } catch {
    return '';
  }
}

export async function fetchPublicSmsInfo() {
  try {
    const resp = await fetch('/api/sms-consent?publicInfo=1');
    if (!resp.ok) return { configured: false, publicSmsNumber: '', publicSmsNumberE164: '' };
    return await resp.json();
  } catch {
    return { configured: false, publicSmsNumber: '', publicSmsNumberE164: '' };
  }
}

export async function fetchSmsIntegrationHealth() {
  const token = await getTechAccessToken();
  const resp = await fetch('/api/sms-consent?health=1', {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(payload?.error || `HTTP ${resp.status}`);
  }
  return payload.health || null;
}

export async function recordSmsConsent({
  ticketId = null,
  clientEmail = '',
  clientName = '',
  phone = '',
  authorized = true,
  consentMethod = 'client_portal',
  notes = '',
  recordedBy = '',
  sendWelcomeSms = true,
  isTech = false,
} = {}) {
  const sb = assertSupabase();
  const phoneE164 = normalizePhoneE164(phone);
  if (!phoneE164) {
    throw new Error('Please enter a valid 10-digit US or international phone number.');
  }

  const cleanEmail = String(clientEmail || '').trim().toLowerCase();
  const disclosure =
    consentMethod === 'in_person_verbal' || consentMethod === 'in_person_signed'
      ? SMS_CONSENT_DISCLOSURE_VERBAL
      : SMS_CONSENT_DISCLOSURE_PORTAL;
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 140) : '';
  const nowIso = new Date().toISOString();

  let result = { ticket: null, event: null, consent: null, welcomeSmsResult: null };

  if (!isTech) {
    // Client Portal path: use SECURITY DEFINER RPC (works for both magic-link and email-gate users)
    const { data: rpcData, error: rpcErr } = await sb.rpc('set_client_sms_consent', {
      p_client_email: cleanEmail,
      p_phone_raw: String(phone || phoneE164).trim(),
      p_phone_e164: phoneE164,
      p_ticket_id: ticketId || null,
      p_authorized: Boolean(authorized),
      p_consent_method: consentMethod || 'client_portal',
      p_consent_disclosure: disclosure,
      p_recorded_by: recordedBy || cleanEmail || clientName || 'Client',
      p_notes: notes || null,
      p_user_agent: userAgent,
    });

    if (rpcErr) {
      // Fallback for un-migrated DB if RLS allows direct ticket update
      if (ticketId && isMissingTableError(rpcErr, 'set_client_sms_consent')) {
        const { data: curT } = await sb.from('tickets').select('*').eq('id', ticketId).maybeSingle();
        if (curT) {
          const nextIntake = {
            ...(curT.intake || {}),
            notificationPrefs: {
              ...(curT.intake?.notificationPrefs || {}),
              smsClientAuthorized: Boolean(authorized),
              smsPhone: String(phone || phoneE164).trim(),
              smsPhoneE164: phoneE164,
              smsConsentMethod: consentMethod,
              smsConsentAt: authorized ? nowIso : (curT.intake?.notificationPrefs?.smsConsentAt || null),
              smsOptedOut: !authorized,
              smsOptedOutAt: authorized ? null : nowIso,
            },
          };
          const { data: updT } = await sb
            .from('tickets')
            .update({ intake: nextIntake })
            .eq('id', ticketId)
            .select()
            .single();
          result.ticket = updT || null;
        }
      } else {
        throw rpcErr;
      }
    } else if (rpcData) {
      result.ticket = rpcData.ticket || null;
      result.event = rpcData.event || null;
      result.consent = rpcData.consent || null;
    }

    if (authorized && sendWelcomeSms && cleanEmail) {
      try {
        const wResp = await fetch('/api/sms-consent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticketId: result.ticket?.id || ticketId || null,
            ticketCode: result.ticket?.ticket_code || '',
            clientEmail: cleanEmail,
            phone: phoneE164,
          }),
        });
        if (wResp.ok) {
          result.welcomeSmsResult = await wResp.json();
        }
      } catch (wErr) {
        console.warn('Could not dispatch welcome confirmation SMS:', wErr);
      }
    }

    return result;
  }

  // Tech Dashboard path: update ticket, profile, sms_consents, and log Client Authorization event
  if (ticketId) {
    const { data: curT, error: curErr } = await sb.from('tickets').select('*').eq('id', ticketId).maybeSingle();
    if (curErr) throw curErr;
    if (curT) {
      const existingIntake = curT.intake && typeof curT.intake === 'object' ? curT.intake : {};
      const existingPrefs = existingIntake.notificationPrefs || {};
      const nextPrefs = {
        ...existingPrefs,
        smsClientAuthorized: Boolean(authorized),
        smsPhone: String(phone || phoneE164).trim(),
        smsPhoneE164: phoneE164,
        smsConsentMethod: consentMethod || (authorized ? 'in_person_verbal' : 'tech_revoked'),
        smsConsentBy: recordedBy || 'Jonathan McCulley',
        smsConsentDisclosure: disclosure,
        smsConsentNotes: notes || '',
        smsOptedOut: !authorized,
        ...(authorized ? { smsConsentAt: nowIso, smsOptedOutAt: null } : { smsOptedOutAt: nowIso }),
      };
      const { data: updT, error: updErr } = await sb
        .from('tickets')
        .update({
          intake: {
            ...existingIntake,
            notificationPrefs: nextPrefs,
          },
        })
        .eq('id', ticketId)
        .select()
        .single();
      if (updErr) throw updErr;
      result.ticket = updT;
    }
  }

  if (cleanEmail) {
    try {
      await sb
        .from('client_profiles')
        .update({
          sms_authorized: Boolean(authorized),
          sms_phone_e164: phoneE164,
          sms_consent_method: consentMethod,
          ...(authorized ? { sms_consent_at: nowIso, sms_opted_out_at: null } : { sms_opted_out_at: nowIso }),
          updated_at: nowIso,
        })
        .ilike('email', cleanEmail);
    } catch {
      // non-fatal if client_profiles row or columns don't exist yet
    }
  }

  try {
    const { data: cData } = await sb
      .from('sms_consents')
      .insert({
        ticket_id: ticketId || null,
        client_email: cleanEmail || null,
        client_name: clientName || result.ticket?.name || null,
        phone_raw: String(phone || phoneE164).trim(),
        phone_e164: phoneE164,
        status: authorized ? 'opted_in' : 'opted_out',
        consent_method: consentMethod || (authorized ? 'in_person_verbal' : 'tech_revoked'),
        consent_disclosure: disclosure,
        recorded_by: recordedBy || 'Jonathan McCulley',
        notes: notes || null,
        user_agent: userAgent,
      })
      .select()
      .single();
    result.consent = cData || null;
  } catch (cErr) {
    if (!isMissingTableError(cErr, 'sms_consents')) {
      console.warn('Could not insert sms_consents row:', cErr);
    }
  }

  if (ticketId) {
    const now = new Date();
    const evMeta = {
      entryDate: getCurrentLocalDate(now),
      entryTime: getCurrentLocalTime(now),
      authScope: authorized ? 'SMS/MMS Client Updates' : 'SMS/MMS Client Updates Revoked',
      authMethod: consentMethod === 'in_person_verbal' ? 'Verbal / Phone' : 'Portal Approval',
      partiesPresent: [clientName || result.ticket?.name, recordedBy || 'Jonathan McCulley'].filter(Boolean).join(', '),
      smsConsentStatus: authorized ? 'opted_in' : 'opted_out',
      smsConsentMethod: consentMethod,
      smsPhoneE164: phoneE164,
      notes: [
        authorized
          ? `- Client gave ${consentMethod === 'in_person_verbal' ? 'in-person verbal' : 'digital'} consent for SMS/MMS updates to ${phoneE164}`
          : `- SMS/MMS client updates revoked for ${phoneE164}`,
        notes ? `- Details: ${notes}` : '',
      ].filter(Boolean).join('\n'),
      includeInSummary: false,
    };
    try {
      const evNote = buildReadableNote('Client Authorization', evMeta);
      result.event = await insertTicketEvent(ticketId, 'Client Authorization', evNote, 'Successful', evMeta, false);
    } catch (evErr) {
      console.warn('Could not log SMS authorization event:', evErr);
    }
  }

  if (authorized && sendWelcomeSms) {
    try {
      const welcomeBody = buildWelcomeSmsText({
        ticketCode: result.ticket?.ticket_code || '',
      });
      result.welcomeSmsResult = await sendClientSmsUpdate({
        ticket: result.ticket || { id: ticketId, phone: phoneE164 },
        toPhone: phoneE164,
        body: welcomeBody,
        postToChat: false,
      });
    } catch (wErr) {
      console.warn('Could not send welcome confirmation SMS:', wErr);
    }
  }

  return result;
}

export async function sendClientSmsUpdate({
  ticket = null,
  eventId = null,
  toPhone = '',
  body = '',
  attachments = [],
  icsSpec = null,
  icsFilename = '',
  googleCalendarUrl = '',
  postToChat = true,
  updateEventMetadata = true,
  testMode = false,
} = {}) {
  const token = await getTechAccessToken();
  const icsContent = icsSpec ? buildIcsContent(icsSpec) : '';
  const resolvedIcsFilename =
    icsFilename ||
    `${String(icsSpec?.title || 'event')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'event'}.ics`;

  const resp = await fetch('/api/send-sms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      ticketId: ticket?.id || null,
      eventId: eventId || null,
      toPhone: toPhone || ticket?.raw?.phone || ticket?.phone || '',
      body,
      attachments,
      icsContent,
      icsFilename: resolvedIcsFilename,
      googleCalendarUrl,
      postToChat,
      updateEventMetadata,
      testMode,
    }),
  });

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(payload?.error || `Failed to send SMS (HTTP ${resp.status})`);
  }
  return payload;
}

export async function fetchTicketSmsMessages(ticketId) {
  if (!ticketId) return [];
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('sms_messages')
    .select('*')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingTableError(error, 'sms_messages')) return [];
    throw error;
  }
  return data || [];
}

export function subscribeSmsMessages(ticketId, onChange) {
  const sb = getSupabase();
  if (!sb || !ticketId) return () => {};
  const channel = sb
    .channel(`public:sms_messages:${ticketId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'sms_messages',
        filter: `ticket_id=eq.${ticketId}`,
      },
      onChange
    )
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export async function fetchUnmatchedSmsMessages() {
  const sb = assertSupabase();
  const { data, error } = await sb
    .from('sms_messages')
    .select('*')
    .is('ticket_id', null)
    .eq('direction', 'inbound')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) {
    if (isMissingTableError(error, 'sms_messages')) return [];
    throw error;
  }
  return data || [];
}

export async function assignUnmatchedSmsToTicket(smsRecord, ticket) {
  if (!smsRecord?.id || !ticket?.id) return null;
  const sb = assertSupabase();
  const mediaItems = Array.isArray(smsRecord.media_items) ? smsRecord.media_items : [];
  const insertedFiles = [];

  for (const m of mediaItems) {
    if (!m?.url) continue;
    try {
      let fileRes = await sb
        .from('ticket_files')
        .insert({
          ticket_id: ticket.id,
          file_name: m.fileName || 'sms_attachment',
          storage_path: m.url,
          source: 'sms_inbound',
        })
        .select()
        .single();
      if (fileRes.error && isMissingColumnError(fileRes.error, ['source'])) {
        fileRes = await sb
          .from('ticket_files')
          .insert({
            ticket_id: ticket.id,
            file_name: m.fileName || 'sms_attachment',
            storage_path: m.url,
          })
          .select()
          .single();
      }
      if (fileRes.data) insertedFiles.push(fileRes.data);
    } catch {
      // ignore individual file errors
    }
  }

  const now = new Date();
  const noteText = smsRecord.body || `Client sent ${mediaItems.length} attachment(s) via SMS/MMS.`;
  const evMeta = {
    entryDate: getCurrentLocalDate(now),
    entryTime: getCurrentLocalTime(now),
    contactMethod: 'SMS / Text',
    contactTarget: smsRecord.from_phone,
    agentType: 'Client / Direct',
    communicationSuccessful: 'Yes',
    direction: 'Inbound',
    smsInbound: true,
    smsMessageId: smsRecord.id,
    smsFrom: smsRecord.from_phone,
    smsDeliveryStatus: 'received',
    smsAttachmentCount: mediaItems.length,
    notes: noteText,
    attachments: insertedFiles.map((f) => ({ id: f.id, fileName: f.file_name, url: f.storage_path })),
    includeInSummary: false,
  };
  const evNote = buildReadableNote('Communication', evMeta);
  const createdEvent = await insertTicketEvent(ticket.id, 'Communication', evNote, 'Successful', evMeta, false);

  await insertMessage({
    ticketId: ticket.id,
    sender: `${ticket.client || ticket.name || 'Client'} (SMS)`,
    text: noteText,
    isTech: false,
    channel: 'sms',
    attachments: mediaItems,
  });

  const { data: updatedSms, error: updErr } = await sb
    .from('sms_messages')
    .update({
      ticket_id: ticket.id,
      event_id: createdEvent?.id || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', smsRecord.id)
    .select()
    .single();
  if (updErr) throw updErr;

  return { smsMessage: updatedSms, event: createdEvent, files: insertedFiles };
}



