import {
  TECHNICIAN_NAME,
  normalizeObjectives,
  normalizeResources,
} from './consultingSchema.js';

export function buildLocalFallbackGuide({
  ticket = {},
  objectives = [],
  resources = [],
  devices = [],
  serviceLogEvents = [],
  previousTickets = [],
}) {
  const objs = normalizeObjectives(objectives);
  const resList = normalizeResources(resources);
  const clientName = ticket.client || ticket.name || ticket.raw?.name || 'Client';

  const resByObjId = new Map();
  resList.forEach((r) => {
    (r.linkedObjectiveIds || []).forEach((oid) => {
      if (!resByObjId.has(oid)) resByObjId.set(oid, []);
      resByObjId.get(oid).push(r);
    });
  });

  const deviceSummary = (Array.isArray(devices) ? devices : [])
    .map((d) => [d.brand, d.model, d.os || d.type].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(', ');

  const priorSummary = (Array.isArray(previousTickets) ? previousTickets : [])
    .slice(0, 3)
    .map((pt) => `${pt.ticket_code || 'Prior'} (${pt.service || pt.job_type || 'Support'})`)
    .join(', ');

  const recentLog = (Array.isArray(serviceLogEvents) ? serviceLogEvents : [])
    .slice(-3)
    .map((ev) => `${ev.event_type}: ${String(ev.note || '').split('\n')[0]}`)
    .filter(Boolean);

  const objectiveSteps = objs.map((obj) => {
    const linkedRes = resByObjId.get(obj.id) || [];
    const children = objs.filter((c) => c.parentObjectiveId === obj.id);
    const steps = [];
    let order = 1;

    if (linkedRes.length > 0) {
      steps.push({
        order: order++,
        title: `Prepare required resources: ${linkedRes.map((r) => r.name).join(', ')}`,
        instructions: linkedRes
          .map((r) => `• ${r.code} (${r.name}): ${r.notes || r.contactOrLocation || `Owner: ${r.assignedTo || clientName}`}`)
          .join('\n'),
        assignedTo: clientName,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
    }

    if (children.length > 0) {
      steps.push({
        order: order++,
        title: `Complete supporting objective(s): ${children.map((c) => c.code).join(', ')}`,
        instructions: children.map((c) => `• ${c.code}: ${c.title}`).join('\n'),
        assignedTo: TECHNICIAN_NAME,
        linkedResourceIds: [],
      });
    }

    steps.push({
      order: order++,
      title: `Review scope & context for "${obj.title}"`,
      instructions: [
        deviceSummary ? `Devices: ${deviceSummary}.` : 'No device attached yet.',
        priorSummary ? `Previous service history: ${priorSummary}.` : '',
        recentLog.length ? `Recent log notes: ${recentLog.join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join(' '),
      assignedTo: TECHNICIAN_NAME,
      linkedResourceIds: linkedRes.map((r) => r.id),
    });

    steps.push({
      order: order++,
      title: `Complete & verify "${obj.title}" with ${clientName}`,
      instructions: obj.description || 'Execute required actions and confirm client has clear next steps.',
      assignedTo: obj.assignedTo || TECHNICIAN_NAME,
      linkedResourceIds: linkedRes.map((r) => r.id),
    });

    return {
      objectiveId: obj.id,
      objectiveCode: obj.code,
      steps,
    };
  });

  return {
    mode: 'local-context-fallback',
    objectiveSteps,
    suggestedObjectives: [],
    suggestedResources: [],
    webSources: [],
    warnings: ['Live web search endpoint unavailable locally; generated from ticket context.'],
  };
}

export async function generateStepByStepGuide({
  ticket = {},
  objectives = [],
  resources = [],
  devices = [],
  serviceLogEvents = [],
  previousTickets = [],
  useWebSearch = true,
}) {
  const payload = {
    ticket: {
      id: ticket.id || ticket.raw?.id || '',
      ticket_code: ticket.ticket_code || ticket.raw?.ticket_code || '',
      client: ticket.client || ticket.name || ticket.raw?.name || '',
      address: ticket.address || ticket.raw?.address || '',
      service: ticket.service || ticket.rawService || '',
      raw: {
        snap_medicaid: ticket.raw?.snap_medicaid || '',
        hardship_financing: ticket.raw?.hardship_financing || false,
        notes: ticket.raw?.notes || ticket.intake?.notes || '',
      },
      intake: {
        notes: ticket.intake?.notes || ticket.raw?.notes || '',
      },
    },
    objectives: normalizeObjectives(objectives),
    resources: normalizeResources(resources),
    devices,
    serviceLogEvents: (Array.isArray(serviceLogEvents) ? serviceLogEvents : []).slice(-12),
    previousTickets: (Array.isArray(previousTickets) ? previousTickets : []).slice(0, 5),
    useWebSearch,
  };

  try {
    const res = await fetch('/api/generate-guide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // fallback below
  }

  return buildLocalFallbackGuide(payload);
}
