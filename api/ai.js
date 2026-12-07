import geminiAssistant from './_handlers/gemini-assistant.js';
import mcp from './_handlers/mcp.js';
import openapi from './_handlers/openapi.js';
import techTools from './_handlers/tech-tools.js';

const HANDLERS = {
  'gemini-assistant': geminiAssistant,
  mcp,
  openapi,
  'tech-tools': techTools,
};

export default async function handler(req, res) {
  const action = String(
    req.query?.action ||
      new URL(req.url || '/', 'http://localhost').searchParams.get('action') ||
      ''
  ).trim();
  const target = HANDLERS[action];
  if (!target) {
    return res.status(404).json({ error: `Unknown AI endpoint action: ${action || '(none)'}` });
  }
  return target(req, res);
}
