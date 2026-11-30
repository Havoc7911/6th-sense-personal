import { useState, useMemo } from 'react';
import {
  Clock, Plus, Pencil, Trash2, ChevronDown, ChevronUp, Paperclip,
  User, Shield, Phone, Key, AlertCircle, CheckCircle, Wrench, Settings,
  Sparkles, DollarSign, Search, Camera, Tag, RefreshCw, Smartphone, Monitor, HardDrive, FileText, MessageSquare, Cpu,
} from 'lucide-react';
import {
  EVENT_TYPES,
  EVENT_STATUSES,
  getEventTypeConfig,
  stripLegacyPrefixes,
  isEventIncludedInSummary,
  getEventStatus,
  buildReadableNote,
  collectKnownAccounts,
} from '../lib/serviceLogSchema';
import { insertTicketEvent, updateTicketEvent, deleteTicketEvent, uploadTicketFile } from '../api/data';
import './PortalComponents.css';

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

function buildDefaultMeta(eventType) {
  const cfg = getEventTypeConfig(eventType);
  const meta = {};
  cfg.fields.forEach((f) => {
    if (f.defaultValue !== undefined) meta[f.key] = f.defaultValue;
    else if (f.type === 'checkbox') meta[f.key] = false;
    else meta[f.key] = '';
  });
  return meta;
}

/**
 * Parse lines of text into a nested 3-level bullet tree for structured display.
 */
function parseMultiLevelBullets(text) {
  const raw = stripLegacyPrefixes(text);
  if (!raw) return [];

  // Split lines; if a legacy single line uses " | " separators, expand into bullets
  let lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 1 && lines[0].includes(' | ')) {
    lines = lines[0].split(/\s*\|\s*/).map((s) => `- ${s.trim()}`);
  }

  const root = [];
  let lastL1 = null;
  let lastL2 = null;

  lines.forEach((line) => {
    const leadingSpaces = (line.match(/^(\s*)/)?.[1] || '').replace(/\t/g, '  ').length;
    const isDoubleDash = /^\s*--\s+/.test(line);
    const cleaned = line
      .replace(/^\s*--\s+/, '')
      .replace(/^\s*[-*•]\s+/, '')
      .trim();
    if (!cleaned) return;

    if ((leadingSpaces >= 4 || /^\s{4,}[-*•]/.test(line)) && lastL2) {
      lastL2.children.push({ text: cleaned, children: [] });
    } else if ((leadingSpaces >= 2 || isDoubleDash) && lastL1) {
      const node = { text: cleaned, children: [] };
      lastL1.children.push(node);
      lastL2 = node;
    } else {
      const node = { text: cleaned, children: [] };
      root.push(node);
      lastL1 = node;
      lastL2 = null;
    }
  });

  return root;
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

function deriveCardHeadline(ev) {
  const m = ev.metadata || {};
  switch (ev.event_type) {
    case 'Account':
      return m.appSite ? `${m.appSite}${m.accountStatus ? ` (${m.accountStatus})` : ''}` : null;
    case 'Credentials':
      return m.accountName || (m.userId ? `Credentials for ${m.userId}` : null);
    case 'Communication':
      return [m.contactMethod, m.contactTarget].filter(Boolean).join(' — ') || null;
    case 'Advocacy':
      return [m.actionType, m.organization].filter(Boolean).join(' — ') || null;
    case 'Outcome':
      return m.headline || null;
    case 'Resolution':
      return m.issueResolved || null;
    case 'Recommendations':
      return m.recommendation || null;
    case 'Issue Found':
      return m.issueTitle || null;
    case 'App':
      return [m.action, m.appName].filter(Boolean).join(': ') || null;
    case 'Mobile Service':
      return [m.action, m.carrier].filter(Boolean).join(' — ') || null;
    case 'Part Used':
      return m.partName || null;
    case 'Cost Savings':
      return m.programOrPlan || null;
    case 'Client Authorization':
      return m.authScope || null;
    default:
      return m.subject || m.topic || m.area || m.target || m.label || null;
  }
}

function getMetadataChips(ev) {
  const m = ev.metadata || {};
  const chips = [];
  const push = (label, val) => {
    if (val !== undefined && val !== null && val !== '' && val !== false) {
      chips.push({ label, value: val === true ? 'Yes' : String(val) });
    }
  };

  if (ev.event_type === 'Account') {
    push('Status', m.accountStatus);
    push('User ID', m.userId);
    push('Password/PIN', m.password);
    push('Recovery', m.recoveryInfo);
    if (m.requires2FA) push('2FA', 'Required');
  } else if (ev.event_type === 'Credentials') {
    push('Action', m.action);
    push('User ID', m.userId);
    push('Password/PIN', m.password);
    if (m.requires2FA) push('2FA', 'Required');
  } else if (ev.event_type === 'Communication') {
    push('Agent', [m.agentType, m.agentRef].filter(Boolean).join(' • '));
    push('Other Parties', m.otherParties);
    push('Outcome', m.communicationSuccessful ? `Successful: ${m.communicationSuccessful}` : '');
    if (m.dateTime) push('When', m.dateTime.replace('T', ' '));
  } else if (ev.event_type === 'Advocacy') {
    push('Auth Basis', m.authorizationBasis);
    push('Ref / Case #', m.referenceNumber);
    push('Parties', m.partiesPresent);
    if (m.dateTime) push('When', m.dateTime.replace('T', ' '));
  } else {
    const cfg = getEventTypeConfig(ev.event_type);
    cfg.fields.forEach((f) => {
      if (f.type === 'textarea' || f.type === 'file') return;
      if (['subject', 'topic', 'area', 'target', 'label', 'headline', 'issueResolved', 'recommendation', 'issueTitle', 'appName', 'partName', 'programOrPlan', 'authScope'].includes(f.key)) {
        return;
      }
      push(f.label, m[f.key]);
    });
  }

  return chips;
}

function DynamicFieldsForm({
  eventType,
  meta,
  onMetaChange,
  knownAccounts,
  ticketId,
  onStatusSuggest,
  onFileUploaded,
}) {
  const cfg = getEventTypeConfig(eventType);
  const [uploadingTranscript, setUploadingTranscript] = useState(false);

  const showAccountPicker =
    eventType === 'Credentials' ||
    (eventType === 'Account' && meta.accountStatus && meta.accountStatus !== 'New');

  const handlePickAccount = (key) => {
    const acc = knownAccounts.find((a) => a.key === key);
    if (!acc) return;
    if (eventType === 'Credentials') {
      onMetaChange({
        ...meta,
        selectedAccountKey: key,
        accountName: acc.appSite,
        userId: acc.userId,
        password: acc.password || meta.password || '',
        requires2FA: acc.requires2FA,
        notes: meta.notes || acc.notes || '',
      });
    } else if (eventType === 'Account') {
      onMetaChange({
        ...meta,
        selectedAccountKey: key,
        appSite: acc.appSite,
        userId: acc.userId,
        password: acc.password || meta.password || '',
        requires2FA: acc.requires2FA,
        notes: meta.notes || acc.notes || '',
      });
    }
  };

  const handleTranscriptFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !ticketId) return;
    setUploadingTranscript(true);
    try {
      const uploaded = await uploadTicketFile(ticketId, file);
      onMetaChange({
        ...meta,
        transcriptFile: { fileName: uploaded.file_name, url: uploaded.storage_path },
      });
      if (onFileUploaded) onFileUploaded();
    } catch (err) {
      alert(err.message || 'Could not upload transcript file');
    } finally {
      setUploadingTranscript(false);
    }
  };

  const insertBullet = (fieldKey, prefix) => {
    const cur = meta[fieldKey] || '';
    const next = cur ? `${cur.replace(/\s*$/, '')}\n${prefix}` : prefix;
    onMetaChange({ ...meta, [fieldKey]: next });
  };

  return (
    <div className="slog-composer-grid">
      {showAccountPicker && (
        <div className="slog-account-picker slog-span-full">
          <label className="form-label text-xs" style={{ color: '#38bdf8', fontWeight: 700, marginBottom: '0.35rem' }}>
            {eventType === 'Credentials'
              ? 'Select Existing Account / Credential to Update (optional)'
              : 'Select Existing Account from Profile / Ticket'}
          </label>
          {knownAccounts.length === 0 ? (
            <p className="text-muted text-xs" style={{ margin: 0 }}>
              No existing accounts found on this ticket or client profile yet. Enter details below.
            </p>
          ) : (
            <select
              className="form-input text-xs"
              value={meta.selectedAccountKey || ''}
              onChange={(e) => handlePickAccount(e.target.value)}
            >
              <option value="">-- Choose a previously listed account to pre-fill --</option>
              {knownAccounts.map((acc) => (
                <option key={acc.key} value={acc.key}>{acc.label}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {cfg.fields.map((field) => {
        const label = field.getLabel ? field.getLabel(meta) : field.label;
        const placeholder = field.getPlaceholder ? field.getPlaceholder(meta) : field.placeholder;

        if (field.type === 'checkbox') {
          return (
            <div key={field.key} className="form-group slog-span-full" style={{ marginBottom: 0 }}>
              <label className="checkbox-label text-xs" style={{ gap: '0.5rem' }}>
                <input
                  type="checkbox"
                  checked={!!meta[field.key]}
                  onChange={(e) => onMetaChange({ ...meta, [field.key]: e.target.checked })}
                  style={{ width: '16px', height: '16px' }}
                />
                <span>{label}</span>
              </label>
            </div>
          );
        }

        if (field.type === 'file') {
          return (
            <div key={field.key} className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">{label}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <label className="button secondary small-btn" style={{ cursor: 'pointer', padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}>
                  <Paperclip size={13} style={{ marginRight: '0.3rem' }} />
                  {uploadingTranscript ? 'Uploading...' : (meta.transcriptFile?.fileName ? 'Replace File' : 'Upload Transcript')}
                  <input type="file" style={{ display: 'none' }} onChange={handleTranscriptFileUpload} disabled={uploadingTranscript} />
                </label>
                {meta.transcriptFile?.fileName && (
                  <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>
                    {meta.transcriptFile.fileName}
                  </span>
                )}
              </div>
            </div>
          );
        }

        if (field.type === 'select') {
          return (
            <div key={field.key} className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">{label}</label>
              <select
                className="form-input text-xs"
                value={meta[field.key] ?? field.defaultValue ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onMetaChange({ ...meta, [field.key]: val });
                  if (field.key === 'communicationSuccessful' && onStatusSuggest) {
                    if (val === 'Yes') onStatusSuggest('Successful');
                    else if (val === 'No') onStatusSuggest('Unsuccessful');
                    else if (val === 'Partial') onStatusSuggest('Incomplete');
                  }
                }}
              >
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
          );
        }

        if (field.type === 'textarea') {
          return (
            <div key={field.key} className={`form-group ${field.spanFull ? 'slog-span-full' : ''}`} style={{ marginBottom: 0 }}>
              <div className="slog-bullet-tools">
                <label className="form-label text-xs" style={{ marginBottom: 0 }}>{label}</label>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button type="button" className="slog-mini-btn" onClick={() => insertBullet(field.key, '- ')}>+ Bullet</button>
                  <button type="button" className="slog-mini-btn" onClick={() => insertBullet(field.key, '  - ')}>+ Sub-bullet</button>
                </div>
              </div>
              <textarea
                className="form-input text-xs"
                rows={field.key === 'transcriptText' ? 3 : 3}
                placeholder={placeholder || ''}
                value={meta[field.key] || ''}
                required={field.required}
                onChange={(e) => onMetaChange({ ...meta, [field.key]: e.target.value })}
              />
            </div>
          );
        }

        return (
          <div key={field.key} className={`form-group ${field.spanFull ? 'slog-span-full' : ''}`} style={{ marginBottom: 0 }}>
            <label className="form-label text-xs">{label}</label>
            <input
              type={field.type || 'text'}
              className={`form-input text-xs ${field.monospace ? 'monospace' : ''}`}
              placeholder={placeholder || ''}
              value={meta[field.key] || ''}
              required={field.required}
              onChange={(e) => onMetaChange({ ...meta, [field.key]: e.target.value })}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function ServiceLogPanel({
  ticket,
  events = [],
  clientProfile = null,
  onEventsChanged,
  onCredentialsSynced,
  onFilesChanged,
}) {
  const [eventsOpen, setEventsOpen] = useState(true);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'summary'
  const [filterType, setFilterType] = useState('ALL');

  // Add Composer State
  const [eventType, setEventType] = useState('Note');
  const [eventStatus, setEventStatus] = useState('Successful');
  const [includeInSummary, setIncludeInSummary] = useState(true);
  const [meta, setMeta] = useState(() => buildDefaultMeta('Note'));
  const [adding, setAdding] = useState(false);

  // Edit State
  const [editingId, setEditingId] = useState(null);
  const [editType, setEditType] = useState('Note');
  const [editStatus, setEditStatus] = useState('Successful');
  const [editIncludeInSummary, setEditIncludeInSummary] = useState(true);
  const [editMeta, setEditMeta] = useState({});
  const [updating, setUpdating] = useState(false);

  const knownAccounts = useMemo(
    () => collectKnownAccounts(ticket, events, clientProfile),
    [ticket, events, clientProfile]
  );

  const handleTypeChange = (nextType) => {
    setEventType(nextType);
    setMeta(buildDefaultMeta(nextType));
  };

  const syncAccountToTicketAndProfile = async (type, m) => {
    if (type !== 'Account' && type !== 'Credentials') return;
    const isAccount = type === 'Account';
    const statusTag = isAccount ? (m.accountStatus || 'New') : (m.action || 'Updated');
    const appLabel = isAccount ? (m.appSite || 'Account') : (m.accountName || 'Credentials');
    const userId = (m.userId || '').trim();
    const password = (m.password || '').trim();

    if (!userId && !password && !appLabel) return;

    const currentCreds = Array.isArray(ticket?.intake?.credentials)
      ? [...ticket.intake.credentials]
      : [];

    const existingIdx = currentCreds.findIndex((c) => {
      const cApp = String(c.accountName || c.type || '').replace(/\s*\([^)]*\)\s*$/g, '').trim().toLowerCase();
      const cUser = String(c.username || '').trim().toLowerCase();
      return (appLabel && cApp === appLabel.toLowerCase()) && (!userId || cUser === userId.toLowerCase());
    });

    const newCredObj = {
      type: isAccount ? `${appLabel} (${statusTag})` : (appLabel || 'Credentials'),
      accountName: appLabel,
      accountStatus: statusTag,
      username: userId,
      password,
      notes: (m.notes || '').trim(),
      requires2FA: !!m.requires2FA,
    };

    const updatedCreds = existingIdx >= 0
      ? currentCreds.map((c, idx) => (idx === existingIdx ? { ...c, ...newCredObj } : c))
      : [...currentCreds, newCredObj];

    if (onCredentialsSynced) {
      await onCredentialsSynced(updatedCreds, newCredObj);
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!ticket?.id) return;

    const readableNote = buildReadableNote(eventType, meta);
    if (!readableNote) {
      alert('Please enter details for this service log entry.');
      return;
    }

    setAdding(true);
    try {
      const cleanMeta = { ...meta, includeInSummary };
      await insertTicketEvent(
        ticket.id,
        eventType,
        readableNote,
        eventStatus !== 'None' ? eventStatus : null,
        cleanMeta,
        includeInSummary
      );

      if (eventType === 'Account' || eventType === 'Credentials') {
        await syncAccountToTicketAndProfile(eventType, meta);
      }

      setMeta(buildDefaultMeta(eventType));
      setEventStatus('Successful');
      setIncludeInSummary(true);
      if (onEventsChanged) await onEventsChanged();
    } catch (err) {
      alert(err.message || 'Failed to add service log entry');
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (ev) => {
    setEditingId(ev.id);
    setEditType(ev.event_type);
    setEditStatus(getEventStatus(ev) || 'None');
    setEditIncludeInSummary(isEventIncludedInSummary(ev));

    const defaults = buildDefaultMeta(ev.event_type);
    const existingMeta = ev.metadata && typeof ev.metadata === 'object' ? ev.metadata : {};
    const hasStructured = Object.keys(existingMeta).some((k) => k !== 'includeInSummary' && existingMeta[k] !== '');

    if (hasStructured) {
      setEditMeta({ ...defaults, ...existingMeta });
    } else {
      setEditMeta({ ...defaults, notes: stripLegacyPrefixes(ev.note) });
    }
  };

  const handleSaveEdit = async (e, id) => {
    e.preventDefault();
    const readableNote = buildReadableNote(editType, editMeta);
    if (!readableNote) {
      alert('Please enter note details.');
      return;
    }
    setUpdating(true);
    try {
      await updateTicketEvent(id, {
        event_type: editType,
        note: readableNote,
        status: editStatus && editStatus !== 'None' ? editStatus : null,
        metadata: { ...editMeta, includeInSummary: editIncludeInSummary },
        include_in_summary: editIncludeInSummary,
      });

      if (editType === 'Account' || editType === 'Credentials') {
        await syncAccountToTicketAndProfile(editType, editMeta);
      }

      setEditingId(null);
      if (onEventsChanged) await onEventsChanged();
    } catch (err) {
      alert(err.message || 'Failed to update entry');
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this service log entry?')) return;
    try {
      await deleteTicketEvent(id);
      if (onEventsChanged) await onEventsChanged();
    } catch (err) {
      alert(err.message || 'Failed to delete entry');
    }
  };

  const filteredEvents = events.filter((ev) => {
    if (filterMode === 'summary' && !isEventIncludedInSummary(ev)) return false;
    if (filterType !== 'ALL' && ev.event_type !== filterType) return false;
    return true;
  });

  return (
    <div className="detail-panel glass-panel span-2">
      <div
        className="flex justify-between items-center mb-3"
        style={{ cursor: 'pointer' }}
        onClick={() => setEventsOpen((o) => !o)}
      >
        <h3 className="text-emerald-400" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
          <Clock size={18} className="panel-icon" /> Service Progress Log
          <span className="dev-badge">{events.length}</span>
        </h3>
        {eventsOpen ? <ChevronUp size={20} className="text-muted" /> : <ChevronDown size={20} className="text-muted" />}
      </div>

      {eventsOpen && (
        <div>
          {/* Filter Toolbar */}
          <div className="slog-toolbar">
            <div className="slog-filter-pills">
              <button
                type="button"
                className={`slog-pill-btn ${filterMode === 'all' ? 'active' : ''}`}
                onClick={() => setFilterMode('all')}
              >
                All Entries ({events.length})
              </button>
              <button
                type="button"
                className={`slog-pill-btn ${filterMode === 'summary' ? 'active' : ''}`}
                onClick={() => setFilterMode('summary')}
              >
                Summary Only ({events.filter(isEventIncludedInSummary).length})
              </button>
            </div>
            <select
              className="form-input text-xs"
              style={{ width: '175px', padding: '0.35rem 0.65rem' }}
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="ALL">All Entry Types</option>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {/* Redesigned Color-Coded Card List (No Status Column, No Timestamp Column) */}
          <div className="slog-list">
            {filteredEvents.length === 0 ? (
              <p className="text-muted text-sm" style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                {events.length === 0 ? 'No service log entries yet.' : 'No entries match the current filter.'}
              </p>
            ) : (
              filteredEvents.map((ev) => {
                const cfg = getEventTypeConfig(ev.event_type);
                const status = getEventStatus(ev);
                const isSummary = isEventIncludedInSummary(ev);
                const isEditing = editingId === ev.id;

                if (isEditing) {
                  return (
                    <div
                      key={ev.id}
                      className="slog-composer animate-fade-in"
                      style={{ borderLeft: `4px solid ${cfg.color}`, borderColor: cfg.border }}
                    >
                      <form onSubmit={(e) => handleSaveEdit(e, ev.id)}>
                        <div className="slog-composer-top">
                          <span className="text-xs font-bold" style={{ color: cfg.color }}>Edit Entry:</span>
                          <select
                            className="form-input text-xs"
                            style={{ width: '165px' }}
                            value={editType}
                            onChange={(e) => {
                              const nextT = e.target.value;
                              setEditType(nextT);
                              setEditMeta({ ...buildDefaultMeta(nextT), notes: editMeta.notes || '' });
                            }}
                          >
                            {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <select
                            className="form-input text-xs"
                            style={{ width: '125px' }}
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                          >
                            {EVENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                          <label className="checkbox-label text-xs" style={{ gap: '0.4rem' }}>
                            <input
                              type="checkbox"
                              checked={editIncludeInSummary}
                              onChange={(e) => setEditIncludeInSummary(e.target.checked)}
                              style={{ width: '15px', height: '15px' }}
                            />
                            <span>Include in Summary</span>
                          </label>
                        </div>

                        <DynamicFieldsForm
                          eventType={editType}
                          meta={editMeta}
                          onMetaChange={setEditMeta}
                          knownAccounts={knownAccounts}
                          ticketId={ticket?.id}
                          onStatusSuggest={(s) => setEditStatus(s)}
                          onFileUploaded={onFilesChanged}
                        />

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.85rem' }}>
                          <button type="submit" className="button small-btn" disabled={updating}>
                            {updating ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button type="button" className="button secondary small-btn" onClick={() => setEditingId(null)}>
                            Cancel
                          </button>
                        </div>
                      </form>
                    </div>
                  );
                }

                const headline = deriveCardHeadline(ev);
                const chips = getMetadataChips(ev);
                const hasMetaNotes = Boolean(ev.metadata?.notes && String(ev.metadata.notes).trim());
                const bodyText = hasMetaNotes
                  ? ev.metadata.notes
                  : (Object.keys(ev.metadata || {}).length > 1 ? '' : ev.note);
                const transcriptText = ev.metadata?.transcriptText || '';
                const transcriptFile = ev.metadata?.transcriptFile;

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
                      </div>

                      {chips.length > 0 && (
                        <div className="slog-meta-chips">
                          {chips.map((c, idx) => (
                            <span key={idx} className="slog-chip">
                              <strong>{c.label}:</strong> {c.value}
                            </span>
                          ))}
                        </div>
                      )}

                      {bodyText && <BulletTree text={bodyText} />}

                      {transcriptFile?.fileName && (
                        <div style={{ marginTop: '0.5rem' }}>
                          <a
                            href={transcriptFile.url}
                            target="_blank"
                            rel="noreferrer"
                            className="dev-badge blue"
                            style={{ textDecoration: 'none' }}
                          >
                            <Paperclip size={12} /> Transcript: {transcriptFile.fileName}
                          </a>
                        </div>
                      )}

                      {transcriptText && (
                        <div className="slog-transcript-box">
                          <strong style={{ color: '#94a3b8', display: 'block', marginBottom: '0.25rem', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                            Transcript / Summary
                          </strong>
                          {transcriptText}
                        </div>
                      )}
                    </div>

                    {/* Right-side column: Status & Summary tags stacked ABOVE Action Buttons */}
                    <div className="slog-card-aside">
                      <div className="slog-aside-tags">
                        {status && (
                          <span className={`status-badge event-status-${status.toLowerCase()}`}>
                            {status}
                          </span>
                        )}
                        {isSummary && (
                          <span className="summary-indicator-badge" title="Included in Service Summary">
                            📄 Summary
                          </span>
                        )}
                      </div>
                      <div className="slog-aside-actions">
                        <button
                          type="button"
                          onClick={() => startEdit(ev)}
                          className="slog-icon-btn"
                          title="Edit entry"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(ev.id)}
                          className="slog-icon-btn danger"
                          title="Delete entry"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* ── New Entry Composer ── */}
          <form onSubmit={handleAddEntry} className="slog-composer">
            <div className="slog-composer-top">
              <span className="text-xs font-bold" style={{ color: '#fff' }}>Add Log Entry:</span>
              <select
                className="form-input text-xs"
                style={{ width: '175px' }}
                value={eventType}
                onChange={(e) => handleTypeChange(e.target.value)}
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <select
                className="form-input text-xs"
                style={{ width: '130px' }}
                value={eventStatus}
                onChange={(e) => setEventStatus(e.target.value)}
              >
                {EVENT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <label className="checkbox-label text-xs" style={{ gap: '0.4rem' }}>
                <input
                  type="checkbox"
                  checked={includeInSummary}
                  onChange={(e) => setIncludeInSummary(e.target.checked)}
                  style={{ width: '15px', height: '15px' }}
                />
                <span>Include in Summary</span>
              </label>
            </div>

            <p className="text-muted text-xs" style={{ margin: '0 0 0.65rem 0' }}>
              {getEventTypeConfig(eventType).description}
            </p>

            <DynamicFieldsForm
              eventType={eventType}
              meta={meta}
              onMetaChange={setMeta}
              knownAccounts={knownAccounts}
              ticketId={ticket?.id}
              onStatusSuggest={(s) => setEventStatus(s)}
              onFileUploaded={onFilesChanged}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.85rem' }}>
              <button type="submit" className="button small-btn" disabled={adding} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Plus size={14} />
                {adding
                  ? 'Saving...'
                  : (eventType === 'Account' || eventType === 'Credentials')
                    ? 'Add Entry & Sync Credentials'
                    : 'Add Log Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
