import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, Filter, AlertCircle, FileText, Smartphone, Shield, Database,
  Power, MessageSquare, ClipboardList, Plus, Clock, Paperclip, Download,
  ReceiptText, FileCheck, ChevronDown, ChevronUp, ChevronRight, Unlock, X, Tag, Megaphone,
  Pencil, Trash2, ToggleLeft, ToggleRight, User, ArrowRight, Printer, Copy, Check, CreditCard,
  BadgePercent, TrendingUp, Settings
} from 'lucide-react';
import QuoteRequestsPanel from './QuoteRequestsPanel';
import AuditProgramsConfig from '../components/CostSavingAudit/AuditProgramsConfig';
import {
  fetchAllTickets,
  fetchMessages,
  insertMessage,
  subscribeTickets,
  subscribeMessages,
  updateTicketStatus,
  updateTicketPriority,
  fetchTicketEvents,
  insertTicketEvent,
  updateTicketEvent,
  deleteTicketEvent,
  fetchTicketFiles,
  uploadTicketFile,
  updateTicketSummary,
  updateTicketInfo,
  generateInvoicePrint,
  generateServiceSummaryPrint,
  generateCostSavingAuditPrint,
  fetchAllPromotions,
  insertPromotion,
  updatePromotion,
  deletePromotion,
  deleteTicket,
} from '../api/data';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatTicketId } from '../lib/ticketId';
import { formatJobType } from '../lib/formatJobType';
import { pickServiceIcon } from '../lib/serviceIcon';
import Skeleton from '../components/Skeleton';
import { formatPhone } from '../lib/formatPhone';
import { serviceCategories } from '../lib/services';
import './TechDashboard.css';

// ─── Promotions Panel ────────────────────────────────────────────────────────
function PromotionsPanel() {
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Create / Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState(null);
  const [formData, setFormData] = useState({ title: '', description: '', price: '', code: '', active: true });
  const [saving, setSaving] = useState(false);

  const loadPromos = useCallback(async () => {
    try {
      const data = await fetchAllPromotions();
      setPromotions(data);
    } catch (e) {
      setError(e.message || 'Failed to load promotions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPromos(); }, [loadPromos]);

  const handleEdit = (p) => {
    setEditId(p.id);
    setFormData({ title: p.title, description: p.description || '', price: p.price || '', code: p.code || '', active: p.active });
    setIsEditing(true);
  };

  const handleAddNew = () => {
    setEditId(null);
    setFormData({ title: '', description: '', price: '', code: '', active: true });
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setEditId(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        price: formData.price ? formData.price.trim() : null,
        code: formData.code ? formData.code.trim() : null,
        active: formData.active,
      };
      if (editId) {
        await updatePromotion(editId, payload);
      } else {
        await insertPromotion(payload);
      }
      await loadPromos();
      setIsEditing(false);
    } catch (e) {
      alert(e.message || 'Failed to save promotion');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this promotion?")) return;
    try {
      await deletePromotion(id);
      await loadPromos();
    } catch (e) {
      alert(e.message || 'Failed to delete promotion');
    }
  };

  const toggleActive = async (p) => {
    try {
      await updatePromotion(p.id, { active: !p.active });
      await loadPromos();
    } catch (e) {
      alert(e.message || 'Failed to toggle status');
    }
  };

  if (isEditing) {
    return (
      <div className="promotions-view animate-fade-in">
        <div className="tech-header mb-4">
          <div className="flex items-center gap-4">
            <button onClick={cancelEdit} className="button secondary square-btn"><X size={20}/></button>
            <h2>{editId ? 'Edit Promotion' : 'New Promotion'}</h2>
          </div>
        </div>
        <form onSubmit={handleSave} className="glass-panel" style={{padding: '2rem', maxWidth: '600px'}}>
          <div className="form-group mb-4">
            <label className="form-label">Title</label>
            <input type="text" className="form-input" required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="e.g. 🚀 Spring Refresh" />
          </div>
          <div className="form-group mb-4">
            <label className="form-label">Description</label>
            <textarea className="form-input" rows="3" required value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} placeholder="Get 15% off..." />
          </div>
          <div className="form-group mb-4">
            <label className="form-label">Price / Discount Value (optional)</label>
            <input type="text" className="form-input" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} placeholder="e.g. $50, $15/hr, 20% OFF, $20 OFF" />
          </div>
          <div className="form-group mb-4">
            <label className="form-label">Promo Code (optional)</label>
            <input type="text" className="form-input" value={formData.code} onChange={e => setFormData({...formData, code: e.target.value})} placeholder="e.g. SPRING15" />
          </div>
          <div className="form-group mb-4 flex items-center justify-between">
            <label className="form-label" style={{marginBottom: 0}}>Active Status</label>
            <button type="button" onClick={() => setFormData({...formData, active: !formData.active})} className="icon-button" style={{color: formData.active ? 'var(--primary)' : '#888888'}}>
              {formData.active ? <ToggleRight size={32} /> : <ToggleLeft size={32} />}
            </button>
          </div>
          <button type="submit" className="button" disabled={saving}>{saving ? 'Saving...' : 'Save Promotion'}</button>
        </form>
      </div>
    );
  }

  return (
    <div className="promotions-view animate-fade-in">
      <div className="tech-header mb-4">
        <div>
          <h2 className="flex items-center gap-2"><Megaphone size={28}/> Promotions</h2>
          <p className="text-muted text-sm">Manage banners on the public Home and Services pages.</p>
        </div>
        <button onClick={handleAddNew} className="button small-btn flex items-center gap-2"><Plus size={16}/> New Promo</button>
      </div>
      
      {error && <p style={{color: '#fca5a5'}}>{error}</p>}
      {loading ? <p className="text-muted">Loading...</p> : (
        <div className="ticket-detail-grid">
          {promotions.map(p => (
            <div key={p.id} className={`glass-panel p-4 flex flex-col justify-between ${!p.active ? 'opacity-50' : ''}`} style={{padding: '1.5rem'}}>
              <div>
                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-lg font-bold" style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                    {p.title}
                    {!p.active && <span className="status-badge cancelled" style={{fontSize: '0.65rem'}}>Draft</span>}
                  </h3>
                  <div className="flex gap-2">
                    <button onClick={() => toggleActive(p)} className="icon-button" title={p.active ? 'Deactivate' : 'Activate'}>
                      {p.active ? <ToggleRight size={20} color="var(--primary)" /> : <ToggleLeft size={20} />}
                    </button>
                    <button onClick={() => handleEdit(p)} className="icon-button"><Pencil size={18}/></button>
                    <button onClick={() => handleDelete(p.id)} className="icon-button text-error"><Trash2 size={18}/></button>
                  </div>
                </div>
                <p className="text-muted mb-4">{(p.description || '').split('|||')[0].trim()}</p>
                <div className="flex gap-2 items-center">
                  {p.price && <span className="home-promo-code inline-block" style={{background: 'rgba(255,107,0,0.1)', color: 'var(--primary)', border: '1px solid var(--primary)'}}>{p.price}</span>}
                  {!p.price && p.description && p.description.includes('|||') && <span className="home-promo-code inline-block" style={{background: 'rgba(255,107,0,0.1)', color: 'var(--primary)', border: '1px solid var(--primary)'}}>{p.description.split('|||')[1].trim()}</span>}
                  {p.code && <span className="home-promo-code inline-block">{p.code}</span>}
                </div>
              </div>
            </div>
          ))}
          {!promotions.length && <p className="text-muted">No promotions configured.</p>}
        </div>
      )}
    </div>
  );
}

function mapDbMessage(row) {
  return {
    id: row.id,
    sender: row.sender,
    text: row.text,
    time: new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    isTech: row.is_tech,
  };
}

function mapRowToTicket(row) {
  const Icon = pickServiceIcon(row.job_type, row.brand);
  return {
    raw: row,
    id: row.id,
    displayId: formatTicketId(row.id),
    ticket_code: row.ticket_code || null,
    client: row.name,
    email: row.email,
    phone: formatPhone(row.phone),
    service: formatJobType(row.job_type || row.service),
    rawService: row.job_type || row.service,
    status: row.status || 'Pending',
    priority: row.priority || 'Normal',
    date: new Date(row.created_at).toLocaleDateString(),
    icon: Icon,
    intake: {
      deviceType: row.device_type,
      brand: row.brand,
      os: row.os,
      provider: row.provider,
      imei: row.imei,
      imei2: row.imei2 || row.intake?.imei2,
      iccid: row.iccid,
      iccid2: row.iccid2 || row.intake?.iccid2,
      notes: row.notes,
      credentials: Array.isArray(row.credentials) ? row.credentials : [],
      eligibleForUnlock: row.eligible_for_unlock,
      rawIntake: row.intake || {},
    },
    magicLinkRequested: !!row.magic_link_requested,
    invoiceStatus: row.invoice_status,
    invoiceItems: Array.isArray(row.invoice_items) ? row.invoice_items : [],
  };
}

function parseIntakeData(ticket) {
  if (!ticket) return { lines: [], cleanNotes: '' };
  const rawIntake = ticket.intake?.rawIntake || ticket.raw?.intake || {};
  const notes = ticket.intake?.notes || ticket.raw?.notes || '';

  let lines = [];
  if (Array.isArray(rawIntake.lines) && rawIntake.lines.length > 0) {
    lines = rawIntake.lines.map((l, i) => ({
      id: l.id || i + 1,
      type: l.type || 'Smartphone',
      brand: l.brand || '',
      model: l.model || '',
      os: l.os || '',
      provider: l.provider === 'Other' ? (l.otherProvider || 'Other') : (l.provider || ''),
      imei: l.imei || '',
      imei2: l.imei2 || '',
      iccid: l.iccid || '',
      iccid2: l.iccid2 || '',
      simType: l.simType || '',
      lockStatus: l.lockStatus || '',
      amountOwed: l.amountOwed || '',
      upgradeEligible: l.upgradeEligible || '',
      managed: l.managed || '',
      planType: l.planType || '',
      planName: l.planName || '',
      dataAllowance: l.dataAllowance || '',
      planPrice: l.planPrice || '',
      serviceStatus: l.serviceStatus || '',
      phoneNumber: l.phoneNumber || '',
      hasServicePin: !!l.hasServicePin,
      servicePin: l.servicePin || '',
      servicePinPlan: l.servicePinPlan || '',
      servicePinPrice: l.servicePinPrice || '',
      servicePinProvider: l.servicePinProvider || '',
      hasSimKit: !!l.hasSimKit,
    }));
  } else {
    lines = [{
      id: 1,
      type: ticket.intake?.deviceType || ticket.raw?.device_type || 'Device',
      brand: ticket.intake?.brand || ticket.raw?.brand || '',
      model: rawIntake.model || '',
      os: ticket.intake?.os || ticket.raw?.os || '',
      provider: ticket.intake?.provider || ticket.raw?.provider || '',
      imei: ticket.intake?.imei || ticket.raw?.imei || '',
      imei2: ticket.intake?.imei2 || ticket.raw?.imei2 || rawIntake.imei2 || '',
      iccid: ticket.intake?.iccid || ticket.raw?.iccid || '',
      iccid2: ticket.intake?.iccid2 || ticket.raw?.iccid2 || rawIntake.iccid2 || '',
      simType: rawIntake.simType || '',
      lockStatus: rawIntake.lockStatus || '',
      amountOwed: rawIntake.amountOwed || '',
      upgradeEligible: rawIntake.upgradeEligible || '',
      managed: rawIntake.managed || '',
      planType: rawIntake.planType || '',
      planName: rawIntake.planName || '',
      dataAllowance: rawIntake.dataAllowance || '',
      planPrice: rawIntake.planPrice || '',
      serviceStatus: rawIntake.serviceStatus || '',
      phoneNumber: rawIntake.phoneNumber || '',
      hasServicePin: !!rawIntake.hasServicePin,
      servicePin: rawIntake.servicePin || '',
      servicePinPlan: rawIntake.servicePinPlan || '',
      servicePinPrice: rawIntake.servicePinPrice || '',
      servicePinProvider: rawIntake.servicePinProvider || '',
      hasSimKit: !!rawIntake.hasSimKit,
    }];
  }

  let portingDetails = null;
  let auditDetails = null;
  let cleanNotes = notes;

  if (notes.includes('--- Mobile Service Details ---') || notes.includes('--- Porting Details ---')) {
    const portMatch = notes.match(/--- (?:Mobile Service Details|Porting Details) ---([\s\S]*?)(?=---|$)/);
    if (portMatch) {
      portingDetails = portMatch[1].trim();
      cleanNotes = cleanNotes.replace(portMatch[0], '');
    }
  }

  if (notes.includes('--- Audit Questionnaire Details ---')) {
    const auditMatch = notes.match(/--- Audit Questionnaire Details ---([\s\S]*?)(?=---|$)/);
    if (auditMatch) {
      auditDetails = auditMatch[1].trim();
      cleanNotes = cleanNotes.replace(auditMatch[0], '');
    }
  }

  if (notes.includes('--- Per-Line Device & Service Details ---') || /Line\s+\d+:.*IMEI/i.test(notes)) {
    const lineMatch = notes.match(/--- Per-Line Device & Service Details ---([\s\S]*?)(?=---|$)/) || notes.match(/(Line\s+1:[\s\S]*)/i);
    if (lineMatch) {
      const lineText = lineMatch[1] || lineMatch[0];
      const parsedLines = [];
      const rawLineChunks = lineText.split(/Line\s+\d+:/i).filter(Boolean);
      rawLineChunks.forEach((chunk, i) => {
        const l = { id: i + 1 };
        const headerM = chunk.match(/^\s*([^|\n]+?)(?:\s*\(([^)]+)\))?\s*(?:\||$)/);
        if (headerM && headerM[1] && !headerM[1].includes('IMEI') && !headerM[1].includes('Provider')) {
          const brandModel = headerM[1].trim();
          const firstSpace = brandModel.indexOf(' ');
          if (firstSpace > 0) {
            l.brand = brandModel.slice(0, firstSpace);
            l.model = brandModel.slice(firstSpace + 1);
          } else {
            l.brand = brandModel;
          }
          if (headerM[2]) l.type = headerM[2].trim();
        }
        const imei1M = chunk.match(/IMEI\s*1:\s*([^|\n]+)/i);
        if (imei1M && !imei1M[1].includes('N/A')) l.imei = imei1M[1].trim();
        const imei2M = chunk.match(/IMEI\s*2:\s*([^|\n]+)/i);
        if (imei2M && !imei2M[1].includes('N/A')) l.imei2 = imei2M[1].trim();
        const iccid1M = chunk.match(/ICCID\s*1:\s*([^|\n]+)/i);
        if (iccid1M && !iccid1M[1].includes('N/A')) l.iccid = iccid1M[1].trim();
        const iccid2M = chunk.match(/ICCID\s*2:\s*([^|\n]+)/i);
        if (iccid2M && !iccid2M[1].includes('N/A')) l.iccid2 = iccid2M[1].trim();
        const provM = chunk.match(/Provider:\s*([^|\n]+)/i);
        if (provM && !provM[1].includes('N/A')) l.provider = provM[1].trim();
        const lockM = chunk.match(/Lock:\s*([^|\n]+)/i);
        if (lockM && !lockM[1].includes('N/A')) l.lockStatus = lockM[1].trim();
        const simM = chunk.match(/SIM:\s*([^|\n]+)/i);
        if (simM && !simM[1].includes('N/A')) l.simType = simM[1].trim();
        const pinM = chunk.match(/Service Card PIN:\s*([^(\]\n]+)/i);
        if (pinM) { l.hasServicePin = true; l.servicePin = pinM[1].trim(); }
        if (chunk.includes('[SIM Kit: Yes]')) l.hasSimKit = true;
        const planM = chunk.match(/Plan Details:\s*([^\n]+)/i) || chunk.match(/Plan:\s*([^\n]+)/i);
        if (planM) {
          const pd = planM[1];
          const pPhone = pd.match(/Phone:\s*([^|]+)/i);
          if (pPhone) l.phoneNumber = pPhone[1].trim();
          const pType = pd.match(/Plan Type:\s*([^|]+)/i);
          if (pType) l.planType = pType[1].trim();
          const pPlan = pd.match(/Plan:\s*([^|]+)/i);
          if (pPlan) l.planName = pPlan[1].trim();
          const pData = pd.match(/Data:\s*([^|]+)/i);
          if (pData) l.dataAllowance = pData[1].trim();
          const pCost = pd.match(/Cost:\s*([^|]+)/i);
          if (pCost) l.planPrice = pCost[1].trim();
          const pStat = pd.match(/Status:\s*([^|]+)/i);
          if (pStat) l.serviceStatus = pStat[1].trim();
        }
        parsedLines.push({ ...(lines[i] || lines[0] || {}), ...l });
      });
      if (parsedLines.length > 0 && (!rawIntake.lines || rawIntake.lines.length <= 1 || parsedLines.length > rawIntake.lines.length)) {
        lines = parsedLines;
      }
      cleanNotes = cleanNotes.replace(lineMatch[0], '');
    }
  }

  cleanNotes = cleanNotes.trim();

  return {
    lines,
    portingDetails,
    auditDetails,
    cleanNotes,
    eligibleForUnlock: ticket.intake?.eligibleForUnlock || ticket.raw?.eligible_for_unlock,
    hardshipFinancing: ticket.raw?.hardship_financing,
    snapMedicaid: ticket.raw?.snap_medicaid,
    hardshipDetails: ticket.raw?.hardship_details,
  };
}

// ─── Ticket Group Component ──────────────────────────────────────────────────
function TicketGroup({ title, items, onSelect, defaultOpen = true, accent = '#10b981' }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!items.length) return null;

  return (
    <div className="ticket-group" style={{ marginBottom: '1.5rem' }}>
      <button
        className="quote-group-header"
        onClick={() => setOpen(o => !o)}
        style={{ borderLeft: `3px solid ${accent}` }}
      >
        <span className="flex items-center gap-2">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="font-semibold" style={{ color: accent }}>{title}</span>
          <span className="quote-group-count">{items.length}</span>
        </span>
        <span className="text-muted text-sm">{open ? 'Collapse' : 'Expand'}</span>
      </button>
      {open && (
        <div className="ticket-grid animate-fade-in">
          {items.map((ticket) => {
            const Icon = ticket.icon;
            return (
              <div
                key={ticket.id}
                className="ticket-card glass-panel"
                onClick={() => onSelect(ticket)}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(ticket)}
                role="button"
                tabIndex={0}
              >
                <div className="ticket-card-header">
                  <span className="ticket-id">{ticket.ticket_code || ticket.displayId}</span>
                  <div className="flex gap-2 items-center text-xs">
                    {ticket.magicLinkRequested && <span className="status-badge" style={{background: '#818cf8', color: '#fff', border: 'none', padding: '2px 6px'}} title="Client has an account">👤 Account</span>}
                    <span className={`status-badge ${(ticket.status || 'pending').replace(/ /g, '-').toLowerCase()}`}>{ticket.status || 'Pending'}</span>
                  </div>
                </div>
                <div className="ticket-card-body">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="service-icon-small"><Icon size={20} /></div>
                    <div>
                      <h3 className="ticket-client">{ticket.client}</h3>
                      <p className="ticket-service">{ticket.service}</p>
                    </div>
                  </div>
                  <p className="ticket-device">
                    <Smartphone size={14} /> {ticket.intake.brand || ticket.intake.deviceType || '—'}
                  </p>
                </div>
                <div className="ticket-card-footer">
                  <span className="text-muted text-sm">{ticket.date}</span>
                  <span className={`priority-badge ${(ticket.priority || 'normal').toLowerCase()}`}>{ticket.priority} Priority</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const STATUS_OPTIONS = ['Pending', 'Needs Authorization', 'Authorized', 'In Progress', 'Completed', 'Cancelled'];
const PRIORITY_OPTIONS = ['Low', 'Normal', 'High', 'Urgent'];
const EVENT_TYPES = [
  'Account',
  'App',
  'Backup/Restore',
  'Client Authorization',
  'Communication',
  'Configuration',
  'Consult',
  'Content',
  'Cost Savings',
  'Credentials',
  'Editing',
  'Issue Found',
  'Meeting',
  'Mobile Service',
  'Note',
  'OS',
  'Outcome',
  'Part Used',
  'Photography',
  'Recommendations',
  'Research/Planning',
  'Resolution',
  'SIM/eSIM',
  'Status Change',
  'Troubleshooting',
  'Update',
  'Other',
];

const EVENT_STATUSES = ['Successful', 'Unsuccessful', 'Incomplete', 'Pending', 'Delayed', 'Completed', 'None'];

// ─── Summary Modal ─────────────────────────────────────────────────────────────────────────────

function buildSummaryFromEvents(ticket, events) {
  const cleanNote = (n) => String(n || '')
    .replace(/\[Summary\]\s*/g, '')
    .replace(/\[(Successful|Unsuccessful|Pending|Delayed|Completed)\]\s*/g, '')
    .trim();

  // Outcome events
  const outcomeEvents = events.filter(e => e.event_type === 'Outcome' || e.event_type === 'Resolution');
  // Recommendation events
  const recommendationEvents = events.filter(e => e.event_type === 'Recommendations');
  // Issue events
  const issueEvents = events.filter(e => e.event_type === 'Issue Found');
  
  // Work log events: Filter those with [Summary] tag, or if none tagged with [Summary], all non-outcome/recommendation/issue
  const summaryWorkEvents = events.filter(e => 
    e.event_type !== 'Outcome' && 
    e.event_type !== 'Resolution' && 
    e.event_type !== 'Recommendations' && 
    e.event_type !== 'Issue Found' &&
    e.note.includes('[Summary]')
  );

  const displayWorkEvents = summaryWorkEvents.length > 0 
    ? summaryWorkEvents 
    : events.filter(e => 
        e.event_type !== 'Outcome' && 
        e.event_type !== 'Resolution' && 
        e.event_type !== 'Recommendations' && 
        e.event_type !== 'Issue Found'
      );

  const workLines = displayWorkEvents.length
    ? displayWorkEvents.map(e => `  • [${e.event_type}] ${cleanNote(e.note)}`).join('\n')
    : '  [No work events logged yet]';

  const outcomeLines = outcomeEvents.length
    ? outcomeEvents.map(e => `  • ${cleanNote(e.note)}`).join('\n')
    : '  [Service completed successfully]';

  const recLines = recommendationEvents.length
    ? recommendationEvents.map(e => `  • ${cleanNote(e.note)}`).join('\n')
    : '  [None at this time]';

  const issueLines = issueEvents.length
    ? `\nIssues Addressed:\n${issueEvents.map(e => `  • ${cleanNote(e.note)}`).join('\n')}` 
    : '';

  return `Service Summary for ${ticket.client}
Service: ${ticket.service}
Device: ${ticket.intake?.brand || ''} ${ticket.intake?.deviceType || ''}

Service Log:
${workLines}

Outcome:
${outcomeLines}${issueLines}

Follow-Up Recommendations:
${recLines}`;
}

function SummaryModal({ ticket, events, onClose, onSave }) {

  const hasExistingSummary = !!ticket.raw?.summary;
  const generated = buildSummaryFromEvents(ticket, events);
  const defaultText = hasExistingSummary ? ticket.raw.summary : generated;
  const [text, setText] = useState(defaultText);
  const [saving, setSaving] = useState(false);

  const regenerate = () => setText(buildSummaryFromEvents(ticket, events));

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(text);
      onClose();
    } catch (e) {
      alert(e.message || 'Failed to save summary');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel glass-panel" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="flex items-center gap-2" style={{ color: 'var(--primary)' }}>
            <FileCheck size={20} /> Service Summary
          </h3>
          <div className="flex gap-2">
            <button onClick={regenerate} className="button secondary small-btn" title="Re-generate from event log" style={{fontSize:'0.78rem'}}>
              ↺ Re-generate
            </button>
            <button onClick={onClose} className="icon-button"><X size={20} /></button>
          </div>
        </div>
        <p className="text-muted text-sm mb-3">This summary will be visible to the client in their portal.</p>
        <textarea
          className="form-input"
          rows="12"
          value={text}
          onChange={e => setText(e.target.value)}
          style={{ fontFamily: 'monospace', fontSize: '0.875rem' }}
        />
        <div className="flex gap-3 mt-4">
          <button className="button w-full" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Summary'}
          </button>
          <button
            type="button"
            className="button secondary w-full flex items-center justify-center gap-2"
            onClick={() => generateServiceSummaryPrint(ticket, text, events)}
            title="Generate Branded Document for Print or PDF Save"
          >
            <Printer size={16} /> Print / Save PDF
          </button>
          <button className="button secondary w-full" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

// ─── Settings Panel ──────────────────────────────────────────────────────────
function SettingsPanel() {
  const [sigPreview, setSigPreview] = useState(localStorage.getItem('tech_signature_img') || null);
  const [saved, setSaved] = useState(false);

  const handleSigUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      localStorage.setItem('tech_signature_img', ev.target.result);
      setSigPreview(ev.target.result);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    };
    reader.readAsDataURL(file);
  };

  const clearSig = () => {
    localStorage.removeItem('tech_signature_img');
    setSigPreview(null);
  };

  return (
    <div className="promotions-view animate-fade-in">
      <div className="tech-header mb-4">
        <div>
          <h2 className="flex items-center gap-2"><Settings size={24} /> Settings &amp; Preferences</h2>
          <p className="text-muted text-sm">Manage technician profile and app-level settings.</p>
        </div>
      </div>

      {/* Signature Section */}
      <div className="glass-panel p-6" style={{ maxWidth: '600px', marginBottom: '1.5rem' }}>
        <h3 className="text-emerald-400 mb-1" style={{ fontSize: '1rem' }}>Signature Image</h3>
        <p className="text-muted text-sm mb-4">
          Upload your signature image to appear on printed invoices and service summary reports.
          Stored locally in this browser only.
        </p>

        {sigPreview ? (
          <div className="mb-4">
            <p className="text-xs text-muted mb-2">Current signature:</p>
            <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '6px', display: 'inline-block', maxWidth: '100%' }}>
              <img src={sigPreview} alt="Signature preview" style={{ maxWidth: '300px', maxHeight: '100px', objectFit: 'contain' }} />
            </div>
          </div>
        ) : (
          <p className="text-muted text-xs italic mb-4">No signature uploaded yet.</p>
        )}

        <div className="flex gap-3 items-center flex-wrap">
          <label className="button secondary small-btn" style={{ cursor: 'pointer' }}>
            {sigPreview ? '🔄 Replace Signature' : '📤 Upload Signature'}
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleSigUpload} />
          </label>
          {sigPreview && (
            <button type="button" className="button secondary small-btn text-error" onClick={clearSig}>
              <Trash2 size={14} /> Remove
            </button>
          )}
          {saved && <span className="text-emerald-400 text-sm">✓ Saved!</span>}
        </div>
      </div>

      {/* Business Info Section */}
      <div className="glass-panel p-6" style={{ maxWidth: '600px' }}>
        <h3 className="text-emerald-400 mb-1" style={{ fontSize: '1rem' }}>Business Representative</h3>
        <p className="text-muted text-sm mb-2">
          The following information appears on all printed reports and invoices:
        </p>
        <div className="text-sm" style={{ lineHeight: '1.8' }}>
          <div><span className="text-muted">Name:</span> <strong>Jonathan McCulley</strong></div>
          <div><span className="text-muted">Title:</span> Lead Technician</div>
          <div><span className="text-muted">Business:</span> 6th Sense Tech</div>
          <div><span className="text-muted">Location:</span> Confluence, PA</div>
        </div>
      </div>
    </div>
  );
}

export default function TechDashboard() {
  const [activeView, setActiveView] = useState('tickets');
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState([]);
  const [techReply, setTechReply] = useState('');
  const [msgSending, setMsgSending] = useState(false);

  // Event log
  const [events, setEvents] = useState([]);
  const [eventType, setEventType] = useState('Note');
  const [eventStatus, setEventStatus] = useState('Successful');
  const [eventNote, setEventNote] = useState('');
  const [eventIncludeInSummary, setEventIncludeInSummary] = useState(true);

  // Specialized event fields for Credentials & Account
  const [eventUserId, setEventUserId] = useState('');
  const [eventPassword, setEventPassword] = useState('');
  const [eventCredNotes, setEventCredNotes] = useState('');
  const [accountApp, setAccountApp] = useState('');
  const [accountUserId, setAccountUserId] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [accountStatus, setAccountStatus] = useState('New');
  const [accountNotes, setAccountNotes] = useState('');

  const [addingEvent, setAddingEvent] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(true);
  const [editingEventId, setEditingEventId] = useState(null);
  const [editEventNote, setEditEventNote] = useState('');
  const [editEventType, setEditEventType] = useState('');
  const [editEventStatus, setEditEventStatus] = useState('Successful');
  const [editIncludeInSummary, setEditIncludeInSummary] = useState(true);
  const [eventUpdating, setEventUpdating] = useState(false);

  // Credentials management in Tech Portal
  const [editingCreds, setEditingCreds] = useState(false);
  const [credForm, setCredForm] = useState([]);
  const [showAddCredModal, setShowAddCredModal] = useState(false);
  const [newCredItem, setNewCredItem] = useState({
    type: 'Device Account',
    accountName: '',
    username: '',
    password: '',
    notes: '',
    requires2FA: false,
    targetDevice: 'all'
  });
  const [savingCreds, setSavingCreds] = useState(false);

  // Files
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const [editingIntake, setEditingIntake] = useState(false);
  const [intakeForm, setIntakeForm] = useState({});
  const [savingIntake, setSavingIntake] = useState(false);

  // Invoice & Payment
  const [invoiceFormItems, setInvoiceFormItems] = useState([]);
  const [invoiceStatus, setInvoiceStatus] = useState('Estimate. Not final.');
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [paymentForms, setPaymentForms] = useState([]);
  const [copiedFieldId, setCopiedFieldId] = useState(null);

  const handleCopyText = (text, id) => {
    if (!text || text === 'N/A' || text === '—') return;
    navigator.clipboard.writeText(text);
    setCopiedFieldId(id);
    setTimeout(() => setCopiedFieldId(null), 2000);
  };

  // Summary modal
  const [showSummary, setShowSummary] = useState(false);

  const loadTickets = useCallback(async () => {
    if (!isSupabaseConfigured()) { setLoading(false); return; }
    setLoadError('');
    try {
      const rows = await fetchAllTickets();
      const mapped = rows.map(mapRowToTicket);
      setTickets(mapped);
      setSelectedTicket((prev) => {
        if (!prev) return null;
        const next = mapped.find((t) => t.id === prev.id);
        return next || null;
      });
    } catch (e) {
      setLoadError(e.message || 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTickets(); }, [loadTickets]);
  useEffect(() => {
    if (!isSupabaseConfigured()) return undefined;
    
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
    
    return subscribeTickets((payload) => {
      if (payload.eventType === 'INSERT' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('New Service Ticket', {
          body: `A new ticket was created for ${payload.new?.name || 'a client'}.`,
        });
      }
      loadTickets();
    });
  }, [loadTickets]);

  // Load messages for selected ticket
  useEffect(() => {
    if (!selectedTicket || !isSupabaseConfigured()) { setMessages([]); return undefined; }
    const ticketId = selectedTicket.id;
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchMessages(ticketId);
        if (!cancelled) setMessages(rows.map(mapDbMessage));
      } catch { if (!cancelled) setMessages([]); }
    })();
    const unsub = subscribeMessages(ticketId, (row) => {
      const m = mapDbMessage(row);
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      if (!m.isTech && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('New Message', {
          body: `${m.sender}: ${m.text}`,
        });
      }
    });
    return () => { cancelled = true; unsub(); };
  }, [selectedTicket?.id]);

  // Load events & files for selected ticket
  useEffect(() => {
    if (!selectedTicket || !isSupabaseConfigured()) {
      setEvents([]);
      setFiles([]);
      return;
    }
    
    // Sync Invoice & Payment Editor State
    setInvoiceStatus(selectedTicket.invoiceStatus || 'Estimate. Not final.');
    const allItems = selectedTicket.invoiceItems && selectedTicket.invoiceItems.length > 0
        ? JSON.parse(JSON.stringify(selectedTicket.invoiceItems))
        : [];
    const existingPayments = allItems.filter(it => it.__isPayment || it.isPayment);
    setPaymentForms(existingPayments.map(p => ({
      name: p.name || p.payerName || selectedTicket.client || '',
      paymentType: p.paymentType || p.type || 'Card',
      account: p.account || '',
      amount: p.amount || '',
      date: p.date || null,
    })));
    setInvoiceFormItems(allItems.filter(it => !it.__isPayment && !it.isPayment));

    fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => setEvents([]));
    fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => setFiles([]));
  }, [selectedTicket?.id]);

  const filteredTickets = tickets.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.displayId.toLowerCase().includes(q) ||
      t.client.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q) ||
      (t.intake.brand && t.intake.brand.toLowerCase().includes(q)) ||
      (t.intake.imei && t.intake.imei.includes(q))
    );
  });

  const sendTechReply = async (e) => {
    e.preventDefault();
    if (!techReply.trim() || !selectedTicket) return;
    setMsgSending(true);
    try {
      const row = await insertMessage({ ticketId: selectedTicket.id, sender: 'Tech', text: techReply.trim(), isTech: true });
      const m = mapDbMessage(row);
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      setTechReply('');
    } catch (err) {
      alert(err.message || 'Could not send');
    } finally {
      setMsgSending(false);
    }
  };

  const onStatusChange = async (e) => {
    const status = e.target.value;
    if (!selectedTicket) return;
    try {
      await updateTicketStatus(selectedTicket.id, status);
      setSelectedTicket((t) => (t ? { ...t, status, raw: { ...t.raw, status } } : t));
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? { ...x, status } : x)));
    } catch (err) { alert(err.message || 'Update failed'); }
  };

  const onPriorityChange = async (e) => {
    const priority = e.target.value;
    if (!selectedTicket) return;
    try {
      await updateTicketPriority(selectedTicket.id, priority);
      setSelectedTicket((t) => (t ? { ...t, priority, raw: { ...t.raw, priority } } : t));
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? { ...x, priority } : x)));
    } catch (err) { alert(err.message || 'Update failed'); }
  };

  const handleDeleteTicket = async () => {
    if (!selectedTicket) return;
    if (!window.confirm('Are you sure you want to permanently delete this ticket? This action cannot be undone.')) return;
    try {
      await deleteTicket(selectedTicket.id);
      setSelectedTicket(null);
      loadTickets();
    } catch (err) {
      alert(err.message || 'Failed to delete ticket');
    }
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!selectedTicket) return;

    let computedNote = '';
    let newCredToSync = null;

    if (eventType === 'Credentials') {
      if (!eventUserId.trim() && !eventPassword.trim()) {
        alert('Please enter a User ID or Password for the credentials entry.');
        return;
      }
      computedNote = `User ID: ${eventUserId.trim()} | Password: ${eventPassword.trim()}${eventCredNotes.trim() ? ` | Notes: ${eventCredNotes.trim()}` : ''}`;
      newCredToSync = {
        type: 'Credentials',
        username: eventUserId.trim(),
        password: eventPassword.trim(),
        notes: eventCredNotes.trim(),
        requires2FA: false,
      };
    } else if (eventType === 'Account') {
      if (!accountApp.trim() && !accountUserId.trim()) {
        alert('Please provide the App/Site or User ID for the account entry.');
        return;
      }
      computedNote = `[${accountStatus}] App/Site: ${accountApp.trim()} | User ID: ${accountUserId.trim()} | Password: ${accountPassword.trim()}${accountNotes.trim() ? ` | Notes: ${accountNotes.trim()}` : ''}`;
      newCredToSync = {
        type: `${accountApp.trim() || 'Account'} (${accountStatus})`,
        username: accountUserId.trim(),
        password: accountPassword.trim(),
        notes: accountNotes.trim(),
        requires2FA: false,
      };
    } else {
      if (!eventNote.trim()) return;
      computedNote = eventNote.trim();
    }

    setAddingEvent(true);
    try {
      const summaryPrefix = eventIncludeInSummary ? '[Summary] ' : '';
      const statusPrefix = eventStatus !== 'None' ? `[${eventStatus}] ` : '';
      const finalNote = `${summaryPrefix}${statusPrefix}${computedNote}`;

      await insertTicketEvent(selectedTicket.id, eventType, finalNote, eventStatus !== 'None' ? eventStatus : null);

      // Auto-sync to ticket credentials if Credential or Account was added
      if (newCredToSync) {
        const currentCreds = Array.isArray(selectedTicket.intake?.credentials) 
          ? [...selectedTicket.intake.credentials] 
          : [];
        const updatedCreds = [...currentCreds, newCredToSync];
        await updateTicketInfo(selectedTicket.id, { credentials: updatedCreds });
        
        // Update local state
        setSelectedTicket(t => t ? {
          ...t,
          intake: { ...t.intake, credentials: updatedCreds }
        } : t);
        setTickets(list => list.map(t => t.id === selectedTicket.id ? {
          ...t,
          intake: { ...t.intake, credentials: updatedCreds }
        } : t));
      }

      // Reset form fields
      setEventNote('');
      setEventUserId('');
      setEventPassword('');
      setEventCredNotes('');
      setAccountApp('');
      setAccountUserId('');
      setAccountPassword('');
      setAccountNotes('');
      setAccountStatus('New');
      setEventStatus('Successful');
      setEventIncludeInSummary(true);

      fetchTicketEvents(selectedTicket.id).then(setEvents);
    } catch (e) {
      alert(e.message || 'Failed to add event');
    } finally {
      setAddingEvent(false);
    }
  };

  const startEditEvent = (ev) => {
    setEditingEventId(ev.id);
    setEditEventType(ev.event_type);
    
    const hasSummary = ev.note.includes('[Summary]');
    setEditIncludeInSummary(hasSummary);

    // Extract status if present
    // Prefer DB status column; fall back to extracting from note text
    if (ev.status && ev.status !== 'None') {
      setEditEventStatus(ev.status);
    } else {
      const statusMatch = ev.note.match(/\[(Successful|Unsuccessful|Incomplete|Pending|Delayed|Completed)\]/);
      setEditEventStatus(statusMatch ? statusMatch[1] : 'None');
    }
    // Clean note
    const clean = ev.note
      .replace(/\[Summary\]\s*/g, '')
      .replace(/\[(Successful|Unsuccessful|Incomplete|Pending|Delayed|Completed)\]\s*/g, '');
    setEditEventNote(clean);

  };
  const handleEditEventSave = async (id) => {
    if (!editEventNote.trim()) return;
    setEventUpdating(true);
    try {
      const summaryPrefix = editIncludeInSummary ? '[Summary] ' : '';
      const statusPrefix = editEventStatus && editEventStatus !== 'None' ? `[${editEventStatus}] ` : '';
      
      let cleanNote = editEventNote.trim()
        .replace(/^\[Summary\]\s*/, '')
        .replace(/^\[(Successful|Unsuccessful|Pending|Delayed|Completed|None)\]\s*/, '');

      const finalNote = `${summaryPrefix}${statusPrefix}${cleanNote}`;

      await updateTicketEvent(id, { note: finalNote, event_type: editEventType, status: editEventStatus !== 'None' ? editEventStatus : null });
      setEditingEventId(null);
      fetchTicketEvents(selectedTicket.id).then(setEvents);
    } catch (e) {
      alert(e.message || 'Failed to update event');
    } finally {
      setEventUpdating(false);
    }
  };

  const handleDeleteEvent = async (id) => {
    if (!window.confirm("Delete this service log entry?")) return;
    try {
      await deleteTicketEvent(id);
      fetchTicketEvents(selectedTicket.id).then(setEvents);
    } catch (e) {
      alert(e.message || 'Failed to delete event');
    }
  };

  // ─── File Upload Handler ───
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTicket) return;
    setUploading(true);
    try {
      await uploadTicketFile(selectedTicket.id, file);
      const updatedFiles = await fetchTicketFiles(selectedTicket.id);
      setFiles(updatedFiles);
      alert(`File "${file.name}" uploaded successfully.`);
    } catch (err) {
      alert(err.message || 'Failed to upload file');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // ─── Credentials Management Handlers ───
  const startEditCreds = () => {
    const current = Array.isArray(selectedTicket?.intake?.credentials) 
      ? JSON.parse(JSON.stringify(selectedTicket.intake.credentials)) 
      : [];
    setCredForm(current);
    setEditingCreds(true);
  };

  const updateCredFormField = (index, field, val) => {
    const next = [...credForm];
    next[index] = { ...next[index], [field]: val };
    setCredForm(next);
  };

  const deleteCredFormRow = (index) => {
    setCredForm(credForm.filter((_, i) => i !== index));
  };

  const addCredFormRow = () => {
    setCredForm([...credForm, { type: 'Device Account', username: '', password: '', notes: '', requires2FA: false }]);
  };

  const handleSaveCreds = async () => {
    if (!selectedTicket) return;
    setSavingCreds(true);
    try {
      await updateTicketInfo(selectedTicket.id, { credentials: credForm });
      setSelectedTicket(t => t ? {
        ...t,
        intake: { ...t.intake, credentials: credForm }
      } : t);
      setTickets(list => list.map(t => t.id === selectedTicket.id ? {
        ...t,
        intake: { ...t.intake, credentials: credForm }
      } : t));
      setEditingCreds(false);
      alert('Credentials updated successfully!');
    } catch (err) {
      alert(err.message || 'Failed to save credentials');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleAddNewCred = async (e) => {
    e.preventDefault();
    if (!newCredItem.type || (!newCredItem.username && !newCredItem.password && !newCredItem.accountName)) {
      alert('Please fill in credential details.');
      return;
    }
    const current = Array.isArray(selectedTicket?.intake?.credentials) 
      ? [...selectedTicket.intake.credentials] 
      : [];
    const updated = [...current, { ...newCredItem, id: Date.now() }];
    
    setSavingCreds(true);
    try {
      await updateTicketInfo(selectedTicket.id, { credentials: updated });
      setSelectedTicket(t => t ? {
        ...t,
        intake: { ...t.intake, credentials: updated }
      } : t);
      setTickets(list => list.map(t => t.id === selectedTicket.id ? {
        ...t,
        intake: { ...t.intake, credentials: updated }
      } : t));
      setNewCredItem({
        type: 'Device Account',
        accountName: '',
        username: '',
        password: '',
        notes: '',
        requires2FA: false,
        targetDevice: 'all'
      });
      setShowAddCredModal(false);
      alert('New credential added to ticket!');
    } catch (err) {
      alert(err.message || 'Failed to add credential');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleSaveIntake = async (e) => {
    e.preventDefault();
    setSavingIntake(true);
    try {
      const dbPayload = {
        device_type: intakeForm.deviceType,
        brand: intakeForm.brand,
        os: intakeForm.os,
        provider: intakeForm.provider,
        imei: intakeForm.imei || null,
        iccid: intakeForm.iccid || null,
        notes: intakeForm.notes,
        eligible_for_unlock: intakeForm.eligibleForUnlock === 'yes' ? true : intakeForm.eligibleForUnlock === 'no' ? false : null,
      };
      await updateTicketInfo(selectedTicket.id, dbPayload);
      setEditingIntake(false);
      loadTickets(); // Refresh tickets to show updated info
      alert('Intake details updated successfully!');
    } catch (err) {
      alert(err.message || 'Could not save intake information');
    } finally {
      setSavingIntake(false);
    }
  };

  const startEditIntake = () => {
    const rawIntake = selectedTicket.raw?.intake || {};
    setIntakeForm({
      deviceType: selectedTicket.intake.deviceType || selectedTicket.raw?.device_type || '',
      brand: selectedTicket.intake.brand || selectedTicket.raw?.brand || '',
      model: rawIntake.model || '',
      os: selectedTicket.intake.os || selectedTicket.raw?.os || '',
      provider: selectedTicket.intake.provider || selectedTicket.raw?.provider || '',
      imei: selectedTicket.intake.imei || selectedTicket.raw?.imei || '',
      imei2: selectedTicket.intake.imei2 || selectedTicket.raw?.imei2 || rawIntake.imei2 || '',
      iccid: selectedTicket.intake.iccid || selectedTicket.raw?.iccid || '',
      iccid2: selectedTicket.intake.iccid2 || selectedTicket.raw?.iccid2 || rawIntake.iccid2 || '',
      lockStatus: rawIntake.lockStatus || '',
      notes: selectedTicket.intake.notes || selectedTicket.raw?.notes || '',
      eligibleForUnlock: selectedTicket.intake.eligibleForUnlock === true ? 'yes' : selectedTicket.intake.eligibleForUnlock === false ? 'no' : 'unsure',
      planType: rawIntake.planType || '',
      planName: rawIntake.planName || '',
      dataAllowance: rawIntake.dataAllowance || '',
      planPrice: rawIntake.planPrice || '',
      serviceStatus: rawIntake.serviceStatus || 'Active',
      phoneNumber: rawIntake.phoneNumber || '',
    });
    setEditingIntake(true);
  };

  const handleSaveInvoice = async (e) => {
    if (e) e.preventDefault();
    setSavingInvoice(true);
    try {
      const itemsToSave = [...invoiceFormItems.map(it => ({ description: it.description, qty: it.qty, price: it.price }))];
      // Append all payment entries
      paymentForms.forEach((pf, i) => {
        if (pf.amount || pf.account || pf.name) {
          itemsToSave.push({
            __isPayment: true,
            name: (pf.name || selectedTicket.client || '').trim(),
            paymentType: pf.paymentType || 'Card',
            account: (pf.account || '').trim(),
            amount: pf.amount || '',
            date: pf.date || new Date().toISOString()
          });
        }
      });

      await updateTicketInfo(selectedTicket.id, {
        invoice_status: invoiceStatus,
        invoice_items: itemsToSave
      });
      loadTickets(); // Refresh
      alert('Invoice and payment details updated successfully!');
    } catch (err) {
      alert(err.message || 'Could not save invoice');
    } finally {
      setSavingInvoice(false);
    }
  };

  const addInvoiceItem = () => {
    setInvoiceFormItems([...invoiceFormItems, { description: '', qty: 1, price: '' }]);
  };

  const updateInvoiceItem = (index, field, value) => {
    const fresh = [...invoiceFormItems];
    fresh[index][field] = value;
    setInvoiceFormItems(fresh);
  };

  const deleteInvoiceItem = (index) => {
    const fresh = invoiceFormItems.filter((_, i) => i !== index);
    setInvoiceFormItems(fresh);
  };

  const calculateInvoiceSubtotal = () => {
    let subtotal = 0;
    let percentageDiscounts = 0;

    for (const item of invoiceFormItems) {
      if (!item.price) continue;
      
      // Handle percentage discounts
      if (String(item.price).includes('%')) {
        const pct = parseFloat(item.price.replace(/[^0-9.-]/g, ''));
        if (!isNaN(pct)) percentageDiscounts += pct;
        continue;
      }

      if (item.price.includes('/hr')) continue;
      const numPrice = parseFloat(item.price.replace(/[^0-9.-]/g, ''));
      if (!isNaN(numPrice)) {
        subtotal += numPrice * (parseFloat(item.qty) || 1);
      }
    }

    if (percentageDiscounts !== 0) {
      subtotal = subtotal * (1 + (percentageDiscounts / 100));
    }

    return Math.max(0, subtotal);
  };

  const handleSaveSummary = async (text) => {
    if (!selectedTicket) return;
    await updateTicketSummary(selectedTicket.id, text);
    setSelectedTicket(t => t ? { ...t, raw: { ...t.raw, summary: text } } : t);
  };

  if (!isSupabaseConfigured()) {
    return (
      <div className="tech-dashboard animate-fade-in">
        <div className="glass-panel" style={{ padding: '2rem', maxWidth: '40rem', margin: '2rem auto' }}>
          <h2>Technician dashboard</h2>
          <p className="text-muted" style={{ marginTop: '1rem' }}>
            Connect Supabase to load live intake tickets and messages.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="tech-dashboard animate-fade-in">
      <div className="tech-sidebar">
        <div className="tech-profile">
          <div className="avatar tech-avatar">T</div>
          <div>
            <h3>Tech Portal</h3>
            <p className="text-muted text-sm">Live queue</p>
          </div>
        </div>
        <nav className="tech-nav">
          <button
            type="button"
            className={`tech-nav-btn ${activeView === 'tickets' ? 'active' : ''}`}
            onClick={() => { setActiveView('tickets'); setSelectedTicket(null); }}
          >
            <FileText size={18} /> Service Tickets
          </button>
          <button
            type="button"
            className={`tech-nav-btn ${activeView === 'quotes' ? 'active' : ''}`}
            onClick={() => { setActiveView('quotes'); setSelectedTicket(null); }}
          >
            <ClipboardList size={18} /> Info Requests
          </button>
          <button type="button" className={`tech-nav-btn ${activeView === 'promotions' ? 'active' : ''}`}
            onClick={() => { setActiveView('promotions'); setSelectedTicket(null); }}>
            <Megaphone size={18} /> Promotions
          </button>
          <button type="button" className={`tech-nav-btn ${activeView === 'audit-programs' ? 'active' : ''}`}
            onClick={() => { setActiveView('audit-programs'); setSelectedTicket(null); }}>
            <BadgePercent size={18} /> Audit Programs
          </button>
          <button type="button" className="tech-nav-btn" disabled>
            <Database size={18} /> Knowledge Base
          </button>
          <button type="button" className={`tech-nav-btn ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => { setActiveView('settings'); setSelectedTicket(null); }}>
            <Settings size={18} /> Settings
          </button>
        </nav>
      </div>

      <div className="tech-content">
        {activeView === 'quotes' ? (
          <QuoteRequestsPanel />
        ) : activeView === 'promotions' ? (
          <PromotionsPanel />
        ) : activeView === 'audit-programs' ? (
          <AuditProgramsConfig />
        ) : activeView === 'settings' ? (
          <SettingsPanel />
        ) : (
          <>
            {loadError && <p style={{ color: '#fca5a5', marginBottom: '1rem' }}>{loadError}</p>}

            {!selectedTicket ? (
              /* ── Ticket List ── */
              <div className="ticket-list-view animate-fade-in">
                <div className="tech-header">
                  <h2>Active service requests</h2>
                  <div className="tech-actions">
                    <div className="search-bar">
                      <Search size={16} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Search tickets, clients, IMEIs…"
                        className="form-input tech-search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                    <button type="button" className="button secondary tech-filter-btn" disabled>
                      <Filter size={16} /> Filter
                    </button>
                  </div>
                </div>

                {loading && (
                  <div className="ticket-grid">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="ticket-card glass-panel" style={{ height: '180px' }}>
                        <div className="flex justify-between mb-4">
                          <Skeleton style={{ width: '80px', height: '16px' }} />
                          <Skeleton style={{ width: '60px', height: '16px' }} />
                        </div>
                        <div className="flex gap-3 mb-4">
                          <Skeleton style={{ width: '40px', height: '40px', borderRadius: '50%' }} />
                          <div className="flex-1">
                            <Skeleton style={{ width: '120px', height: '20px', marginBottom: '8px' }} />
                            <Skeleton style={{ width: '100px', height: '14px' }} />
                          </div>
                        </div>
                        <Skeleton style={{ width: '100%', height: '14px', marginTop: 'auto' }} />
                      </div>
                    ))}
                  </div>
                )}
                {!loading && !filteredTickets.length && (
                  <p className="text-muted">No tickets yet. Submissions from the intake form appear here in real time.</p>
                )}

                {(() => {
                  if (!filteredTickets.length) return null;
                  
                  const needsAction = filteredTickets.filter(t => ['Pending', 'Estimated', 'Needs Authorization'].includes(t.status));
                  const inProgress = filteredTickets.filter(t => ['Authorized', 'In Progress'].includes(t.status));
                  const closed = filteredTickets.filter(t => ['Completed', 'Cancelled'].includes(t.status));

                  return (
                    <div className="ticket-groups">
                      <TicketGroup title="Needs Action" items={needsAction} onSelect={setSelectedTicket} accent="#f87171" />
                      <TicketGroup title="In Progress" items={inProgress} onSelect={setSelectedTicket} accent="#fbbf24" />
                      <TicketGroup title="Closed" items={closed} onSelect={setSelectedTicket} defaultOpen={false} accent="#9ca3af" />
                    </div>
                  );
                })()}
              </div>
            ) : (
              /* ── Ticket Detail ── */
              <div className="ticket-detail-view animate-fade-in">
                <div className="ticket-detail-header">
                  <div className="flex items-center gap-4 flex-wrap">
                    <button type="button" onClick={() => setSelectedTicket(null)} className="button secondary small-btn">
                      ← Back
                    </button>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: '1.3rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '0.03em' }}>
                          {selectedTicket.ticket_code || selectedTicket.displayId}
                        </span>
                        {selectedTicket.ticket_code && (
                          <span className="text-muted" style={{ fontSize: '0.78rem' }}>({selectedTicket.displayId})</span>
                        )}
                      </div>
                      <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{selectedTicket.service}</h2>
                      {selectedTicket.raw?.converted_from_quote_id && (
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                          📋 Converted from Info Request
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap items-center">
                    {/* Invoice + Summary buttons */}
                    <button
                      type="button"
                      className="button secondary small-btn flex items-center gap-2"
                      onClick={() => generateInvoicePrint(selectedTicket, selectedTicket.raw?.estimate_amount)}
                      title="Generate Invoice"
                    >
                      <ReceiptText size={16} /> Invoice
                    </button>
                    <button
                      type="button"
                      className={`button ${selectedTicket.service === 'cost-saving-audit' || selectedTicket.intake?.auditAnswers ? 'primary' : 'secondary'} small-btn flex items-center gap-2`}
                      onClick={() => generateCostSavingAuditPrint(selectedTicket)}
                      title="Generate Cost-Saving Audit Report"
                    >
                      <TrendingUp size={16} /> Audit Report
                    </button>
                    <button
                      type="button"
                      className="button secondary small-btn flex items-center gap-2"
                      onClick={() => setShowSummary(true)}
                      title="Generate/Edit Service Summary"
                    >
                      <FileCheck size={16} /> Summary
                    </button>
                    <button
                      type="button"
                      className="button secondary small-btn flex items-center gap-2"
                      onClick={() => generateServiceSummaryPrint(selectedTicket, selectedTicket.raw?.summary || '', events)}
                      title="Print Branded Service Summary"
                    >
                      <Printer size={16} /> Print Summary
                    </button>
                    <label className="text-muted text-sm" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      Status
                      <select 
                        className={`select-badge status-${(selectedTicket.status || 'pending').toLowerCase().replace(/ /g, '-')}`} 
                        value={selectedTicket.status} 
                        onChange={onStatusChange}
                      >
                        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                    <label className="text-muted text-sm" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      Priority
                      <select 
                        className={`select-badge priority-${(selectedTicket.priority || 'normal').toLowerCase()}`} 
                        value={selectedTicket.priority} 
                        onChange={onPriorityChange}
                      >
                        {PRIORITY_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                    <button 
                      onClick={handleDeleteTicket} 
                      className="button secondary small-btn" 
                      style={{ borderColor: '#ef4444', color: '#ef4444' }} 
                      title="Delete Ticket"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="ticket-detail-grid mt-6">
                  {/* Column 1: Client Info */}
                  <div className="detail-panel glass-panel">
                    <h3 className="text-emerald-400"><User size={18} className="panel-icon" /> Client Contact</h3>
                    <div className="info-list mt-4">
                      <div className="info-item">
                        <label>Name</label>
                        <p className="text-lg">{selectedTicket.client}</p>
                      </div>
                      <div className="info-item">
                        <label>Phone</label>
                        <p>{selectedTicket.phone}</p>
                      </div>
                      <div className="info-item">
                        <label>Email</label>
                        <p className="text-sm truncate" title={selectedTicket.email}>{selectedTicket.email}</p>
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Device Details */}
                  <div className="detail-panel glass-panel">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-emerald-400"><Smartphone size={18} className="panel-icon" /> Device Data</h3>
                      {!editingIntake && (
                        <button onClick={startEditIntake} className="button secondary small-btn"><Pencil size={12}/> Edit</button>
                      )}
                    </div>
                    {!editingIntake ? (
                      <div className="info-list">
                        <div className="info-item">
                          <label>Type / Brand</label>
                          <p>{selectedTicket.intake.deviceType || '—'} {selectedTicket.intake.brand && `(${selectedTicket.intake.brand})`}</p>
                        </div>
                        <div className="info-item">
                          <label>Operating System</label>
                          <p>{selectedTicket.intake.os || '—'}</p>
                        </div>
                        <div className="info-item">
                          <label>Carrier / Provider</label>
                          <p>{selectedTicket.intake.provider || 'N/A'}</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-muted text-sm">Editing in progress...</p>
                    )}
                  </div>

                  {/* Column 3: Service Meta */}
                  <div className="detail-panel glass-panel">
                    <h3 className="text-emerald-400"><Tag size={18} className="panel-icon" /> Service Meta</h3>
                    <div className="info-list mt-4">
                      <div className="info-item">
                        <label>Service Category</label>
                        <p style={{ color: 'var(--primary)', fontWeight: 600 }}>{selectedTicket.service}</p>
                      </div>
                      <div className="info-item">
                        <label>Submission Date</label>
                        <p>{selectedTicket.date}</p>
                      </div>
                      <div className="info-item">
                        <label>Invoice Status</label>
                        <p className="text-sm font-semibold text-emerald-400">{selectedTicket.invoiceStatus || 'Draft / Estimate'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Comprehensive Intake & Device Information (Organized Layout, Span-3) */}
                  <div className="detail-panel glass-panel span-3">
                    {(() => {
                      const parsed = parseIntakeData(selectedTicket);

                      if (editingIntake) {
                        return (
                          <form onSubmit={handleSaveIntake} className="animate-fade-in">
                            <div className="flex justify-between items-center mb-4">
                              <h4 className="flex items-center gap-2 m-0 text-muted uppercase tracking-widest text-xs font-bold">
                                <Pencil size={15} /> Edit Intake Information
                              </h4>
                              <div className="flex gap-2">
                                <button type="submit" className="button small-btn" disabled={savingIntake}>{savingIntake ? 'Saving...' : 'Save Changes'}</button>
                                <button type="button" className="button secondary small-btn" onClick={() => setEditingIntake(false)}>Cancel</button>
                              </div>
                            </div>
                            <div className="form-grid grid-cols-3">
                              <div className="form-group">
                                <label className="form-label text-xs">Device Type</label>
                                <select className="form-input text-sm" value={intakeForm.deviceType} onChange={e=>setIntakeForm({...intakeForm, deviceType: e.target.value})}>
                                  <option value="">Select...</option>
                                  <option value="Smartphone">Smartphone</option>
                                  <option value="Tablet">Tablet</option>
                                  <option value="Laptop">Laptop</option>
                                  <option value="Desktop">Desktop</option>
                                  <option value="Other">Other</option>
                                </select>
                              </div>
                              <div className="form-group"><label className="form-label text-xs">Brand</label><input type="text" className="form-input text-sm" value={intakeForm.brand} onChange={e=>setIntakeForm({...intakeForm, brand: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Model</label><input type="text" className="form-input text-sm" value={intakeForm.model} onChange={e=>setIntakeForm({...intakeForm, model: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Operating System</label><input type="text" className="form-input text-sm" value={intakeForm.os} onChange={e=>setIntakeForm({...intakeForm, os: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Service Provider</label><input type="text" className="form-input text-sm" value={intakeForm.provider} onChange={e=>setIntakeForm({...intakeForm, provider: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Lock Status</label><input type="text" className="form-input text-sm" value={intakeForm.lockStatus} onChange={e=>setIntakeForm({...intakeForm, lockStatus: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">IMEI 1 (Primary)</label><input type="text" className="form-input text-sm monospace" value={intakeForm.imei} onChange={e=>setIntakeForm({...intakeForm, imei: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">IMEI 2 (Secondary)</label><input type="text" className="form-input text-sm monospace" value={intakeForm.imei2} onChange={e=>setIntakeForm({...intakeForm, imei2: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">ICCID 1 (Primary SIM)</label><input type="text" className="form-input text-sm monospace" value={intakeForm.iccid} onChange={e=>setIntakeForm({...intakeForm, iccid: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">ICCID 2 (SIM 2)</label><input type="text" className="form-input text-sm monospace" value={intakeForm.iccid2} onChange={e=>setIntakeForm({...intakeForm, iccid2: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Plan Type</label><input type="text" className="form-input text-sm" value={intakeForm.planType} onChange={e=>setIntakeForm({...intakeForm, planType: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Plan Name</label><input type="text" className="form-input text-sm" value={intakeForm.planName} onChange={e=>setIntakeForm({...intakeForm, planName: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Data Allowance</label><input type="text" className="form-input text-sm" value={intakeForm.dataAllowance} onChange={e=>setIntakeForm({...intakeForm, dataAllowance: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Monthly Cost</label><input type="text" className="form-input text-sm" value={intakeForm.planPrice} onChange={e=>setIntakeForm({...intakeForm, planPrice: e.target.value})} /></div>
                              <div className="form-group"><label className="form-label text-xs">Line Phone Number</label><input type="text" className="form-input text-sm" value={intakeForm.phoneNumber} onChange={e=>setIntakeForm({...intakeForm, phoneNumber: e.target.value})} /></div>
                            </div>
                            <div className="form-group mt-3">
                              <label className="form-label text-xs">Client Remarks &amp; Notes</label>
                              <textarea className="form-input text-sm" rows="3" value={intakeForm.notes} onChange={e=>setIntakeForm({...intakeForm, notes: e.target.value})}></textarea>
                            </div>
                            <div className="flex gap-2 mt-4 justify-end">
                              <button type="submit" className="button" disabled={savingIntake}>{savingIntake ? 'Saving...' : 'Save Changes'}</button>
                              <button type="button" className="button secondary" onClick={() => setEditingIntake(false)}>Cancel</button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div>
                          <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                            <div className="flex items-center gap-3 flex-wrap">
                              <h4 className="flex items-center gap-2 m-0 text-muted uppercase tracking-widest text-xs font-bold">
                                <ClipboardList size={16} /> Comprehensive Intake &amp; Device Inventory
                              </h4>
                              {parsed.eligibleForUnlock !== undefined && (
                                <span className="status-badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(96, 165, 250, 0.3)', fontSize: '0.72rem', padding: '2px 8px' }}>
                                  Unlock Eligible: {parsed.eligibleForUnlock === true || parsed.eligibleForUnlock === 'yes' ? 'Yes' : parsed.eligibleForUnlock === false || parsed.eligibleForUnlock === 'no' ? 'No' : 'Unsure'}
                                </span>
                              )}
                              {parsed.snapMedicaid && (
                                <span className="status-badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', fontSize: '0.72rem', padding: '2px 8px' }}>
                                  SNAP/Medicaid: {parsed.snapMedicaid}
                                </span>
                              )}
                              {parsed.hardshipFinancing && (
                                <span className="status-badge" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.3)', fontSize: '0.72rem', padding: '2px 8px' }}>
                                  Hardship Assistance Requested
                                </span>
                              )}
                            </div>
                            <button type="button" onClick={startEditIntake} className="button secondary small-btn flex items-center gap-1.5 text-xs">
                              <Pencil size={13} /> Edit Intake
                            </button>
                          </div>

                          {/* Device Lines - Table with Repeating Sections */}
                          <div className="per-line-devices-container flex flex-col gap-4 mb-4">
                            {parsed.lines.map((line, idx) => (
                              <div key={line.id || idx} className="glass-panel overflow-hidden" style={{ border: "1px solid rgba(255, 255, 255, 0.1)", borderRadius: "8px", background: "rgba(0, 0, 0, 0.25)" }}>
                                <div className="flex justify-between items-center px-4 py-2.5 bg-white/5 border-b border-white/10 flex-wrap gap-2">
                                  <span className="font-bold text-sm text-primary flex items-center gap-2">
                                    <Smartphone size={16} />
                                    {idx === 0 ? "Primary Device / Line" : `Device / Line #${idx + 1}`}: {line.brand} {line.model || ""} ({line.type || "Smartphone"})
                                  </span>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {line.phoneNumber && (
                                      <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                        📞 {line.phoneNumber}
                                      </span>
                                    )}
                                    {line.lockStatus && (
                                      <span className="status-badge" style={{ fontSize: "0.72rem", padding: "2px 8px" }}>
                                        Lock: {line.lockStatus}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="overflow-x-auto">
                                  <table className="w-full text-xs text-left" style={{ borderCollapse: "collapse" }}>
                                    <tbody>
                                      {/* Repeating Section: Hardware Identifiers */}
                                      <tr style={{ background: "rgba(255, 255, 255, 0.03)", borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
                                        <th colSpan={4} className="py-1.5 px-4 text-muted uppercase tracking-wider font-bold" style={{ fontSize: "0.7rem" }}>
                                          Hardware Identifiers
                                        </th>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium" style={{ width: "20%" }}>IMEI 1 (Primary)</td>
                                        <td className="py-2 px-4 font-mono" style={{ width: "30%" }}>
                                          <div className="identifier-pill">
                                            <span>{line.imei || "—"}</span>
                                            {line.imei && (
                                              <button type="button" onClick={() => handleCopyText(line.imei, `imei1-${idx}`)} className="copy-mini-btn" title="Copy IMEI 1">
                                                {copiedFieldId === `imei1-${idx}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                                {copiedFieldId === `imei1-${idx}` ? "Copied" : "Copy"}
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                        <td className="py-2 px-4 text-muted font-medium" style={{ width: "20%" }}>IMEI 2 (eSIM)</td>
                                        <td className="py-2 px-4 font-mono" style={{ width: "30%" }}>
                                          <div className="identifier-pill">
                                            <span>{line.imei2 || "—"}</span>
                                            {line.imei2 && (
                                              <button type="button" onClick={() => handleCopyText(line.imei2, `imei2-${idx}`)} className="copy-mini-btn" title="Copy IMEI 2">
                                                {copiedFieldId === `imei2-${idx}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                                {copiedFieldId === `imei2-${idx}` ? "Copied" : "Copy"}
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium">ICCID 1 (SIM)</td>
                                        <td className="py-2 px-4 font-mono">
                                          <div className="identifier-pill">
                                            <span>{line.iccid || "—"}</span>
                                            {line.iccid && (
                                              <button type="button" onClick={() => handleCopyText(line.iccid, `iccid1-${idx}`)} className="copy-mini-btn" title="Copy ICCID 1">
                                                {copiedFieldId === `iccid1-${idx}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                                {copiedFieldId === `iccid1-${idx}` ? "Copied" : "Copy"}
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                        <td className="py-2 px-4 text-muted font-medium">ICCID 2 (SIM 2)</td>
                                        <td className="py-2 px-4 font-mono">
                                          <div className="identifier-pill">
                                            <span>{line.iccid2 || "—"}</span>
                                            {line.iccid2 && (
                                              <button type="button" onClick={() => handleCopyText(line.iccid2, `iccid2-${idx}`)} className="copy-mini-btn" title="Copy ICCID 2">
                                                {copiedFieldId === `iccid2-${idx}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                                {copiedFieldId === `iccid2-${idx}` ? "Copied" : "Copy"}
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>

                                      {/* Repeating Section: Device Specifications */}
                                      <tr style={{ background: "rgba(255, 255, 255, 0.03)", borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
                                        <th colSpan={4} className="py-1.5 px-4 text-muted uppercase tracking-wider font-bold" style={{ fontSize: "0.7rem" }}>
                                          Device Specifications
                                        </th>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium">Brand &amp; Model</td>
                                        <td className="py-2 px-4 font-medium">{line.brand} {line.model || "—"}</td>
                                        <td className="py-2 px-4 text-muted font-medium">Operating System</td>
                                        <td className="py-2 px-4">{line.os || "—"}</td>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium">SIM Format</td>
                                        <td className="py-2 px-4">{line.simType || "Physical / Digital"}</td>
                                        <td className="py-2 px-4 text-muted font-medium">Lock Status</td>
                                        <td className="py-2 px-4">{line.lockStatus || "—"}</td>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium">Amount Owed / Upgrade</td>
                                        <td className="py-2 px-4">{line.amountOwed || "$0"} {line.upgradeEligible && `(Upgrade: ${line.upgradeEligible})`}</td>
                                        <td className="py-2 px-4 text-muted font-medium">Managed Status</td>
                                        <td className="py-2 px-4">{line.managed || "Personal"}</td>
                                      </tr>

                                      {/* Repeating Section: Service & Plan Details */}
                                      <tr style={{ background: "rgba(255, 255, 255, 0.03)", borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
                                        <th colSpan={4} className="py-1.5 px-4 text-muted uppercase tracking-wider font-bold" style={{ fontSize: "0.7rem" }}>
                                          Service &amp; Plan Details
                                        </th>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium">Carrier / Provider</td>
                                        <td className="py-2 px-4 font-semibold text-emerald-400">{line.provider || "—"}</td>
                                        <td className="py-2 px-4 text-muted font-medium">Line Phone Number</td>
                                        <td className="py-2 px-4 font-mono">{line.phoneNumber || "—"}</td>
                                      </tr>
                                      <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                                        <td className="py-2 px-4 text-muted font-medium">Plan Type &amp; Name</td>
                                        <td className="py-2 px-4">{line.planType || "—"} {line.planName && `(${line.planName})`}</td>
                                        <td className="py-2 px-4 text-muted font-medium">Data Allowance &amp; Cost</td>
                                        <td className="py-2 px-4">{line.dataAllowance || "—"} {line.planPrice && `• ${line.planPrice}`}</td>
                                      </tr>

                                      {/* Repeating Section: Redemption & SIM Kit (if present) */}
                                      {(line.hasServicePin || line.hasSimKit) && (
                                        <>
                                          <tr style={{ background: "rgba(255, 107, 0, 0.08)", borderBottom: "1px solid rgba(255, 107, 0, 0.2)" }}>
                                            <th colSpan={4} className="py-1.5 px-4 text-primary uppercase tracking-wider font-bold" style={{ fontSize: "0.7rem" }}>
                                              Redemption &amp; SIM Kit Information {line.hasSimKit && "• [SIM Kit on Hand]"}
                                            </th>
                                          </tr>
                                          <tr>
                                            <td className="py-2 px-4 text-muted font-medium">Service PIN</td>
                                            <td className="py-2 px-4 font-mono font-medium text-amber-400">{line.servicePin || "—"}</td>
                                            <td className="py-2 px-4 text-muted font-medium">PIN Provider / Plan</td>
                                            <td className="py-2 px-4">{line.servicePinProvider || line.provider || "—"} {line.servicePinPlan && `(${line.servicePinPlan})`} {line.servicePinPrice && `• ${line.servicePinPrice}`}</td>
                                          </tr>
                                        </>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ))}
                          </div>
                          {/* Porting Details Card if present */}
                          {parsed.portingDetails && (
                            <div className="intake-device-card" style={{ borderColor: 'rgba(59, 130, 246, 0.3)', background: 'rgba(59, 130, 246, 0.05)' }}>
                              <div className="intake-group-title" style={{ color: '#60a5fa' }}>Number Porting Information</div>
                              <div className="text-xs leading-relaxed text-gray-300 font-mono whitespace-pre-wrap">{parsed.portingDetails}</div>
                            </div>
                          )}

                          {/* Audit Details Card if present */}
                          {parsed.auditDetails && (
                            <div className="intake-device-card" style={{ borderColor: 'rgba(168, 85, 247, 0.3)', background: 'rgba(168, 85, 247, 0.05)' }}>
                              <div className="flex justify-between items-center mb-2">
                                <div className="intake-group-title" style={{ color: '#c084fc', margin: 0 }}>Cost-Saving Audit Questionnaire</div>
                                <button
                                  type="button"
                                  className="button small-btn flex items-center gap-1 text-xs"
                                  onClick={() => generateCostSavingAuditPrint(selectedTicket)}
                                >
                                  <TrendingUp size={13} /> Print Audit Report
                                </button>
                              </div>
                              <div className="text-xs leading-relaxed text-gray-300 font-mono whitespace-pre-wrap">{parsed.auditDetails}</div>
                            </div>
                          )}

                          {/* Client Request Remarks */}
                          <div className="mt-3">
                            <div className="intake-group-title">Client Remarks &amp; Request Notes</div>
                            <div className="intake-notes-card">
                              {parsed.cleanNotes || 'No additional remarks provided.'}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Credentials (Tabular, Editable & Addable) */}
                  <div className="detail-panel glass-panel">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-amber-400 m-0"><Shield size={18} className="panel-icon" /> Credentials</h3>
                      <div className="flex gap-2">
                        {!editingCreds ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowAddCredModal(v => !v)}
                              className="button secondary small-btn"
                              title="Add credential to ticket"
                            >
                              <Plus size={12} /> Add
                            </button>
                            <button
                              type="button"
                              onClick={startEditCreds}
                              className="button secondary small-btn"
                              title="Edit credentials"
                            >
                              <Pencil size={12} /> Edit
                            </button>
                          </>
                        ) : (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={handleSaveCreds}
                              disabled={savingCreds}
                              className="button small-btn"
                            >
                              {savingCreds ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCreds(false)}
                              className="button secondary small-btn"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Quick Add Credential Card */}
                    {showAddCredModal && (
                      <form onSubmit={handleAddNewCred} className="mb-4 p-3 glass-panel animate-fade-in" style={{ background: 'rgba(255,107,0,0.06)', border: '1px solid rgba(255,107,0,0.25)', borderRadius: '6px' }}>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-bold text-primary">Add New Credential</span>
                          <button type="button" onClick={() => setShowAddCredModal(false)} className="text-muted hover:text-white"><X size={14}/></button>
                        </div>
                        <div className="form-grid grid-cols-2 gap-2 mb-2">
                          <div>
                            <label className="form-label text-xs">Type / Account</label>
                            <input
                              type="text"
                              className="form-input text-xs"
                              placeholder="e.g. Google, Screen PIN, iCloud"
                              value={newCredItem.type}
                              onChange={e => setNewCredItem({ ...newCredItem, type: e.target.value })}
                              required
                            />
                          </div>
                          <div>
                            <label className="form-label text-xs">Username / Email / App</label>
                            <input
                              type="text"
                              className="form-input text-xs"
                              placeholder="e.g. user@gmail.com"
                              value={newCredItem.username}
                              onChange={e => setNewCredItem({ ...newCredItem, username: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="form-label text-xs">Password / PIN</label>
                            <input
                              type="text"
                              className="form-input text-xs monospace"
                              placeholder="Password or PIN"
                              value={newCredItem.password}
                              onChange={e => setNewCredItem({ ...newCredItem, password: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="form-label text-xs">Notes (optional)</label>
                            <input
                              type="text"
                              className="form-input text-xs"
                              placeholder="e.g. Recovery email, hints"
                              value={newCredItem.notes}
                              onChange={e => setNewCredItem({ ...newCredItem, notes: e.target.value })}
                            />
                          </div>
                        </div>
                        <div className="flex justify-between items-center">
                          <label className="checkbox-label text-xs flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newCredItem.requires2FA}
                              onChange={e => setNewCredItem({ ...newCredItem, requires2FA: e.target.checked })}
                            />
                            <span>Requires 2FA</span>
                          </label>
                          <button type="submit" disabled={savingCreds} className="button small-btn">
                            Add Credential
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="mt-2 overflow-x-auto">
                      {!editingCreds ? (
                        <table className="creds-table w-full text-xs">
                          <thead>
                            <tr>
                              <th>Account / Type</th>
                              <th>Credentials &amp; Notes</th>
                              <th style={{ width: '40px' }}>2FA</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(!selectedTicket.intake?.credentials || selectedTicket.intake.credentials.length === 0) ? (
                              <tr><td colSpan={3} className="text-muted py-3 text-center">No credentials saved for this ticket.</td></tr>
                            ) : (
                              selectedTicket.intake.credentials.map((cred, idx) => (
                                <tr key={idx}>
                                  <td>
                                    <span className="font-bold text-gray-200">{cred.type || cred.accountName || 'Credential'}</span>
                                    {cred.targetDevice && cred.targetDevice !== 'all' && (
                                      <div className="text-muted text-xs" style={{ fontSize: '0.7rem' }}>{cred.targetDevice}</div>
                                    )}
                                  </td>
                                  <td className="monospace sensitive">
                                    {cred.username && <div><span className="text-muted">User:</span> {cred.username}</div>}
                                    {cred.password && <div><span className="text-muted">Pass:</span> {cred.password}</div>}
                                    {cred.notes && <div className="text-muted text-xs" style={{ fontSize: '0.7rem', fontFamily: 'sans-serif' }}>Note: {cred.notes}</div>}
                                  </td>
                                  <td>
                                    {cred.requires2FA ? (
                                      <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '0.65rem', padding: '1px 5px', borderRadius: '4px' }}>2FA</span>
                                    ) : (
                                      <span className="text-muted text-xs">—</span>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      ) : (
                        <div>
                          <table className="creds-table w-full text-xs mb-2">
                            <thead>
                              <tr>
                                <th>Type</th>
                                <th>Username / ID</th>
                                <th>Password / PIN</th>
                                <th>Notes</th>
                                <th style={{ width: '30px' }}></th>
                              </tr>
                            </thead>
                            <tbody>
                              {credForm.map((c, i) => (
                                <tr key={i}>
                                  <td>
                                    <input
                                      type="text"
                                      className="form-input text-xs w-full"
                                      value={c.type || ''}
                                      onChange={e => updateCredFormField(i, 'type', e.target.value)}
                                      placeholder="Type"
                                    />
                                  </td>
                                  <td>
                                    <input
                                      type="text"
                                      className="form-input text-xs w-full"
                                      value={c.username || ''}
                                      onChange={e => updateCredFormField(i, 'username', e.target.value)}
                                      placeholder="Username"
                                    />
                                  </td>
                                  <td>
                                    <input
                                      type="text"
                                      className="form-input text-xs w-full monospace"
                                      value={c.password || ''}
                                      onChange={e => updateCredFormField(i, 'password', e.target.value)}
                                      placeholder="Password"
                                    />
                                  </td>
                                  <td>
                                    <input
                                      type="text"
                                      className="form-input text-xs w-full"
                                      value={c.notes || ''}
                                      onChange={e => updateCredFormField(i, 'notes', e.target.value)}
                                      placeholder="Notes"
                                    />
                                  </td>
                                  <td className="text-center">
                                    <button type="button" onClick={() => deleteCredFormRow(i)} className="text-red-400 hover:text-red-300">
                                      <Trash2 size={14} />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <button type="button" onClick={addCredFormRow} className="text-emerald-400 hover:text-emerald-300 text-xs font-semibold">
                            + Add Credential Row
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Row 3: Service Progress Log */}
                  <div className="detail-panel glass-panel span-2">
                    <div
                      className="flex justify-between items-center mb-4"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setEventsOpen(o => !o)}
                    >
                      <h3 className="text-emerald-400"><Clock size={18} className="panel-icon" /> Service Progress Log</h3>
                      {eventsOpen ? <ChevronUp size={20} className="text-muted" /> : <ChevronDown size={20} className="text-muted" />}
                    </div>
                    {eventsOpen && (
                      <div className="mt-4 overflow-x-auto">
                         <table className="quotes-table w-full text-xs">
                           <thead>
                             <tr>
                               <th style={{width: '130px'}}>Type</th>
                               <th style={{width: '100px'}}>Status</th>
                               <th>Note / Entry</th>
                               <th style={{width: '140px'}}>Timestamp</th>
                               <th style={{width: '80px'}}>Actions</th>
                             </tr>
                           </thead>
                           <tbody>
                             {events.length === 0 ? (
                               <tr><td colSpan={5} className="text-muted text-center py-4">No progress entries yet.</td></tr>
                             ) : (
                               events.map(ev => {
                                 const isEditing = editingEventId === ev.id;
                                 const isSummary = ev.note && ev.note.includes('[Summary]');
                                 const cleanDisplayNote = ev.note ? ev.note.replace(/\[Summary\]\s*/g, '') : '';

                                 if (isEditing) {
                                   return (
                                     <tr key={ev.id} style={{ background: 'rgba(255,255,255,0.04)' }}>
                                       <td colSpan={5} className="p-3">
                                         <form onSubmit={(e) => { e.preventDefault(); handleEditEventSave(ev.id); }} className="flex flex-col gap-2">
                                           <div className="flex flex-wrap items-center gap-2">
                                             <select
                                               className="form-input text-xs"
                                               style={{ width: '140px' }}
                                               value={editEventType}
                                               onChange={e => setEditEventType(e.target.value)}
                                             >
                                               {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                             </select>
                                             <select
                                               className="form-input text-xs"
                                               style={{ width: '110px' }}
                                               value={editEventStatus}
                                               onChange={e => setEditEventStatus(e.target.value)}
                                             >
                                               {EVENT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                                             </select>
                                             <label className="checkbox-label text-xs flex items-center gap-1 cursor-pointer">
                                               <input
                                                 type="checkbox"
                                                 checked={editIncludeInSummary}
                                                 onChange={e => setEditIncludeInSummary(e.target.checked)}
                                               />
                                               <span className="text-gray-300 font-medium">Include in Summary</span>
                                             </label>
                                           </div>
                                           <div className="flex gap-2">
                                             <input
                                               type="text"
                                               className="form-input text-xs flex-1"
                                               value={editEventNote}
                                               onChange={e => setEditEventNote(e.target.value)}
                                               placeholder="Edit progress note..."
                                               required
                                             />
                                             <button type="submit" className="button small-btn" disabled={eventUpdating} title="Save changes">
                                               Save
                                             </button>
                                             <button type="button" onClick={() => setEditingEventId(null)} className="button secondary small-btn" title="Cancel">
                                               Cancel
                                             </button>
                                           </div>
                                         </form>
                                       </td>
                                     </tr>
                                   );
                                 }

                                 const typeSlug = (ev.event_type || 'note').toLowerCase().replace(/[\/\s]+/g, '-');

                                 return (
                                   <tr key={ev.id}>
                                     <td>
                                       <span className={`event-type-badge event-type-${typeSlug}`}>
                                         {ev.event_type}
                                       </span>
                                     </td>
                                      <td>
                                        {ev.status && ev.status !== 'None' ? (
                                          <span className={'status-badge event-status-' + (ev.status || '').toLowerCase()}>{ev.status}</span>
                                        ) : (
                                          <span className="text-muted" style={{fontSize:'0.7rem'}}>—</span>
                                        )}
                                      </td>
                                     <td>
                                       <div className="flex items-center gap-2 flex-wrap">
                                         <span>{cleanDisplayNote}</span>
                                         {isSummary && (
                                           <span className="summary-indicator-badge" title="Flagged for inclusion in Service Summary">
                                             📄 Summary
                                           </span>
                                         )}
                                       </div>
                                     </td>
                                     <td className="text-muted">{new Date(ev.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</td>
                                     <td>
                                       <div className="flex gap-1">
                                         <button onClick={() => startEditEvent(ev)} className="icon-button" title="Edit this entry"><Pencil size={14}/></button>
                                         <button onClick={() => handleDeleteEvent(ev.id)} className="icon-button text-error" title="Delete entry"><Trash2 size={14}/></button>
                                       </div>
                                     </td>
                                   </tr>
                                 );
                               })
                             )}
                           </tbody>
                         </table>

                         {/* Add Event Form with Specialized Credential/Account inputs */}
                         <form onSubmit={handleAddEvent} className="mt-4 p-3 glass-panel" style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                           <div className="flex flex-wrap items-center gap-2 mb-2">
                             <span className="text-xs font-bold text-gray-300">Add Log Entry:</span>
                             <select className="form-input text-xs" style={{width:'150px'}} value={eventType} onChange={e=>setEventType(e.target.value)}>
                               {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                             </select>
                             <select className="form-input text-xs" style={{width:'110px'}} value={eventStatus} onChange={e=>setEventStatus(e.target.value)}>
                               {EVENT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                             </select>
                             <label className="checkbox-label text-xs flex items-center gap-1 cursor-pointer">
                               <input
                                 type="checkbox"
                                 checked={eventIncludeInSummary}
                                 onChange={e => setEventIncludeInSummary(e.target.checked)}
                               />
                               <span className="text-gray-300 font-medium">Include in Summary</span>
                             </label>
                           </div>

                           {/* Specialized Form for Credentials */}
                           {eventType === 'Credentials' && (
                             <div className="form-grid grid-cols-3 gap-2 mt-2 pt-2" style={{ borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">User ID / Login</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs"
                                   placeholder="Username or email"
                                   value={eventUserId}
                                   onChange={e => setEventUserId(e.target.value)}
                                   required
                                 />
                               </div>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">Password / PIN</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs monospace"
                                   placeholder="Password or PIN"
                                   value={eventPassword}
                                   onChange={e => setEventPassword(e.target.value)}
                                   required
                                 />
                               </div>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">Notes / Details</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs"
                                   placeholder="Account context / notes"
                                   value={eventCredNotes}
                                   onChange={e => setEventCredNotes(e.target.value)}
                                 />
                               </div>
                             </div>
                           )}

                           {/* Specialized Form for Account */}
                           {eventType === 'Account' && (
                             <div className="form-grid grid-cols-3 gap-2 mt-2 pt-2" style={{ borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">App / Site</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs"
                                   placeholder="e.g. Gmail, Verizon, Apple"
                                   value={accountApp}
                                   onChange={e => setAccountApp(e.target.value)}
                                   required
                                 />
                               </div>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">Account Status</label>
                                 <select
                                   className="form-input text-xs"
                                   value={accountStatus}
                                   onChange={e => setAccountStatus(e.target.value)}
                                 >
                                   <option value="New">New</option>
                                   <option value="Updated">Updated</option>
                                   <option value="Recovered">Recovered</option>
                                 </select>
                               </div>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">User ID / Username</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs"
                                   placeholder="User ID or Email"
                                   value={accountUserId}
                                   onChange={e => setAccountUserId(e.target.value)}
                                   required
                                 />
                               </div>
                               <div className="form-group mb-0">
                                 <label className="form-label text-xs">Password / PIN</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs monospace"
                                   placeholder="Password or PIN"
                                   value={accountPassword}
                                   onChange={e => setAccountPassword(e.target.value)}
                                 />
                               </div>
                               <div className="form-group mb-0 span-2">
                                 <label className="form-label text-xs">Account Notes</label>
                                 <input
                                   type="text"
                                   className="form-input text-xs"
                                   placeholder="Additional recovery details / notes"
                                   value={accountNotes}
                                   onChange={e => setAccountNotes(e.target.value)}
                                 />
                               </div>
                             </div>
                           )}

                           {/* Standard Text Note Input */}
                           {eventType !== 'Credentials' && eventType !== 'Account' && (
                             <div className="flex gap-2 mt-2">
                               <input
                                 type="text"
                                 className="form-input text-xs flex-1"
                                 placeholder={eventType === 'Outcome' ? "Describe service outcome..." : eventType === 'Recommendations' ? "Add follow-up recommendation..." : "Add progress note..."}
                                 value={eventNote}
                                 onChange={e=>setEventNote(e.target.value)}
                               />
                               <button type="submit" className="button small-btn" disabled={addingEvent} title="Add Entry">
                                 <Plus size={14}/> Add Entry
                               </button>
                             </div>
                           )}

                           {(eventType === 'Credentials' || eventType === 'Account') && (
                             <div className="flex justify-end mt-3">
                               <button type="submit" className="button small-btn" disabled={addingEvent}>
                                 <Plus size={14}/> Add to Log &amp; Auto-Sync to Credentials
                               </button>
                             </div>
                           )}
                         </form>
                      </div>
                    )}
                  </div>

                  {/* Files Panel with Upload Button */}
                  <div className="detail-panel glass-panel">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-emerald-400 m-0"><Paperclip size={18} className="panel-icon" /> Files</h3>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="button secondary small-btn"
                        title="Upload file attachment"
                      >
                        <Plus size={12} /> {uploading ? 'Uploading...' : 'Attach File'}
                      </button>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        style={{ display: 'none' }}
                      />
                    </div>
                    <div className="mt-2">
                      <p className="text-muted text-xs mb-2">Ticket Attachments</p>
                      <ul className="file-list">
                         {files.length === 0 ? <li className="text-muted text-xs py-2">No files attached yet.</li> : files.map(f => (
                           <li key={f.id} className="file-item p-2 flex justify-between items-center">
                             <span className="file-name text-xs truncate max-w-[200px]" title={f.name}>{f.name}</span>
                             <a href={f.url} target="_blank" rel="noreferrer" className="icon-button" title="Download"><Download size={14}/></a>
                           </li>
                         ))}
                      </ul>
                    </div>
                  </div>

                  {/* Invoice Configuration (Grouped Bottom) */}
                  <div className="detail-panel glass-panel span-3 mt-4">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-emerald-400"><ReceiptText size={18} className="panel-icon" /> Financial / Invoice Configuration</h3>
                      <button onClick={handleSaveInvoice} disabled={savingInvoice} className="button small-btn">
                        {savingInvoice ? 'Saving...' : 'Save Configuration'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-6 mb-6">
                      <div className="form-group">
                        <label className="form-label font-bold text-gray-300">Billing Status</label>
                        <select className="form-input text-sm font-semibold" value={invoiceStatus} onChange={e=>setInvoiceStatus(e.target.value)}>
                          <option value="Estimate. Not final.">Estimate. Not final.</option>
                          <option value="Awaiting Consult for Estimate.">Awaiting Consult for Estimate.</option>
                          <option value="Final. Amount Due">Final. Amount Due</option>
                          <option value="Paid In Full">Paid In Full</option>
                        </select>
                      </div>
                      <div className="flex items-end pb-1">
                        <p className="text-muted text-xs">This status appears on the client's invoice and magic link portal.</p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="creds-table w-full">
                        <thead>
                          <tr>
                            <th>Service Description</th>
                            <th style={{width: '15%'}}>Qty</th>
                            <th style={{width: '15%'}}>Price</th>
                            <th style={{width: '50px'}}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {invoiceFormItems.length === 0 ? (
                            <tr><td colSpan={4} className="text-muted text-center py-4">No line items configured.</td></tr>
                          ) : (
                            invoiceFormItems.map((item, idx) => (
                              <tr key={idx}>
                                <td>
                                  <div className="flex flex-col gap-1">
                                    <select 
                                      className="form-input text-xs mb-1" 
                                      onChange={(e) => {
                                        if (!e.target.value) return;
                                        const [desc, price] = e.target.value.split('|');
                                        updateInvoiceItem(idx, 'description', desc);
                                        updateInvoiceItem(idx, 'price', price);
                                      }}
                                    >
                                      <option value="">Quick Select Service / Discount...</option>
                                      <optgroup label="Discounts & Surcharges">
                                        <option value="Negotiated Discount|-$25.00">Negotiated Discount (-$25.00)</option>
                                        <option value="Negotiated Discount|-$50.00">Negotiated Discount (-$50.00)</option>
                                        <option value="Negotiated Discount|-$10.00">Negotiated Discount (-$10.00)</option>
                                        <option value="Discount (%)|-10%">Discount (-10%)</option>
                                        <option value="Urgent Priority Surcharge ($50)|$50">Urgent Priority Surcharge ($50)</option>
                                        <option value="Urgent Priority Surcharge ($15/hr)|$15/hr">Urgent Priority Surcharge ($15/hr)</option>
                                      </optgroup>
                                      {serviceCategories.map(cat => (
                                        <optgroup key={cat.name} label={cat.name}>
                                          {cat.items.map(s => (
                                            <option key={s.id} value={`${s.title}|${s.price}`}>{s.title} ({s.price})</option>
                                          ))}
                                        </optgroup>
                                      ))}
                                    </select>
                                    <input className="form-input text-sm w-full" value={item.description} onChange={e=>updateInvoiceItem(idx, 'description', e.target.value)} />
                                  </div>
                                </td>
                                <td><input type="number" step="0.5" className="form-input text-sm w-full" value={item.qty} onChange={e=>updateInvoiceItem(idx, 'qty', e.target.value)} /></td>
                                <td><input className="form-input text-sm w-full" value={item.price} onChange={e=>updateInvoiceItem(idx, 'price', e.target.value)} /></td>
                                <td className="text-center"><button onClick={()=>deleteInvoiceItem(idx)} className="text-red-400 hover:text-red-300"><Trash2 size={16}/></button></td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colSpan={4}>
                              <div className="flex items-center gap-3">
                                <button type="button" onClick={addInvoiceItem} className="text-emerald-400 hover:text-emerald-300 text-sm font-semibold mt-2">+ Add Line Item</button>
                                <button
                                  type="button"
                                  onClick={() => setInvoiceFormItems([...invoiceFormItems, { description: 'Negotiated Discount', qty: 1, price: '-$25.00' }])}
                                  className="text-amber-400 hover:text-amber-300 text-sm font-semibold mt-2"
                                >
                                  + Add Negotiated Discount
                                </button>
                              </div>
                            </td>
                          </tr>
                          <tr>
                            <td colSpan={2} className="text-right font-bold py-3 pr-4 text-muted">Estimated Total:</td>
                            <td className="font-bold py-3 text-emerald-400 text-lg">${calculateInvoiceSubtotal().toFixed(2)}</td>
                            <td></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Payment & Settlement Section */}
                    <div className="payment-config-panel">
                      <div className="flex justify-between items-center mb-3">
                        <h4 className="text-sm font-bold text-emerald-400 flex items-center gap-2 m-0">
                          <CreditCard size={15} /> Payment &amp; Settlement Records
                        </h4>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="button secondary small-btn text-xs"
                            onClick={() => {
                              const subtotal = calculateInvoiceSubtotal();
                              const paidTotal = paymentForms.reduce((sum, pf) => sum + (parseFloat(pf.amount) || 0), 0);
                              const remaining = Math.max(0, subtotal - paidTotal);
                              setPaymentForms([...paymentForms, {
                                name: selectedTicket.client || "",
                                paymentType: "Card",
                                account: "",
                                amount: remaining > 0 ? remaining.toFixed(2) : "",
                                date: null,
                              }]);
                            }}
                          >
                            + Add Payment
                          </button>
                        </div>
                      </div>
                      <p className="text-muted text-xs mb-3">
                        Record one or more payment entries to display receipt status and paid balances on the client invoice.
                      </p>
                      {paymentForms.length === 0 && (
                        <p className="text-muted text-xs italic">No payments recorded. Click &quot;+ Add Payment&quot; to add one.</p>
                      )}
                      {paymentForms.map((pf, pfIdx) => {
                        const updatePf = (field, val) => {
                          const updated = [...paymentForms];
                          updated[pfIdx] = { ...updated[pfIdx], [field]: val };
                          setPaymentForms(updated);
                        };
                        const removePf = () => setPaymentForms(paymentForms.filter((_, i) => i !== pfIdx));
                        return (
                          <div key={pfIdx} className="glass-panel mb-3 p-3" style={{ border: "1px solid rgba(16,185,129,0.2)", borderRadius: "6px" }}>
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-xs font-bold text-muted">Payment #{pfIdx + 1}</span>
                              <button type="button" onClick={removePf} className="icon-button text-xs text-muted hover:text-red-400" title="Remove payment"><Trash2 size={13} /></button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                              <div className="form-group mb-0">
                                <label className="form-label text-xs">Payer Name</label>
                                <input type="text" className="form-input text-xs" placeholder={selectedTicket.client || "Name"} value={pf.name} onChange={e => updatePf("name", e.target.value)} />
                              </div>
                              <div className="form-group mb-0">
                                <label className="form-label text-xs">Payment Type</label>
                                <select className="form-input text-xs" value={pf.paymentType} onChange={e => updatePf("paymentType", e.target.value)}>
                                  <option value="Cash">Cash</option>
                                  <option value="Card">Card</option>
                                  <option value="PayPal">PayPal</option>
                                  <option value="Venmo">Venmo</option>
                                  <option value="CashApp">CashApp</option>
                                  <option value="Zelle">Zelle</option>
                                  <option value="Negotiated/Other">Negotiated/Other</option>
                                </select>
                              </div>
                              <div className="form-group mb-0">
                                <label className="form-label text-xs">Card / Account / Ref #</label>
                                <input type="text" className="form-input text-xs monospace" placeholder="e.g. *4821, @cashtag" value={pf.account} onChange={e => updatePf("account", e.target.value)} />
                              </div>
                              <div className="form-group mb-0">
                                <label className="form-label text-xs">Amount Paid ($)</label>
                                <input type="number" step="0.01" className="form-input text-xs" placeholder="0.00" value={pf.amount} onChange={e => updatePf("amount", e.target.value)} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {paymentForms.length > 0 && (
                        <div className="text-xs text-muted mt-2">
                          Total paid: <strong className="text-emerald-400">${paymentForms.reduce((s, pf) => s + (parseFloat(pf.amount) || 0), 0).toFixed(2)}</strong>
                          {" | "}Balance: <strong className="text-amber-400">${Math.max(0, calculateInvoiceSubtotal() - paymentForms.reduce((s, pf) => s + (parseFloat(pf.amount) || 0), 0)).toFixed(2)}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="detail-panel glass-panel mt-6">
                  <h3><MessageSquare size={18} className="panel-icon" /> Client Communications (Real-time)</h3>
                  <div className="tech-msg-list mt-4" style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                    {messages.length === 0 ? (
                      <p className="text-muted text-sm text-center py-8">No messages exchanged yet.</p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className={`message-bubble ${m.isTech ? 'tech' : 'client'}`}>
                          <div className="message-sender">
                            {m.isTech ? 'You (Technician)' : selectedTicket.client}
                            <span className="message-time">{m.time}</span>
                          </div>
                          <div className="message-text">{m.text}</div>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={sendTechReply} className="message-input-area mt-6">
                    <input
                      type="text"
                      className="form-input chat-input"
                      placeholder="Type a message to the client..."
                      value={techReply}
                      onChange={(e) => setTechReply(e.target.value)}
                    />
                    <button type="submit" className="button square-btn" disabled={msgSending || !techReply.trim()}>
                      <ArrowRight size={20} />
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Summary Modal */}
      {showSummary && selectedTicket && (
        <SummaryModal
          ticket={selectedTicket}
          events={events}
          onClose={() => setShowSummary(false)}
          onSave={handleSaveSummary}
        />
      )}
    </div>
  );
}

