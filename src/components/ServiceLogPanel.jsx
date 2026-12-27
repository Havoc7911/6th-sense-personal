import { useState, useMemo, useEffect } from 'react';
import {
  Clock, Calendar, Plus, Pencil, Trash2, ChevronDown, ChevronUp, Paperclip, X,
  User, Shield, Phone, Key, AlertCircle, CheckCircle, Wrench, Settings,
  Sparkles, DollarSign, Search, Camera, Tag, RefreshCw, Smartphone, Monitor, HardDrive, FileText, MessageSquare, Cpu,
  Download, ExternalLink, CalendarCheck, Eye, Copy, Check, Link2, Mail, Send, AlertTriangle, ShieldCheck,
  LayoutGrid, Table as TableIcon,
} from 'lucide-react';
import {
  EVENT_TYPES,
  EVENT_STATUSES,
  isScheduledEventType,
  getEventTypeConfig,
  stripLegacyPrefixes,
  isEventIncludedInSummary,
  getEventStatus,
  buildReadableNote,
  collectKnownAccounts,
  requiresAdvocacyFormId,
  getCurrentLocalDate,
  getCurrentLocalTime,
  parseLegacyDateTime,
  formatEntryDateTime,
  parseMultiLevelBullets,
  deriveCardHeadline,
  getMetadataChips,
  collectKnownIndividuals,
  parsePeopleList,
  togglePersonInList,
  addMultiplePeopleToList,
} from '../lib/serviceLogSchema';
import {
  TECHNICIAN_NAME,
  getTicketObjectives,
  getTicketResources,
} from '../lib/consultingSchema';
import {
  getTicketDevices,
  formatDeviceLabel,
} from '../lib/deviceSchema';
import {
  isFinancialCredential,
  getFinancialDisplayTitle,
  getFinancialDetailLines,
  pickFinancialFields,
  buildCredentialDedupKey,
} from '../lib/credentialSchema';
import {
  buildMeetingInterval,
  buildGoogleCalendarUrl,
  downloadMeetingIcs,
} from '../lib/calendarUtils';
import {
  insertTicketEvent,
  updateTicketEvent,
  deleteTicketEvent,
  uploadTicketFile,
  fetchAllScheduledMeetings,
  dispatchCalendarEventInvite,
  sendClientSmsUpdate,
} from '../api/data';
import {
  getTicketSmsConsent,
  buildEventSmsDraft,
  calculateSmsSegments,
  isSensitiveEventType,
  classifySmsAttachmentDelivery,
} from '../lib/smsUtils';
import {
  checkCalendarAvailability,
  loadCalendarSettings,
} from '../lib/calendarUtils';
import { classifyFile } from '../lib/filePreviewUtils';
import { pushTechUiPref, SITE_SETTINGS_SYNC_EVENT } from '../lib/siteSettingsSync';
import SmsConsentModal from './SmsConsentModal';
import SmsComposerModal from './SmsComposerModal';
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
  const d = getCurrentLocalDate();
  const t = getCurrentLocalTime();
  const meta = {
    entryDate: d,
    entryTime: t,
    attachments: [],
    links: { events: [], credentials: [], objectives: [], resources: [], devices: [] },
  };
  cfg.fields.forEach((f) => {
    if (f.defaultValue !== undefined) meta[f.key] = f.defaultValue;
    else if (f.type === 'checkbox') meta[f.key] = false;
    else meta[f.key] = '';
  });
  if (isScheduledEventType(eventType)) {
    meta.scheduledDateTime = `${d}T${t || '09:00'}`;
  }
  return meta;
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

function DynamicFieldsForm({
  eventType,
  meta,
  onMetaChange,
  knownAccounts,
  knownIndividuals = [],
  ticketId,
  ticket = null,
  ticketDevices = null,
  eventId = null,
  events = [],
  ticketFiles = [],
  onStatusSuggest,
  onFileUploaded,
}) {
  const cfg = getEventTypeConfig(eventType);
  const [uploadingTranscript, setUploadingTranscript] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [checkingCal, setCheckingCal] = useState(false);
  const [calResult, setCalResult] = useState(null);
  const [calError, setCalError] = useState('');

  const showAccountPicker =
    eventType === 'Credentials' ||
    (eventType === 'Account' && meta.accountStatus && meta.accountStatus !== 'New');

  const handlePickAccount = (key) => {
    const acc = knownAccounts.find((a) => a.key === key);
    if (!acc) return;
    const isFin = isFinancialCredential(acc);
    const finPatch = isFin
      ? { accountCategory: 'Financial Account', ...pickFinancialFields(acc) }
      : { accountCategory: 'Standard Account', category: '', financialSubType: '' };

    if (eventType === 'Credentials') {
      onMetaChange({
        ...meta,
        ...finPatch,
        selectedAccountKey: key,
        accountName: acc.appSite,
        serviceUrl: acc.serviceUrl || meta.serviceUrl || '',
        userId: acc.userId,
        password: acc.password || meta.password || '',
        securityPin: acc.securityPin || meta.securityPin || '',
        recoveryInfo: acc.recoveryInfo || meta.recoveryInfo || '',
        twoFaMethod: acc.twoFaMethod || meta.twoFaMethod || 'None / Off',
        requires2FA: acc.requires2FA,
        notes: meta.notes || acc.notes || '',
      });
    } else if (eventType === 'Account') {
      onMetaChange({
        ...meta,
        ...finPatch,
        selectedAccountKey: key,
        appSite: acc.appSite,
        serviceUrl: acc.serviceUrl || meta.serviceUrl || '',
        userId: acc.userId,
        password: acc.password || meta.password || '',
        securityPin: acc.securityPin || meta.securityPin || '',
        recoveryInfo: acc.recoveryInfo || meta.recoveryInfo || '',
        twoFaMethod: acc.twoFaMethod || meta.twoFaMethod || 'None / Off',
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

  const attachedList = Array.isArray(meta.attachments) ? meta.attachments : [];
  const availableTicketFiles = (Array.isArray(ticketFiles) ? ticketFiles : []).filter(
    (f) => !attachedList.some((a) => (a.id && f.id && a.id === f.id) || (a.url && (a.url === f.storage_path || a.url === f.url)))
  );

  const handleCrossLinkFile = (fileId) => {
    if (!fileId) return;
    const found = (ticketFiles || []).find((f) => String(f.id) === String(fileId));
    if (!found) return;
    const nextAtt = {
      id: found.id,
      fileName: found.file_name || found.name || 'Attachment',
      url: found.storage_path || found.url || '',
    };
    onMetaChange({ ...meta, attachments: [...attachedList, nextAtt] });
  };

  const handleAttachmentUpload = async (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length || !ticketId) return;
    setUploadingAttachment(true);
    try {
      const uploadedEntries = [];
      for (const file of selectedFiles) {
        const uploaded = await uploadTicketFile(ticketId, file);
        uploadedEntries.push({
          id: uploaded.id,
          fileName: uploaded.file_name,
          url: uploaded.storage_path,
        });
      }
      onMetaChange({
        ...meta,
        attachments: [...attachedList, ...uploadedEntries],
      });
      if (onFileUploaded) await onFileUploaded();
    } catch (err) {
      alert(err.message || 'Could not upload attachment');
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = (idx) => {
    onMetaChange({
      ...meta,
      attachments: attachedList.filter((_, i) => i !== idx),
    });
  };

  const insertBullet = (fieldKey, prefix) => {
    const cur = meta[fieldKey] || '';
    const next = cur ? `${cur.replace(/\s*$/, '')}\n${prefix}` : prefix;
    onMetaChange({ ...meta, [fieldKey]: next });
  };

  return (
    <div className="slog-composer-grid">
      {/* Unified Date & Optional Time Controls */}
      <div className="slog-datetime-row slog-span-full">
        <div className="slog-datetime-field">
          <label className="form-label text-xs" style={{ marginBottom: '0.2rem' }}>Entry Date</label>
          <input
            type="date"
            className="form-input text-xs"
            value={meta.entryDate || ''}
            onChange={(e) => {
              const nextDate = e.target.value;
              const nextMeta = { ...meta, entryDate: nextDate };
              if (isScheduledEventType(eventType) && nextDate) {
                nextMeta.scheduledDateTime = `${nextDate}T${meta.entryTime || '09:00'}`;
              }
              onMetaChange(nextMeta);
            }}
          />
        </div>
        <div className="slog-datetime-field">
          <label className="form-label text-xs" style={{ marginBottom: '0.2rem' }}>
            Time <span className="text-muted" style={{ fontWeight: 400 }}>(optional)</span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <input
              type="time"
              className="form-input text-xs"
              value={meta.entryTime || ''}
              onChange={(e) => {
                const nextTime = e.target.value;
                const nextMeta = { ...meta, entryTime: nextTime };
                if (isScheduledEventType(eventType) && (meta.entryDate || getCurrentLocalDate())) {
                  nextMeta.scheduledDateTime = `${meta.entryDate || getCurrentLocalDate()}T${nextTime || '09:00'}`;
                }
                onMetaChange(nextMeta);
              }}
            />
            {meta.entryTime && (
              <button
                type="button"
                className="slog-mini-btn"
                onClick={() => onMetaChange({ ...meta, entryTime: '' })}
                title="Clear time (keep date only)"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              className="slog-mini-btn"
              onClick={() => {
                const d = getCurrentLocalDate();
                const t = getCurrentLocalTime();
                const nextMeta = { ...meta, entryDate: d, entryTime: t };
                if (isScheduledEventType(eventType)) {
                  nextMeta.scheduledDateTime = `${d}T${t}`;
                }
                onMetaChange(nextMeta);
              }}
              title="Reset to current local date & time"
            >
              Now
            </button>
          </div>
        </div>
      </div>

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
        if (field.when && !field.when(meta)) return null;
        const label = field.getLabel ? field.getLabel(meta) : field.label;
        const placeholder = field.getPlaceholder ? field.getPlaceholder(meta) : field.placeholder;
        const isRequired = field.isRequired ? field.isRequired(meta) : field.required;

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
                  const nextMeta = { ...meta, [field.key]: val };
                  if (eventType === 'Advocacy' && field.key === 'actionType' && !requiresAdvocacyFormId({ actionType: val })) {
                    nextMeta.formId = '';
                  }
                  if (field.key === 'accountCategory') {
                    if (val === 'Financial Account') {
                      nextMeta.category = 'Financial';
                      nextMeta.financialSubType = nextMeta.financialSubType || 'Bank Account';
                      nextMeta.accountType = nextMeta.accountType || 'Checking';
                      nextMeta.payAppProvider = nextMeta.payAppProvider || 'Venmo';
                    } else {
                      nextMeta.category = '';
                      nextMeta.financialSubType = '';
                    }
                  }
                  onMetaChange(nextMeta);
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
                required={isRequired}
                onChange={(e) => onMetaChange({ ...meta, [field.key]: e.target.value })}
              />
            </div>
          );
        }

        const selectedPeopleLower = field.peoplePicker
          ? new Set(parsePeopleList(meta[field.key]).map((p) => p.toLowerCase()))
          : null;
        const clientDisplayName = String(ticket?.client || ticket?.name || ticket?.raw?.name || '').trim();

        const suggestionListId = Array.isArray(field.suggestions) && field.suggestions.length > 0
          ? `slog-suggest-${eventType.replace(/\W+/g, '-')}-${field.key}`
          : undefined;

        return (
          <div key={field.key} className={`form-group ${field.spanFull ? 'slog-span-full' : ''}`} style={{ marginBottom: 0 }}>
            <label className="form-label text-xs">{label}</label>
            <input
              type={field.type || 'text'}
              className={`form-input text-xs ${field.monospace ? 'monospace' : ''}`}
              list={suggestionListId}
              placeholder={placeholder || ''}
              value={meta[field.key] || ''}
              required={isRequired}
              onChange={(e) => {
                const val = e.target.value;
                if (field.key === 'scheduledDateTime') {
                  const [dPart, tPart] = String(val || '').split('T');
                  onMetaChange({
                    ...meta,
                    scheduledDateTime: val,
                    entryDate: dPart || meta.entryDate || '',
                    entryTime: tPart ? tPart.slice(0, 5) : (meta.entryTime || ''),
                  });
                  return;
                }
                onMetaChange({ ...meta, [field.key]: val });
              }}
            />
            {suggestionListId && (
              <>
                <datalist id={suggestionListId}>
                  {field.suggestions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
                <div className="quick-pick-chips">
                  {field.suggestions.slice(0, 8).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`quick-pick-chip${meta[field.key] === opt ? ' active' : ''}`}
                      onClick={() => onMetaChange({ ...meta, [field.key]: opt === 'Other' ? '' : opt })}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            )}
            {field.peoplePicker && knownIndividuals.length > 0 && (
              <div className="slog-people-picker">
                <div className="slog-people-picker-header">
                  <span className="slog-people-picker-label">Quick Select Attendees / Parties:</span>
                  {clientDisplayName && (
                    <button
                      type="button"
                      className="slog-mini-btn"
                      onClick={() =>
                        onMetaChange({
                          ...meta,
                          [field.key]: addMultiplePeopleToList(meta[field.key], [clientDisplayName, TECHNICIAN_NAME]),
                        })
                      }
                      title="Select both Client and Technician"
                    >
                      + Client &amp; Tech
                    </button>
                  )}
                </div>
                <div className="slog-people-chips">
                  {knownIndividuals.map((person) => {
                    const isSelected = selectedPeopleLower?.has(person.name.toLowerCase());
                    return (
                      <button
                        key={person.name.toLowerCase()}
                        type="button"
                        className={`slog-person-chip ${isSelected ? 'active' : ''}`}
                        onClick={() =>
                          onMetaChange({
                            ...meta,
                            [field.key]: togglePersonInList(meta[field.key], person.name),
                          })
                        }
                        title={`${isSelected ? 'Remove' : 'Add'} ${person.name} (${person.role})`}
                      >
                        <span>{isSelected ? '✓ ' : '+ '}{person.name}</span>
                        <span className="slog-person-role">{person.role}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Cross-link Existing Ticket Attachments or Upload Document/PDF/Image */}
      <div className="slog-attachments-box slog-span-full">
        <label className="form-label text-xs" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#C084FC', fontWeight: 700, marginBottom: '0.45rem' }}>
          <Paperclip size={13} /> Attachments — Cross-link Ticket Files or Upload (Document, PDF, Image)
        </label>
        <div className="slog-attachments-controls">
          <select
            className="form-input text-xs"
            value=""
            onChange={(e) => handleCrossLinkFile(e.target.value)}
            style={{ flex: '1 1 220px' }}
          >
            <option value="">
              {availableTicketFiles.length > 0
                ? '-- Cross-link existing ticket attachment --'
                : (ticketFiles.length > 0 ? 'All ticket files already linked' : 'No existing ticket attachments')}
            </option>
            {availableTicketFiles.map((f) => (
              <option key={f.id} value={f.id}>
                {f.file_name || f.name}
              </option>
            ))}
          </select>
          <label
            className="button secondary small-btn"
            style={{ cursor: uploadingAttachment ? 'wait' : 'pointer', padding: '0.38rem 0.75rem', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Paperclip size={13} />
            {uploadingAttachment ? 'Uploading...' : 'Upload & Attach to Ticket'}
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.rtf,.odt,.xls,.xlsx,.csv,image/*"
              multiple
              style={{ display: 'none' }}
              onChange={handleAttachmentUpload}
              disabled={uploadingAttachment}
            />
          </label>
        </div>
        {attachedList.length > 0 && (
          <div className="slog-attachment-chips">
            {attachedList.map((att, idx) => (
              <span key={`${att.id || att.fileName}-${idx}`} className="slog-attachment-chip">
                <Paperclip size={11} />
                {att.url ? (
                  <a href={att.url} target="_blank" rel="noreferrer">{att.fileName}</a>
                ) : (
                  <span>{att.fileName}</span>
                )}
                <button
                  type="button"
                  className="slog-attachment-remove"
                  onClick={() => handleRemoveAttachment(idx)}
                  title="Unlink from this log entry"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Cross-Link Related Events, Credentials, Objectives, Resources, or Devices */}
      {(() => {
        const currentLinks = {
          events: [],
          credentials: [],
          objectives: [],
          resources: [],
          devices: [],
          ...(meta.links || {}),
        };
        const addLink = (kind, rawVal) => {
          if (!rawVal) return;
          const [id, ...labelParts] = String(rawVal).split('|||');
          const label = labelParts.join('|||') || id;
          const existingArr = Array.isArray(currentLinks[kind]) ? currentLinks[kind] : [];
          if (existingArr.some((x) => String(x.id) === String(id))) return;
          onMetaChange({
            ...meta,
            links: {
              ...currentLinks,
              [kind]: [...existingArr, { id, label }],
            },
          });
        };
        const removeLink = (kind, id) => {
          const existingArr = Array.isArray(currentLinks[kind]) ? currentLinks[kind] : [];
          onMetaChange({
            ...meta,
            links: {
              ...currentLinks,
              [kind]: existingArr.filter((x) => String(x.id) !== String(id)),
            },
          });
        };

        const otherEvents = (Array.isArray(events) ? events : []).filter((x) => String(x.id) !== String(eventId || ''));
        const ticketCreds =
          (Array.isArray(ticket?.intake?.credentials) && ticket.intake.credentials.length > 0 && ticket.intake.credentials) ||
          (Array.isArray(ticket?.raw?.credentials) && ticket.raw.credentials.length > 0 && ticket.raw.credentials) ||
          (Array.isArray(ticket?.credentials) && ticket.credentials.length > 0 && ticket.credentials) ||
          [];
        const ticketObjectives = getTicketObjectives(ticket);
        const ticketResources = getTicketResources(ticket);
        const resolvedDevices =
          Array.isArray(ticketDevices) && ticketDevices.length > 0
            ? ticketDevices
            : getTicketDevices(ticket);

        const allChips = [
          ...(currentLinks.events || []).map((x) => ({ kind: 'events', tag: 'Event', ...x })),
          ...(currentLinks.credentials || []).map((x) => ({ kind: 'credentials', tag: 'Cred', ...x })),
          ...(currentLinks.objectives || []).map((x) => ({ kind: 'objectives', tag: 'Objective', ...x })),
          ...(currentLinks.resources || []).map((x) => ({ kind: 'resources', tag: 'Resource', ...x })),
          ...(currentLinks.devices || []).map((x) => ({ kind: 'devices', tag: 'Device', ...x })),
        ];

        return (
          <div className="slog-crosslink-box slog-span-full">
            <label className="form-label text-xs" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#60A5FA', fontWeight: 700, marginBottom: '0.45rem' }}>
              <Link2 size={13} /> Cross-Link Related Events, Credentials, Objectives, Resources &amp; Devices
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.45rem' }}>
              <select className="form-input text-xs" value="" onChange={(e) => addLink('events', e.target.value)}>
                <option value="">+ Link Event ({otherEvents.length})</option>
                {otherEvents.slice(0, 25).map((evItem) => {
                  const lbl = `[${evItem.event_type}] ${deriveCardHeadline(evItem) || stripLegacyPrefixes(evItem.note || '').slice(0, 42)}`;
                  return <option key={evItem.id} value={`${evItem.id}|||${lbl}`}>{lbl}</option>;
                })}
              </select>
              <select className="form-input text-xs" value="" onChange={(e) => addLink('credentials', e.target.value)}>
                <option value="">+ Link Credential ({ticketCreds.length})</option>
                {ticketCreds.map((c, idx) => {
                  const cid = c.id || `cred-${idx}`;
                  const title = isFinancialCredential(c)
                    ? getFinancialDisplayTitle(c)
                    : (c.accountName || c.appSite || c.type || 'Credential');
                  const loginHint = c.username || c.userId || '';
                  const lbl = `${title}${loginHint ? ` (${loginHint})` : ''}`;
                  return <option key={cid} value={`${cid}|||${lbl}`}>{lbl}</option>;
                })}
              </select>
              <select className="form-input text-xs" value="" onChange={(e) => addLink('objectives', e.target.value)}>
                <option value="">+ Link Objective ({ticketObjectives.length})</option>
                {ticketObjectives.map((obj, idx) => {
                  const oid = obj.id || `obj-${idx}`;
                  const lbl = `${obj.code ? `${obj.code} · ` : ''}${obj.title || 'Objective'}`;
                  return <option key={oid} value={`${oid}|||${lbl}`}>{lbl}</option>;
                })}
              </select>
              <select className="form-input text-xs" value="" onChange={(e) => addLink('resources', e.target.value)}>
                <option value="">+ Link Resource ({ticketResources.length})</option>
                {ticketResources.map((resItem, idx) => {
                  const rid = resItem.id || `res-${idx}`;
                  const lbl = `${resItem.code ? `${resItem.code} · ` : ''}${resItem.name || 'Resource'}${resItem.category ? ` (${resItem.category})` : ''}`;
                  return <option key={rid} value={`${rid}|||${lbl}`}>{lbl}</option>;
                })}
              </select>
              <select className="form-input text-xs" value="" onChange={(e) => addLink('devices', e.target.value)}>
                <option value="">+ Link Device ({resolvedDevices.length})</option>
                {resolvedDevices.map((d, idx) => {
                  const did = d.id || `dev-${idx}`;
                  const lbl = formatDeviceLabel(d, idx);
                  return <option key={did} value={`${did}|||${lbl}`}>{lbl}</option>;
                })}
              </select>
            </div>
            {allChips.length > 0 && (
              <div className="slog-attachment-chips" style={{ marginTop: '0.5rem' }}>
                {allChips.map((lk, idx) => (
                  <span key={`${lk.kind}-${lk.id}-${idx}`} className="slog-attachment-chip" style={{ borderColor: 'rgba(147,197,253,0.35)', background: 'rgba(37,99,235,0.14)' }}>
                    <Link2 size={11} />
                    <strong style={{ color: '#60A5FA', fontSize: '0.68rem', textTransform: 'uppercase' }}>{lk.tag}:</strong>
                    <span>{lk.label}</span>
                    <button
                      type="button"
                      className="slog-attachment-remove"
                      onClick={() => removeLink(lk.kind, lk.id)}
                      title="Remove cross-link"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Calendar Sync & Multi-Calendar Conflict Check for Meetings & Consults */}
      {isScheduledEventType(eventType) && (() => {
        const resolvedDate = meta.entryDate || (meta.scheduledDateTime ? String(meta.scheduledDateTime).split('T')[0] : '');
        const resolvedTime = meta.entryTime || (meta.scheduledDateTime ? String(meta.scheduledDateTime).split('T')[1]?.slice(0, 5) : '') || '09:00';
        const meetingIv = buildMeetingInterval(resolvedDate, resolvedTime, meta.durationMinutes || 60);
        const meetingTitle = meta.meetingTitle || meta.topic || `6th Sense Personal ${eventType} — ${ticket?.client || ticket?.name || 'Client'}`;
        const gcalUrl = meetingIv.isValid
          ? buildGoogleCalendarUrl({
              title: `${meetingTitle} (${meta.meetingStatus || 'Confirmed'})`,
              start: meetingIv.start,
              end: meetingIv.end,
              location: meta.location || '',
              description: meta.notes || '',
              attendees: meta.attendees || '',
            })
          : '';
        const ncWebUrl = loadCalendarSettings()?.nextcloud?.webUrl || '';

        const handleCheckConflicts = async () => {
          if (!meetingIv.isValid) {
            setCalError('Select an Entry Date first to check availability.');
            return;
          }
          setCheckingCal(true);
          setCalError('');
          try {
            const internalMeetings = await fetchAllScheduledMeetings();
            const res = await checkCalendarAvailability({
              startIso: meetingIv.startIso,
              endIso: meetingIv.endIso,
              excludeEventId: eventId,
              internalMeetings,
            });
            setCalResult(res);
          } catch (err) {
            setCalError(err?.message || 'Could not check calendar availability');
          } finally {
            setCheckingCal(false);
          }
        };

        return (
          <div className="meeting-cal-box slog-span-full">
            <div className="meeting-cal-header">
              <div className="meeting-cal-title">
                <CalendarCheck size={14} /> Calendar Actions &amp; Schedule Conflict Check
              </div>
              <div className="meeting-cal-actions">
                <button
                  type="button"
                  className="slog-mini-btn"
                  onClick={handleCheckConflicts}
                  disabled={checkingCal || !meetingIv.isValid}
                  title="Check Portal Meetings, Google Workspace, Samsung Calendar & Nextcloud"
                >
                  <RefreshCw size={12} /> {checkingCal ? 'Checking...' : 'Check Availability'}
                </button>
                {meetingIv.isValid && (
                  <>
                    <a
                      href={gcalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="slog-mini-btn"
                      style={{ textDecoration: 'none' }}
                    >
                      <ExternalLink size={12} /> Google Calendar
                    </a>
                    <button
                      type="button"
                      className="slog-mini-btn"
                      onClick={() =>
                        downloadMeetingIcs({
                          uid: eventId ? `${String(eventType).toLowerCase()}-${eventId}@6thsensepersonal` : undefined,
                          title: meetingTitle,
                          start: meetingIv.start,
                          end: meetingIv.end,
                          location: meta.location || '',
                          description: meta.notes || '',
                          attendees: meta.attendees || '',
                          attendeeEmail: ticket?.email || '',
                          meetingStatus: meta.meetingStatus || 'Confirmed',
                        })
                      }
                    >
                      <Download size={12} /> Download .ics (Samsung / Nextcloud)
                    </button>
                    {ncWebUrl && (
                      <a
                        href={ncWebUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="slog-mini-btn"
                        style={{ textDecoration: 'none' }}
                      >
                        <ExternalLink size={12} /> Nextcloud Calendar
                      </a>
                    )}
                  </>
                )}
              </div>
            </div>

            {!meta.entryTime && (
              <div className="text-xs text-muted" style={{ marginTop: '0.35rem' }}>
                Tip: Set a Meeting Time above (defaults to 9:00 AM if blank) for exact conflict checking &amp; calendar export.
              </div>
            )}

            {calError && (
              <div className="text-xs" style={{ color: '#FCA5A5', marginTop: '0.4rem' }}>{calError}</div>
            )}

            {calResult && (
              <div className="cal-result-wrap animate-fade-in">
                <div className="cal-provider-pills">
                  {Object.entries(calResult.providers || {}).map(([key, info]) => (
                    <span
                      key={key}
                      className={`cal-provider-pill cal-status-${info.status || 'unconfigured'}`}
                      title={info.message || info.status}
                    >
                      <strong>{info.label || key}:</strong>{' '}
                      {info.status === 'clear'
                        ? 'Clear'
                        : info.status === 'conflict'
                          ? `${info.conflictCount} Conflict(s)`
                          : info.status === 'error'
                            ? 'Check Unavailable'
                            : 'Not Configured'}
                    </span>
                  ))}
                </div>

                {calResult.conflicts && calResult.conflicts.length > 0 && (
                  <div className="cal-conflicts-list">
                    <div className="text-xs font-bold" style={{ color: '#FCA5A5', marginBottom: '0.25rem' }}>
                      Schedule Conflicts Found:
                    </div>
                    {calResult.conflicts.map((c, idx) => (
                      <div key={idx} className="cal-conflict-item">
                        <span className="cal-conflict-provider">{c.provider}</span>
                        <span>{c.summary}</span>
                        <span className="text-muted">
                          ({new Date(c.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} –{' '}
                          {new Date(c.end).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})
                        </span>
                      </div>
                    ))}
                    {calResult.suggestedSlots && calResult.suggestedSlots.length > 0 && (
                      <div className="cal-suggestions-row">
                        <span className="text-xs text-muted">Open slots that day:</span>
                        {calResult.suggestedSlots.map((slot) => (
                          <button
                            key={slot.time24}
                            type="button"
                            className="cal-slot-chip"
                            onClick={() => {
                              const nextMeta = { ...meta, entryTime: slot.time24 };
                              if (nextMeta.entryDate) {
                                nextMeta.scheduledDateTime = `${nextMeta.entryDate}T${slot.time24}`;
                              }
                              onMetaChange(nextMeta);
                            }}
                          >
                            Use {slot.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

function SmsPreviewTray({
  eventType,
  meta,
  ticket,
  clientProfile,
  customBody,
  bodyDirty,
  includeIcs,
  includePortalLink = false,
  onBodyChange,
  onResetBody,
  onIncludeIcsChange,
  onIncludePortalLinkChange = null,
  onOpenConsentModal,
}) {
  const consent = getTicketSmsConsent(ticket, clientProfile);
  const autoDraft = useMemo(() => {
    const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const code = ticket?.ticket_code || '';
    const portalUrl = portalOrigin ? `${portalOrigin}/portal${code ? `?code=${encodeURIComponent(code)}` : ''}` : '';
    return buildEventSmsDraft(eventType, meta, ticket, { portalUrl, includePortalLink });
  }, [eventType, meta, ticket, includePortalLink]);

  const effectiveBody = bodyDirty ? customBody : autoDraft;
  const seg = calculateSmsSegments(effectiveBody);
  const isScheduled = isScheduledEventType(eventType);
  const isSensitive = isSensitiveEventType(eventType);
  const attached = Array.isArray(meta?.attachments) ? meta.attachments : [];

  return (
    <div className="slog-sms-tray animate-fade-in">
      <div className="slog-sms-tray-header">
        <div className="text-xs font-bold" style={{ color: '#34D399', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Smartphone size={13} /> SMS/MMS Update Preview
          {consent.optedOut ? (
            <span className="sms-badge-failed">Opted Out (STOP)</span>
          ) : consent.authorized ? (
            <span className="sms-badge-sent">To {consent.phoneDisplay || consent.phoneE164} ({consent.methodLabel})</span>
          ) : (
            <span className="dev-badge orange" style={{ fontSize: '0.65rem' }}>Consent Required</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          {!consent.authorized && !consent.optedOut && onOpenConsentModal && (
            <button type="button" className="slog-mini-btn" onClick={onOpenConsentModal}>
              <ShieldCheck size={11} /> Record Verbal Consent
            </button>
          )}
          {bodyDirty && (
            <button type="button" className="slog-mini-btn" onClick={onResetBody}>
              Reset Draft
            </button>
          )}
          <span className="sms-segment-meta">
            {seg.chars} chars · {seg.segments} {seg.encoding} seg{seg.segments === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {isSensitive && (
        <div className="text-xs" style={{ color: '#FCA5A5', padding: '0.35rem 0.55rem', borderRadius: '6px', background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(248,113,113,0.3)' }}>
          <AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} />
          Passwords, PINs, card numbers, and routing numbers are automatically excluded from SMS drafts.
        </div>
      )}

      {!consent.authorized && !consent.optedOut && (
        <div className="text-xs" style={{ color: '#FB923C' }}>
          Note: Client has not authorized SMS updates yet. Record verbal consent above before saving to dispatch SMS.
        </div>
      )}

      <textarea
        className="form-input text-xs"
        rows={3}
        value={effectiveBody}
        onChange={(e) => onBodyChange(e.target.value)}
        placeholder="SMS message to send when this log entry is saved..."
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', fontSize: '0.72rem', color: '#94A3B8' }}>
        {onIncludePortalLinkChange && (
          <label className="checkbox-label text-xs" style={{ gap: '0.35rem', marginBottom: 0 }}>
            <input
              type="checkbox"
              checked={includePortalLink}
              onChange={(e) => onIncludePortalLinkChange(e.target.checked)}
              style={{ width: '14px', height: '14px' }}
            />
            <span>Include clickable portal link (off by default; carriers may filter .vercel.app links)</span>
          </label>
        )}
        {isScheduled && (
          <label className="checkbox-label text-xs" style={{ gap: '0.35rem', marginBottom: 0 }}>
            <input
              type="checkbox"
              checked={includeIcs}
              onChange={(e) => onIncludeIcsChange(e.target.checked)}
              style={{ width: '14px', height: '14px' }}
            />
            <span>Attach .ics calendar invite (MMS + link)</span>
          </label>
        )}
        {attached.length > 0 && (
          <span className="text-xs text-muted">
            Attachments included:{' '}
            {attached.map((a) => `${a.fileName} (${classifySmsAttachmentDelivery(a).mode.toUpperCase()})`).join(', ')}
          </span>
        )}
      </div>
    </div>
  );
}

export default function ServiceLogPanel({
  ticket,
  events = [],
  clientProfile = null,
  ticketFiles = [],
  ticketDevices = null,
  onEventsChanged,
  onCredentialsSynced,
  onFilesChanged,
  onPreviewFile = null,
  onNavigateCrossLink = null,
  onChatMessageSent = null,
  onSmsConsentChanged = null,
  onLinkFileToResource = null,
}) {
  const [eventsOpen, setEventsOpen] = useState(true);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'summary' | 'sms'
  const [filterType, setFilterType] = useState('ALL');
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem('6s_tech_slog_view');
      return saved === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const changeViewMode = (mode) => {
    setViewMode(mode);
    try { localStorage.setItem('6s_tech_slog_view', mode); } catch { /* ignore */ }
    pushTechUiPref('6s_tech_slog_view', mode);
  };
  useEffect(() => {
    const onSynced = () => {
      try {
        const saved = localStorage.getItem('6s_tech_slog_view');
        if (saved === 'cards' || saved === 'table') setViewMode(saved);
      } catch { /* ignore */ }
    };
    window.addEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
  }, []);
  const outcomeEvents = useMemo(
    () => events.filter((e) => e.event_type === 'Outcome' || e.event_type === 'Resolution'),
    [events]
  );
  const recEvents = useMemo(
    () => events.filter((e) => e.event_type === 'Recommendations'),
    [events]
  );
  const getHighlightBodyText = (ev) => {
    const hasMetaNotes = Boolean(ev.metadata?.notes && String(ev.metadata.notes).trim());
    if (hasMetaNotes) return ev.metadata.notes;
    return stripLegacyPrefixes(ev.note || '');
  };
  const [copiedKey, setCopiedKey] = useState(null);
  const [calendarNotice, setCalendarNotice] = useState('');
  const [dispatchingEventId, setDispatchingEventId] = useState(null);
  const [smsComposerTarget, setSmsComposerTarget] = useState(null);
  const [showSmsConsentModal, setShowSmsConsentModal] = useState(false);

  // Add Composer State
  const [eventType, setEventType] = useState('Note');
  const [eventStatus, setEventStatus] = useState('Successful');
  const [includeInSummary, setIncludeInSummary] = useState(true);
  const [meta, setMeta] = useState(() => buildDefaultMeta('Note'));
  const [adding, setAdding] = useState(false);
  const [sendSmsOnAdd, setSendSmsOnAdd] = useState(false);
  const [addSmsBody, setAddSmsBody] = useState('');
  const [addSmsBodyDirty, setAddSmsBodyDirty] = useState(false);
  const [addSmsIncludeIcs, setAddSmsIncludeIcs] = useState(true);
  const [addSmsIncludePortalLink, setAddSmsIncludePortalLink] = useState(false);

  // Edit State
  const [editingId, setEditingId] = useState(null);
  const [editType, setEditType] = useState('Note');
  const [editStatus, setEditStatus] = useState('Successful');
  const [editIncludeInSummary, setEditIncludeInSummary] = useState(true);
  const [editMeta, setEditMeta] = useState({});
  const [updating, setUpdating] = useState(false);
  const [sendSmsOnEdit, setSendSmsOnEdit] = useState(false);
  const [editSmsBody, setEditSmsBody] = useState('');
  const [editSmsBodyDirty, setEditSmsBodyDirty] = useState(false);
  const [editSmsIncludeIcs, setEditSmsIncludeIcs] = useState(true);
  const [editSmsIncludePortalLink, setEditSmsIncludePortalLink] = useState(false);

  const knownAccounts = useMemo(
    () => collectKnownAccounts(ticket, events, clientProfile),
    [ticket, events, clientProfile]
  );

  const knownIndividuals = useMemo(
    () => collectKnownIndividuals(ticket, events, clientProfile),
    [ticket, events, clientProfile]
  );

  const handleTypeChange = (nextType) => {
    setEventType(nextType);
    const nextDefaults = buildDefaultMeta(nextType);
    setMeta({
      ...nextDefaults,
      entryDate: meta.entryDate || nextDefaults.entryDate,
      entryTime: meta.entryTime !== undefined ? meta.entryTime : nextDefaults.entryTime,
      attachments: Array.isArray(meta.attachments) ? meta.attachments : [],
      links: {
        ...nextDefaults.links,
        ...(meta.links || {}),
      },
    });
  };

  const syncAccountToTicketAndProfile = async (type, m) => {
    if (type !== 'Account' && type !== 'Credentials') return;
    const isAccount = type === 'Account';
    const isFin = isFinancialCredential(m);
    const statusTag = isAccount ? (m.accountStatus || 'New') : (m.action || 'Updated');
    const appLabel = isFin
      ? getFinancialDisplayTitle(m)
      : (isAccount ? (m.appSite || 'Account') : (m.accountName || 'Credentials'));
    const userId = (m.userId || '').trim();
    const password = (m.password || '').trim();

    if (!userId && !password && !appLabel && !isFin) return;

    const currentCreds = Array.isArray(ticket?.intake?.credentials)
      ? [...ticket.intake.credentials]
      : [];

    const newCredObj = {
      type: isFin
        ? appLabel
        : (isAccount ? `${appLabel} (${statusTag})` : (appLabel || 'Credentials')),
      accountName: appLabel,
      accountStatus: statusTag,
      serviceUrl: (m.serviceUrl || '').trim(),
      username: userId,
      password,
      securityPin: (m.securityPin || '').trim(),
      recoveryInfo: (m.recoveryInfo || '').trim(),
      twoFaMethod: m.twoFaMethod || 'None / Off',
      notes: (m.notes || '').trim(),
      requires2FA: !!m.requires2FA,
      ...(isFin ? { ...pickFinancialFields(m), category: 'Financial' } : {}),
    };

    const incomingKey = buildCredentialDedupKey(newCredObj);
    const existingIdx = currentCreds.findIndex((c) => buildCredentialDedupKey(c) === incomingKey);

    const updatedCreds = existingIdx >= 0
      ? currentCreds.map((c, idx) => (idx === existingIdx ? { ...c, ...newCredObj } : c))
      : [...currentCreds, newCredObj];

    if (onCredentialsSynced) {
      await onCredentialsSynced(updatedCreds, newCredObj);
    }
  };

  const maybeDispatchScheduledEvent = async (type, m) => {
    if (!isScheduledEventType(type)) return;
    const shouldCreate = m.autoCreateCalendar !== false;
    const shouldEmail = m.sendToClientEmail !== false;
    const shouldPortal = m.sendToClientPortal !== false;
    if (!shouldCreate && !shouldEmail && !shouldPortal) return;

    const resolvedDate = m.entryDate || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[0] : '');
    const resolvedTime = m.entryTime || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[1]?.slice(0, 5) : '') || '09:00';
    if (!resolvedDate) return;

    const scheduledDisplay = formatEntryDateTime(resolvedDate, resolvedTime) || `${resolvedDate} ${resolvedTime}`;
    const eventTitle = m.meetingTitle || m.topic || `${type} — ${ticket?.client || ticket?.name || 'Client'}`;

    const res = await dispatchCalendarEventInvite({
      ticketId: ticket?.id,
      ticketCode: ticket?.ticket_code || ticket?.displayId || '',
      eventType: type,
      title: eventTitle,
      scheduledDisplay,
      entryDate: resolvedDate,
      entryTime: resolvedTime,
      durationMinutes: m.durationMinutes || 60,
      location: m.location || '',
      attendees: m.attendees || '',
      meetingStatus: m.meetingStatus || 'Confirmed',
      notes: m.notes || '',
      clientName: ticket?.client || ticket?.name || '',
      clientEmail: ticket?.email || '',
      sendToClientEmail: shouldEmail,
      sendToClientPortal: shouldPortal,
    });

    if (res?.chatMessage && onChatMessageSent) {
      onChatMessageSent(res.chatMessage);
    }

    const parts = [];
    if (res?.hasIcs) parts.push('Calendar event prepared');
    if (shouldPortal && res?.chatMessage) parts.push('posted to Client Portal');
    if (shouldEmail && ticket?.email) {
      parts.push(res?.emailResult?.success ? `invite sent to ${ticket.email}` : 'email invite queued/logged');
    } else if (shouldEmail && !ticket?.email) {
      parts.push('no client email on file');
    }
    if (parts.length > 0) {
      setCalendarNotice(`${type} "${eventTitle}": ${parts.join(' · ')}.`);
    }
  };

  const handleManualDispatchInvite = async (ev) => {
    if (!ev || !isScheduledEventType(ev.event_type)) return;
    setDispatchingEventId(ev.id);
    try {
      await maybeDispatchScheduledEvent(ev.event_type, {
        ...(ev.metadata || {}),
        autoCreateCalendar: true,
        sendToClientEmail: true,
        sendToClientPortal: true,
      });
    } finally {
      setDispatchingEventId(null);
    }
  };

  const buildScheduledIcsInfo = (type, m, evId = null) => {
    if (!isScheduledEventType(type)) return { icsSpec: null, googleCalendarUrl: '' };
    const resolvedDate = m.entryDate || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[0] : '');
    const resolvedTime = m.entryTime || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[1]?.slice(0, 5) : '') || '09:00';
    const iv = buildMeetingInterval(resolvedDate, resolvedTime, m.durationMinutes || 60);
    if (!iv.isValid) return { icsSpec: null, googleCalendarUrl: '' };
    const eventTitle = m.meetingTitle || m.topic || `6th Sense Personal ${type} — ${ticket?.client || ticket?.name || 'Client'}`;
    return {
      icsSpec: {
        uid: evId ? `${String(type).toLowerCase()}-${evId}@6thsensepersonal` : undefined,
        title: eventTitle,
        start: iv.start,
        end: iv.end,
        location: m.location || '',
        description: m.notes || '',
        attendees: m.attendees || '',
        attendeeEmail: ticket?.email || '',
        meetingStatus: m.meetingStatus || 'Confirmed',
      },
      googleCalendarUrl: buildGoogleCalendarUrl({
        title: `${eventTitle} (${m.meetingStatus || 'Confirmed'})`,
        start: iv.start,
        end: iv.end,
        location: m.location || '',
        description: m.notes || '',
        attendees: m.attendees || '',
      }),
    };
  };

  const dispatchEventSmsFromComposer = async ({ type, m, evId, customBody, bodyDirty, includeIcs, includePortalLink = false }) => {
    const consent = getTicketSmsConsent(ticket, clientProfile);
    if (!consent.authorized || consent.optedOut) {
      return { skipped: true, reason: consent.optedOut ? 'Client opted out (STOP)' : 'Client SMS consent not authorized' };
    }
    const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const code = ticket?.ticket_code || '';
    const portalUrl = portalOrigin ? `${portalOrigin}/portal${code ? `?code=${encodeURIComponent(code)}` : ''}` : '';
    const finalBody = (bodyDirty && customBody.trim()) ? customBody.trim() : buildEventSmsDraft(type, m, ticket, { portalUrl, includePortalLink });
    const { icsSpec, googleCalendarUrl } = includeIcs ? buildScheduledIcsInfo(type, m, evId) : { icsSpec: null, googleCalendarUrl: '' };

    const smsRes = await sendClientSmsUpdate({
      ticket,
      eventId: evId,
      toPhone: consent.phoneE164,
      body: finalBody,
      attachments: Array.isArray(m.attachments) ? m.attachments : [],
      icsSpec,
      googleCalendarUrl,
      postToChat: true,
      updateEventMetadata: true,
    });
    if (smsRes?.chatMessage && onChatMessageSent) {
      onChatMessageSent(smsRes.chatMessage);
    }
    if (smsRes?.icsFile && onFilesChanged) {
      await onFilesChanged();
    }
    return smsRes;
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!ticket?.id) return;

    const cleanMeta = { ...meta, includeInSummary };
    if (isScheduledEventType(eventType) && !cleanMeta.entryDate && cleanMeta.scheduledDateTime) {
      const [dPart, tPart] = String(cleanMeta.scheduledDateTime).split('T');
      cleanMeta.entryDate = dPart || '';
      cleanMeta.entryTime = tPart ? tPart.slice(0, 5) : '';
    }

    const readableNote = buildReadableNote(eventType, cleanMeta);
    if (!readableNote) {
      alert('Please enter details for this service log entry.');
      return;
    }

    const shouldSendSms = Boolean(sendSmsOnAdd || (isScheduledEventType(eventType) && cleanMeta.sendToClientSms));
    setAdding(true);
    try {
      const insertedEv = await insertTicketEvent(
        ticket.id,
        eventType,
        readableNote,
        eventStatus !== 'None' ? eventStatus : null,
        cleanMeta,
        includeInSummary
      );

      if (eventType === 'Account' || eventType === 'Credentials') {
        await syncAccountToTicketAndProfile(eventType, cleanMeta);
      }
      if (isScheduledEventType(eventType)) {
        await maybeDispatchScheduledEvent(eventType, { ...cleanMeta, sendToClientSms: false });
      }
      if (shouldSendSms && insertedEv?.id) {
        try {
          const smsRes = await dispatchEventSmsFromComposer({
            type: eventType,
            m: cleanMeta,
            evId: insertedEv.id,
            customBody: addSmsBody,
            bodyDirty: addSmsBodyDirty,
            includeIcs: isScheduledEventType(eventType) ? (addSmsIncludeIcs || Boolean(cleanMeta.sendToClientSms)) : false,
            includePortalLink: addSmsIncludePortalLink,
          });
          if (smsRes?.skipped) {
            setCalendarNotice(`Log saved. SMS skipped: ${smsRes.reason}.`);
          } else if (smsRes?.success) {
            setCalendarNotice(`Log saved & SMS update ${smsRes.provider === 'logged' ? 'logged' : `sent to ${smsRes.to}`}.`);
          }
        } catch (smsErr) {
          setCalendarNotice(`Log saved, but SMS dispatch failed: ${smsErr?.message || 'Unknown error'}`);
        }
      }

      setMeta(buildDefaultMeta(eventType));
      setEventStatus('Successful');
      setIncludeInSummary(true);
      setSendSmsOnAdd(false);
      setAddSmsBody('');
      setAddSmsBodyDirty(false);
      setAddSmsIncludeIcs(true);
      setAddSmsIncludePortalLink(false);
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
    const hasStructured = Object.keys(existingMeta).some(
      (k) => !['includeInSummary', 'entryDate', 'entryTime', 'attachments'].includes(k) && existingMeta[k] !== ''
    );

    let resolvedDate = existingMeta.entryDate || '';
    let resolvedTime = existingMeta.entryTime ?? '';
    if (!resolvedDate && existingMeta.dateTime) {
      const parsed = parseLegacyDateTime(existingMeta.dateTime);
      resolvedDate = parsed.entryDate;
      if (resolvedTime === '') resolvedTime = parsed.entryTime;
    }
    if (!resolvedDate && ev.created_at) {
      const dt = new Date(ev.created_at);
      if (!Number.isNaN(dt.getTime())) {
        resolvedDate = getCurrentLocalDate(dt);
        if (resolvedTime === '' && existingMeta.entryTime !== '') {
          resolvedTime = getCurrentLocalTime(dt);
        }
      }
    }

    const base = hasStructured
      ? { ...defaults, ...existingMeta }
      : { ...defaults, notes: stripLegacyPrefixes(ev.note) };

    if (isScheduledEventType(ev.event_type) && !base.scheduledDateTime && (resolvedDate || defaults.entryDate)) {
      base.scheduledDateTime = `${resolvedDate || defaults.entryDate}T${resolvedTime || defaults.entryTime || '09:00'}`;
    }

    if (isFinancialCredential(base) && !base.accountCategory) {
      base.accountCategory = 'Financial Account';
    }

    setEditMeta({
      ...base,
      entryDate: resolvedDate || defaults.entryDate,
      entryTime: existingMeta.entryTime === '' ? '' : (resolvedTime ?? defaults.entryTime),
      attachments: Array.isArray(existingMeta.attachments) ? existingMeta.attachments : [],
      links: {
        events: [],
        credentials: [],
        objectives: [],
        resources: [],
        devices: [],
        ...(existingMeta.links || {}),
      },
    });
    setSendSmsOnEdit(false);
    setEditSmsBody('');
    setEditSmsBodyDirty(false);
    setEditSmsIncludeIcs(true);
    setEditSmsIncludePortalLink(false);
  };

  const handleSaveEdit = async (e, id) => {
    e.preventDefault();
    const cleanedEditMeta = {
      ...editMeta,
      dateTime: editMeta.entryDate ? '' : (editMeta.dateTime || ''),
      includeInSummary: editIncludeInSummary,
    };
    if (isScheduledEventType(editType) && !cleanedEditMeta.entryDate && cleanedEditMeta.scheduledDateTime) {
      const [dPart, tPart] = String(cleanedEditMeta.scheduledDateTime).split('T');
      cleanedEditMeta.entryDate = dPart || '';
      cleanedEditMeta.entryTime = tPart ? tPart.slice(0, 5) : '';
    }
    const readableNote = buildReadableNote(editType, cleanedEditMeta);
    if (!readableNote) {
      alert('Please enter note details.');
      return;
    }
    const shouldSendSms = Boolean(sendSmsOnEdit || (isScheduledEventType(editType) && cleanedEditMeta.sendToClientSms));
    setUpdating(true);
    try {
      await updateTicketEvent(id, {
        event_type: editType,
        note: readableNote,
        status: editStatus && editStatus !== 'None' ? editStatus : null,
        metadata: cleanedEditMeta,
        include_in_summary: editIncludeInSummary,
      });

      if (editType === 'Account' || editType === 'Credentials') {
        await syncAccountToTicketAndProfile(editType, cleanedEditMeta);
      }
      if (isScheduledEventType(editType)) {
        await maybeDispatchScheduledEvent(editType, { ...cleanedEditMeta, sendToClientSms: false });
      }
      if (shouldSendSms) {
        try {
          const smsRes = await dispatchEventSmsFromComposer({
            type: editType,
            m: cleanedEditMeta,
            evId: id,
            customBody: editSmsBody,
            bodyDirty: editSmsBodyDirty,
            includeIcs: isScheduledEventType(editType) ? (editSmsIncludeIcs || Boolean(cleanedEditMeta.sendToClientSms)) : false,
            includePortalLink: editSmsIncludePortalLink,
          });
          if (smsRes?.skipped) {
            setCalendarNotice(`Changes saved. SMS skipped: ${smsRes.reason}.`);
          } else if (smsRes?.success) {
            setCalendarNotice(`Changes saved & SMS update ${smsRes.provider === 'logged' ? 'logged' : `sent to ${smsRes.to}`}.`);
          }
        } catch (smsErr) {
          setCalendarNotice(`Changes saved, but SMS dispatch failed: ${smsErr?.message || 'Unknown error'}`);
        }
      }

      setEditingId(null);
      setSendSmsOnEdit(false);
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

  const isSmsRelatedEvent = (ev) =>
    Boolean(ev?.metadata?.smsSent || ev?.metadata?.smsInbound || ev?.metadata?.contactMethod === 'SMS / Text');

  const filteredEvents = events.filter((ev) => {
    if (filterMode === 'summary' && !isEventIncludedInSummary(ev)) return false;
    if (filterMode === 'sms' && !isSmsRelatedEvent(ev)) return false;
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
          {calendarNotice && (
            <div
              className="text-xs"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.55rem 0.85rem',
                marginBottom: '0.75rem',
                borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.32)',
                color: '#34D399',
              }}
            >
              <span><CalendarCheck size={13} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />{calendarNotice}</span>
              <button type="button" className="slog-mini-btn" onClick={() => setCalendarNotice('')}>Dismiss</button>
            </div>
          )}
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
              <button
                type="button"
                className={`slog-pill-btn ${filterMode === 'sms' ? 'active' : ''}`}
                onClick={() => setFilterMode('sms')}
              >
                SMS Updates ({events.filter(isSmsRelatedEvent).length})
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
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
          </div>

          {/* Outcome / Recommendations Highlight Cards (matching Client Portal) */}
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
                      <BulletTree text={getHighlightBodyText(ev)} />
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
                      <BulletTree text={getHighlightBodyText(ev)} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Redesigned Color-Coded Cards / Table View */}
          {viewMode === 'table' ? (
            <div style={{ marginBottom: '1.25rem' }}>
              {editingId && (() => {
                const ev = events.find((item) => item.id === editingId);
                if (!ev) return null;
                const cfg = getEventTypeConfig(ev.event_type);
                return (
                  <div
                    className="slog-composer animate-fade-in"
                    style={{ borderLeft: `4px solid ${cfg.color}`, borderColor: cfg.border, marginBottom: '0.85rem' }}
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
                            const nextDef = buildDefaultMeta(nextT);
                            setEditType(nextT);
                            setEditMeta({
                              ...nextDef,
                              entryDate: editMeta.entryDate || nextDef.entryDate,
                              entryTime: editMeta.entryTime !== undefined ? editMeta.entryTime : nextDef.entryTime,
                              attachments: Array.isArray(editMeta.attachments) ? editMeta.attachments : [],
                              links: {
                                ...nextDef.links,
                                ...(editMeta.links || {}),
                              },
                              notes: editMeta.notes || '',
                            });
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
                        <label className="checkbox-label text-xs" style={{ gap: '0.4rem', color: '#34D399' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(sendSmsOnEdit || (isScheduledEventType(editType) && editMeta.sendToClientSms))}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSendSmsOnEdit(checked);
                              if (isScheduledEventType(editType)) {
                                setEditMeta({ ...editMeta, sendToClientSms: checked });
                              }
                            }}
                            style={{ width: '15px', height: '15px' }}
                          />
                          <span>Send SMS Update</span>
                        </label>
                      </div>
                      <DynamicFieldsForm
                        eventType={editType}
                        meta={editMeta}
                        onMetaChange={setEditMeta}
                        knownAccounts={knownAccounts}
                        knownIndividuals={knownIndividuals}
                        ticketId={ticket?.id}
                        ticket={ticket}
                        ticketDevices={ticketDevices}
                        eventId={ev.id}
                        events={events}
                        ticketFiles={ticketFiles}
                        onStatusSuggest={(s) => setEditStatus(s)}
                        onFileUploaded={onFilesChanged}
                      />
                      {(sendSmsOnEdit || (isScheduledEventType(editType) && editMeta.sendToClientSms)) && (
                        <SmsPreviewTray
                          eventType={editType}
                          meta={editMeta}
                          ticket={ticket}
                          clientProfile={clientProfile}
                          customBody={editSmsBody}
                          bodyDirty={editSmsBodyDirty}
                          includeIcs={editSmsIncludeIcs}
                          includePortalLink={editSmsIncludePortalLink}
                          onBodyChange={(val) => {
                            setEditSmsBody(val);
                            setEditSmsBodyDirty(true);
                          }}
                          onResetBody={() => {
                            setEditSmsBody('');
                            setEditSmsBodyDirty(false);
                          }}
                          onIncludeIcsChange={setEditSmsIncludeIcs}
                          onIncludePortalLinkChange={setEditSmsIncludePortalLink}
                          onOpenConsentModal={() => setShowSmsConsentModal(true)}
                        />
                      )}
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
              })()}
              {filteredEvents.length === 0 ? (
                <div className="client-empty-box">
                  {events.length === 0 ? 'No service log entries yet.' : 'No entries match the current filter.'}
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
                        <th style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEvents.map((ev) => {
                        const cfg = getEventTypeConfig(ev.event_type);
                        const status = getEventStatus(ev);
                        const isSummary = isEventIncludedInSummary(ev);
                        const headline = deriveCardHeadline(ev);
                        const chips = getMetadataChips(ev);
                        const hasMetaNotes = Boolean(ev.metadata?.notes && String(ev.metadata.notes).trim());
                        const nonMetaKeys = Object.keys(ev.metadata || {}).filter(
                          (k) => ![
                            'includeInSummary', 'entryDate', 'entryTime', 'attachments', 'dateTime', 'links',
                            'sendToClientSms', 'smsSent', 'smsInbound', 'smsDeliveryStatus', 'smsMessageId',
                            'smsSid', 'smsProvider', 'smsSentAt', 'smsTo', 'smsFrom', 'smsHasIcs',
                            'smsAttachmentCount', 'smsCustomBody', 'smsError', 'direction', 'linkedResourceCode',
                          ].includes(k)
                        );
                        const bodyText = hasMetaNotes
                          ? ev.metadata.notes
                          : (nonMetaKeys.length > 0 ? '' : ev.note);
                        const displayDateTime = formatEntryDateTime(
                          ev.metadata?.entryDate,
                          ev.metadata?.entryTime,
                          ev.metadata?.dateTime,
                          ev.created_at
                        ) || '—';

                        return (
                          <tr
                            key={ev.id}
                            className="slog-table-row-clickable"
                            style={{ background: cfg.bg }}
                            onClick={(e) => {
                              if (e.target.closest('button, a, input, select, textarea, label')) return;
                              startEdit(ev);
                            }}
                          >
                            <td
                              className="monospace"
                              style={{
                                fontSize: '0.75rem',
                                whiteSpace: 'nowrap',
                                color: '#94A3B8',
                                verticalAlign: 'top',
                                borderLeft: `3px solid ${cfg.color}`,
                              }}
                            >
                              {displayDateTime}
                            </td>
                            <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                              <span
                                className="slog-type-pill"
                                style={{
                                  color: cfg.color,
                                  background: 'rgba(0, 0, 0, 0.35)',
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
                                  {chips.map((c, idx) => {
                                    const isCopyable = ['User ID', 'Password/PIN', 'Security PIN', 'Recovery', 'URL'].includes(c.label);
                                    const chipCopyKey = `tbl-${ev.id}-${c.label}-${idx}`;
                                    return (
                                      <span key={idx} className="slog-chip" style={{ fontSize: '0.7rem' }}>
                                        <strong>{c.label}:</strong> {c.value}
                                        {isCopyable && (
                                          <button
                                            type="button"
                                            className="slog-mini-btn"
                                            style={{ marginLeft: '0.3rem', padding: '1px 4px', fontSize: '0.62rem' }}
                                            onClick={() => {
                                              navigator.clipboard?.writeText(String(c.value || ''));
                                              setCopiedKey(chipCopyKey);
                                              setTimeout(() => setCopiedKey(null), 1500);
                                            }}
                                            title={`Copy ${c.label}`}
                                          >
                                            {copiedKey === chipCopyKey ? <Check size={9} /> : <Copy size={9} />}
                                          </button>
                                        )}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                              {bodyText && <BulletTree text={bodyText} />}
                            </td>
                            <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                              <div className="flex flex-col gap-1 items-start">
                                {status && (
                                  <span className={`status-badge event-status-${String(status).toLowerCase().replace(/\s+/g, '-')}`} style={{ fontSize: '0.68rem', padding: '0.18rem 0.52rem' }}>
                                    {status}
                                  </span>
                                )}
                                {isSummary && (
                                  <span className="summary-indicator-badge" style={{ fontSize: '0.62rem' }}>
                                    Summary
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap', textAlign: 'right' }}>
                              <div className="flex items-center justify-end gap-1">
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
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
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
                              const nextDef = buildDefaultMeta(nextT);
                              setEditType(nextT);
                              setEditMeta({
                                ...nextDef,
                                entryDate: editMeta.entryDate || nextDef.entryDate,
                                entryTime: editMeta.entryTime !== undefined ? editMeta.entryTime : nextDef.entryTime,
                                attachments: Array.isArray(editMeta.attachments) ? editMeta.attachments : [],
                                links: {
                                  ...nextDef.links,
                                  ...(editMeta.links || {}),
                                },
                                notes: editMeta.notes || '',
                              });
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
                          <label className="checkbox-label text-xs" style={{ gap: '0.4rem', color: '#34D399' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(sendSmsOnEdit || (isScheduledEventType(editType) && editMeta.sendToClientSms))}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setSendSmsOnEdit(checked);
                                if (isScheduledEventType(editType)) {
                                  setEditMeta({ ...editMeta, sendToClientSms: checked });
                                }
                              }}
                              style={{ width: '15px', height: '15px' }}
                            />
                            <span>Send SMS Update</span>
                          </label>
                        </div>

                        <DynamicFieldsForm
                          eventType={editType}
                          meta={editMeta}
                          onMetaChange={setEditMeta}
                          knownAccounts={knownAccounts}
                          knownIndividuals={knownIndividuals}
                          ticketId={ticket?.id}
                          ticket={ticket}
                          ticketDevices={ticketDevices}
                          eventId={ev.id}
                          events={events}
                          ticketFiles={ticketFiles}
                          onStatusSuggest={(s) => setEditStatus(s)}
                          onFileUploaded={onFilesChanged}
                        />

                        {(sendSmsOnEdit || (isScheduledEventType(editType) && editMeta.sendToClientSms)) && (
                          <SmsPreviewTray
                            eventType={editType}
                            meta={editMeta}
                            ticket={ticket}
                            clientProfile={clientProfile}
                            customBody={editSmsBody}
                            bodyDirty={editSmsBodyDirty}
                            includeIcs={editSmsIncludeIcs}
                            includePortalLink={editSmsIncludePortalLink}
                            onBodyChange={(val) => {
                              setEditSmsBody(val);
                              setEditSmsBodyDirty(true);
                            }}
                            onResetBody={() => {
                              setEditSmsBody('');
                              setEditSmsBodyDirty(false);
                            }}
                            onIncludeIcsChange={setEditSmsIncludeIcs}
                            onIncludePortalLinkChange={setEditSmsIncludePortalLink}
                            onOpenConsentModal={() => setShowSmsConsentModal(true)}
                          />
                        )}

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
                const nonMetaKeys = Object.keys(ev.metadata || {}).filter(
                  (k) => ![
                    'includeInSummary', 'entryDate', 'entryTime', 'attachments', 'dateTime', 'links',
                    'sendToClientSms', 'smsSent', 'smsInbound', 'smsDeliveryStatus', 'smsMessageId',
                    'smsSid', 'smsProvider', 'smsSentAt', 'smsTo', 'smsFrom', 'smsHasIcs',
                    'smsAttachmentCount', 'smsCustomBody', 'smsError', 'direction', 'linkedResourceCode',
                  ].includes(k)
                );
                const bodyText = hasMetaNotes
                  ? ev.metadata.notes
                  : (nonMetaKeys.length > 0 ? '' : ev.note);
                const transcriptText = ev.metadata?.transcriptText || '';
                const transcriptFile = ev.metadata?.transcriptFile;
                const entryAttachments = Array.isArray(ev.metadata?.attachments) ? ev.metadata.attachments : [];
                const displayDateTime = formatEntryDateTime(
                  ev.metadata?.entryDate,
                  ev.metadata?.entryTime,
                  ev.metadata?.dateTime,
                  ev.created_at
                );

                return (
                  <div
                    key={ev.id}
                    id={`slog-card-${ev.id}`}
                    className="slog-card"
                    title="Click anywhere on this entry to edit"
                    onClick={(e) => {
                      if (e.target.closest('button, a, input, select, textarea, label')) return;
                      startEdit(ev);
                    }}
                    style={{
                      background: cfg.bg,
                      borderColor: cfg.border,
                      borderLeftColor: cfg.color,
                      cursor: 'pointer',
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
                        {isScheduledEventType(ev.event_type) && ev.metadata?.meetingStatus && (
                          <span className={`dev-badge ${ev.metadata.meetingStatus === 'Confirmed' ? 'emerald' : ev.metadata.meetingStatus === 'Canceled' ? 'danger' : 'orange'}`} style={{ fontSize: '0.68rem' }}>
                            {ev.metadata.meetingStatus}
                          </span>
                        )}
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
                          {chips.map((c, idx) => {
                            const isCopyable = ['User ID', 'Password/PIN', 'Security PIN', 'Recovery', 'URL'].includes(c.label);
                            const chipCopyKey = `${ev.id}-${c.label}-${idx}`;
                            return (
                              <span key={idx} className="slog-chip">
                                <strong>{c.label}:</strong> {c.value}
                                {isCopyable && (
                                  <button
                                    type="button"
                                    className="slog-mini-btn"
                                    style={{ marginLeft: '0.35rem', padding: '1px 5px', fontSize: '0.65rem' }}
                                    onClick={() => {
                                      navigator.clipboard?.writeText(String(c.value || ''));
                                      setCopiedKey(chipCopyKey);
                                      setTimeout(() => setCopiedKey(null), 1500);
                                    }}
                                    title={`Copy ${c.label}`}
                                  >
                                    {copiedKey === chipCopyKey ? <Check size={10} /> : <Copy size={10} />}
                                  </button>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {bodyText && <BulletTree text={bodyText} />}

                      {ev.metadata?.links && (() => {
                        const lk = ev.metadata.links;
                        const items = [
                          ...(lk.events || []).map((x) => ({ kind: 'events', tag: 'Event', ...x })),
                          ...(lk.credentials || []).map((x) => ({ kind: 'credentials', tag: 'Credential', ...x })),
                          ...(lk.objectives || []).map((x) => ({ kind: 'objectives', tag: 'Objective', ...x })),
                          ...(lk.resources || []).map((x) => ({ kind: 'resources', tag: 'Resource', ...x })),
                          ...(lk.devices || []).map((x) => ({ kind: 'devices', tag: 'Device', ...x })),
                        ];
                        if (items.length === 0) return null;
                        return (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
                            {items.map((item, lIdx) => (
                              <button
                                key={`${item.kind}-${item.id}-${lIdx}`}
                                type="button"
                                className="dev-badge blue"
                                style={{ cursor: 'pointer', fontSize: '0.7rem' }}
                                onClick={() => {
                                  if (item.kind === 'events') {
                                    document.getElementById(`slog-card-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  } else if (onNavigateCrossLink) {
                                    onNavigateCrossLink(item.kind, item.id);
                                  }
                                }}
                                title={`Jump to ${item.tag}: ${item.label}`}
                              >
                                <Link2 size={11} /> {item.tag}: {item.label}
                              </button>
                            ))}
                          </div>
                        );
                      })()}

                      {isScheduledEventType(ev.event_type) && (ev.metadata?.entryDate || ev.metadata?.scheduledDateTime) && (() => {
                        const m = ev.metadata || {};
                        const resolvedDate = m.entryDate || String(m.scheduledDateTime || '').split('T')[0];
                        const resolvedTime = m.entryTime || String(m.scheduledDateTime || '').split('T')[1]?.slice(0, 5) || '09:00';
                        const iv = buildMeetingInterval(resolvedDate, resolvedTime, m.durationMinutes || 60);
                        if (!iv.isValid) return null;
                        const title = m.meetingTitle || m.topic || `6th Sense Personal ${ev.event_type} — ${ticket?.client || ticket?.name || 'Client'}`;
                        const gcalUrl = buildGoogleCalendarUrl({
                          title: `${title} (${m.meetingStatus || 'Confirmed'})`,
                          start: iv.start,
                          end: iv.end,
                          location: m.location || '',
                          description: m.notes || ev.note || '',
                          attendees: m.attendees || '',
                        });
                        return (
                          <div className="slog-meeting-cal-strip">
                            <a
                              href={gcalUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="slog-mini-btn"
                              style={{ textDecoration: 'none' }}
                            >
                              <ExternalLink size={11} /> Add to Google Cal
                            </a>
                            <button
                              type="button"
                              className="slog-mini-btn"
                              onClick={() =>
                                downloadMeetingIcs({
                                  uid: `${String(ev.event_type).toLowerCase()}-${ev.id}@6thsensepersonal`,
                                  title,
                                  start: iv.start,
                                  end: iv.end,
                                  location: m.location || '',
                                  description: m.notes || ev.note || '',
                                  attendees: m.attendees || '',
                                  attendeeEmail: ticket?.email || '',
                                  meetingStatus: m.meetingStatus || 'Confirmed',
                                })
                              }
                            >
                              <Download size={11} /> Download .ics
                            </button>
                            <button
                              type="button"
                              className="slog-mini-btn"
                              disabled={dispatchingEventId === ev.id}
                              onClick={() => handleManualDispatchInvite(ev)}
                              title="Send calendar invite to client email and post to Client Portal"
                            >
                              <Mail size={11} /> {dispatchingEventId === ev.id ? 'Sending...' : 'Send to Email & Portal'}
                            </button>
                            <button
                              type="button"
                              className="slog-mini-btn"
                              onClick={() => setSmsComposerTarget({ event: ev, files: entryAttachments })}
                              title="Send calendar invite (.ics) and details via SMS/MMS"
                            >
                              <Smartphone size={11} /> Send .ics via SMS
                            </button>
                          </div>
                        );
                      })()}

                      {(entryAttachments.length > 0 || transcriptFile?.fileName) && (
                        <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {entryAttachments.map((att, aIdx) => {
                            const canPreview = onPreviewFile && classifyFile(att.fileName, att.url).isPreviewable;
                            return canPreview ? (
                              <button
                                key={`${att.id || att.fileName}-${aIdx}`}
                                type="button"
                                onClick={() => onPreviewFile({ id: att.id, fileName: att.fileName, url: att.url })}
                                className="dev-badge blue"
                                style={{ cursor: 'pointer' }}
                                title={`Preview ${att.fileName}`}
                              >
                                <Eye size={12} /> {att.fileName}
                              </button>
                            ) : (
                              <a
                                key={`${att.id || att.fileName}-${aIdx}`}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="dev-badge blue"
                                style={{ textDecoration: 'none' }}
                              >
                                <Paperclip size={12} /> {att.fileName}
                              </a>
                            );
                          })}
                          {transcriptFile?.fileName && (
                            onPreviewFile && classifyFile(transcriptFile.fileName, transcriptFile.url).isPreviewable ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onPreviewFile({
                                    id: `transcript-${ev.id}`,
                                    fileName: transcriptFile.fileName,
                                    url: transcriptFile.url,
                                  })
                                }
                                className="dev-badge blue"
                                style={{ cursor: 'pointer' }}
                                title={`Preview ${transcriptFile.fileName}`}
                              >
                                <Eye size={12} /> Transcript: {transcriptFile.fileName}
                              </button>
                            ) : (
                              <a
                                href={transcriptFile.url}
                                target="_blank"
                                rel="noreferrer"
                                className="dev-badge blue"
                                style={{ textDecoration: 'none' }}
                              >
                                <Paperclip size={12} /> Transcript: {transcriptFile.fileName}
                              </a>
                            )
                          )}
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

                      {ev.metadata?.smsInbound && entryAttachments.length > 0 && onLinkFileToResource && getTicketResources(ticket).length > 0 && (
                        <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span className="text-xs text-muted">Link SMS attachment(s) to Resource:</span>
                          <select
                            className="form-input text-xs"
                            style={{ width: 'auto', padding: '0.22rem 0.5rem' }}
                            value=""
                            onChange={async (e) => {
                              const resId = e.target.value;
                              if (!resId) return;
                              await onLinkFileToResource(resId, entryAttachments);
                              if (onEventsChanged) await onEventsChanged();
                            }}
                          >
                            <option value="">-- Select Required Resource --</option>
                            {getTicketResources(ticket).map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.code}: {r.name}
                              </option>
                            ))}
                          </select>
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
                        {ev.metadata?.smsInbound && (
                          <span className="sms-badge-inbound" title={`Inbound SMS from ${ev.metadata?.smsFrom || ev.metadata?.contactTarget || ''}`}>
                            📩 SMS Inbound
                          </span>
                        )}
                        {ev.metadata?.smsSent && (() => {
                          const ds = String(ev.metadata?.smsDeliveryStatus || 'sent').toLowerCase();
                          const isFailed = ds === 'failed' || ds === 'undelivered';
                          const label =
                            ds === 'delivered'
                              ? '📱 SMS Delivered'
                              : ds === 'logged'
                                ? '📱 SMS Logged'
                                : isFailed
                                  ? '⚠️ SMS Failed'
                                  : '📱 SMS Sent';
                          return (
                            <span
                              className={isFailed ? 'sms-badge-failed' : 'sms-badge-sent'}
                              title={ev.metadata?.smsError || `Sent to ${ev.metadata?.smsTo || ''}`}
                            >
                              {label}
                            </span>
                          );
                        })()}
                        {ev.metadata?.smsHasIcs && (
                          <span className="dev-badge purple" style={{ fontSize: '0.64rem' }}>
                            📅 .ics SMS
                          </span>
                        )}
                        {Number(ev.metadata?.smsAttachmentCount) > 0 && (
                          <span className="dev-badge blue" style={{ fontSize: '0.64rem' }}>
                            📎 MMS ×{ev.metadata.smsAttachmentCount}
                          </span>
                        )}
                      </div>
                      <div className="slog-aside-actions">
                        <button
                          type="button"
                          onClick={() => setSmsComposerTarget({ event: ev, files: entryAttachments })}
                          className="slog-icon-btn"
                          title="Send this entry via SMS/MMS"
                        >
                          <Send size={13} />
                        </button>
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
          )}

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
              <label className="checkbox-label text-xs" style={{ gap: '0.4rem', color: '#34D399' }}>
                <input
                  type="checkbox"
                  checked={Boolean(sendSmsOnAdd || (isScheduledEventType(eventType) && meta.sendToClientSms))}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSendSmsOnAdd(checked);
                    if (isScheduledEventType(eventType)) {
                      setMeta({ ...meta, sendToClientSms: checked });
                    }
                  }}
                  style={{ width: '15px', height: '15px' }}
                />
                <span>Send SMS Update</span>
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
              knownIndividuals={knownIndividuals}
              ticketId={ticket?.id}
              ticket={ticket}
              ticketDevices={ticketDevices}
              events={events}
              ticketFiles={ticketFiles}
              onStatusSuggest={(s) => setEventStatus(s)}
              onFileUploaded={onFilesChanged}
            />

            {(sendSmsOnAdd || (isScheduledEventType(eventType) && meta.sendToClientSms)) && (
              <SmsPreviewTray
                eventType={eventType}
                meta={meta}
                ticket={ticket}
                clientProfile={clientProfile}
                customBody={addSmsBody}
                bodyDirty={addSmsBodyDirty}
                includeIcs={addSmsIncludeIcs}
                includePortalLink={addSmsIncludePortalLink}
                onBodyChange={(val) => {
                  setAddSmsBody(val);
                  setAddSmsBodyDirty(true);
                }}
                onResetBody={() => {
                  setAddSmsBody('');
                  setAddSmsBodyDirty(false);
                }}
                onIncludeIcsChange={setAddSmsIncludeIcs}
                onIncludePortalLinkChange={setAddSmsIncludePortalLink}
                onOpenConsentModal={() => setShowSmsConsentModal(true)}
              />
            )}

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

      <SmsComposerModal
        open={Boolean(smsComposerTarget)}
        ticket={ticket}
        clientProfile={clientProfile}
        initialEvent={smsComposerTarget?.event || null}
        initialFiles={smsComposerTarget?.files || []}
        ticketFiles={ticketFiles}
        initialBody={smsComposerTarget?.initialBody || ''}
        onClose={() => setSmsComposerTarget(null)}
        onOpenConsentModal={() => setShowSmsConsentModal(true)}
        onSent={async (res) => {
          setCalendarNotice(
            `SMS update ${res?.provider === 'logged' ? 'logged' : `sent to ${res?.to || 'client'}`}.`
          );
          if (res?.chatMessage && onChatMessageSent) onChatMessageSent(res.chatMessage);
          if (res?.icsFile && onFilesChanged) await onFilesChanged();
          if (onEventsChanged) await onEventsChanged();
        }}
      />

      <SmsConsentModal
        open={showSmsConsentModal}
        mode="tech-verbal"
        ticket={ticket}
        clientProfile={clientProfile}
        onClose={() => setShowSmsConsentModal(false)}
        onSaved={async (res) => {
          if (onSmsConsentChanged) await onSmsConsentChanged(res);
          if (onEventsChanged) await onEventsChanged();
        }}
      />
    </div>
  );
}
