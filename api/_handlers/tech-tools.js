// Vercel Serverless Function: /api/tech-tools
// Authenticated REST endpoint exposing all 6th Sense Personal Tech Portal tools
// for Google Gemini / Vertex AI Extensions / Google Workspace Apps Script / automations.

import {
  authenticateTechRequest,
  createServerSupabase,
  getIntegrationHealth,
  getGeminiApiKey,
} from '../_lib/supabaseAdmin.js';
import { TOOL_DECLARATIONS, executeTechTool } from '../_lib/techTools.js';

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
      tools: TOOL_DECLARATIONS,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const toolName = String(req.query?.tool || body.tool || '').trim();
    const args = body.args !== undefined ? body.args : body;
    if (!toolName) {
      return res.status(400).json({
        error: 'Specify tool name via ?tool=<name> or body.tool.',
        availableTools: TOOL_DECLARATIONS.map((t) => t.name),
      });
    }

    const supabase = createServerSupabase(auth);
    const result = await executeTechTool(toolName, args, {
      supabase,
      geminiApiKey: getGeminiApiKey(),
    });

    return res.status(200).json({
      ok: true,
      tool: toolName,
      result,
    });
  } catch (err) {
    console.error('[tech-tools error]', err);
    return res.status(500).json({ error: err?.message || 'Tool execution failed' });
  }
}
