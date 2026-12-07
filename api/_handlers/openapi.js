// Vercel Serverless Function: /api/openapi
// Serves an OpenAPI 3.1.0 specification for all 6th Sense Personal Tech Portal tools,
// ready to import into Google Gemini / Vertex AI Extensions, Apps Script, or automation tools.

import { TOOL_DECLARATIONS } from '../_lib/techTools.js';

export default function handler(req, res) {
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

  const host = req.headers['x-forwarded-host'] || req.headers.host || '6th-sense-personal.vercel.app';
  const proto = req.headers['x-forwarded-proto'] || (String(host).includes('localhost') ? 'http' : 'https');
  const baseUrl = `${proto}://${host}`;

  const paths = {};
  TOOL_DECLARATIONS.forEach((tool) => {
    paths[`/api/tech-tools?tool=${tool.name}`] = {
      post: {
        operationId: tool.name,
        summary: tool.name.replace(/_/g, ' '),
        description: tool.description,
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: tool.parameters,
            },
          },
        },
        responses: {
          200: {
            description: 'Tool execution result',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    ok: { type: 'boolean' },
                    tool: { type: 'string' },
                    result: { type: 'object' },
                  },
                },
              },
            },
          },
          401: { description: 'Unauthorized' },
        },
      },
    };
  });

  return res.status(200).json({
    openapi: '3.1.0',
    info: {
      title: '6th Sense Personal — Tech Admin Portal Tools API',
      version: '1.0.0',
      description:
        'Secure Tech Portal API for Google Gemini & MCP integrations: read and manage service tickets, info requests, clients, devices, meetings, service log events, objectives, resources, and attached files.',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Use TECH_MCP_API_KEY or an authenticated Admin Supabase JWT.',
        },
      },
    },
    paths,
  });
}
