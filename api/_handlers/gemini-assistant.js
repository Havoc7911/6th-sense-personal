// Vercel Serverless Function: /api/gemini-assistant
// Interactive Google Gemini assistant inside the Tech Admin Portal with live function-calling
// across tickets, info requests, clients, devices, meetings, events, objectives, resources, and files.

import {
  authenticateTechRequest,
  createServerSupabase,
  getIntegrationHealth,
  getGeminiApiKey,
  resolveGeminiModel,
} from '../_lib/supabaseAdmin.js';
import { TOOL_DECLARATIONS, executeTechTool } from '../_lib/techTools.js';

const MUTATING_TOOLS = new Set([
  'update_info_request',
  'upsert_client_contact',
  'create_meeting',
  'log_service_event',
  'create_objective',
  'create_resource',
  'attach_file_to_ticket',
  'link_file_to_resource',
]);

function summarizeToolResult(name, result) {
  if (!result || typeof result !== 'object') return 'Completed';
  if (name === 'list_tickets') return `Found ${result.count} ticket(s)`;
  if (name === 'get_ticket_details') return `Loaded ${result.ticket?.ticket_code || 'ticket'}`;
  if (name === 'list_info_requests') return `Found ${result.count} info request(s)`;
  if (name === 'list_clients') return `Found ${result.count} client(s)`;
  if (name === 'list_devices') return `Found ${result.count} device(s)`;
  if (name === 'list_upcoming_meetings') return `Found ${result.count} meeting(s)`;
  if (name === 'create_meeting') return `Scheduled meeting on ${result.ticket_code || 'ticket'}`;
  if (name === 'log_service_event') return `Logged event on ${result.ticket_code || 'ticket'}`;
  if (name === 'create_objective') return `Created ${result.objective?.code || 'objective'}`;
  if (name === 'create_resource') return `Created ${result.resource?.code || 'resource'}`;
  if (name === 'attach_file_to_ticket') return `Attached ${result.file?.file_name || 'file'}`;
  if (name === 'link_file_to_resource') return `Linked file to ${result.resource?.code || 'resource'}`;
  if (name === 'summarize_ticket_file') return `Summarized ${result.file_name || 'file'}`;
  if (name === 'upsert_client_contact') return `Saved contact for ${result.profile?.email || 'client'}`;
  return 'Completed';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const auth = await authenticateTechRequest(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      health: getIntegrationHealth(),
      toolCount: TOOL_DECLARATIONS.length,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const geminiApiKey = getGeminiApiKey();
  if (!geminiApiKey) {
    return res.status(400).json({
      error: 'GEMINI_API_KEY is not configured in Vercel environment variables.',
      health: getIntegrationHealth(),
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const {
      messages = [],
      activeTicketCode = '',
      activeTicketId = '',
      model: requestedModel = '',
    } = body;
    const model = resolveGeminiModel(requestedModel);

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Provide a non-empty messages array.' });
    }

    const supabase = createServerSupabase(auth);
    const todayIso = new Date().toISOString().slice(0, 10);

    const systemInstruction = [
      'You are the 6th Sense Personal Tech Admin AI Assistant running on Google Gemini for Jonathan McCulley.',
      `Today's date is ${todayIso}.`,
      'You have live read/write tool access to all 6th Sense Personal Tech Portal data: service tickets, information/quote requests, clients, devices, meetings/consults, service progress log events, consulting objectives, required resources, and uploaded files.',
      activeTicketCode || activeTicketId
        ? `Currently selected ticket in Tech Portal: ${activeTicketCode || ''} ${activeTicketId ? `(ID: ${activeTicketId})` : ''}. When the user says "this ticket", apply tools to this ticket.`
        : 'No specific ticket is currently highlighted in the UI; ask or search via list_tickets / list_clients as needed.',
      'Always use tools to inspect real database records rather than guessing. Confirm actions concisely and include ticket codes (e.g., 6SP-...) and codes (OBJ-#, RES-#) when reporting what you created or updated.',
    ].join('\n');

    const contents = messages.map((m) => ({
      role: m.role === 'model' || m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || m.content || '') }],
    }));

    const actionsExecuted = [];
    let mutated = false;
    let finalReply = '';

    for (let round = 0; round < 6; round++) {
      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
            generationConfig: { temperature: 0.25 },
          }),
        }
      );

      const gData = await geminiResp.json().catch(() => ({}));
      if (!geminiResp.ok) {
        throw new Error(gData?.error?.message || `Gemini API HTTP ${geminiResp.status}`);
      }

      const candidate = gData?.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      if (parts.length > 0) {
        contents.push({ role: 'model', parts });
      }

      const functionCalls = parts.filter((p) => p.functionCall);
      if (functionCalls.length === 0) {
        finalReply = parts
          .map((p) => p.text || '')
          .filter(Boolean)
          .join('\n')
          .trim();
        break;
      }

      const responseParts = [];
      for (const part of functionCalls) {
        const { name, args } = part.functionCall;
        let toolOutput;
        let ok = true;
        try {
          toolOutput = await executeTechTool(name, args || {}, {
            supabase,
            geminiApiKey,
          });
          if (MUTATING_TOOLS.has(name)) mutated = true;
        } catch (toolErr) {
          ok = false;
          toolOutput = { error: toolErr?.message || 'Tool execution failed' };
        }
        actionsExecuted.push({
          name,
          args: args || {},
          ok,
          summary: ok ? summarizeToolResult(name, toolOutput) : toolOutput.error,
        });
        responseParts.push({
          functionResponse: {
            name,
            response: ok ? toolOutput : { error: toolOutput.error },
          },
        });
      }

      contents.push({ role: 'user', parts: responseParts });
    }

    return res.status(200).json({
      reply: finalReply || 'Completed requested operations.',
      actionsExecuted,
      mutated,
      model,
    });
  } catch (err) {
    console.error('[gemini-assistant error]', err);
    return res.status(500).json({ error: err?.message || 'Gemini assistant failed' });
  }
}
