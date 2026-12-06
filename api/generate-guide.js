/**
 * Vercel Serverless Function: /api/generate-guide
 * Auto-generates an actionable step-by-step guide from:
 *  - Stated objectives (Primary / Secondary / Tertiary)
 *  - Required resources
 *  - Device details
 *  - Previous service / consulting tickets
 *  - Current service log events & ticket notes
 *  - Live web search (Gemini Google Search grounding or DuckDuckGo + URL fetch)
 */

import { getDefaultGeminiModel } from './_lib/supabaseAdmin.js';

function stripHtmlTags(html = '') {
  return String(html || '')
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

function decodeDdgRedirect(href = '') {
  try {
    if (href.includes('uddg=')) {
      const u = new URL(href.startsWith('http') ? href : `https://duckduckgo.com${href}`);
      return u.searchParams.get('uddg') || href;
    }
    return href;
  } catch {
    return href;
  }
}

async function searchDuckDuckGo(query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'text/html',
    },
  });
  if (!res.ok) return [];
  const html = await res.text();
  const results = [];
  const blocks = html.split(/class="result__body"/i).slice(1, 5);
  for (const block of blocks) {
    const linkM = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const snipM = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>|class="result__snippet"[^>]*>([\s\S]*?)<\/div>/i);
    if (linkM) {
      const targetUrl = decodeDdgRedirect(linkM[1]);
      const title = stripHtmlTags(linkM[2]);
      const snippet = stripHtmlTags(snipM?.[1] || snipM?.[2] || '');
      if (title && targetUrl.startsWith('http')) {
        results.push({ title, url: targetUrl, snippet, query });
      }
    }
  }
  return results;
}

function buildSearchQueries(objectives = [], resources = [], devices = [], notes = '') {
  const queries = [];
  objectives.slice(0, 3).forEach((o) => {
    const t = String(o?.title || '').trim();
    if (t && t.length > 6) queries.push(t);
  });
  resources.slice(0, 2).forEach((r) => {
    const n = String(r?.name || '').trim();
    if (n && n.length > 5 && !/^photo id$/i.test(n)) queries.push(n);
  });
  if (queries.length === 0 && devices.length > 0) {
    const d = devices[0];
    const label = [d.brand, d.model, d.os].filter(Boolean).join(' ').trim();
    if (label) queries.push(`${label} setup guide`);
  }
  if (queries.length === 0 && notes) {
    queries.push(String(notes).slice(0, 80));
  }
  return [...new Set(queries)].slice(0, 3);
}

function extractUrls(text = '') {
  const matches = String(text || '').match(/https?:\/\/[^\s"'<>]+/gi) || [];
  return [...new Set(matches)].slice(0, 3);
}

export function synthesizeGuideDeterministically({
  ticket = {},
  objectives = [],
  resources = [],
  devices = [],
  serviceLogEvents = [],
  previousTickets = [],
  webSources = [],
}) {
  const clientName = ticket.client || ticket.name || 'Client';
  const techName = 'Jonathan McCulley';
  const resByObjId = new Map();
  resources.forEach((r) => {
    (r.linkedObjectiveIds || []).forEach((oid) => {
      if (!resByObjId.has(oid)) resByObjId.set(oid, []);
      resByObjId.get(oid).push(r);
    });
  });

  const objById = new Map();
  objectives.forEach((o) => objById.set(o.id, o));

  const deviceSummary = devices
    .map((d) => [d.brand, d.model, d.os || d.type].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(', ');

  const priorContext = previousTickets
    .slice(0, 3)
    .map((pt) => `${pt.ticket_code || 'Prior'} (${pt.service || pt.job_type || 'Support'})`)
    .join(', ');

  const recentLogNotes = serviceLogEvents
    .slice(-4)
    .map((ev) => `${ev.event_type}: ${String(ev.note || '').split('\n')[0]}`)
    .filter(Boolean);

  const suggestedObjectives = [];
  const suggestedResources = [];
  const objectiveSteps = [];

  objectives.forEach((obj) => {
    const steps = [];
    let order = 1;
    const textBlob = `${obj.title} ${obj.description} ${obj.clientNotes || ''}`.toLowerCase();
    const linkedRes = resByObjId.get(obj.id) || [];
    const childObjs = objectives.filter((c) => c.parentObjectiveId === obj.id);

    // 1. Check prerequisites (child supporting objectives or linked resources)
    if (linkedRes.length > 0) {
      steps.push({
        order: order++,
        title: `Gather required resources: ${linkedRes.map((r) => r.name).join(', ')}`,
        instructions: linkedRes
          .map((r) => `• ${r.code} (${r.name}): ${r.notes || r.contactOrLocation || `Owner: ${r.assignedTo || clientName}`}`)
          .join('\n'),
        assignedTo: linkedRes.every((r) => (r.assignedTo || '').toLowerCase() === 'client' || r.assignedTo === clientName)
          ? clientName
          : `Joint (${techName} & ${clientName})`,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
    }

    if (childObjs.length > 0) {
      steps.push({
        order: order++,
        title: `Complete prerequisite supporting objective(s): ${childObjs.map((c) => c.code).join(', ')}`,
        instructions: childObjs.map((c) => `• ${c.code}: ${c.title}`).join('\n'),
        assignedTo: techName,
        linkedResourceIds: [],
      });
    }

    // 2. Domain-aware step heuristics (library card, transport, laptop/program application, device/account setup)
    if (textBlob.includes('library card')) {
      steps.push({
        order: order++,
        title: 'Check eligibility & apply for library card (digital online or physical at front desk)',
        instructions:
          'Verify whether an instant digital e-card can be registered online or visit the library circulation desk before the scheduled meeting with photo ID and proof of county address.',
        assignedTo: clientName,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
      steps.push({
        order: order++,
        title: 'Confirm library card number / PIN works for portal & meeting check-in',
        instructions: 'Record the card number and PIN in the ticket Credentials section if needed for ongoing access.',
        assignedTo: `Joint (${techName} & ${clientName})`,
        linkedResourceIds: [],
      });
    } else if (textBlob.includes('transport') || textBlob.includes('ride') || textBlob.includes('bus')) {
      steps.push({
        order: order++,
        title: 'Confirm appointment date, time, and exact destination address',
        instructions: 'Verify meeting location hours, transit/paratransit pickup rules, and required advance booking window.',
        assignedTo: techName,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
      steps.push({
        order: order++,
        title: 'Book round-trip ride / transit reservation and send confirmation to client',
        instructions: 'Confirm pickup time (at least 15–30 minutes early) and add reminder to calendar & ticket chat.',
        assignedTo: `Joint (${techName} & ${clientName})`,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
    } else if (
      textBlob.includes('laptop') ||
      textBlob.includes('digital navigator') ||
      textBlob.includes('program') ||
      textBlob.includes('apply') ||
      textBlob.includes('application')
    ) {
      steps.push({
        order: order++,
        title: 'Verify program eligibility criteria & required documentation',
        instructions: `Review intake criteria, residency/assistance eligibility${ticket.raw?.snap_medicaid === 'yes' ? ' (client noted SNAP/Medicaid eligibility)' : ''}, and confirm all required documents or cards are ready.`,
        assignedTo: techName,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
      steps.push({
        order: order++,
        title: 'Prepare & submit application / attend required consultation meeting',
        instructions: `Walk through the application or appointment together with ${clientName}${deviceSummary ? ` (using/preparing ${deviceSummary})` : ''} and save confirmation/reference number in the Service Log.`,
        assignedTo: `Joint (${techName} & ${clientName})`,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
      steps.push({
        order: order++,
        title: 'Complete post-approval setup, orientation & follow-up check',
        instructions: 'Once approved/received, complete initial device/account setup, password backup, and review next steps.',
        assignedTo: techName,
        linkedResourceIds: [],
      });
    } else {
      steps.push({
        order: order++,
        title: `Review current setup & context for "${obj.title}"`,
        instructions: [
          deviceSummary ? `Devices in scope: ${deviceSummary}.` : 'No existing device attached — assess hardware/account needs first.',
          priorContext ? `Review prior ticket history: ${priorContext}.` : '',
          recentLogNotes.length ? `Recent log notes: ${recentLogNotes.join(' | ')}` : '',
        ]
          .filter(Boolean)
          .join(' '),
        assignedTo: techName,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
      steps.push({
        order: order++,
        title: `Execute action plan & verify completion with ${clientName}`,
        instructions: obj.description || 'Perform the agreed configuration/task and verify everything works cleanly for the client.',
        assignedTo: obj.assignedTo || techName,
        linkedResourceIds: linkedRes.map((r) => r.id),
      });
    }

    // 3. Attach live web findings if relevant to this objective
    const relatedSources = webSources.filter((ws) => {
      const q = `${ws.query || ''} ${ws.title || ''} ${ws.snippet || ''}`.toLowerCase();
      return obj.title
        .toLowerCase()
        .split(/\s+/)
        .some((w) => w.length > 4 && q.includes(w));
    });
    if (relatedSources.length > 0) {
      steps.push({
        order: order++,
        title: 'Verify latest program / service details from live web reference',
        instructions: relatedSources
          .slice(0, 2)
          .map((s) => `• ${s.title}: ${s.url}${s.snippet ? ` — ${s.snippet}` : ''}`)
          .join('\n'),
        assignedTo: techName,
        linkedResourceIds: [],
      });
    }

    // Suggest missing supporting objectives / resources if client mentioned ride/library/ID in notes
    if (textBlob.includes('library card') && !objectives.some((o) => o.id !== obj.id && /library card/i.test(o.title))) {
      suggestedObjectives.push({
        title: 'Obtain public library card (digital or physical before meeting)',
        tier: 'Secondary',
        origin: 'Technician-Identified',
        parentObjectiveId: obj.id,
        assignedTo: clientName,
        description: 'Required before attending the library program session.',
      });
    }
    if ((textBlob.includes('ride') || textBlob.includes('transport')) && !objectives.some((o) => o.id !== obj.id && /transport|ride/i.test(o.title))) {
      suggestedObjectives.push({
        title: 'Arrange transportation to required meeting location',
        tier: 'Secondary',
        origin: 'Technician-Identified',
        parentObjectiveId: obj.id,
        assignedTo: `Joint (${techName} & ${clientName})`,
        description: 'Coordinate transit or ride schedule for the scheduled appointment.',
      });
    }
    if (textBlob.includes('library card') && !resources.some((r) => /library card/i.test(r.name))) {
      suggestedResources.push({
        name: 'Public Library Card (Digital or Physical)',
        category: 'Account / Card',
        linkedObjectiveIds: [obj.id],
        assignedTo: clientName,
        notes: 'Apply online or at the library desk with photo ID & proof of address.',
      });
    }
    if ((textBlob.includes('ride') || textBlob.includes('transport')) && !resources.some((r) => /transit|ride|transport/i.test(r.name))) {
      suggestedResources.push({
        name: 'Transportation / Transit Schedule & Meeting Address',
        category: 'Transportation / Logistics',
        linkedObjectiveIds: [obj.id],
        assignedTo: techName,
        notes: 'Confirm transit route, pickup window, and library address.',
      });
    }

    objectiveSteps.push({
      objectiveId: obj.id,
      objectiveCode: obj.code,
      steps: steps.map((s, idx) => ({ ...s, order: idx + 1 })),
    });
  });

  return {
    mode: webSources.length > 0 ? 'web-search-synthesized' : 'context-synthesized',
    objectiveSteps,
    suggestedObjectives,
    suggestedResources,
    webSources,
    warnings: [],
  };
}

async function generateWithGeminiGrounded({
  ticket,
  objectives,
  resources,
  devices,
  serviceLogEvents,
  previousTickets,
  apiKey,
}) {
  const clientName = ticket.client || ticket.name || 'Client';
  const promptPayload = {
    technician: 'Jonathan McCulley (6th Sense Personal)',
    client: {
      name: clientName,
      address: ticket.address || ticket.raw?.address || '',
      snapMedicaid: ticket.raw?.snap_medicaid || '',
      hardship: Boolean(ticket.raw?.hardship_financing),
      notes: ticket.intake?.notes || ticket.raw?.notes || '',
    },
    objectives: objectives.map((o) => ({
      id: o.id,
      code: o.code,
      tier: o.tier,
      origin: o.origin,
      parentObjectiveId: o.parentObjectiveId,
      title: o.title,
      description: o.description,
      clientNotes: o.clientNotes,
      assignedTo: o.assignedTo,
    })),
    resources: resources.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category,
      linkedObjectiveIds: r.linkedObjectiveIds,
      assignedTo: r.assignedTo,
      contactOrLocation: r.contactOrLocation,
      notes: r.notes,
    })),
    devices,
    serviceLogEvents: serviceLogEvents.slice(-10).map((e) => ({
      type: e.event_type,
      note: e.note,
      status: e.status,
    })),
    previousTickets: previousTickets.slice(0, 5).map((pt) => ({
      code: pt.ticket_code,
      service: pt.service || pt.job_type,
      status: pt.status,
      summary: pt.summary || '',
    })),
  };

  const instruction = `You are assisting Jonathan McCulley at 6th Sense Personal.
Use Google Search when helpful to verify real program requirements, library details, transit/county procedures, or device/software steps.
Generate a clear, practical, jargon-free step-by-step action plan for each stated objective using the ticket context below.
Return ONLY valid JSON matching this exact shape (no markdown fences):
{
  "objectiveSteps": [
    {
      "objectiveId": "<exact objective id>",
      "objectiveCode": "<OBJ-#>",
      "steps": [
        { "title": "...", "instructions": "...", "assignedTo": "Jonathan McCulley or ${clientName} or Joint (Jonathan McCulley & ${clientName})", "linkedResourceIds": [] }
      ]
    }
  ],
  "suggestedObjectives": [
    { "title": "...", "tier": "Secondary", "origin": "Technician-Identified", "parentObjectiveId": "<parent objective id>", "assignedTo": "...", "description": "..." }
  ],
  "suggestedResources": [
    { "name": "...", "category": "Document / ID | Account / Card | Transportation / Logistics | Program / Agency | Website / Link | Other", "linkedObjectiveIds": ["<objective id>"], "assignedTo": "...", "contactOrLocation": "...", "notes": "..." }
  ]
}

Context JSON:
${JSON.stringify(promptPayload)}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(getDefaultGeminiModel())}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: instruction }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.3 },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = await res.json();
  const candidate = data?.candidates?.[0];
  const rawText = (candidate?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
  const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
  const parsed = JSON.parse(cleanedJson);

  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const webSources = chunks
    .map((c) => c?.web)
    .filter((w) => w?.uri)
    .map((w) => ({ title: w.title || w.uri, url: w.uri, snippet: '' }));

  return {
    mode: 'gemini-grounded',
    objectiveSteps: Array.isArray(parsed.objectiveSteps) ? parsed.objectiveSteps : [],
    suggestedObjectives: Array.isArray(parsed.suggestedObjectives) ? parsed.suggestedObjectives : [],
    suggestedResources: Array.isArray(parsed.suggestedResources) ? parsed.suggestedResources : [],
    webSources,
    warnings: [],
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      ticket = {},
      objectives = [],
      resources = [],
      devices = [],
      serviceLogEvents = [],
      previousTickets = [],
      useWebSearch = true,
    } = req.body || {};

    if (!Array.isArray(objectives) || objectives.length === 0) {
      return res.status(400).json({ error: 'At least one objective is required to generate a step-by-step guide.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
    if (geminiKey && useWebSearch) {
      try {
        const geminiResult = await generateWithGeminiGrounded({
          ticket,
          objectives,
          resources,
          devices,
          serviceLogEvents,
          previousTickets,
          apiKey: geminiKey,
        });
        return res.status(200).json(geminiResult);
      } catch (gemErr) {
        console.warn('Gemini grounded guide generation failed, falling back to web search synthesis:', gemErr?.message);
      }
    }

    let webSources = [];
    const warnings = [];
    if (useWebSearch) {
      const queries = buildSearchQueries(
        objectives,
        resources,
        devices,
        ticket?.intake?.notes || ticket?.raw?.notes || ''
      );
      for (const q of queries) {
        try {
          const hits = await searchDuckDuckGo(q);
          webSources.push(...hits);
        } catch (err) {
          warnings.push(`Web search skipped for "${q}": ${err.message}`);
        }
      }

      // Also fetch any explicit URLs present in resources or notes
      const explicitUrls = extractUrls(
        [
          ticket?.intake?.notes || '',
          ...resources.map((r) => `${r.contactOrLocation || ''} ${r.notes || ''}`),
        ].join(' ')
      );
      for (const u of explicitUrls) {
        if (webSources.some((w) => w.url === u)) continue;
        try {
          const r = await fetch(u, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          if (r.ok) {
            const txt = stripHtmlTags(await r.text()).slice(0, 260);
            webSources.push({ title: u, url: u, snippet: txt, query: 'ticket-link' });
          }
        } catch {
          // ignore unreachable URL
        }
      }
    }

    const synthesized = synthesizeGuideDeterministically({
      ticket,
      objectives,
      resources,
      devices,
      serviceLogEvents,
      previousTickets,
      webSources,
    });
    synthesized.warnings.push(...warnings);

    return res.status(200).json(synthesized);
  } catch (err) {
    console.error('generate-guide error:', err);
    return res.status(500).json({ error: err.message || 'Failed to generate step-by-step guide' });
  }
}
