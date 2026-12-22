import { useState, useMemo } from 'react';
import {
  FileCheck, Calendar, Paperclip, Download, Printer, Eye, EyeOff,
  LayoutGrid, Table as TableIcon, CheckCircle, Sparkles,
  User, Shield, Phone, Key, AlertCircle, Wrench, Settings,
  DollarSign, Search, Camera, Tag, RefreshCw, Smartphone,
  Monitor, HardDrive, FileText, MessageSquare, Cpu, Pencil,
} from 'lucide-react';
import {
  getEventTypeConfig,
  getEventStatus,
  deriveCardHeadline,
  getMetadataChips,
  formatEntryDateTime,
  isEventIncludedInSummary,
  parseMultiLevelBullets,
  stripLegacyPrefixes,
} from '../lib/serviceLogSchema';
import '../components/PortalComponents.css';

const STORAGE_KEY = '6s_client_slog_view';
const SENSITIVE_LABELS = new Set(['Password/PIN', 'Security PIN']);

function renderEventIcon(iconKey, size = 13) {
  switch (iconKey) {
    case 'user': return <User size={size} />;
    case 'shield': return <Shield size={size} />;
    case 'phone': return <Phone size={size} />;
    case 'key': return <Key size={size} />;
    case 'alert': return <AlertCircle size={size} />;
    case 'check': return <CheckCircle size={size} />;
    case 'wrench': return <Wrench size={size} />;
    case 'settings': return <Settings size={size} />;
    case 'sparkles': return <Sparkles size={size} />;
    case 'dollar': return <DollarSign size={size} />;
    case 'search': return <Search size={size} />;
    case 'camera': return <Camera size={size} />;
    case 'refresh': return <RefreshCw size={size} />;
    case 'smartphone': return <Smartphone size={size} />;
    case 'monitor': return <Monitor size={size} />;
    case 'harddrive': return <HardDrive size={size} />;
    case 'message': return <MessageSquare size={size} />;
    case 'cpu': return <Cpu size={size} />;
    case 'pencil': return <Pencil size={size} />;
    case 'tag': return <Tag size={size} />;
    default: return <FileText size={size} />;
  }
}

function BulletTree({ text }) {
  const tree = useMemo(() => parseMultiLevelBullets(text), [text]);
  if (!tree.length) return null;

  return (
    <ul className="slog-bullets-l1">
      {tree.map((l1, i) => (
        <li key={i}>
          <span>{l1.text}</span>
          {l1.children.length > 0 && (
            <ul className="slog-bullets-l2">
              {l1.children.map((l2, j) => (
                <li key={j}>
                  <span>{l2.text}</span>
                  {l2.children.length > 0 && (
                    <ul className="slog-bullets-l3">
                      {l2.children.map((l3, k) => (
                        <li key={k}>{l3.text}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function parseLegacySummarySections(summaryText = '') {
  const raw = String(summaryText || '').trim();
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const sections = [];
  let current = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const headingMatch = trimmed.match(/^(?:---\s*)?([A-Za-z0-9 /&'()-]{3,50})(?:\s*---|:)$/);
    if (headingMatch && !trimmed.startsWith('-') && !trimmed.startsWith('•')) {
      current = { title: headingMatch[1].trim(), items: [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { title: 'Service Summary', items: [] };
      sections.push(current);
    }
    current.items.push(line);
  }

  return sections.map((sec, idx) => ({
    id: `legacy-sec-${idx}`,
    event_type: /recommend/i.test(sec.title)
      ? 'Recommendations'
      : /outcome|resolution|result/i.test(sec.title)
        ? 'Outcome'
        : /issue|problem|found/i.test(sec.title)
          ? 'Issue Found'
          : 'Note',
    headline: sec.title,
    note: sec.items.join('\n'),
    status: 'Logged',
    isLegacy: true,
    created_at: null,
    metadata: {},
  }));
}

export default function ClientServiceLogView({
  ticket,
  events = [],
  onPrintSummary = null,
}) {
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'summary' | 'resolved'
  const [revealPins, setRevealPins] = useState(false);

  const changeViewMode = (mode) => {
    setViewMode(mode);
    try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* ignore */ }
  };

  const normalizedEntries = useMemo(() => {
    if (Array.isArray(events) && events.length > 0) return events;
    return parseLegacySummarySections(ticket?.summary);
  }, [events, ticket?.summary]);

  const outcomeEvents = useMemo(
    () => events.filter((e) => e.event_type === 'Outcome' || e.event_type === 'Resolution'),
    [events]
  );
  const recEvents = useMemo(
    () => events.filter((e) => e.event_type === 'Recommendations'),
    [events]
  );

  const hasSensitiveChips = useMemo(
    () => events.some((ev) => getMetadataChips(ev).some((c) => SENSITIVE_LABELS.has(c.label))),
    [events]
  );

  const filteredEntries = useMemo(() => {
    if (filterMode === 'summary') {
      const flagged = normalizedEntries.filter((ev) => ev.isLegacy || isEventIncludedInSummary(ev));
      return flagged.length > 0 ? flagged : normalizedEntries;
    }
    if (filterMode === 'resolved') {
      return normalizedEntries.filter((ev) => {
        const st = String(getEventStatus(ev) || ev.status || '').toLowerCase();
        return ['completed', 'resolved', 'successful', 'confirmed', 'paid', 'authorized'].includes(st)
          || ['Outcome', 'Resolution'].includes(ev.event_type);
      });
    }
    return normalizedEntries;
  }, [normalizedEntries, filterMode]);

  const formatChipValue = (chip) => {
    if (SENSITIVE_LABELS.has(chip.label) && !revealPins) {
      return '••••••••';
    }
    return chip.value;
  };

  const getBodyText = (ev) => {
    if (ev.isLegacy) return ev.note || '';
    const hasMetaNotes = Boolean(ev.metadata?.notes && String(ev.metadata.notes).trim());
    const nonMetaKeys = Object.keys(ev.metadata || {}).filter(
      (k) => ![
        'includeInSummary', 'entryDate', 'entryTime', 'attachments', 'dateTime', 'links',
        'sendToClientSms', 'smsSent', 'smsInbound', 'smsDeliveryStatus', 'smsMessageId',
        'smsSid', 'smsProvider', 'smsSentAt', 'smsTo', 'smsFrom', 'smsHasIcs',
        'smsAttachmentCount', 'smsCustomBody', 'smsError', 'direction', 'linkedResourceCode',
      ].includes(k)
    );
    if (hasMetaNotes) return ev.metadata.notes;
    return nonMetaKeys.length > 0 ? '' : stripLegacyPrefixes(ev.note || '');
  };

  return (
    <div className="p-6 glass-panel client-slog-panel" style={{ borderRadius: '12px' }}>
      <div className="client-panel-header-row">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold m-0">
            <FileCheck size={20} style={{ color: 'var(--primary)' }} /> Service Log Summary
            <span className="dev-badge blue" style={{ fontSize: '0.7rem' }}>
              {normalizedEntries.length}
            </span>
          </h3>
          <div className="client-live-sync-note">
            <span className="client-live-dot pulse-beacon" />
            <span>
              {events.length > 0
                ? 'Live status updates sync automatically in real time'
                : ticket?.summary
                  ? 'Structured from completed service summary'
                  : 'Real-time updates will appear here as work progresses'}
            </span>
          </div>
        </div>

        <div className="client-panel-controls">
          <div className="client-view-toggle" role="group" aria-label="Service log view mode">
            <button
              type="button"
              className={`client-view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => changeViewMode('cards')}
            >
              <LayoutGrid size={13} /> Cards
            </button>
            <button
              type="button"
              className={`client-view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => changeViewMode('table')}
            >
              <TableIcon size={13} /> Table
            </button>
          </div>

          {hasSensitiveChips && (
            <button
              type="button"
              className="button secondary small-btn"
              style={{ fontSize: '0.74rem', padding: '0.35rem 0.7rem' }}
              onClick={() => setRevealPins((v) => !v)}
            >
              {revealPins ? <EyeOff size={13} /> : <Eye size={13} />}
              {revealPins ? 'Hide PINs' : 'Show PINs'}
            </button>
          )}

          {onPrintSummary && (events.length > 0 || ticket?.summary) && (
            <button
              type="button"
              className="button secondary small-btn"
              style={{ fontSize: '0.74rem', padding: '0.35rem 0.7rem' }}
              onClick={onPrintSummary}
            >
              <Printer size={13} /> Print Summary
            </button>
          )}
        </div>
      </div>

      {/* Top Outcome / Recommendations Highlight Cards (matching printed summary standard) */}
      {(outcomeEvents.length > 0 || recEvents.length > 0) && (
        <div className="client-slog-highlights">
          {outcomeEvents.length > 0 && (
            <div className="client-slog-highlight-card outcome">
              <div className="client-slog-highlight-title">
                <CheckCircle size={14} /> Outcome &amp; Resolution
              </div>
              {outcomeEvents.map((ev) => (
                <div key={ev.id} className="client-slog-highlight-body">
                  {deriveCardHeadline(ev) && (
                    <strong>{deriveCardHeadline(ev)}</strong>
                  )}
                  <BulletTree text={getBodyText(ev) || ev.note || ''} />
                </div>
              ))}
            </div>
          )}
          {recEvents.length > 0 && (
            <div className="client-slog-highlight-card recs">
              <div className="client-slog-highlight-title">
                <Sparkles size={14} /> Recommendations &amp; Next Steps
              </div>
              {recEvents.map((ev) => (
                <div key={ev.id} className="client-slog-highlight-body">
                  {deriveCardHeadline(ev) && (
                    <strong>{deriveCardHeadline(ev)}</strong>
                  )}
                  <BulletTree text={getBodyText(ev) || ev.note || ''} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter Pills */}
      {normalizedEntries.length > 0 && (
        <div className="slog-toolbar" style={{ marginTop: '0.85rem' }}>
          <div className="slog-filter-pills">
            <button
              type="button"
              className={`slog-pill-btn ${filterMode === 'all' ? 'active' : ''}`}
              onClick={() => setFilterMode('all')}
            >
              All Updates ({normalizedEntries.length})
            </button>
            <button
              type="button"
              className={`slog-pill-btn ${filterMode === 'summary' ? 'active' : ''}`}
              onClick={() => setFilterMode('summary')}
            >
              Summary Highlights ({normalizedEntries.filter((e) => e.isLegacy || isEventIncludedInSummary(e)).length})
            </button>
            <button
              type="button"
              className={`slog-pill-btn ${filterMode === 'resolved' ? 'active' : ''}`}
              onClick={() => setFilterMode('resolved')}
            >
              Completed / Resolved
            </button>
          </div>
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="client-empty-box">
          {normalizedEntries.length === 0
            ? 'No service log entries have been posted yet. Updates, milestones, and completion summaries will appear here in real time.'
            : 'No log entries match the selected filter.'}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="slog-list" style={{ marginBottom: 0 }}>
          {filteredEntries.map((ev) => {
            const cfg = getEventTypeConfig(ev.event_type);
            const status = ev.isLegacy ? ev.status : getEventStatus(ev);
            const headline = ev.isLegacy ? ev.headline : deriveCardHeadline(ev);
            const chips = ev.isLegacy ? [] : getMetadataChips(ev);
            const bodyText = getBodyText(ev);
            const transcriptText = ev.metadata?.transcriptText || '';
            const transcriptFile = ev.metadata?.transcriptFile;
            const entryAttachments = Array.isArray(ev.metadata?.attachments) ? ev.metadata.attachments : [];
            const displayDateTime = ev.isLegacy
              ? (ticket?.updated_at || ticket?.created_at ? new Date(ticket.updated_at || ticket.created_at).toLocaleDateString() : '')
              : formatEntryDateTime(
                  ev.metadata?.entryDate,
                  ev.metadata?.entryTime,
                  ev.metadata?.dateTime,
                  ev.created_at
                );

            return (
              <div
                key={ev.id}
                className="slog-card"
                style={{
                  background: cfg.bg,
                  borderColor: cfg.border,
                  borderLeftColor: cfg.color,
                }}
              >
                <div className="slog-card-main">
                  <div className="slog-header-row">
                    <span
                      className="slog-type-pill"
                      style={{
                        color: cfg.color,
                        background: 'rgba(0, 0, 0, 0.35)',
                        borderColor: cfg.border,
                      }}
                    >
                      {renderEventIcon(cfg.icon, 13)}
                      {ev.event_type}
                    </span>
                    {headline && <span className="slog-entry-title">{headline}</span>}
                    {displayDateTime && (
                      <span className="slog-date-badge">
                        <Calendar size={11} />
                        {displayDateTime}
                      </span>
                    )}
                  </div>

                  {chips.length > 0 && (
                    <div className="slog-meta-chips">
                      {chips.map((c, idx) => (
                        <span key={idx} className="slog-chip">
                          <strong>{c.label}:</strong> {formatChipValue(c)}
                        </span>
                      ))}
                    </div>
                  )}

                  {bodyText && <BulletTree text={bodyText} />}

                  {(entryAttachments.length > 0 || transcriptFile?.fileName) && (
                    <div style={{ marginTop: '0.55rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {entryAttachments.map((att, aIdx) => (
                        <span key={`${att.id || att.fileName}-${aIdx}`} className="dev-badge blue" style={{ fontSize: '0.72rem' }}>
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                          >
                            <Paperclip size={11} /> {att.fileName || 'Attachment'}
                          </a>
                          {att.url && (
                            <a
                              href={att.url}
                              download={att.fileName || 'Attachment'}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#FB923C', marginLeft: '0.2rem', display: 'inline-flex' }}
                              title={`Download ${att.fileName}`}
                            >
                              <Download size={11} />
                            </a>
                          )}
                        </span>
                      ))}
                      {transcriptFile?.fileName && (
                        <a
                          href={transcriptFile.url}
                          target="_blank"
                          rel="noreferrer"
                          className="dev-badge blue"
                          style={{ textDecoration: 'none', fontSize: '0.72rem' }}
                        >
                          <Paperclip size={11} /> Transcript: {transcriptFile.fileName}
                        </a>
                      )}
                    </div>
                  )}

                  {transcriptText && (
                    <div className="slog-transcript-box">
                      <strong style={{ color: '#94a3b8', display: 'block', marginBottom: '0.2rem', fontSize: '0.68rem', textTransform: 'uppercase' }}>
                        Transcript / Summary
                      </strong>
                      {transcriptText}
                    </div>
                  )}
                </div>

                <div className="slog-card-aside" style={{ minWidth: 'auto', justifyContent: 'flex-start' }}>
                  <div className="slog-aside-tags">
                    {status && (
                      <span className={`status-badge event-status-${String(status).toLowerCase().replace(/\s+/g, '-')}`}>
                        {status}
                      </span>
                    )}
                    {!ev.isLegacy && isEventIncludedInSummary(ev) && (
                      <span className="summary-indicator-badge">
                        Summary
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="dev-table-wrap">
          <table className="dev-spec-table client-slog-table">
            <thead>
              <tr>
                <th style={{ whiteSpace: 'nowrap' }}>Date / Time</th>
                <th style={{ whiteSpace: 'nowrap' }}>Category</th>
                <th>Details &amp; Notes</th>
                <th style={{ whiteSpace: 'nowrap' }}>Status</th>
                <th style={{ whiteSpace: 'nowrap' }}>Attachments</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.map((ev) => {
                const cfg = getEventTypeConfig(ev.event_type);
                const status = ev.isLegacy ? ev.status : getEventStatus(ev);
                const headline = ev.isLegacy ? ev.headline : deriveCardHeadline(ev);
                const chips = ev.isLegacy ? [] : getMetadataChips(ev);
                const bodyText = getBodyText(ev);
                const entryAttachments = Array.isArray(ev.metadata?.attachments) ? ev.metadata.attachments : [];
                const displayDateTime = ev.isLegacy
                  ? (ticket?.updated_at || ticket?.created_at ? new Date(ticket.updated_at || ticket.created_at).toLocaleDateString() : '—')
                  : formatEntryDateTime(
                      ev.metadata?.entryDate,
                      ev.metadata?.entryTime,
                      ev.metadata?.dateTime,
                      ev.created_at
                    ) || '—';

                return (
                  <tr key={ev.id}>
                    <td className="monospace" style={{ fontSize: '0.75rem', whiteSpace: 'nowrap', color: '#94A3B8', verticalAlign: 'top' }}>
                      {displayDateTime}
                    </td>
                    <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                      <span
                        className="slog-type-pill"
                        style={{
                          color: cfg.color,
                          background: 'rgba(0, 0, 0, 0.3)',
                          borderColor: cfg.border,
                          fontSize: '0.68rem',
                        }}
                      >
                        {renderEventIcon(cfg.icon, 11)}
                        {ev.event_type}
                      </span>
                    </td>
                    <td style={{ verticalAlign: 'top' }}>
                      {headline && <div style={{ fontWeight: 700, color: '#F8FAFC', marginBottom: '0.25rem' }}>{headline}</div>}
                      {chips.length > 0 && (
                        <div className="slog-meta-chips" style={{ marginBottom: bodyText ? '0.35rem' : 0 }}>
                          {chips.map((c, idx) => (
                            <span key={idx} className="slog-chip" style={{ fontSize: '0.7rem' }}>
                              <strong>{c.label}:</strong> {formatChipValue(c)}
                            </span>
                          ))}
                        </div>
                      )}
                      {bodyText && <BulletTree text={bodyText} />}
                    </td>
                    <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                      {status ? (
                        <span className={`status-badge event-status-${String(status).toLowerCase().replace(/\s+/g, '-')}`} style={{ fontSize: '0.7rem', padding: '0.2rem 0.55rem' }}>
                          {status}
                        </span>
                      ) : '—'}
                    </td>
                    <td style={{ verticalAlign: 'top' }}>
                      {entryAttachments.length === 0 ? (
                        <span className="text-muted text-xs">—</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                          {entryAttachments.map((att, aIdx) => (
                            <a
                              key={`${att.id || att.fileName}-${aIdx}`}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="dev-badge blue"
                              style={{ textDecoration: 'none', fontSize: '0.68rem' }}
                            >
                              <Paperclip size={10} /> {att.fileName || 'File'}
                            </a>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
