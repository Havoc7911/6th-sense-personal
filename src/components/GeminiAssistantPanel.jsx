import { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Send,
  Copy,
  Check,
  Download,
  RefreshCw,
  Terminal,
  Globe,
  Bot,
  CheckCircle,
  AlertTriangle,
  FileText,
  Key,
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import { fetchAllQuotes } from '../api/data';
import './PortalComponents.css';

const QUICK_PROMPTS = [
  'Give me a daily briefing of active tickets, pending info requests, and upcoming meetings.',
  'List all clients and check for any missing phone numbers or addresses.',
  'Schedule a Consult meeting on the active ticket and suggest next objectives.',
  'Create an objective, required resources, and link any relevant files on the active ticket.',
  'Summarize all attached files on the active ticket and log the summary to the Service Log.',
];

export default function GeminiAssistantPanel({
  tickets = [],
  selectedTicket = null,
  onDataMutated = null,
}) {
  const [subTab, setSubTab] = useState('assistant'); // 'assistant' | 'connect'
  const [activeTicketId, setActiveTicketId] = useState(selectedTicket?.id || '');
  const [messages, setMessages] = useState([
    {
      role: 'model',
      text: 'Hello Jonathan! I am your Google Gemini assistant connected directly to 6th Sense Personal. Ask me to review tickets, info requests, clients, or devices — or create meetings, log service events, attach/summarize files, and build objectives & resources.',
      actions: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (selectedTicket?.id) setActiveTicketId(selectedTicket.id);
  }, [selectedTicket?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const getAccessToken = async () => {
    const sb = getSupabase();
    if (!sb) return '';
    const { data } = await sb.auth.getSession();
    return data?.session?.access_token || '';
  };

  const checkEndpointHealth = async () => {
    setCheckingHealth(true);
    setHealthError('');
    try {
      const token = await getAccessToken();
      const resp = await fetch('/api/gemini-assistant', {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setHealthError(data?.error || `HTTP ${resp.status}`);
      } else {
        setHealth(data.health || null);
      }
    } catch (err) {
      setHealthError(err?.message || 'Could not reach /api/gemini-assistant');
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    checkEndpointHealth();
  }, []);

  const copyText = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 2000);
  };

  const activeTicketObj = tickets.find((t) => t.id === activeTicketId) || selectedTicket || null;

  const sendPrompt = async (promptText) => {
    const trimmed = String(promptText || input).trim();
    if (!trimmed || sending) return;

    const nextMessages = [...messages, { role: 'user', text: trimmed, actions: [] }];
    setMessages(nextMessages);
    if (!promptText) setInput('');
    setSending(true);

    try {
      const token = await getAccessToken();
      const resp = await fetch('/api/gemini-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          activeTicketId: activeTicketObj?.id || '',
          activeTicketCode: activeTicketObj?.ticket_code || activeTicketObj?.displayId || '',
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: `⚠ ${data?.error || `Request failed (HTTP ${resp.status})`}`,
            actions: [],
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: data.reply || 'Done.',
            actions: Array.isArray(data.actionsExecuted) ? data.actionsExecuted : [],
          },
        ]);
        if (data.mutated && onDataMutated) {
          onDataMutated();
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: `⚠ Network error: ${err?.message || 'Could not contact Gemini Assistant endpoint.'}`,
          actions: [],
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const buildLiveSnapshotMarkdown = async () => {
    let quotes = [];
    try {
      quotes = await fetchAllQuotes();
    } catch {
      quotes = [];
    }

    const lines = [
      '# 6th Sense Personal — Live Tech Portal Knowledge Snapshot',
      `Generated: ${new Date().toISOString()}`,
      '',
      `## Active & Recent Service Tickets (${tickets.length})`,
    ];

    tickets.forEach((t) => {
      const objs = t.intake?.rawIntake?.objectives || [];
      const resList = t.intake?.rawIntake?.resources || [];
      const devLines = t.intake?.rawIntake?.lines || [];
      lines.push(
        `- **${t.ticket_code || t.displayId}** | ${t.client} (${t.email}${t.phone ? `, ${t.phone}` : ''}) | Service: ${t.service} | Status: ${t.status} | Priority: ${t.priority} | Devices: ${devLines.length || 1} | Objectives: ${objs.length} | Resources: ${resList.length}`
      );
      if (t.address) lines.push(`  - Address: ${t.address}`);
      if (objs.length) {
        lines.push(`  - Objectives: ${objs.map((o) => `${o.code}: ${o.title} [${o.status}]`).join('; ')}`);
      }
      if (resList.length) {
        lines.push(`  - Resources: ${resList.map((r) => `${r.code}: ${r.name} [${r.status}]`).join('; ')}`);
      }
    });

    lines.push('', `## Information & Quote Requests (${quotes.length})`);
    quotes.forEach((q) => {
      lines.push(
        `- **${q.ticket_code || q.id}** | ${q.name} (${q.email}, ${q.phone || ''}) | Type: ${q.request_type} | Service: ${q.service || 'N/A'} | Status: ${q.status}${q.estimate_amount ? ` | Est: $${q.estimate_amount}` : ''}`
      );
      if (q.description) lines.push(`  - Notes: ${String(q.description).replace(/\s+/g, ' ').slice(0, 220)}`);
    });

    return lines.join('\n');
  };

  const handleDownloadSnapshot = async () => {
    setSnapshotLoading(true);
    try {
      const md = await buildLiveSnapshotMarkdown();
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `6th-sense-tech-snapshot-${new Date().toISOString().slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setSnapshotLoading(false);
    }
  };

  const handleCopySnapshot = async () => {
    setSnapshotLoading(true);
    try {
      const md = await buildLiveSnapshotMarkdown();
      copyText(md, 'snapshot');
    } finally {
      setSnapshotLoading(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://6th-sense-personal.vercel.app';
  const mcpUrl = `${origin}/api/mcp`;
  const openApiUrl = `${origin}/api/openapi`;
  const restToolsUrl = `${origin}/api/tech-tools`;

  const mcpClientConfig = JSON.stringify(
    {
      mcpServers: {
        '6th-sense-personal': {
          url: mcpUrl,
          headers: {
            Authorization: 'Bearer YOUR_TECH_MCP_API_KEY',
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="promotions-view animate-fade-in">
      <div className="tech-header mb-4">
        <div>
          <h2 className="flex items-center gap-2">
            <Sparkles size={24} style={{ color: '#60a5fa' }} /> Google Gemini AI &amp; Connectors
          </h2>
          <p className="text-muted text-sm">
            Let Google Gemini access &amp; manage tickets, info requests, clients, devices, meetings, service logs, objectives, resources, and files.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={`button small-btn ${subTab === 'assistant' ? '' : 'secondary'}`}
            onClick={() => setSubTab('assistant')}
          >
            <Bot size={15} /> Gemini AI Assistant
          </button>
          <button
            type="button"
            className={`button small-btn ${subTab === 'connect' ? '' : 'secondary'}`}
            onClick={() => setSubTab('connect')}
          >
            <Globe size={15} /> Connect External Gemini (MCP / OpenAPI)
          </button>
        </div>
      </div>

      {subTab === 'assistant' ? (
        <div className="glass-panel p-5" style={{ maxWidth: '960px' }}>
          <div className="flex justify-between items-center flex-wrap gap-3 mb-4 pb-3" style={{ borderBottom: '1px solid rgba(191,219,254,0.14)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <label className="text-xs text-muted" htmlFor="gemini-active-ticket">Active Ticket Context:</label>
              <select
                id="gemini-active-ticket"
                className="form-input text-xs"
                style={{ width: 'auto', minWidth: '240px' }}
                value={activeTicketId}
                onChange={(e) => setActiveTicketId(e.target.value)}
              >
                <option value="">All Tickets (Global Tech Portal Context)</option>
                {tickets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.ticket_code || t.displayId} — {t.client} ({t.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              {health && (
                <span className={`dev-badge ${health.hasGeminiKey ? 'emerald' : 'amber'}`} style={{ fontSize: '0.7rem' }}>
                  {health.hasGeminiKey ? '✔ Gemini API Ready' : '⚠ Set GEMINI_API_KEY in Vercel'}
                </span>
              )}
              <button type="button" className="button secondary small-btn" onClick={checkEndpointHealth} disabled={checkingHealth}>
                <RefreshCw size={12} /> {checkingHealth ? 'Checking...' : 'Check Status'}
              </button>
            </div>
          </div>

          {/* Quick Action Prompts */}
          <div className="flex flex-wrap gap-2 mb-4">
            {QUICK_PROMPTS.map((qp, idx) => (
              <button
                key={idx}
                type="button"
                className="slog-mini-btn"
                onClick={() => sendPrompt(qp)}
                disabled={sending}
                style={{ textAlign: 'left' }}
              >
                <Sparkles size={11} /> {qp}
              </button>
            ))}
          </div>

          {/* Chat Thread */}
          <div
            className="tech-msg-list mb-4"
            style={{
              maxHeight: '420px',
              overflowY: 'auto',
              padding: '0.75rem',
              background: 'rgba(8, 11, 18, 0.55)',
              borderRadius: '10px',
              border: '1px solid rgba(191,219,254,0.12)',
            }}
          >
            {messages.map((m, idx) => (
              <div key={idx} className={`message-bubble ${m.role === 'user' ? 'client' : 'tech'}`}>
                <div className="message-sender">
                  {m.role === 'user' ? 'Jonathan (Admin)' : 'Google Gemini (Live Tech Tools)'}
                </div>
                {Array.isArray(m.actions) && m.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {m.actions.map((act, aIdx) => (
                      <span
                        key={aIdx}
                        className={`dev-badge ${act.ok ? 'emerald' : 'amber'}`}
                        style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)' }}
                      >
                        {act.ok ? '✔' : '⚠'} {act.name}: {act.summary}
                      </span>
                    ))}
                  </div>
                )}
                <div className="message-text" style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
              </div>
            ))}
            {sending && (
              <div className="message-bubble tech">
                <div className="message-sender">Google Gemini</div>
                <div className="message-text text-muted">Querying Tech Portal tools &amp; synthesizing response...</div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt();
            }}
            className="message-input-area"
          >
            <input
              type="text"
              className="form-input chat-input"
              placeholder="Ask Gemini to create a meeting, log an event, summarize a file, add objectives/resources, or update client contacts..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <button type="submit" className="button square-btn" disabled={sending || !input.trim()}>
              <Send size={18} />
            </button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col gap-4" style={{ maxWidth: '920px' }}>
          {/* Server Environment Health */}
          <div className="glass-panel p-5">
            <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
              <h3 className="text-emerald-400 m-0 flex items-center gap-2" style={{ fontSize: '1rem' }}>
                <Key size={17} /> Vercel Server Environment Status
              </h3>
              <button type="button" className="button secondary small-btn" onClick={checkEndpointHealth} disabled={checkingHealth}>
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
            {healthError && (
              <div className="text-xs mb-3" style={{ color: '#fca5a5' }}>{healthError}</div>
            )}
            {health && (
              <div className="flex flex-wrap gap-2">
                <span className={`dev-badge ${health.hasGeminiKey ? 'emerald' : 'amber'}`}>
                  {health.hasGeminiKey ? <CheckCircle size={12} /> : <AlertTriangle size={12} />} GEMINI_API_KEY
                </span>
                <span className={`dev-badge ${health.hasServiceRoleKey ? 'emerald' : 'amber'}`}>
                  {health.hasServiceRoleKey ? <CheckCircle size={12} /> : <AlertTriangle size={12} />} SUPABASE_SERVICE_ROLE_KEY
                </span>
                <span className={`dev-badge ${health.hasMcpApiKey ? 'emerald' : 'amber'}`}>
                  {health.hasMcpApiKey ? <CheckCircle size={12} /> : <AlertTriangle size={12} />} TECH_MCP_API_KEY
                </span>
                <span className={`dev-badge ${health.hasResendKey ? 'emerald' : 'amber'}`}>
                  {health.hasResendKey ? <CheckCircle size={12} /> : <AlertTriangle size={12} />} RESEND_API_KEY
                </span>
              </div>
            )}
            <p className="text-xs text-muted mt-3 mb-0">
              In your Vercel Project Settings → Environment Variables, set <code>GEMINI_API_KEY</code>, <code>SUPABASE_URL</code>, <code>SUPABASE_SERVICE_ROLE_KEY</code>, and a strong random <code>TECH_MCP_API_KEY</code> so external Gemini tools and MCP clients can authenticate securely.
            </p>
          </div>

          {/* 1. Remote MCP Server (Gemini CLI / Antigravity / MCP Clients) */}
          <div className="glass-panel p-5">
            <h3 className="text-emerald-400 mb-1 flex items-center gap-2" style={{ fontSize: '1rem' }}>
              <Terminal size={17} /> Option 1: Remote MCP Server (Gemini CLI, Antigravity &amp; MCP Clients)
            </h3>
            <p className="text-xs text-muted mb-3">
              Connect Gemini CLI or any MCP-compatible assistant directly to your Vercel deployment with all 15 read/write tools and live resources (<code>sixth-sense://overview</code>, <code>tickets</code>, <code>info-requests</code>, <code>clients</code>, <code>meetings</code>).
            </p>
            <div className="flex items-center gap-2 flex-wrap mb-3">
              <code className="settings-cert-fingerprint" style={{ flex: 1 }}>{mcpUrl}</code>
              <button type="button" className="button secondary small-btn" onClick={() => copyText(mcpUrl, 'mcpUrl')}>
                {copiedId === 'mcpUrl' ? <Check size={13} /> : <Copy size={13} />} Copy URL
              </button>
            </div>
            <pre className="settings-cert-fingerprint" style={{ whiteSpace: 'pre-wrap', marginBottom: '0.6rem' }}>{mcpClientConfig}</pre>
            <button type="button" className="button secondary small-btn" onClick={() => copyText(mcpClientConfig, 'mcpJson')}>
              {copiedId === 'mcpJson' ? <Check size={13} /> : <Copy size={13} />} Copy MCP Config JSON
            </button>
          </div>

          {/* 2. OpenAPI 3.1 Spec (Vertex AI / Gemini Extensions / Google Workspace Apps Script) */}
          <div className="glass-panel p-5">
            <h3 className="text-emerald-400 mb-1 flex items-center gap-2" style={{ fontSize: '1rem' }}>
              <Globe size={17} /> Option 2: OpenAPI 3.1 Spec (Google AI Studio, Vertex AI &amp; Workspace Extensions)
            </h3>
            <p className="text-xs text-muted mb-3">
              Import this OpenAPI 3.1.0 schema into Google Vertex AI Agent Builder / Gemini Extensions or Google Apps Script with Bearer token authentication (<code>TECH_MCP_API_KEY</code>).
            </p>
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <code className="settings-cert-fingerprint" style={{ flex: 1 }}>OpenAPI Spec: {openApiUrl}</code>
                <button type="button" className="button secondary small-btn" onClick={() => copyText(openApiUrl, 'openApi')}>
                  {copiedId === 'openApi' ? <Check size={13} /> : <Copy size={13} />} Copy Spec URL
                </button>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <code className="settings-cert-fingerprint" style={{ flex: 1 }}>REST Tools Endpoint: {restToolsUrl}</code>
                <button type="button" className="button secondary small-btn" onClick={() => copyText(restToolsUrl, 'restTools')}>
                  {copiedId === 'restTools' ? <Check size={13} /> : <Copy size={13} />} Copy REST URL
                </button>
              </div>
            </div>
          </div>

          {/* 3. Google Gemini Web / Mobile App (Custom Gem Snapshot) */}
          <div className="glass-panel p-5">
            <h3 className="text-emerald-400 mb-1 flex items-center gap-2" style={{ fontSize: '1rem' }}>
              <FileText size={17} /> Option 3: Google Gemini App (Custom Gem Knowledge Export)
            </h3>
            <p className="text-xs text-muted mb-3">
              For the consumer Gemini web/mobile app (which cannot make live authenticated API calls directly), export a live Markdown snapshot of your tickets, info requests, clients, and devices to attach to a Custom Gem or chat.
            </p>
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="button small-btn" onClick={handleDownloadSnapshot} disabled={snapshotLoading}>
                <Download size={14} /> {snapshotLoading ? 'Preparing...' : 'Download Live Snapshot (.md)'}
              </button>
              <button type="button" className="button secondary small-btn" onClick={handleCopySnapshot} disabled={snapshotLoading}>
                {copiedId === 'snapshot' ? <Check size={14} /> : <Copy size={14} />} Copy Live Snapshot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
