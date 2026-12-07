// Vercel Serverless Function: /api/mcp
// Remote Streamable HTTP Model Context Protocol (MCP) server exposing 6th Sense Personal
// Tech Portal tickets, info requests, clients, devices, meetings, events, objectives, resources, and files.

import {
  authenticateTechRequest,
  createServerSupabase,
  getIntegrationHealth,
  getGeminiApiKey,
} from '../_lib/supabaseAdmin.js';
import { TOOL_DECLARATIONS, executeTechTool } from '../_lib/techTools.js';

const PROTOCOL_VERSION = '2024-11-05';

const MCP_RESOURCES = [
  {
    uri: 'sixth-sense://overview',
    name: 'Tech Portal Overview Snapshot',
    description: 'Live summary of active tickets, info requests, clients, and upcoming meetings.',
    mimeType: 'application/json',
  },
  {
    uri: 'sixth-sense://tickets',
    name: 'All Service Tickets',
    description: 'Live list of service tickets with status, priority, client, and counts.',
    mimeType: 'application/json',
  },
  {
    uri: 'sixth-sense://info-requests',
    name: 'Information & Quote Requests',
    description: 'Live list of website quote and info requests.',
    mimeType: 'application/json',
  },
  {
    uri: 'sixth-sense://clients',
    name: 'Client Directory',
    description: 'Aggregated client contact directory across profiles, tickets, and quotes.',
    mimeType: 'application/json',
  },
  {
    uri: 'sixth-sense://meetings',
    name: 'Scheduled Meetings & Consults',
    description: 'Scheduled Meeting and Consult entries from ticket service logs.',
    mimeType: 'application/json',
  },
];

function setCors(res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
}

function jsonRpcResult(id, result) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function jsonRpcError(id, code, message, data = undefined) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, ...(data !== undefined ? { data } : {}) },
  };
}

export default async function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      name: '6th-sense-personal-tech',
      version: '1.0.0',
      protocol: 'MCP Streamable HTTP (JSON-RPC 2.0)',
      protocolVersion: PROTOCOL_VERSION,
      toolCount: TOOL_DECLARATIONS.length,
      tools: TOOL_DECLARATIONS.map((t) => t.name),
      resources: MCP_RESOURCES.map((r) => r.uri),
      health: getIntegrationHealth(),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = await authenticateTechRequest(req);
  if (!auth.ok) {
    return res.status(auth.status).json(jsonRpcError(null, -32001, auth.error));
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.status(400).json(jsonRpcError(null, -32700, 'Invalid JSON payload'));
  }

  const { id, method, params = {} } = body;

  if (method === 'initialize') {
    return res.status(200).json(
      jsonRpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: {
          name: '6th-sense-personal-tech',
          version: '1.0.0',
        },
      })
    );
  }

  if (method === 'notifications/initialized') {
    return res.status(200).json(jsonRpcResult(id, {}));
  }

  if (method === 'ping') {
    return res.status(200).json(jsonRpcResult(id, {}));
  }

  if (method === 'tools/list') {
    return res.status(200).json(
      jsonRpcResult(id, {
        tools: TOOL_DECLARATIONS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.parameters,
        })),
      })
    );
  }

  if (method === 'resources/list') {
    return res.status(200).json(jsonRpcResult(id, { resources: MCP_RESOURCES }));
  }

  let supabase;
  try {
    supabase = createServerSupabase(auth);
  } catch (cfgErr) {
    return res.status(500).json(jsonRpcError(id, -32603, cfgErr?.message || 'Supabase config error'));
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    if (!toolName) {
      return res.status(400).json(jsonRpcError(id, -32602, 'Missing tool name'));
    }
    try {
      const output = await executeTechTool(toolName, toolArgs, {
        supabase,
        geminiApiKey: getGeminiApiKey(),
      });
      return res.status(200).json(
        jsonRpcResult(id, {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
          isError: false,
        })
      );
    } catch (err) {
      return res.status(200).json(
        jsonRpcResult(id, {
          content: [{ type: 'text', text: `Tool error (${toolName}): ${err?.message || 'Execution failed'}` }],
          isError: true,
        })
      );
    }
  }

  if (method === 'resources/read') {
    const uri = String(params?.uri || '');
    try {
      let data;
      if (uri === 'sixth-sense://overview') {
        const [tickets, requests, clients, meetings] = await Promise.all([
          executeTechTool('list_tickets', { limit: 50 }, { supabase }),
          executeTechTool('list_info_requests', { limit: 50 }, { supabase }),
          executeTechTool('list_clients', { limit: 100 }, { supabase }),
          executeTechTool('list_upcoming_meetings', { limit: 30 }, { supabase }),
        ]);
        data = { generatedAt: new Date().toISOString(), tickets, requests, clients, meetings };
      } else if (uri === 'sixth-sense://tickets') {
        data = await executeTechTool('list_tickets', { limit: 100 }, { supabase });
      } else if (uri === 'sixth-sense://info-requests') {
        data = await executeTechTool('list_info_requests', { limit: 100 }, { supabase });
      } else if (uri === 'sixth-sense://clients') {
        data = await executeTechTool('list_clients', { limit: 200 }, { supabase });
      } else if (uri === 'sixth-sense://meetings') {
        data = await executeTechTool('list_upcoming_meetings', { limit: 50 }, { supabase });
      } else {
        return res.status(404).json(jsonRpcError(id, -32602, `Unknown resource URI: ${uri}`));
      }

      return res.status(200).json(
        jsonRpcResult(id, {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(data, null, 2),
            },
          ],
        })
      );
    } catch (err) {
      return res.status(500).json(jsonRpcError(id, -32603, err?.message || 'Could not read resource'));
    }
  }

  return res.status(400).json(jsonRpcError(id, -32601, `Method not found: ${method}`));
}
