import { useState, useEffect, useCallback } from 'react';
import { Search, ClipboardList, MessageSquare, DollarSign, Ticket, FileInput, X, ArrowRight, User, Phone, Mail, Clock, Shield, ShieldCheck, Zap, ChevronDown, ChevronRight, Unlock, Hash, Pause, Ban, Trash2, TrendingUp, MapPin, Smartphone, Pencil, CheckCircle, LayoutGrid, Table as TableIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  fetchAllQuotes,
  subscribeQuotes,
  updateQuote,
  convertQuoteToTicket,
  deleteQuote,
  generateCostSavingAuditPrint,
  syncDevicesToClientProfile,
} from '../api/data';
import { isSupabaseConfigured } from '../lib/supabase';
import { pushTechUiPref, SITE_SETTINGS_SYNC_EVENT } from '../lib/siteSettingsSync';
import { formatJobType } from '../lib/formatJobType';
import { generateTicketCode } from '../lib/ticketCode';
import { formatPhone } from '../lib/formatPhone';
import { serviceCategories } from '../lib/services';
import DeviceLineDisplay from '../components/DeviceLineDisplay';
import DeviceLineEditor from '../components/DeviceLineEditor';
import ClientAuthorizationModal from '../components/ClientAuthorizationModal';
import ClientAuditReportView, { extractAuditSummaryStats } from '../components/ClientAuditReportView';
import {
  normalizeDeviceLine,
  extractChildList,
  calculateAgeFromDob,
  isMobileDeviceType,
} from '../lib/deviceSchema';
import { getTicketObjectives } from '../lib/consultingSchema';
import './TechDashboard.css';

// Statuses that need action vs. resolved
const ACTION_STATUSES = ['Pending', 'Estimated', 'Authorized'];

// Request type display names
const REQUEST_TYPE_LABELS = {
  price_quote: 'Custom Quotes',
  general_info: 'General Repair Questions',
  status_update: 'Status Check Requests',
};
const REQUEST_TYPE_ACCENTS = {
  price_quote: '#F97316',
  general_info: '#888888',
  status_update: '#F97316',
};

function StatusGroup({ title, quotes, onSelect, defaultOpen = false, accent, viewMode = 'cards' }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!quotes.length) return null;
  return (
    <div className="quote-group" style={{ marginBottom: '1rem' }}>
      <button
        className="quote-group-header"
        onClick={() => setOpen(o => !o)}
        style={{ borderLeft: `3px solid ${accent}` }}
      >
        <span className="flex items-center gap-2">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="font-semibold" style={{ color: accent }}>{title}</span>
          <span className="quote-group-count">{quotes.length}</span>
        </span>
        <span className="text-muted text-sm">{open ? 'Collapse' : 'Expand'}</span>
      </button>
      {open && (
        viewMode === 'cards' ? (
          <div className="ticket-grid animate-fade-in">
            {quotes.map((q) => {
              const isAuditQuote =
                q.service === 'cost-saving-audit' ||
                Boolean(q.intake?.auditAnswers || q.intake?.breakdown);
              const stats = isAuditQuote ? extractAuditSummaryStats(q) : null;
              const desc = String(q.description || '').trim();
              const snippet = desc.length > 110 ? `${desc.slice(0, 110)}…` : desc;
              return (
                <div
                  key={q.id}
                  className="ticket-card glass-panel"
                  style={{ borderLeft: `3px solid ${accent}` }}
                  onClick={() => onSelect(q)}
                  onKeyDown={(e) => e.key === 'Enter' && onSelect(q)}
                  role="button"
                  tabIndex={0}
                >
                  <div className="ticket-card-header">
                    <span className="ticket-id" style={{ fontFamily: 'monospace', color: q.ticket_code ? '#34D399' : undefined }}>
                      {q.ticket_code || 'No Code'}
                    </span>
                    <span className={`status-badge ${(q.status || 'pending').toLowerCase().replace(/ /g, '-')}`}>
                      {q.status || 'Pending'}
                    </span>
                  </div>
                  <div className="ticket-card-body">
                    <h3 className="ticket-client" style={{ marginBottom: '0.15rem' }}>{q.name}</h3>
                    {q.email && <p className="text-xs text-muted" style={{ margin: '0 0 0.5rem' }}>{q.email}</p>}
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <span className="ticket-service" style={{ margin: 0, fontWeight: 600 }}>
                        {q.service ? formatJobType(q.service) : 'General Inquiry'}
                      </span>
                      {stats && stats.totalAnnualRecurring > 0 && (
                        <span className="dev-badge emerald" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                          ~${Math.round(stats.totalAnnualRecurring).toLocaleString()}/yr
                        </span>
                      )}
                      {q.estimate_amount && (
                        <span className="dev-badge orange monospace" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                          Est: ${q.estimate_amount}
                        </span>
                      )}
                    </div>
                    {snippet && (
                      <p className="text-xs text-muted" style={{ margin: 0, lineHeight: 1.45 }}>
                        {snippet}
                      </p>
                    )}
                  </div>
                  <div className="ticket-card-footer">
                    <span className="text-muted text-sm">{new Date(q.created_at).toLocaleDateString()}</span>
                    <span className={`priority-badge ${(q.priority || 'normal').toLowerCase()}`}>
                      {q.priority || 'Normal'} Priority
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="quotes-table-wrap glass-panel">
            <table className="quotes-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Client</th>
                  <th>Service</th>
                  <th>Priority</th>
                  <th>Estimate</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((q) => (
                  <tr
                    key={q.id}
                    onClick={() => onSelect(q)}
                    className="clickable-row"
                  >
                    <td style={{ borderLeft: `3px solid ${accent}` }}>
                      {q.ticket_code ? (
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981', fontSize: '0.85rem' }}>
                          {q.ticket_code}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="text-muted text-sm whitespace-nowrap">
                      {new Date(q.created_at).toLocaleDateString()}
                    </td>
                    <td>
                      <span className={`status-badge ${(q.status || 'pending').toLowerCase().replace(/ /g, '-')}`}>
                        {q.status}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-col">
                        <span>{q.name}</span>
                        <span className="text-xs text-muted">{q.email}</span>
                      </div>
                    </td>
                    <td>
                      {(() => {
                        const isAuditQuote =
                          q.service === 'cost-saving-audit' ||
                          Boolean(q.intake?.auditAnswers || q.intake?.breakdown);
                        const stats = isAuditQuote ? extractAuditSummaryStats(q) : null;
                        return (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{q.service ? formatJobType(q.service) : <span className="text-muted">—</span>}</span>
                            {stats && stats.totalAnnualRecurring > 0 && (
                              <span
                                className="dev-badge emerald"
                                style={{ fontSize: '0.68rem', padding: '1px 6px', whiteSpace: 'nowrap' }}
                              >
                                ~${Math.round(stats.totalAnnualRecurring).toLocaleString()}/yr
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td>
                      <span className={`priority-badge ${(q.priority || 'normal').toLowerCase()}`}>
                        {q.priority || 'Normal'}
                      </span>
                    </td>
                    <td>{q.estimate_amount ? `$${q.estimate_amount}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}

function RequestTypeGroup({ requestType, quotes, onSelect, viewMode = 'cards' }) {
  const [open, setOpen] = useState(true);
  const label = REQUEST_TYPE_LABELS[requestType] || requestType;
  const accent = REQUEST_TYPE_ACCENTS[requestType] || '#94a3b8';

  if (!quotes.length) return null;

  const actionQuotes = quotes.filter(q => ACTION_STATUSES.includes(q.status));
  const repliedQuotes = quotes.filter(q => q.status === 'Replied');
  const convertedQuotes = quotes.filter(q => q.status === 'Converted');
  const onHoldQuotes = quotes.filter(q => q.status === 'On Hold');
  const cancelledQuotes = quotes.filter(q => q.status === 'Cancelled');
  const otherQuotes = quotes.filter(q =>
    !ACTION_STATUSES.includes(q.status) && !['Replied', 'Converted', 'On Hold', 'Cancelled'].includes(q.status)
  );

  return (
    <div style={{ marginBottom: '2rem' }}>
      <button
        className="quote-group-header"
        onClick={() => setOpen(o => !o)}
        style={{
          borderLeft: `4px solid ${accent}`,
          background: 'rgba(200, 194, 184, 0.12)',
          marginBottom: open ? '0.75rem' : 0,
          padding: '0.85rem 1.25rem',
        }}
      >
        <span className="flex items-center gap-3">
          {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          <span className="font-semibold" style={{ color: accent, fontSize: '1.05rem' }}>{label}</span>
          <span className="quote-group-count" style={{ fontSize: '0.8rem' }}>{quotes.length}</span>
        </span>
        <span className="text-muted text-sm">{open ? 'Collapse' : 'Expand'}</span>
      </button>

      {open && (
        <div style={{ paddingLeft: '0.5rem' }}>
          <StatusGroup title="Needs Action" quotes={actionQuotes} onSelect={onSelect} defaultOpen={true} accent="#F97316" viewMode={viewMode} />
          <StatusGroup title="Replied" quotes={repliedQuotes} onSelect={onSelect} defaultOpen={false} accent="#888888" viewMode={viewMode} />
          <StatusGroup title="Converted" quotes={convertedQuotes} onSelect={onSelect} defaultOpen={false} accent="#10b981" viewMode={viewMode} />
          <StatusGroup title="On Hold" quotes={onHoldQuotes} onSelect={onSelect} defaultOpen={false} accent="#FB923C" viewMode={viewMode} />
          <StatusGroup title="Cancelled" quotes={cancelledQuotes} onSelect={onSelect} defaultOpen={false} accent="#FCA5A5" viewMode={viewMode} />
          {otherQuotes.length > 0 && (
            <StatusGroup title="Other" quotes={otherQuotes} onSelect={onSelect} defaultOpen={false} accent="#94A3B8" viewMode={viewMode} />
          )}
        </div>
      )}
    </div>
  );
}

export default function QuoteRequestsPanel() {
  const navigate = useNavigate();
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem('6s_tech_quotes_view');
      return saved === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const changeViewMode = (mode) => {
    setViewMode(mode);
    try { localStorage.setItem('6s_tech_quotes_view', mode); } catch { /* ignore */ }
    pushTechUiPref('6s_tech_quotes_view', mode);
  };
  useEffect(() => {
    const onSynced = () => {
      try {
        const saved = localStorage.getItem('6s_tech_quotes_view');
        if (saved === 'cards' || saved === 'table') setViewMode(saved);
      } catch { /* ignore */ }
    };
    window.addEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
  }, []);

  // Action states
  const [techResponse, setTechResponse] = useState('');
  const [estimateAmount, setEstimateAmount] = useState('');
  const [updating, setUpdating] = useState(false);

  // Editing states for Info Request
  const [editingDevices, setEditingDevices] = useState(false);
  const [deviceLinesForm, setDeviceLinesForm] = useState([]);
  const [editingContact, setEditingContact] = useState(false);
  const [contactForm, setContactForm] = useState({});
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authNotice, setAuthNotice] = useState('');

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setError('');
    try {
      const rows = await fetchAllQuotes();
      setQuotes(rows);
      setSelectedQuote(prev => {
        if (!prev) return null;
        return rows.find(r => r.id === prev.id) || null;
      });
    } catch (e) {
      setError(e.message || 'Failed to load quotes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return undefined;
    return subscribeQuotes(() => load());
  }, [load]);

  const handleUpdate = async (updates) => {
    if (!selectedQuote) return;
    setUpdating(true);
    try {
      await updateQuote(selectedQuote.id, updates);
    } catch (err) {
      alert(err.message || 'Update failed');
    } finally {
      setUpdating(false);
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!techResponse.trim()) return;
    await handleUpdate({ tech_response: techResponse.trim(), status: 'Replied' });
    setTechResponse('');
  };

  const handleSetEstimate = async (e) => {
    e.preventDefault();
    if (!estimateAmount) return;
    await handleUpdate({ estimate_amount: parseFloat(estimateAmount), status: 'Estimated' });
    setEstimateAmount('');
  };
  
  const handleStatusUpdate = async (newStatus) => {
    if (!selectedQuote) return;
    const confirmMsg = newStatus === 'Cancelled' 
      ? 'Are you sure you want to cancel this request?' 
      : `Move this request to ${newStatus}?`;
    if (!window.confirm(confirmMsg)) return;
    await handleUpdate({ status: newStatus });
  };

  const handleDeleteQuote = async () => {
    if (!selectedQuote) return;
    if (!window.confirm('Are you sure you want to permanently delete this request? This action cannot be undone.')) return;
    setUpdating(true);
    try {
      await deleteQuote(selectedQuote.id);
      setSelectedQuote(null);
      await load();
    } catch (err) {
      alert(err.message || 'Failed to delete request');
    } finally {
      setUpdating(false);
    }
  };

  const getQuoteLines = (quote) => {
    if (!quote) return [];
    if (quote.intake?.hasDevices === false || quote.device_type === 'None / Consulting') {
      return Array.isArray(quote.intake?.lines) ? quote.intake.lines.map((l, i) => normalizeDeviceLine(l, i)) : [];
    }
    if (Array.isArray(quote.intake?.lines) && quote.intake.lines.length > 0) {
      return quote.intake.lines.map((l, i) => normalizeDeviceLine(l, i));
    }
    if (quote.device_type || quote.brand || quote.model || quote.os) {
      return [normalizeDeviceLine({
        type: quote.device_type || 'Smartphone',
        brand: quote.brand || '',
        model: quote.model || '',
        os: quote.os || '',
      }, 0)];
    }
    return [];
  };

  const startEditDevices = () => {
    const lines = getQuoteLines(selectedQuote);
    setDeviceLinesForm(lines.length > 0 ? JSON.parse(JSON.stringify(lines)) : [normalizeDeviceLine({}, 0)]);
    setEditingDevices(true);
  };

  const handleSaveQuoteDevices = async (e) => {
    e.preventDefault();
    if (!selectedQuote) return;
    const normalized = deviceLinesForm.map((l, idx) => normalizeDeviceLine(l, idx));
    const primary = normalized[0] || {};
    const childInfo = extractChildList(normalized, selectedQuote.intake?.childInfo || []);
    const nextIntake = {
      ...(selectedQuote.intake || {}),
      lines: normalized,
      childInfo,
    };
    await handleUpdate({
      device_type: primary.type || null,
      brand: primary.brand || null,
      model: primary.model || null,
      os: primary.os || null,
      intake: nextIntake,
    });
    await syncDevicesToClientProfile(selectedQuote.email, normalized, { child_info: childInfo }, { createIfMissing: false });
    setEditingDevices(false);
  };

  const startEditContact = () => {
    if (!selectedQuote) return;
    setContactForm({
      name: selectedQuote.name || '',
      email: selectedQuote.email || '',
      phone: selectedQuote.phone || '',
      address: selectedQuote.address || '',
      preferred_contact: selectedQuote.preferred_contact || 'Email',
      snap_medicaid: selectedQuote.snap_medicaid || '',
      hardship_financing: Boolean(selectedQuote.hardship_financing),
      hardship_details: selectedQuote.hardship_details || '',
    });
    setEditingContact(true);
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    if (!selectedQuote) return;
    await handleUpdate({
      name: contactForm.name.trim(),
      email: contactForm.email.trim().toLowerCase(),
      phone: contactForm.phone.trim(),
      address: contactForm.address ? contactForm.address.trim() : null,
      preferred_contact: contactForm.preferred_contact || 'Email',
      snap_medicaid: contactForm.snap_medicaid || null,
      hardship_financing: Boolean(contactForm.hardship_financing),
      hardship_details: contactForm.hardship_details || null,
    });
    setEditingContact(false);
  };

  const generateTicketAction = async () => {
    if (!selectedQuote) return;
    if (!window.confirm('Convert this request into an active service ticket?')) return;
    setUpdating(true);
    try {
      const ticketCode = generateTicketCode();
      await convertQuoteToTicket(selectedQuote, ticketCode);
      await load();
      alert('Ticket generated successfully! Code: ' + ticketCode);
    } catch (err) {
      alert(err.message || 'Failed to generate ticket');
    } finally {
      setUpdating(false);
    }
  };

  const handleTechAuthorizeQuote = async (authInput) => {
    if (!selectedQuote) return null;
    setUpdating(true);
    try {
      const ticketCode = generateTicketCode();
      const created = await convertQuoteToTicket(selectedQuote, ticketCode, {
        ...authInput,
        source: 'tech-portal',
        method: 'In-Person Digital Signature (Tech Portal)',
        authMethod: 'In-Person Digital Signature',
      });
      setAuthNotice(
        `Client signed in person! Request converted into Authorized ticket ${ticketCode}.`
      );
      await load();
      return created?.__authResult || { ticket: created };
    } finally {
      setUpdating(false);
    }
  };

  const generateIntakeForm = () => {
    if (!selectedQuote) return;
    const params = new URLSearchParams({
      service: selectedQuote.service || '',
      name: selectedQuote.name,
      email: selectedQuote.email,
      phone: selectedQuote.phone,
      device: selectedQuote.device_type || '',
      brand: `${selectedQuote.brand || ''} ${selectedQuote.model || ''}`.trim(),
      os: selectedQuote.os || ''
    });
    navigate(`/intake?${params.toString()}`);
  };

  const filtered = quotes.filter((q) => {
    const s = search.trim().toLowerCase();
    if (!s) return true;
    return (
      q.name?.toLowerCase().includes(s) ||
      q.email?.toLowerCase().includes(s) ||
      q.phone?.includes(s) ||
      q.service?.toLowerCase().includes(s) ||
      q.description?.toLowerCase().includes(s) ||
      q.status?.toLowerCase().includes(s) ||
      q.ticket_code?.toLowerCase().includes(s)
    );
  });

  // Group by request type
  const requestTypes = ['price_quote', 'general_info', 'status_update'];
  const groupedByType = {};
  requestTypes.forEach(type => {
    groupedByType[type] = filtered.filter(q => q.request_type === type);
  });
  // Catch any with unknown request types
  const otherType = filtered.filter(q => !requestTypes.includes(q.request_type));

  return (
    <div className="quote-requests-view animate-fade-in">
      {!selectedQuote ? (
        <>
          <div className="tech-header">
            <div>
              <h2 className="flex items-center gap-2" style={{ marginBottom: '0.25rem' }}>
                <ClipboardList size={28} /> Information Requests
              </h2>
              <p className="text-muted text-sm">Public requests for quotes and info (live updates). Grouped by request type.</p>
            </div>
            <div className="tech-actions">
              <div className="client-view-toggle" role="group" aria-label="Information requests view mode">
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
              <div className="search-bar">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search name, code, status…"
                  className="form-input tech-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          {error && <p style={{ color: '#FCA5A5', marginBottom: '1rem' }}>{error}</p>}
          {loading && <p className="text-muted">Loading requests…</p>}
          {!loading && !filtered.length && (
            <p className="text-muted">No requests yet. Submissions from /request-info appear here.</p>
          )}

          {requestTypes.map(type => (
            <RequestTypeGroup
              key={type}
              requestType={type}
              quotes={groupedByType[type]}
              onSelect={setSelectedQuote}
              viewMode={viewMode}
            />
          ))}
          {otherType.length > 0 && (
            <RequestTypeGroup
              requestType="Other"
              quotes={otherType}
              onSelect={setSelectedQuote}
              viewMode={viewMode}
            />
          )}
        </>
      ) : (
        <div className="quote-detail-view animate-fade-in">
          <div className="tech-header">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSelectedQuote(null)}
                className="button secondary square-btn"
                title="Back to list"
              >
                <X size={20} />
              </button>
              <div>
                <h2 className="flex items-center gap-2">
                  Request from {selectedQuote.name}
                  {selectedQuote.ticket_code && (
                    <span style={{ fontFamily: 'monospace', color: '#10b981', fontSize: '0.85rem', fontWeight: 700 }}>
                      {selectedQuote.ticket_code}
                    </span>
                  )}
                </h2>
                <p className="text-muted text-sm capitalize">
                  {REQUEST_TYPE_LABELS[selectedQuote.request_type] || selectedQuote.request_type} • {new Date(selectedQuote.created_at).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              {(selectedQuote.service === 'cost-saving-audit' || selectedQuote.request_type === 'audit_action_plan' || selectedQuote.intake?.auditAnswers) && (
                <button
                  type="button"
                  className="button secondary small-btn flex items-center gap-1.5"
                  onClick={() => generateCostSavingAuditPrint(selectedQuote)}
                  title="Generate Branded Cost-Saving Audit Report"
                >
                  <TrendingUp size={15} className="text-primary" /> Audit Report
                </button>
              )}
              <select
                className={`status-badge big ${(selectedQuote.status || 'pending').toLowerCase().replace(/ /g, '-')}`}
                value={selectedQuote.status || 'Pending'}
                onChange={(e) => handleStatusUpdate(e.target.value)}
                disabled={updating}
                style={{ cursor: 'pointer', border: 'none', appearance: 'none', textAlign: 'center' }}
              >
                {['Pending', 'Estimated', 'Replied', 'Authorized', 'Converted', 'On Hold', 'Cancelled'].map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
              <button onClick={handleDeleteQuote} className="button secondary small-btn" style={{ borderColor: '#ef4444', color: '#ef4444' }} disabled={updating} title="Delete Request">
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <div className="ticket-detail-grid mt-6">
            {authNotice && (
              <div
                style={{
                  gridColumn: '1 / -1',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(52, 211, 153, 0.4)',
                  color: '#34D399',
                  fontSize: '0.85rem',
                }}
              >
                <span className="flex items-center gap-2"><CheckCircle size={16} /> {authNotice}</span>
                <button type="button" className="slog-icon-btn" onClick={() => setAuthNotice('')} title="Dismiss">
                  <X size={14} />
                </button>
              </div>
            )}
            {/* Left Column */}
            <div className="flex flex-col gap-6">
              <div className="detail-panel glass-panel">
                <div className="flex justify-between items-center">
                  <h3 style={{ margin: 0 }}><User size={18} className="panel-icon" /> Contact &amp; Eligibility</h3>
                  {!editingContact && (
                    <button type="button" onClick={startEditContact} className="button secondary small-btn">
                      <Pencil size={12} /> Edit
                    </button>
                  )}
                </div>

                {!editingContact ? (
                  <div className="info-list mt-4">
                    <div className="info-item">
                      <label><Mail size={14} /> Email</label>
                      <p>{selectedQuote.email}</p>
                    </div>
                    <div className="info-item">
                      <label><Phone size={14} /> Phone</label>
                      <p>{formatPhone(selectedQuote.phone)}</p>
                    </div>
                    <div className="info-item">
                      <label><MapPin size={14} /> Physical Address</label>
                      <p>{selectedQuote.address || <span className="text-muted">Not provided</span>}</p>
                    </div>
                    <div className="info-item">
                      <label><MessageSquare size={14} /> Preferred Contact</label>
                      <p>{selectedQuote.preferred_contact || '—'}</p>
                    </div>
                    {selectedQuote.ticket_code && (
                      <div className="info-item">
                        <label><Hash size={14} /> Request Code</label>
                        <p style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981' }}>{selectedQuote.ticket_code}</p>
                      </div>
                    )}
                    <div className="meta-badges-row">
                      <span className={`dev-badge ${selectedQuote.snap_medicaid === 'yes' ? 'emerald' : ''}`}>
                        SNAP / Medicaid: {selectedQuote.snap_medicaid === 'yes' ? 'Yes' : selectedQuote.snap_medicaid === 'no' ? 'No' : 'Not Specified'}
                      </span>
                      <span className={`dev-badge ${selectedQuote.hardship_financing ? 'amber' : ''}`}>
                        Hardship: {selectedQuote.hardship_financing ? 'Requested' : 'No'}
                      </span>
                    </div>
                    {selectedQuote.hardship_financing && selectedQuote.hardship_details && (
                      <div className="client-hardship-box">
                        <strong style={{ display: 'block', fontSize: '0.7rem', textTransform: 'uppercase', marginBottom: '0.2rem' }}>Hardship Details</strong>
                        {selectedQuote.hardship_details}
                      </div>
                    )}
                    {(() => {
                      const children = extractChildList(getQuoteLines(selectedQuote), selectedQuote.intake?.childInfo || []);
                      if (children.length === 0) return null;
                      return (
                        <div className="client-child-card">
                          <div className="client-child-card-title">Parental-Managed Child Info</div>
                          {children.map((c, ci) => {
                            const age = calculateAgeFromDob(c.dob);
                            return (
                              <div key={ci} style={{ marginBottom: ci < children.length - 1 ? '0.4rem' : 0 }}>
                                <div style={{ fontWeight: 700 }}>{c.name || 'Child'}</div>
                                <div className="text-xs text-muted">{c.dob ? `DOB: ${c.dob}${age !== null ? ` (Age ${age})` : ''}` : 'DOB: —'}</div>
                                {c.email && <div className="text-xs">ID/Email: {c.email}</div>}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <form onSubmit={handleSaveContact} className="mt-4 flex flex-col gap-2">
                    <input type="text" className="form-input text-xs" placeholder="Name" required value={contactForm.name || ''} onChange={e => setContactForm({ ...contactForm, name: e.target.value })} />
                    <input type="email" className="form-input text-xs" placeholder="Email" required value={contactForm.email || ''} onChange={e => setContactForm({ ...contactForm, email: e.target.value })} />
                    <input type="text" className="form-input text-xs" placeholder="Phone" value={contactForm.phone || ''} onChange={e => setContactForm({ ...contactForm, phone: formatPhone(e.target.value) })} />
                    <input type="text" className="form-input text-xs" placeholder="Physical Address" value={contactForm.address || ''} onChange={e => setContactForm({ ...contactForm, address: e.target.value })} />
                    <select className="form-input text-xs" value={contactForm.snap_medicaid || ''} onChange={e => setContactForm({ ...contactForm, snap_medicaid: e.target.value })}>
                      <option value="">SNAP/Medicaid: Not Specified</option>
                      <option value="yes">SNAP/Medicaid: Yes</option>
                      <option value="no">SNAP/Medicaid: No</option>
                    </select>
                    <label className="checkbox-label text-xs" style={{ gap: '0.4rem' }}>
                      <input type="checkbox" checked={!!contactForm.hardship_financing} onChange={e => setContactForm({ ...contactForm, hardship_financing: e.target.checked })} style={{ width: '15px', height: '15px' }} />
                      <span>Hardship Consideration Requested</span>
                    </label>
                    {contactForm.hardship_financing && (
                      <textarea className="form-input text-xs" rows={2} placeholder="Hardship details..." value={contactForm.hardship_details || ''} onChange={e => setContactForm({ ...contactForm, hardship_details: e.target.value })} />
                    )}
                    <div className="flex gap-2 mt-2">
                      <button type="submit" className="button small-btn" disabled={updating}>Save</button>
                      <button type="button" className="button secondary small-btn" onClick={() => setEditingContact(false)}>Cancel</button>
                    </div>
                  </form>
                )}
              </div>

              <div className="detail-panel glass-panel">
                <h3><Zap size={18} className="panel-icon" /> Service Meta &amp; Priority</h3>
                <div className="info-list mt-4">
                  <div className="info-item">
                    <label>Service Type</label>
                    <select
                      className="form-input text-xs"
                      style={{ color: 'var(--primary)', fontWeight: 700 }}
                      value={selectedQuote.service || ''}
                      onChange={(e) => handleUpdate({ service: e.target.value })}
                      disabled={updating}
                    >
                      <option value="">Not specified</option>
                      {serviceCategories.map((cat) => (
                        <optgroup key={cat.name} label={cat.name}>
                          {cat.items.map((item) => (
                            <option key={item.id} value={item.id}>{item.title}</option>
                          ))}
                        </optgroup>
                      ))}
                      <option value="landline-to-mobile">Landline to Mobile Porting</option>
                      <option value="other">Other / Custom</option>
                    </select>
                  </div>
                  <div className="info-item">
                    <label>Priority</label>
                    <select
                      className={`select-badge priority-${(selectedQuote.priority || 'normal').toLowerCase()}`}
                      value={selectedQuote.priority || 'Normal'}
                      onChange={(e) => handleUpdate({ priority: e.target.value })}
                      disabled={updating}
                      style={{ width: '100%' }}
                    >
                      {['Low', 'Normal', 'High', 'Urgent'].map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  {getQuoteLines(selectedQuote).some(l => isMobileDeviceType(l.type)) && (
                    <div className="info-item">
                      <label><Unlock size={12} style={{display:'inline', marginRight:'4px'}} /> Unlock Eligible</label>
                      <p>{selectedQuote.eligible_for_unlock ? 'Yes' : 'No'}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="flex flex-col gap-6 span-2">
              <div className="detail-panel glass-panel">
                <div className="flex justify-between items-center mb-4">
                  <h3 style={{ margin: 0 }}><Smartphone size={18} className="panel-icon" /> Device &amp; Line Specifications</h3>
                  {!editingDevices && (
                    <button type="button" onClick={startEditDevices} className="button secondary small-btn">
                      <Pencil size={12} /> Edit Devices
                    </button>
                  )}
                </div>
                {editingDevices ? (
                  <form onSubmit={handleSaveQuoteDevices}>
                    <DeviceLineEditor
                      lines={deviceLinesForm}
                      onChange={setDeviceLinesForm}
                      title="Edit Request Devices"
                    />
                    <div className="flex justify-end gap-2 mt-3">
                      <button type="submit" className="button small-btn" disabled={updating}>Save Devices</button>
                      <button type="button" className="button secondary small-btn" onClick={() => setEditingDevices(false)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <DeviceLineDisplay lines={getQuoteLines(selectedQuote)} emptyText="No device specifications provided." />
                )}
              </div>

              {(() => {
                const quoteObjectives = getTicketObjectives(selectedQuote);
                if (quoteObjectives.length === 0) return null;
                return (
                  <div className="detail-panel glass-panel">
                    <h3 style={{ marginBottom: '0.75rem' }}>
                      <ClipboardList size={18} className="panel-icon" /> Client Goals &amp; Objectives ({quoteObjectives.length})
                    </h3>
                    <div className="flex flex-col gap-2">
                      {quoteObjectives.map((obj) => (
                        <div key={obj.id} className="quote-objective-item">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="obj-code-pill">{obj.code}</span>
                            <span className={`obj-tier-badge obj-tier-${(obj.tier || 'Primary').toLowerCase()}`}>{obj.tier}</span>
                            <span className={`obj-origin-badge ${obj.origin === 'Client-Specified' ? 'obj-origin-client' : 'obj-origin-tech'}`}>{obj.origin}</span>
                          </div>
                          <div style={{ fontWeight: 600, color: '#F8FAFC', fontSize: '0.92rem' }}>{obj.title}</div>
                          {obj.description && (
                            <div className="text-xs text-muted mt-1" style={{ whiteSpace: 'pre-wrap' }}>{obj.description}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const isAuditQuote =
                  selectedQuote.service === 'cost-saving-audit' ||
                  Boolean(selectedQuote.intake?.auditAnswers || selectedQuote.intake?.breakdown);
                if (!isAuditQuote) return null;
                return (
                  <div className="detail-panel glass-panel">
                    <ClientAuditReportView record={selectedQuote} isQuote forceUnlocked />
                  </div>
                );
              })()}

              <div className="detail-panel glass-panel description-panel">
                <div className="flex justify-between items-center mb-4">
                  <h3><ClipboardList size={18} className="panel-icon" /> Request Description</h3>
                  <span className={`priority-badge ${(selectedQuote.priority || 'normal').toLowerCase()}`}>
                    {selectedQuote.priority || 'Normal'} Priority
                  </span>
                </div>
                {selectedQuote.service && (
                  <div className="info-item mb-4">
                    <label>Service Requested</label>
                    <p style={{color:'#10b981', fontWeight:600}}>{formatJobType(selectedQuote.service)}</p>
                  </div>
                )}
                {(() => {
                  const isAuditQuote =
                    selectedQuote.service === 'cost-saving-audit' ||
                    Boolean(selectedQuote.intake?.auditAnswers || selectedQuote.intake?.breakdown);
                  const desc = selectedQuote.description || '';
                  let stripped = desc
                    .replace(/--- Client Goals \/ Objectives ---[\s\S]*?(?=---|$)/gi, '')
                    .replace(/--- Per-Line Device & Service Details ---[\s\S]*$/gi, '')
                    .replace(/--- (?:Audit Questionnaire Details|Cost-Saving Audit[^\n-]*) ---[\s\S]*?(?=---|$)/gi, '')
                    .trim();
                  if (isAuditQuote) {
                    stripped = stripped
                      .replace(/^State:.*\|.*Carrier:.*$/gim, '')
                      .replace(/^Ongoing Monthly Savings:.*$/gim, '')
                      .replace(/^Immediate Bonuses & Hardware Subsidies:.*$/gim, '')
                      .replace(/Matched Programs\s*\(\d+\):[\s\S]*?(?=---|$)/gi, '')
                      .trim();
                  }
                  return (
                    <div className="notes-box min-h-[100px]" style={{ whiteSpace: 'pre-wrap' }}>
                      {stripped || (
                        <span className="text-muted">
                          {isAuditQuote
                            ? 'Audit screening details and confirmed benefits are formatted in the Cost-Saving Audit Report table above.'
                            : 'No additional description provided.'}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              {selectedQuote.tech_response && (
                <div className="detail-panel glass-panel response-panel border-accent">
                  <h3><MessageSquare size={18} className="panel-icon" /> Your Last Response</h3>
                  <div className="notes-box mt-3 bg-accent/10">
                    {selectedQuote.tech_response}
                  </div>
                </div>
              )}

              <div className="actions-grid">
                {/* Reply */}
                <div className="action-card glass-panel">
                  <h4><MessageSquare size={16} /> Send Reply</h4>
                  <form onSubmit={handleReply} className="mt-3">
                    <div className="quick-pick-chips" style={{ marginBottom: '0.5rem' }}>
                      {[
                        'Estimate sent — ready when you are!',
                        "Let's schedule a quick call to go over this.",
                        'Please share your current carrier & monthly bill.',
                      ].map((reply) => (
                        <button
                          key={reply}
                          type="button"
                          className="quick-pick-chip"
                          onClick={() => setTechResponse(reply)}
                        >
                          {reply}
                        </button>
                      ))}
                    </div>
                    <textarea
                      className="form-input text-sm mb-2"
                      rows="3"
                      placeholder="Type your response here..."
                      value={techResponse}
                      onChange={e => setTechResponse(e.target.value)}
                    ></textarea>
                    <button type="submit" className="button small-btn w-full" disabled={updating || !techResponse.trim()}>
                      Mark as Replied
                    </button>
                  </form>
                </div>

                {/* Estimate */}
                <div className="action-card glass-panel">
                  <h4><DollarSign size={16} /> Set Estimate</h4>
                  <form onSubmit={handleSetEstimate} className="mt-3">
                    <div className="quick-pick-chips" style={{ marginBottom: '0.5rem' }}>
                      {['25', '35', '50', '75', '100', '150'].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          className={`quick-pick-chip${String(estimateAmount) === amt ? ' active' : ''}`}
                          onClick={() => setEstimateAmount(amt)}
                        >
                          ${amt}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2 mb-2">
                      <span className="currency-prefix">$</span>
                      <input
                        type="number"
                        step="0.01"
                        className="form-input text-sm"
                        placeholder="0.00"
                        value={estimateAmount}
                        onChange={e => setEstimateAmount(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="button secondary small-btn w-full" disabled={updating || !estimateAmount}>
                      Update Quote
                    </button>
                  </form>
                  {selectedQuote.estimate_amount && (
                    <p className="mt-2 text-xs text-center text-muted">Current: ${selectedQuote.estimate_amount}</p>
                  )}
                </div>

                {/* Management Actions */}
                <div className="action-card glass-panel">
                  <h4><Shield size={16} /> Management</h4>
                  <div className="flex flex-col gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => setShowAuthModal(true)}
                      className="button accept-btn small-btn flex items-center justify-center gap-2"
                      disabled={updating || selectedQuote.status === 'Converted' || selectedQuote.status === 'Cancelled'}
                      title="Have client sign authorization on screen (no Client Portal account required)"
                    >
                      <ShieldCheck size={16} /> Client Sign &amp; Authorize
                    </button>
                    <button
                      onClick={generateTicketAction}
                      className="button primary small-btn flex items-center justify-center gap-2"
                      disabled={updating || selectedQuote.status === 'Converted'}
                    >
                      <Ticket size={16} /> Generate Ticket
                    </button>
                    <button
                      onClick={() => handleStatusUpdate('On Hold')}
                      className="button secondary small-btn flex items-center justify-center gap-2"
                      disabled={updating || selectedQuote.status === 'On Hold'}
                    >
                      <Pause size={16} /> Put on Hold
                    </button>
                    <button
                      onClick={() => handleStatusUpdate('Cancelled')}
                      className="button secondary small-btn flex items-center justify-center gap-2 text-red-400"
                      disabled={updating || selectedQuote.status === 'Cancelled'}
                    >
                      <Ban size={16} /> Cancel Request
                    </button>
                    <button
                      onClick={generateIntakeForm}
                      className="button secondary small-btn flex items-center justify-center gap-2"
                      disabled={updating}
                    >
                      <FileInput size={16} /> Send Intake Form
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAuthModal && selectedQuote && (
        <ClientAuthorizationModal
          open={showAuthModal}
          mode="tech-assisted"
          quote={selectedQuote}
          onClose={() => setShowAuthModal(false)}
          onAuthorized={handleTechAuthorizeQuote}
        />
      )}
    </div>
  );
}
