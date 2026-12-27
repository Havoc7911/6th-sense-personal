import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, Filter, FileText, Smartphone, Shield, Database,
  MessageSquare, ClipboardList, Plus, Paperclip, Download,
  ReceiptText, FileCheck, ChevronDown, ChevronRight, X, Tag, Megaphone,
  Pencil, Trash2, ToggleLeft, ToggleRight, User, ArrowRight, Printer, CreditCard,
  BadgePercent, TrendingUp, Settings, MapPin, Laptop, Monitor, Tablet, Cpu,
  Eye, EyeOff, Copy, Check, Key, Calendar, Layers, Link2,
  ShieldCheck, PenTool, RotateCcw, Upload, Award, FileKey, CheckCircle, Mail, Send, Sparkles,
  LayoutGrid, Table as TableIcon, Cloud, RefreshCw
} from 'lucide-react';
import QuoteRequestsPanel from './QuoteRequestsPanel';
import AuditProgramsConfig from '../components/CostSavingAudit/AuditProgramsConfig';
import DeviceLineEditor from '../components/DeviceLineEditor';
import DeviceLineDisplay from '../components/DeviceLineDisplay';
import ServiceLogPanel from '../components/ServiceLogPanel';
import FinancialCredentialFields from '../components/FinancialCredentialFields';
import ConsultingObjectivesPanel from '../components/ConsultingObjectivesPanel';
import InvoiceScheduleEditor from '../components/InvoiceScheduleEditor';
import FilePreviewModal from '../components/FilePreviewModal';
import ClientAuthorizationModal from '../components/ClientAuthorizationModal';
import ClientAuditReportView, { extractAuditSummaryStats } from '../components/ClientAuditReportView';
import ClientServiceLogView from '../components/ClientServiceLogView';
import ClientMeetingsCard from '../components/ClientMeetingsCard';
import GeminiAssistantPanel, { DEFAULT_GEMINI_WELCOME_MESSAGES } from '../components/GeminiAssistantPanel';
import GeminiFloatingAssistant from '../components/GeminiFloatingAssistant';
import SmsConsentModal from '../components/SmsConsentModal';
import SmsComposerModal from '../components/SmsComposerModal';
import { getTicketSmsConsent } from '../lib/smsUtils';
import { classifyFile, collectTicketAttachments } from '../lib/filePreviewUtils';
import { getTicketNotificationPrefs, getTicketResources } from '../lib/consultingSchema';
import {
  loadBusinessSettings,
  saveBusinessSettings,
  buildPublicBusinessRepSnapshot,
  normalizeSignatureImageFile,
  parseCertificateFile,
  generateLocalSigningCertificate,
  formatFingerprint,
  isCertificateConfigured,
  getCertificateStatus,
  renderBusinessRepSignatureHtml,
} from '../lib/businessSettings';
import {
  hydrateSiteSettingsFromCloud,
  pushTechUiPref,
  SITE_SETTINGS_SYNC_EVENT,
  getLastSettingsSyncTime,
} from '../lib/siteSettingsSync';
import { generateConsultingActionPlanPrint } from '../lib/consultingExport';
import {
  loadCalendarSettings,
  saveCalendarSettings,
  checkCalendarAvailability,
} from '../lib/calendarUtils';
import {
  createEmptyFinancialCredential,
  isFinancialCredential,
  getFinancialDisplayTitle,
  getFinancialDetailLines,
  hasFinancialContent,
  pickFinancialFields,
  exportCredentialsPasswordManagerCsv,
} from '../lib/credentialSchema';
import {
  fetchAllTickets,
  fetchMessages,
  insertMessage,
  subscribeTickets,
  subscribeMessages,
  subscribeTicketEvents,
  updateTicketStatus,
  updateTicketPriority,
  fetchTicketEvents,
  fetchTicketFiles,
  uploadTicketFile,
  updateTicketSummary,
  updateTicketInfo,
  fetchClientProfileByEmail,
  upsertClientProfile,
  syncDevicesToClientProfile,
  syncAccountsToClientProfile,
  generateInvoicePrint,
  generateServiceSummaryPrint,
  generateCostSavingAuditPrint,
  fetchAllPromotions,
  insertPromotion,
  updatePromotion,
  deletePromotion,
  deleteTicket,
  authorizeTicketFromPortal,
  sendSignedDocumentsEmail,
  sendClientSmsUpdate,
  fetchSmsIntegrationHealth,
  fetchUnmatchedSmsMessages,
  assignUnmatchedSmsToTicket,
  subscribeTicketFiles,
} from '../api/data';
import {
  getTicketAuthorizationStatus,
  getTicketClientAuthorization,
  formatAuthorizationDateTime,
} from '../lib/authorization';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatTicketId } from '../lib/ticketId';
import { formatJobType } from '../lib/formatJobType';
import { pickServiceIcon } from '../lib/serviceIcon';
import Skeleton from '../components/Skeleton';
import { formatPhone } from '../lib/formatPhone';
import { serviceCategories } from '../lib/services';
import {
  normalizeDeviceLine,
  isMobileDeviceType,
  isComputerDeviceType,
  extractChildList,
  calculateAgeFromDob,
  formatDeviceLineSummaryText,
} from '../lib/deviceSchema';
import {
  isEventIncludedInSummary,
  stripLegacyPrefixes,
  extractAccountChangesForSummary,
  isScheduledEventType,
} from '../lib/serviceLogSchema';
import {
  createDefaultPaymentSchedule,
  extractPaymentSchedule,
  calculateInvoiceTotals,
} from '../lib/invoiceSchedule';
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
      
      {error && <p style={{color: '#FCA5A5'}}>{error}</p>}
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
                  {p.price && <span className="home-promo-code inline-block" style={{background: 'rgba(249, 115, 22,0.1)', color: 'var(--primary)', border: '1px solid var(--primary)'}}>{p.price}</span>}
                  {!p.price && p.description && p.description.includes('|||') && <span className="home-promo-code inline-block" style={{background: 'rgba(249, 115, 22,0.1)', color: 'var(--primary)', border: '1px solid var(--primary)'}}>{p.description.split('|||')[1].trim()}</span>}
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
    channel: row.channel || 'portal',
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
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
    address: row.address || '',
    service: formatJobType(row.job_type || row.service),
    rawService: row.job_type || row.service || '',
    status: row.status || 'Pending',
    priority: row.priority || 'Normal',
    acceptedAt: row.accepted_at || null,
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
  const hasNoDevices =
    rawIntake.hasDevices === false ||
    ticket.intake?.deviceType === 'None / Consulting' ||
    ticket.raw?.device_type === 'None / Consulting';

  if (Array.isArray(rawIntake.lines) && rawIntake.lines.length > 0) {
    lines = rawIntake.lines.map((l, i) => normalizeDeviceLine(l, i));
  } else if (!hasNoDevices) {
    lines = [normalizeDeviceLine({
      id: 1,
      type: ticket.intake?.deviceType || ticket.raw?.device_type || 'Smartphone',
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
      managed: rawIntake.managed || 'No',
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
      cpu: rawIntake.cpu || '',
      gpu: rawIntake.gpu || '',
      ram: rawIntake.ram || '',
      storage: rawIntake.storage || '',
      ports: rawIntake.ports || '',
      networking: rawIntake.networking || '',
      serialNumber: rawIntake.serialNumber || '',
      childName: rawIntake.childName || '',
      childDob: rawIntake.childDob || '',
      childEmail: rawIntake.childEmail || '',
    }, 0)];
  }

  let portingDetails = null;
  let auditDetails = null;
  let cleanNotes = notes;

  if (notes.includes('--- Client Goals / Objectives ---')) {
    const objMatch = notes.match(/--- Client Goals \/ Objectives ---[\s\S]*?(?=---|$)/);
    if (objMatch) {
      cleanNotes = cleanNotes.replace(objMatch[0], '');
    }
  }

  if (notes.includes('--- Mobile Service Details ---') || notes.includes('--- Porting Details ---')) {
    const portMatch = notes.match(/--- (?:Mobile Service Details|Porting Details) ---([\s\S]*?)(?=---|$)/);
    if (portMatch) {
      portingDetails = portMatch[1].trim();
      cleanNotes = cleanNotes.replace(portMatch[0], '');
    }
  }

  if (notes.includes('--- Audit Questionnaire Details ---') || /--- Cost-Saving Audit[^\n-]*---/i.test(notes)) {
    const auditMatches = notes.match(/--- (?:Audit Questionnaire Details|Cost-Saving Audit[^\n-]*) ---[\s\S]*?(?=---|$)/gi);
    if (auditMatches && auditMatches.length > 0) {
      auditDetails = auditMatches.map((m) => m.trim()).join('\n\n');
      auditMatches.forEach((m) => {
        cleanNotes = cleanNotes.replace(m, '');
      });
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

  const isAuditRecord =
    ticket.rawService === 'cost-saving-audit' ||
    ticket.raw?.service === 'cost-saving-audit' ||
    ticket.raw?.job_type === 'cost-saving-audit' ||
    Boolean(rawIntake?.auditAnswers || rawIntake?.breakdown);
  if (isAuditRecord) {
    cleanNotes = cleanNotes
      .replace(/^State:.*\|.*Carrier:.*$/gim, '')
      .replace(/^Ongoing Monthly Savings:.*$/gim, '')
      .replace(/^Immediate Bonuses & Hardware Subsidies:.*$/gim, '')
      .replace(/Matched Programs\s*\(\d+\):[\s\S]*?(?=---|$)/gi, '')
      .trim();
  }

  cleanNotes = cleanNotes.trim();

  const childInfo = extractChildList(lines, rawIntake.childInfo || []);

  return {
    lines,
    childInfo,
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
function TicketGroup({ title, items, onSelect, defaultOpen = true, accent = '#10b981', viewMode = 'cards' }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!items.length) return null;

  const getAuditSavings = (ticket) => {
    const isAudit =
      ticket.rawService === 'cost-saving-audit' ||
      ticket.raw?.service === 'cost-saving-audit' ||
      ticket.raw?.job_type === 'cost-saving-audit' ||
      Boolean(
        ticket.intake?.rawIntake?.auditAnswers ||
        ticket.intake?.rawIntake?.breakdown ||
        ticket.raw?.intake?.auditAnswers ||
        ticket.raw?.intake?.breakdown
      );
    if (!isAudit) return null;
    const stats = extractAuditSummaryStats(ticket);
    return stats.totalAnnualRecurring > 0 ? stats.totalAnnualRecurring : null;
  };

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
        viewMode === 'table' ? (
          <div className="quotes-table-wrap glass-panel animate-fade-in">
            <table className="quotes-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Client</th>
                  <th>Service</th>
                  <th>Device</th>
                  <th>Priority</th>
                  <th>Estimate</th>
                </tr>
              </thead>
              <tbody>
                {items.map((ticket) => {
                  const annualSavings = getAuditSavings(ticket);
                  const estimate = ticket.raw?.estimate_amount;
                  return (
                    <tr
                      key={ticket.id}
                      className="clickable-row"
                      onClick={() => onSelect(ticket)}
                    >
                      <td style={{ borderLeft: `3px solid ${accent}` }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#34D399', fontSize: '0.85rem' }}>
                          {ticket.ticket_code || ticket.displayId}
                        </span>
                      </td>
                      <td className="text-muted text-sm whitespace-nowrap">{ticket.date}</td>
                      <td>
                        <span className={`status-badge ${(ticket.status || 'pending').replace(/ /g, '-').toLowerCase()}`}>
                          {ticket.status || 'Pending'}
                        </span>
                      </td>
                      <td>
                        <div className="flex flex-col">
                          <span style={{ fontWeight: 600 }}>{ticket.client}</span>
                          {ticket.magicLinkRequested && (
                            <span className="text-xs" style={{ color: '#A5B4FC' }}>Account</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{ticket.service}</span>
                          {annualSavings && (
                            <span className="dev-badge emerald" style={{ fontSize: '0.68rem', padding: '1px 6px', whiteSpace: 'nowrap' }}>
                              ~${Math.round(annualSavings).toLocaleString()}/yr
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-sm text-muted">
                        {ticket.intake.brand || ticket.intake.deviceType || '—'}
                      </td>
                      <td>
                        <span className={`priority-badge ${(ticket.priority || 'normal').toLowerCase()}`}>
                          {ticket.priority || 'Normal'}
                        </span>
                      </td>
                      <td className="monospace">
                        {estimate ? (
                          <span className="dev-badge orange" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                            ${estimate}
                          </span>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ticket-grid animate-fade-in">
            {items.map((ticket) => {
              const Icon = ticket.icon;
              const annualSavings = getAuditSavings(ticket);
              const estimate = ticket.raw?.estimate_amount;
              return (
                <div
                  key={ticket.id}
                  className="ticket-card glass-panel"
                  style={{ borderLeft: `3px solid ${accent}` }}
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
                    {(annualSavings || estimate) && (
                      <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: '-0.35rem', marginBottom: '0.65rem' }}>
                        {annualSavings && (
                          <span className="dev-badge emerald" style={{ fontSize: '0.72rem' }}>
                            <TrendingUp size={12} /> ~${Math.round(annualSavings).toLocaleString()}/yr est. savings
                          </span>
                        )}
                        {estimate && (
                          <span className="dev-badge orange monospace" style={{ fontSize: '0.72rem' }}>
                            Est: ${estimate}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="ticket-card-footer">
                    <span className="text-muted text-sm">{ticket.date}</span>
                    <span className={`priority-badge ${(ticket.priority || 'normal').toLowerCase()}`}>{ticket.priority} Priority</span>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}

const STATUS_OPTIONS = ['Pending', 'Needs Authorization', 'Authorized', 'In Progress', 'Completed', 'Cancelled'];
const PRIORITY_OPTIONS = ['Low', 'Normal', 'High', 'Urgent'];
const AUTHORIZATION_OPTIONS = ['Not Required', 'Pending Authorization', 'Authorized', 'Declined'];

function getAuthorizationStatus(ticket) {
  return getTicketAuthorizationStatus(ticket);
}

// ─── Summary Modal ─────────────────────────────────────────────────────────────────────────────

function buildSummaryFromEvents(ticket, events) {
  // Outcome events
  const outcomeEvents = events.filter(e => e.event_type === 'Outcome' || e.event_type === 'Resolution');
  // Recommendation events
  const recommendationEvents = events.filter(e => e.event_type === 'Recommendations');
  // Issue events
  const issueEvents = events.filter(e => e.event_type === 'Issue Found');

  // Work log events: those flagged for summary, or fallback to all non-outcome/recommendation/issue
  const summaryWorkEvents = events.filter(e =>
    e.event_type !== 'Outcome' &&
    e.event_type !== 'Resolution' &&
    e.event_type !== 'Recommendations' &&
    e.event_type !== 'Issue Found' &&
    isEventIncludedInSummary(e)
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
    ? displayWorkEvents.map(e => `  • [${e.event_type}] ${stripLegacyPrefixes(e.note)}`).join('\n')
    : '  [No work events logged yet]';

  const accountChanges = extractAccountChangesForSummary(ticket, events);
  const accountSection = accountChanges.length > 0
    ? `\n\nAccount & Credential Information:\n${accountChanges.map(a =>
        `  • [${a.status}] ${a.appSite}${a.userId ? ` | User ID: ${a.userId}` : ''}${a.password ? ` | Password/PIN: ${a.password}` : ''}${a.requires2FA ? ' (2FA)' : ''}${a.notes ? ` | ${a.notes}` : ''}`
      ).join('\n')}`
    : '';

  const outcomeLines = outcomeEvents.length
    ? outcomeEvents.map(e => `  • ${stripLegacyPrefixes(e.note)}`).join('\n')
    : '  [Service completed successfully]';

  const recLines = recommendationEvents.length
    ? recommendationEvents.map(e => `  • ${stripLegacyPrefixes(e.note)}`).join('\n')
    : '  [None at this time]';

  const issueLines = issueEvents.length
    ? `\nIssues Addressed:\n${issueEvents.map(e => `  • ${stripLegacyPrefixes(e.note)}`).join('\n')}`
    : '';

  const primaryLine = ticket.intake?.rawIntake?.lines?.[0] || {};
  const deviceDesc = [primaryLine.brand || ticket.intake?.brand, primaryLine.model || '', primaryLine.type || ticket.intake?.deviceType]
    .filter(Boolean)
    .join(' ');

  return `Service Summary for ${ticket.client}
Service: ${ticket.service}
Device: ${deviceDesc}

Service Log:
${workLines}${accountSection}

Outcome:
${outcomeLines}${issueLines}

Follow-Up Recommendations:
${recLines}`;
}

function SummaryModal({ ticket, events, files = [], onClose, onSave }) {

  const hasExistingSummary = !!ticket.raw?.summary;
  const generated = buildSummaryFromEvents(ticket, events);
  const defaultText = hasExistingSummary ? ticket.raw.summary : generated;
  const [text, setText] = useState(defaultText);
  const [modalMode, setModalMode] = useState('preview'); // 'preview' | 'edit'
  const [saving, setSaving] = useState(false);
  const [includePortalAccess, setIncludePortalAccess] = useState(() =>
    Boolean(
      ticket?.intake?.portalAccess?.includeOnReports ||
        ticket?.intake?.rawIntake?.portalAccess?.includeOnReports ||
        ticket?.magicLinkRequested
    )
  );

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
      <div
        className="modal-panel glass-panel"
        style={{ maxWidth: '920px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center flex-wrap gap-3 mb-4">
          <h3 className="flex items-center gap-2 m-0" style={{ color: 'var(--primary)' }}>
            <FileCheck size={20} /> Service Summary
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="client-view-toggle" role="group" aria-label="Summary view mode">
              <button
                type="button"
                className={`client-view-toggle-btn ${modalMode === 'preview' ? 'active' : ''}`}
                onClick={() => setModalMode('preview')}
              >
                <LayoutGrid size={13} /> Formatted Report
              </button>
              <button
                type="button"
                className={`client-view-toggle-btn ${modalMode === 'edit' ? 'active' : ''}`}
                onClick={() => setModalMode('edit')}
              >
                <Pencil size={13} /> Edit Text
              </button>
            </div>
            <button onClick={regenerate} className="button secondary small-btn" title="Re-generate from event log" style={{fontSize:'0.78rem'}}>
              ↺ Re-generate
            </button>
            <button onClick={onClose} className="icon-button"><X size={20} /></button>
          </div>
        </div>
        <p className="text-muted text-sm mb-3">
          {modalMode === 'preview'
            ? 'Live preview formatted identically to the Client Portal report (with Cards & Table toggle).'
            : 'Edit the raw summary text below. This summary will be visible to the client in their portal.'}
        </p>
        {modalMode === 'preview' ? (
          <ClientServiceLogView
            ticket={{ ...ticket, summary: text }}
            events={events}
            onPrintSummary={() => generateServiceSummaryPrint(ticket, text, events, null, files, { includePortalAccess })}
          />
        ) : (
          <textarea
            className="form-input"
            rows="12"
            value={text}
            onChange={e => setText(e.target.value)}
            style={{ fontFamily: 'monospace', fontSize: '0.875rem' }}
          />
        )}
        <label className="checkbox-label text-xs mt-3" style={{ gap: '0.45rem' }}>
          <input
            type="checkbox"
            checked={includePortalAccess}
            onChange={(e) => setIncludePortalAccess(e.target.checked)}
            style={{ width: '15px', height: '15px' }}
          />
          <span>Include Client Portal Access (Magic Link / Email &amp; Password) in Client Information</span>
        </label>
        <div className="flex gap-3 mt-4">
          <button className="button w-full" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Summary'}
          </button>
          <button
            type="button"
            className="button secondary w-full flex items-center justify-center gap-2"
            onClick={() => generateServiceSummaryPrint(ticket, text, events, null, files, { includePortalAccess })}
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
  const [settingsSubTab, setSettingsSubTab] = useState('general'); // 'general' | 'audit-programs'
  const [bizSettings, setBizSettings] = useState(() => loadBusinessSettings());
  const [sigMode, setSigMode] = useState('upload'); // 'upload' | 'draw'
  const [sigStatusMsg, setSigStatusMsg] = useState('');
  const [sigErrorMsg, setSigErrorMsg] = useState('');
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const sigCanvasRef = useRef(null);

  const [repSaved, setRepSaved] = useState(false);
  const [certSaved, setCertSaved] = useState(false);
  const [certBusy, setCertBusy] = useState(false);
  const [certError, setCertError] = useState('');
  const [previewFormKey, setPreviewFormKey] = useState('consulting-invoice');

  const [calConfig, setCalConfig] = useState(() => loadCalendarSettings());
  const [calSaved, setCalSaved] = useState(false);
  const [testingCal, setTestingCal] = useState(false);
  const [calTestResult, setCalTestResult] = useState(null);

  const [smsHealth, setSmsHealth] = useState(null);
  const [smsHealthErr, setSmsHealthErr] = useState('');
  const [testSmsPhone, setTestSmsPhone] = useState('');
  const [testSmsSending, setTestSmsSending] = useState(false);
  const [testSmsResult, setTestSmsResult] = useState('');

  const [syncingCloud, setSyncingCloud] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState(() => getLastSettingsSyncTime());
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    const onSynced = (ev) => {
      setBizSettings(loadBusinessSettings());
      setCalConfig(loadCalendarSettings());
      if (ev?.detail?.syncedAt) {
        setLastSyncAt(ev.detail.syncedAt);
      } else {
        setLastSyncAt(getLastSettingsSyncTime());
      }
    };
    window.addEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
    hydrateSiteSettingsFromCloud({ includePrivate: true });
    return () => window.removeEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
  }, []);

  const handleSyncNow = async () => {
    setSyncingCloud(true);
    setSyncMessage('');
    try {
      const res = await hydrateSiteSettingsFromCloud({ includePrivate: true });
      if (res?.ok) {
        setBizSettings(loadBusinessSettings());
        setCalConfig(loadCalendarSettings());
        setLastSyncAt(res.syncedAt || getLastSettingsSyncTime());
        const notes = [];
        if (res.keysUpdated?.length) notes.push(`pulled ${res.keysUpdated.length}`);
        if (res.keysMigrated?.length) notes.push(`uploaded ${res.keysMigrated.length}`);
        setSyncMessage(notes.length ? `Synced (${notes.join(', ')})` : 'Up to date across devices');
      } else {
        setSyncMessage('Cloud sync unavailable — using local copy');
      }
    } catch {
      setSyncMessage('Cloud sync failed — using local copy');
    } finally {
      setSyncingCloud(false);
      setTimeout(() => setSyncMessage(''), 4000);
    }
  };

  useEffect(() => {
    fetchSmsIntegrationHealth()
      .then((h) => setSmsHealth(h))
      .catch((err) => setSmsHealthErr(err?.message || 'Could not load SMS health'));
  }, []);

  useEffect(() => {
    if (sigMode !== 'draw') return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setHasDrawnStroke(false);
  }, [sigMode]);

  const getSigPointerPos = (e) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleSigPointerDown = (e) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getSigPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    setIsDrawing(true);
  };

  const handleSigPointerMove = (e) => {
    if (!isDrawing) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getSigPointerPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    if (!hasDrawnStroke) setHasDrawnStroke(true);
  };

  const handleSigPointerUp = () => {
    setIsDrawing(false);
  };

  const clearSigCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawnStroke(false);
  };

  const handleSigUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSigErrorMsg('');
    setSigStatusMsg('');
    try {
      const normalizedUrl = await normalizeSignatureImageFile(file);
      const updated = saveBusinessSettings({
        ...bizSettings,
        signatureDataUrl: normalizedUrl,
        signatureMethod: 'uploaded',
        signatureUpdatedAt: new Date().toISOString(),
      });
      setBizSettings(updated);
      setSigStatusMsg('Signature image uploaded & saved!');
      setTimeout(() => setSigStatusMsg(''), 3000);
    } catch (err) {
      setSigErrorMsg(err?.message || 'Could not process signature image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveDrawnSig = () => {
    setSigErrorMsg('');
    setSigStatusMsg('');
    if (!hasDrawnStroke || !sigCanvasRef.current) {
      setSigErrorMsg('Please draw your signature inside the box before saving.');
      return;
    }
    const dataUrl = sigCanvasRef.current.toDataURL('image/png');
    const updated = saveBusinessSettings({
      ...bizSettings,
      signatureDataUrl: dataUrl,
      signatureMethod: 'drawn',
      signatureUpdatedAt: new Date().toISOString(),
    });
    setBizSettings(updated);
    setSigStatusMsg('Drawn signature saved!');
    setTimeout(() => setSigStatusMsg(''), 3000);
  };

  const clearSavedSig = () => {
    const updated = saveBusinessSettings({
      ...bizSettings,
      signatureDataUrl: '',
      signatureMethod: 'none',
      signatureUpdatedAt: '',
    });
    setBizSettings(updated);
    setSigStatusMsg('Signature removed.');
    setTimeout(() => setSigStatusMsg(''), 2500);
  };

  const handleSaveRepInfo = (e) => {
    e.preventDefault();
    const updated = saveBusinessSettings({
      ...bizSettings,
      representativeName: bizSettings.representativeName.trim() || 'Jonathan McCulley',
      businessName: bizSettings.businessName.trim() || '6th Sense Personal',
    });
    setBizSettings(updated);
    setRepSaved(true);
    setTimeout(() => setRepSaved(false), 2500);
  };

  const handleCertUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCertBusy(true);
    setCertError('');
    setCertSaved(false);
    try {
      const parsedCert = await parseCertificateFile(file);
      const updated = saveBusinessSettings({
        ...bizSettings,
        certificate: {
          ...parsedCert,
          subject: parsedCert.subject || bizSettings.representativeName || 'Jonathan McCulley',
          issuer: parsedCert.issuer || parsedCert.algorithm || 'Uploaded Certificate Authority',
        },
      });
      setBizSettings(updated);
      setCertSaved(true);
      setTimeout(() => setCertSaved(false), 2500);
    } catch (err) {
      setCertError(err?.message || 'Could not parse certificate file.');
    } finally {
      setCertBusy(false);
      e.target.value = '';
    }
  };

  const handleGenerateLocalCert = async () => {
    setCertBusy(true);
    setCertError('');
    setCertSaved(false);
    try {
      const generated = await generateLocalSigningCertificate({
        representativeName: bizSettings.representativeName,
        businessName: bizSettings.businessName,
      });
      const updated = saveBusinessSettings({
        ...bizSettings,
        certificate: generated,
      });
      setBizSettings(updated);
      setCertSaved(true);
      setTimeout(() => setCertSaved(false), 2500);
    } catch (err) {
      setCertError(err?.message || 'Could not generate local signing certificate.');
    } finally {
      setCertBusy(false);
    }
  };

  const handleSaveCertMetadata = (e) => {
    e.preventDefault();
    const updated = saveBusinessSettings(bizSettings);
    setBizSettings(updated);
    setCertSaved(true);
    setTimeout(() => setCertSaved(false), 2500);
  };

  const handleExportPublicCert = () => {
    const cert = bizSettings.certificate;
    if (!isCertificateConfigured(cert)) return;
    const publicPayload = {
      type: cert.type || 'public-cert',
      label: cert.label,
      subject: cert.subject,
      issuer: cert.issuer,
      serialNumber: cert.serialNumber,
      validFrom: cert.validFrom,
      validTo: cert.validTo,
      algorithm: cert.algorithm,
      fingerprintSha256: cert.fingerprintSha256,
      publicKeyJwk: cert.publicKeyJwk || null,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(publicPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(bizSettings.representativeName || 'representative').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-public-cert.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRemoveCert = () => {
    const updated = saveBusinessSettings({
      ...bizSettings,
      certificate: {
        enabled: false,
        type: '',
        fileName: '',
        label: '',
        subject: '',
        issuer: '',
        serialNumber: '',
        validFrom: '',
        validTo: '',
        fingerprintSha256: '',
        algorithm: '',
        uploadedAt: '',
        publicKeyJwk: null,
        privateKeyJwk: null,
        rawPem: '',
      },
    });
    setBizSettings(updated);
    setCertError('');
  };

  const handleSaveCalendarSettings = (e) => {
    e.preventDefault();
    saveCalendarSettings(calConfig);
    setCalSaved(true);
    setTimeout(() => setCalSaved(false), 2500);
  };

  const handleTestCalendars = async () => {
    saveCalendarSettings(calConfig);
    setTestingCal(true);
    try {
      const now = new Date();
      const end = new Date(now.getTime() + 60 * 60 * 1000);
      const res = await checkCalendarAvailability({
        startIso: now.toISOString(),
        endIso: end.toISOString(),
      });
      setCalTestResult(res);
    } catch (err) {
      setCalTestResult({ error: err?.message || 'Test failed' });
    } finally {
      setTestingCal(false);
    }
  };

  const cert = bizSettings.certificate || {};
  const certStatus = getCertificateStatus(cert);
  const certConfigured = isCertificateConfigured(cert);

  const previewScenarios = {
    'consulting-invoice': {
      label: 'Consulting Invoice',
      formType: 'invoice',
      ticket: { rawService: 'consulting', ticket_code: '6SP-SAMPLE' },
      sectionLabel: 'Authorized Business Representative',
      docRef: 'INV-6SP-SAMPLE',
    },
    'repair-invoice': {
      label: 'Tech Support / Repair Job Invoice',
      formType: 'invoice',
      ticket: { rawService: 'initial-device-setup', ticket_code: '6SP-SAMPLE' },
      sectionLabel: 'Authorized Business Representative',
      docRef: 'INV-6SP-SAMPLE',
    },
    'cost-saving-audit': {
      label: 'Cost-Saving Audit Report',
      formType: 'cost-saving-audit',
      ticket: { rawService: 'cost-saving-audit', ticket_code: '6SP-SAMPLE' },
      sectionLabel: 'Audited & Certified By',
      docRef: 'AUD-6SP-SAMPLE',
    },
    'action-plan': {
      label: 'Action Plan & Step-by-Step Guide',
      formType: 'action-plan',
      ticket: { rawService: 'consulting', ticket_code: '6SP-SAMPLE' },
      sectionLabel: 'Prepared By',
      docRef: '6SP-SAMPLE',
    },
    'summary-tech': {
      label: 'Service Summary (Tech Support)',
      formType: 'service-summary',
      ticket: { rawService: 'backup-restore', ticket_code: '6SP-SAMPLE' },
      sectionLabel: 'Serviced By (Business Representative)',
      docRef: 'SUM-6SP-SAMPLE',
    },
    'summary-consulting': {
      label: 'Service Summary (Consulting)',
      formType: 'service-summary',
      ticket: { rawService: 'consulting', ticket_code: '6SP-SAMPLE' },
      sectionLabel: 'Prepared By (Business Representative)',
      docRef: 'SUM-6SP-SAMPLE',
    },
  };
  const activeScenario = previewScenarios[previewFormKey] || previewScenarios['consulting-invoice'];
  const livePreviewHtml = renderBusinessRepSignatureHtml({
    formType: activeScenario.formType,
    ticket: activeScenario.ticket,
    settings: bizSettings,
    sectionLabel: activeScenario.sectionLabel,
    documentRef: activeScenario.docRef,
    documentTitle: activeScenario.label,
  });

  return (
    <div className="promotions-view animate-fade-in">
      <div className="tech-header mb-4">
        <div>
          <h2 className="flex items-center gap-2"><Settings size={24} /> Settings &amp; Preferences</h2>
          <p className="text-muted text-sm">Manage business profile, signatures, calendars, SMS, and Cost-Saving Audit screening programs &amp; ingestion.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            className={`button ${settingsSubTab === 'general' ? '' : 'secondary'} small-btn flex items-center gap-1.5`}
            onClick={() => setSettingsSubTab('general')}
          >
            <Settings size={15} /> General &amp; Integrations
          </button>
          <button
            type="button"
            className={`button ${settingsSubTab === 'audit-programs' ? '' : 'secondary'} small-btn flex items-center gap-1.5`}
            onClick={() => setSettingsSubTab('audit-programs')}
          >
            <BadgePercent size={15} /> Cost-Saving Audit Programs &amp; Ingestion
          </button>
        </div>
      </div>

      <div className="glass-panel p-3" style={{ maxWidth: '720px', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', borderLeft: '3px solid #10b981' }}>
        <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
          <Cloud size={17} style={{ color: '#34d399', flexShrink: 0 }} />
          <div style={{ fontSize: '0.82rem', color: 'var(--text-main)' }}>
            <strong>Cross-Device Cloud Sync Active</strong>
            <span className="text-muted" style={{ marginLeft: '0.5rem' }}>
              {syncMessage
                ? syncMessage
                : lastSyncAt
                  ? `Last synced ${new Date(lastSyncAt).toLocaleString()}`
                  : 'Settings sync automatically via Supabase'}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="button secondary small-btn flex items-center gap-1.5"
          onClick={handleSyncNow}
          disabled={syncingCloud}
        >
          <RefreshCw size={14} className={syncingCloud ? 'animate-spin' : ''} />
          {syncingCloud ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>

      {settingsSubTab === 'audit-programs' ? (
        <AuditProgramsConfig defaultOpenSettingsPanel={true} />
      ) : (
        <>
          <div className="glass-panel p-5" style={{ maxWidth: '720px', marginBottom: '1.5rem', borderLeft: '3px solid var(--primary)' }}>
            <div className="flex justify-between items-center flex-wrap gap-3">
              <div>
                <h3 className="text-white m-0 flex items-center gap-2" style={{ fontSize: '0.98rem' }}>
                  <BadgePercent size={18} className="text-primary" /> Cost-Saving Audit Lookup Table, Referral Links &amp; Auto-Ingestion
                </h3>
                <p className="text-muted text-xs m-0 mt-1">
                  Configure PA/WV/MD screening rules, SoFi/CashApp/PayPal/Chime/Venmo/Instacart/Uber/Samsung Wallet referral links, Google Meet booking, and auto-ingest from web URLs or PDF/DOCX/CSV documents.
                </p>
              </div>
              <button
                type="button"
                className="button small-btn flex items-center gap-1.5"
                onClick={() => setSettingsSubTab('audit-programs')}
              >
                Manage Audit Programs <ArrowRight size={14} />
              </button>
            </div>
          </div>

      {/* 1. Business Representative Section (Editable, 2 lines, Dynamic Form Title, No Location) */}
      <form onSubmit={handleSaveRepInfo} className="glass-panel p-6" style={{ maxWidth: '720px', marginBottom: '1.5rem' }}>
        <h3 className="text-emerald-400 mb-1" style={{ fontSize: '1rem' }}>Business Representative</h3>
        <p className="text-muted text-sm mb-4">
          Printed invoices, summaries, action plans, and audits display two lines below your signature: your name, and a dynamic role title automatically populated from the form/service type alongside your business name (e.g., <em>Consultant, 6th Sense Personal</em> or <em>Technician, 6th Sense Personal</em>). Location is omitted.
        </p>

        <div className="settings-cert-grid mb-4">
          <div className="form-group mb-0">
            <label className="form-label text-xs" htmlFor="rep-name-input">Representative Name</label>
            <input
              id="rep-name-input"
              type="text"
              className="form-input text-sm"
              value={bizSettings.representativeName}
              onChange={(e) => setBizSettings({ ...bizSettings, representativeName: e.target.value })}
              placeholder="Jonathan McCulley"
              required
            />
          </div>
          <div className="form-group mb-0">
            <label className="form-label text-xs" htmlFor="rep-biz-input">Business Name</label>
            <input
              id="rep-biz-input"
              type="text"
              className="form-input text-sm"
              value={bizSettings.businessName}
              onChange={(e) => setBizSettings({ ...bizSettings, businessName: e.target.value })}
              placeholder="6th Sense Personal"
              required
            />
          </div>
        </div>

        <div className="flex gap-3 items-center flex-wrap">
          <button type="submit" className="button small-btn">Save Business Info</button>
          {repSaved && <span className="text-emerald-400 text-sm">✓ Business representative info saved!</span>}
        </div>
      </form>

      {/* 2. Signature Section (Upload Image OR Draw On-Screen) */}
      <div className="glass-panel p-6" style={{ maxWidth: '720px', marginBottom: '1.5rem' }}>
        <div className="flex justify-between items-center flex-wrap gap-2 mb-1">
          <h3 className="text-emerald-400 m-0" style={{ fontSize: '1rem' }}>Representative Signature</h3>
          {bizSettings.signatureDataUrl && (
            <span className="dev-badge emerald" style={{ fontSize: '0.7rem' }}>
              {bizSettings.signatureMethod === 'drawn' ? 'Drawn On-Screen' : 'Uploaded File'}
            </span>
          )}
        </div>
        <p className="text-muted text-sm mb-4">
          Upload a signature image file or draw your signature directly on screen. Appears automatically on all generated forms and printouts.
        </p>

        {bizSettings.signatureDataUrl ? (
          <div className="mb-4">
            <p className="text-xs text-muted mb-2">Current saved signature:</p>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="settings-sig-preview-box">
                <img
                  src={bizSettings.signatureDataUrl}
                  alt="Saved representative signature"
                  style={{ maxWidth: '300px', maxHeight: '96px', objectFit: 'contain' }}
                />
              </div>
              <button type="button" className="button secondary small-btn text-error" onClick={clearSavedSig}>
                <Trash2 size={14} /> Remove Signature
              </button>
            </div>
          </div>
        ) : (
          <p className="text-muted text-xs italic mb-4">No signature saved yet.</p>
        )}

        <div className="auth-sig-tabs">
          <button
            type="button"
            className={`auth-sig-tab ${sigMode === 'upload' ? 'active' : ''}`}
            onClick={() => { setSigMode('upload'); setSigErrorMsg(''); }}
          >
            <Upload size={14} /> Upload Signature File
          </button>
          <button
            type="button"
            className={`auth-sig-tab ${sigMode === 'draw' ? 'active' : ''}`}
            onClick={() => { setSigMode('draw'); setSigErrorMsg(''); }}
          >
            <PenTool size={14} /> Draw Signature
          </button>
        </div>

        {sigMode === 'upload' ? (
          <div className="flex gap-3 items-center flex-wrap">
            <label className="button secondary small-btn" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> {bizSettings.signatureDataUrl ? 'Replace Signature File' : 'Upload Signature File'}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleSigUpload} />
            </label>
            <span className="text-xs text-muted">PNG, JPG, SVG, or WebP (automatically scaled for crisp printing).</span>
          </div>
        ) : (
          <div className="auth-sig-canvas-wrap">
            <canvas
              ref={sigCanvasRef}
              width={560}
              height={150}
              className="auth-sig-canvas"
              onPointerDown={handleSigPointerDown}
              onPointerMove={handleSigPointerMove}
              onPointerUp={handleSigPointerUp}
              onPointerCancel={handleSigPointerUp}
            />
            <div className="auth-sig-canvas-bar">
              <span className="text-xs text-muted">
                {hasDrawnStroke ? 'Signature stroke captured — click Save Drawn Signature.' : 'Sign inside the white box using mouse, trackpad, stylus, or finger.'}
              </span>
              <div className="flex gap-2">
                <button type="button" className="slog-mini-btn" onClick={clearSigCanvas}>
                  <RotateCcw size={11} /> Clear
                </button>
                <button
                  type="button"
                  className="button small-btn"
                  disabled={!hasDrawnStroke}
                  onClick={handleSaveDrawnSig}
                >
                  <CheckCircle size={14} /> Save Drawn Signature
                </button>
              </div>
            </div>
          </div>
        )}

        {sigStatusMsg && <div className="text-emerald-400 text-sm mt-3">✓ {sigStatusMsg}</div>}
        {sigErrorMsg && <div className="text-xs mt-3" style={{ color: '#FCA5A5' }}>{sigErrorMsg}</div>}
      </div>

      {/* 3. Digital Signing Certificate Section */}
      <div className="glass-panel p-6" style={{ maxWidth: '720px', marginBottom: '1.5rem' }}>
        <div className="flex justify-between items-center flex-wrap gap-2 mb-1">
          <h3 className="text-emerald-400 m-0 flex items-center gap-2" style={{ fontSize: '1rem' }}>
            <Award size={17} /> Digital Signing Certificate
          </h3>
          <span
            className={`dev-badge ${
              certStatus === 'active' ? 'emerald' : certStatus === 'expired' ? 'amber' : ''
            }`}
            style={{ fontSize: '0.7rem' }}
          >
            {certStatus === 'active'
              ? 'Active Certificate'
              : certStatus === 'expired'
                ? 'Expired Certificate'
                : 'Not Configured'}
          </span>
        </div>
        <p className="text-muted text-sm mb-4">
          Attach an X.509 certificate (<code>.pem</code>, <code>.crt</code>, <code>.cer</code>, <code>.der</code>, <code>.p12</code>, <code>.pfx</code>, <code>.json</code>) or generate a local ECDSA P-256 signing certificate to embed cryptographic verification metadata and form-specific SHA-256 digests on printed documents. Stored locally in this browser only — private keys are never transmitted.
        </p>

        <div className="flex gap-2 items-center flex-wrap mb-4">
          <label className="button secondary small-btn" style={{ cursor: 'pointer' }}>
            <FileKey size={14} /> {certConfigured ? 'Replace Certificate File' : 'Upload Certificate File'}
            <input
              type="file"
              accept=".pem,.crt,.cer,.p12,.pfx,.der,.json"
              style={{ display: 'none' }}
              onChange={handleCertUpload}
              disabled={certBusy}
            />
          </label>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={handleGenerateLocalCert}
            disabled={certBusy}
          >
            <ShieldCheck size={14} /> {certBusy ? 'Generating…' : 'Generate Local Signing Key (ECDSA P-256)'}
          </button>
          {certConfigured && (
            <>
              <button type="button" className="button secondary small-btn" onClick={handleExportPublicCert}>
                <Download size={14} /> Export Public Cert
              </button>
              <button type="button" className="button secondary small-btn text-error" onClick={handleRemoveCert}>
                <Trash2 size={14} /> Remove
              </button>
            </>
          )}
        </div>

        {certError && (
          <div className="text-xs mb-3" style={{ color: '#FCA5A5' }}>{certError}</div>
        )}

        {certConfigured && (
          <form onSubmit={handleSaveCertMetadata} className="flex flex-col gap-3">
            <label className="checkbox-label text-sm" style={{ marginBottom: 0 }}>
              <input
                type="checkbox"
                checked={cert.enabled !== false}
                onChange={(e) =>
                  setBizSettings({
                    ...bizSettings,
                    certificate: { ...cert, enabled: e.target.checked },
                  })
                }
              />
              <span>Apply digital signing certificate verification block to printed forms</span>
            </label>

            <div className="settings-cert-grid">
              <div className="form-group mb-0">
                <label className="form-label text-xs">Certificate Label</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  value={cert.label || ''}
                  onChange={(e) =>
                    setBizSettings({
                      ...bizSettings,
                      certificate: { ...cert, label: e.target.value },
                    })
                  }
                />
              </div>
              <div className="form-group mb-0">
                <label className="form-label text-xs">Subject / Holder</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  value={cert.subject || ''}
                  onChange={(e) =>
                    setBizSettings({
                      ...bizSettings,
                      certificate: { ...cert, subject: e.target.value },
                    })
                  }
                />
              </div>
              <div className="form-group mb-0">
                <label className="form-label text-xs">Issuer / Authority</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  value={cert.issuer || ''}
                  onChange={(e) =>
                    setBizSettings({
                      ...bizSettings,
                      certificate: { ...cert, issuer: e.target.value },
                    })
                  }
                />
              </div>
              <div className="form-group mb-0">
                <label className="form-label text-xs">Serial Number</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  style={{ fontFamily: 'monospace' }}
                  value={cert.serialNumber || ''}
                  onChange={(e) =>
                    setBizSettings({
                      ...bizSettings,
                      certificate: { ...cert, serialNumber: e.target.value },
                    })
                  }
                />
              </div>
              <div className="form-group mb-0">
                <label className="form-label text-xs">Valid From</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  placeholder="YYYY-MM-DD"
                  value={cert.validFrom || ''}
                  onChange={(e) =>
                    setBizSettings({
                      ...bizSettings,
                      certificate: { ...cert, validFrom: e.target.value },
                    })
                  }
                />
              </div>
              <div className="form-group mb-0">
                <label className="form-label text-xs">Valid Until</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  placeholder="YYYY-MM-DD"
                  value={cert.validTo || ''}
                  onChange={(e) =>
                    setBizSettings({
                      ...bizSettings,
                      certificate: { ...cert, validTo: e.target.value },
                    })
                  }
                />
              </div>
            </div>

            <div className="settings-cert-fingerprint">
              <div><strong>Algorithm:</strong> {cert.algorithm || 'Digital Certificate'} · <strong>Source:</strong> {cert.fileName || 'Local Key'}</div>
              {cert.fingerprintSha256 && (
                <div style={{ marginTop: '0.25rem' }}>
                  <strong>SHA-256 Fingerprint:</strong> {formatFingerprint(cert.fingerprintSha256)}
                </div>
              )}
            </div>

            <div className="flex gap-3 items-center flex-wrap">
              <button type="submit" className="button small-btn">Save Certificate Settings</button>
              {certSaved && <span className="text-emerald-400 text-sm">✓ Certificate settings saved!</span>}
            </div>
          </form>
        )}
      </div>

      {/* 4. Live Form Sign-Off Preview */}
      <div className="glass-panel p-6" style={{ maxWidth: '720px', marginBottom: '1.5rem' }}>
        <div className="flex justify-between items-center flex-wrap gap-3 mb-3">
          <div>
            <h3 className="text-emerald-400 m-0" style={{ fontSize: '1rem' }}>Live Print Sign-Off Preview</h3>
            <p className="text-muted text-xs m-0 mt-1">
              Preview how your 2-line representative block, signature, and digital certificate appear per form type.
            </p>
          </div>
          <select
            className="form-input text-xs"
            style={{ width: 'auto', minWidth: '220px' }}
            value={previewFormKey}
            onChange={(e) => setPreviewFormKey(e.target.value)}
          >
            {Object.entries(previewScenarios).map(([k, sc]) => (
              <option key={k} value={k}>{sc.label}</option>
            ))}
          </select>
        </div>

        <div
          className="settings-print-preview-card"
          dangerouslySetInnerHTML={{ __html: livePreviewHtml }}
        />
      </div>

      {/* 5. Multi-Calendar Sync & Conflict Checking */}
      <form onSubmit={handleSaveCalendarSettings} className="glass-panel p-6" style={{ maxWidth: '720px' }}>
        <h3 className="text-emerald-400 mb-1" style={{ fontSize: '1rem' }}>Calendar Sync &amp; Conflict Checking</h3>
        <p className="text-muted text-sm mb-4">
          Connect your private iCal/ICS feeds or CalDAV calendar so Meeting entries can check availability and schedule conflicts across Google Workspace, Samsung Calendar, and Nextcloud.
        </p>

        <div className="flex flex-col gap-4">
          {/* Google Workspace */}
          <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'rgba(200, 194, 184, 0.12)', border: '1px solid rgba(200, 194, 184, 0.12)' }}>
            <label className="checkbox-label text-sm mb-2">
              <input
                type="checkbox"
                checked={Boolean(calConfig.googleWorkspace?.enabled)}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    googleWorkspace: { ...calConfig.googleWorkspace, enabled: e.target.checked },
                  })
                }
              />
              <span>Google Workspace Calendar (Secret iCal / ICS URL)</span>
            </label>
            <input
              type="url"
              className="form-input text-xs"
              placeholder="https://calendar.google.com/calendar/ical/.../private-.../basic.ics"
              value={calConfig.googleWorkspace?.icsUrl || ''}
              onChange={(e) =>
                setCalConfig({
                  ...calConfig,
                  googleWorkspace: { ...calConfig.googleWorkspace, icsUrl: e.target.value },
                })
              }
            />
          </div>

          {/* Samsung Calendar */}
          <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'rgba(200, 194, 184, 0.12)', border: '1px solid rgba(200, 194, 184, 0.12)' }}>
            <label className="checkbox-label text-sm mb-2">
              <input
                type="checkbox"
                checked={Boolean(calConfig.samsungCalendar?.enabled)}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    samsungCalendar: { ...calConfig.samsungCalendar, enabled: e.target.checked },
                  })
                }
              />
              <span>Samsung Calendar (Synced ICS Feed URL)</span>
            </label>
            <input
              type="url"
              className="form-input text-xs"
              placeholder="https://... (ICS feed synced with Samsung Calendar)"
              value={calConfig.samsungCalendar?.icsUrl || ''}
              onChange={(e) =>
                setCalConfig({
                  ...calConfig,
                  samsungCalendar: { ...calConfig.samsungCalendar, icsUrl: e.target.value },
                })
              }
            />
          </div>

          {/* Nextcloud */}
          <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'rgba(200, 194, 184, 0.12)', border: '1px solid rgba(200, 194, 184, 0.12)' }}>
            <label className="checkbox-label text-sm mb-2">
              <input
                type="checkbox"
                checked={Boolean(calConfig.nextcloud?.enabled)}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    nextcloud: { ...calConfig.nextcloud, enabled: e.target.checked },
                  })
                }
              />
              <span>Nextcloud Calendar (CalDAV or ICS Feed)</span>
            </label>
            <div className="form-grid" style={{ gap: '0.6rem', marginBottom: 0 }}>
              <input
                type="url"
                className="form-input text-xs"
                placeholder="CalDAV URL (https://cloud.../remote.php/dav/calendars/user/personal/)"
                value={calConfig.nextcloud?.caldavUrl || ''}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    nextcloud: { ...calConfig.nextcloud, caldavUrl: e.target.value },
                  })
                }
              />
              <input
                type="text"
                className="form-input text-xs"
                placeholder="Nextcloud Username"
                value={calConfig.nextcloud?.username || ''}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    nextcloud: { ...calConfig.nextcloud, username: e.target.value },
                  })
                }
              />
              <input
                type="password"
                className="form-input text-xs"
                placeholder="Nextcloud App Password"
                value={calConfig.nextcloud?.appPassword || ''}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    nextcloud: { ...calConfig.nextcloud, appPassword: e.target.value },
                  })
                }
              />
              <input
                type="url"
                className="form-input text-xs"
                placeholder="Or Nextcloud ICS Export URL (optional)"
                value={calConfig.nextcloud?.icsUrl || ''}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    nextcloud: { ...calConfig.nextcloud, icsUrl: e.target.value },
                  })
                }
              />
              <input
                type="url"
                className="form-input text-xs"
                placeholder="Nextcloud Calendar Web URL (optional quick-open link)"
                value={calConfig.nextcloud?.webUrl || ''}
                onChange={(e) =>
                  setCalConfig({
                    ...calConfig,
                    nextcloud: { ...calConfig.nextcloud, webUrl: e.target.value },
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="flex gap-3 items-center flex-wrap mt-4">
          <button type="submit" className="button small-btn">Save Calendar Settings</button>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={handleTestCalendars}
            disabled={testingCal}
          >
            {testingCal ? 'Testing...' : 'Test Connections'}
          </button>
          {calSaved && <span className="text-emerald-400 text-sm">✓ Calendar settings saved!</span>}
        </div>

        {calTestResult && (
          <div className="cal-provider-pills mt-3">
            {calTestResult.error ? (
              <span className="text-xs" style={{ color: '#FCA5A5' }}>{calTestResult.error}</span>
            ) : (
              Object.entries(calTestResult.providers || {}).map(([k, info]) => (
                <span key={k} className={`cal-provider-pill cal-status-${info.status || 'unconfigured'}`}>
                  <strong>{info.label || k}:</strong> {info.status}
                  {info.message ? ` (${info.message})` : ''}
                </span>
              ))
            )}
          </div>
        )}
      </form>

      {/* 5. SMS & MMS Client Updates (TextBee / Twilio) Configuration & Webhook Status */}
      <div className="glass-panel p-6" style={{ maxWidth: '720px', marginTop: '1.5rem' }}>
        <div className="flex justify-between items-center flex-wrap gap-2 mb-1">
          <h3 className="text-emerald-400 m-0" style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Smartphone size={17} /> SMS &amp; MMS Client Updates (TextBee / Twilio)
          </h3>
          <span className={`dev-badge ${smsHealth?.smsConfigured ? 'emerald' : 'orange'}`} style={{ fontSize: '0.7rem' }}>
            {smsHealth?.provider === 'textbee'
              ? 'Live (TextBee)'
              : smsHealth?.smsConfigured
                ? `Live (${smsHealth.publicSmsNumber || 'Twilio'})`
                : 'Logged Fallback Mode'}
          </span>
        </div>
        <p className="text-muted text-sm mb-4">
          Configure <code>TEXTBEE_API_KEY</code> and <code>TEXTBEE_DEVICE_ID</code> (preferred) or Twilio env vars (<code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code>, <code>TWILIO_FROM_NUMBER</code>) in Vercel environment variables for live SMS delivery, or test end-to-end in Logged Fallback Mode right now.
        </p>

        {smsHealthErr && <p className="text-xs" style={{ color: '#FCA5A5' }}>{smsHealthErr}</p>}

        {smsHealth && (
          <div className="flex flex-col gap-3 mb-4">
            <div className="cal-provider-pills">
              <span className={`cal-provider-pill ${smsHealth.hasTextbeeApiKey ? 'cal-status-clear' : 'cal-status-error'}`}>
                TextBee API Key: {smsHealth.hasTextbeeApiKey ? 'Set' : 'Not Set'}
              </span>
              <span className={`cal-provider-pill ${smsHealth.hasTextbeeDeviceId ? 'cal-status-clear' : 'cal-status-error'}`}>
                TextBee Device ID: {smsHealth.hasTextbeeDeviceId ? 'Set' : 'Not Set'}
              </span>
              <span className={`cal-provider-pill ${smsHealth.hasTwilioAccountSid ? 'cal-status-clear' : 'cal-status-error'}`}>
                Twilio SID: {smsHealth.hasTwilioAccountSid ? 'Set' : 'Not Set'}
              </span>
              <span className={`cal-provider-pill ${smsHealth.hasTwilioAuthToken ? 'cal-status-clear' : 'cal-status-error'}`}>
                Twilio Token: {smsHealth.hasTwilioAuthToken ? 'Set' : 'Not Set'}
              </span>
              <span className={`cal-provider-pill ${smsHealth.hasTwilioFromNumber ? 'cal-status-clear' : 'cal-status-error'}`}>
                Twilio From: {smsHealth.publicSmsNumber || (smsHealth.hasTwilioFromNumber ? 'Set' : 'Not Set')}
              </span>
            </div>

            <div className="text-xs" style={{ background: 'rgba(8,12,22,0.75)', border: '1px solid rgba(147,197,253,0.18)', borderRadius: '8px', padding: '0.7rem 0.85rem' }}>
              <div style={{ marginBottom: '0.45rem' }}>
                <strong style={{ color: '#60A5FA' }}>Twilio Inbound Webhook URL (HTTP POST):</strong>
                <div style={{ fontFamily: 'monospace', color: '#F8FAFC', wordBreak: 'break-all', marginTop: '0.15rem' }}>
                  {smsHealth.inboundWebhookUrl}
                </div>
              </div>
              <div>
                <strong style={{ color: '#60A5FA' }}>Twilio StatusCallback URL (HTTP POST):</strong>
                <div style={{ fontFamily: 'monospace', color: '#F8FAFC', wordBreak: 'break-all', marginTop: '0.15rem' }}>
                  {smsHealth.statusWebhookUrl}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2 items-center flex-wrap">
          <input
            type="tel"
            className="form-input text-xs"
            style={{ maxWidth: '240px' }}
            placeholder="Test phone: (724) 555-0199"
            value={testSmsPhone}
            onChange={(e) => setTestSmsPhone(formatPhone(e.target.value))}
          />
          <button
            type="button"
            className="button secondary small-btn"
            disabled={testSmsSending || !testSmsPhone.trim()}
            onClick={async () => {
              setTestSmsSending(true);
              setTestSmsResult('');
              try {
                const res = await sendClientSmsUpdate({
                  toPhone: testSmsPhone,
                  body: '6th Sense Personal: Test SMS from Tech Portal Settings. SMS client updates are working!',
                  postToChat: false,
                  updateEventMetadata: false,
                  testMode: true,
                });
                setTestSmsResult(
                  `✓ Test SMS ${res?.provider === 'logged' ? 'logged cleanly (configure TextBee or Twilio env vars for live carrier delivery)' : `dispatched via ${res?.provider || 'SMS'} to ${res?.to} (ID: ${res?.sid})`}.`
                );
              } catch (err) {
                setTestSmsResult(`Failed: ${err?.message || 'Error sending test SMS'}`);
              } finally {
                setTestSmsSending(false);
              }
            }}
          >
            <Send size={13} /> {testSmsSending ? 'Sending...' : 'Send Test SMS'}
          </button>
        </div>
        {testSmsResult && (
          <div className="text-xs mt-2" style={{ color: testSmsResult.startsWith('✓') ? '#34D399' : '#FCA5A5' }}>
            {testSmsResult}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}

export default function TechDashboard() {
  const [activeView, setActiveView] = useState('tickets');
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [geminiMessages, setGeminiMessages] = useState(DEFAULT_GEMINI_WELCOME_MESSAGES);
  const [geminiInitialSubTab, setGeminiInitialSubTab] = useState('assistant');
  const [ticketTab, setTicketTab] = useState('overview');
  const [statusTagFilter, setStatusTagFilter] = useState('ALL');
  const [priorityTagFilter, setPriorityTagFilter] = useState('ALL');
  const [serviceTagFilter, setServiceTagFilter] = useState('ALL');
  const [ticketsViewMode, setTicketsViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem('6s_tech_tickets_view');
      return saved === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const changeTicketsViewMode = (mode) => {
    setTicketsViewMode(mode);
    try { localStorage.setItem('6s_tech_tickets_view', mode); } catch { /* ignore */ }
    pushTechUiPref('6s_tech_tickets_view', mode);
  };
  useEffect(() => {
    const onSynced = () => {
      try {
        const saved = localStorage.getItem('6s_tech_tickets_view');
        if (saved === 'cards' || saved === 'table') setTicketsViewMode(saved);
      } catch { /* ignore */ }
    };
    window.addEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
  }, []);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState([]);
  const [techReply, setTechReply] = useState('');
  const [msgSending, setMsgSending] = useState(false);

  // Event log & Client profile
  const [events, setEvents] = useState([]);
  const [clientProfile, setClientProfile] = useState(null);

  // Client contact editing
  const [editingClient, setEditingClient] = useState(false);
  const [clientForm, setClientForm] = useState({});
  const [savingClient, setSavingClient] = useState(false);

  // Credentials management in Tech Portal
  const [editingCreds, setEditingCreds] = useState(false);
  const [credForm, setCredForm] = useState([]);
  const [showAddCredModal, setShowAddCredModal] = useState(false);
  const [newCredItem, setNewCredItem] = useState({
    type: 'Device Account',
    accountStatus: 'New',
    accountName: '',
    serviceUrl: '',
    username: '',
    password: '',
    securityPin: '',
    recoveryInfo: '',
    twoFaMethod: 'None / Off',
    notes: '',
    requires2FA: false,
    targetDevice: 'all'
  });
  const [savingCreds, setSavingCreds] = useState(false);
  const [showCredSecrets, setShowCredSecrets] = useState(true);
  const [editingSingleCredIdx, setEditingSingleCredIdx] = useState(null);
  const [singleCredDraft, setSingleCredDraft] = useState(null);
  const [savingSingleCred, setSavingSingleCred] = useState(false);
  const [showPortalPassword, setShowPortalPassword] = useState(false);

  // Files
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const fileInputRef = useRef(null);

  const [editingIntake, setEditingIntake] = useState(false);
  const [intakeForm, setIntakeForm] = useState({ lines: [], notes: '', eligibleForUnlock: 'unsure' });
  const [savingIntake, setSavingIntake] = useState(false);

  // Invoice & Payment Schedule
  const [invoiceFormItems, setInvoiceFormItems] = useState([]);
  const [invoiceStatus, setInvoiceStatus] = useState('Estimate. Not final.');
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [paymentForms, setPaymentForms] = useState([]);
  const [paymentSchedule, setPaymentSchedule] = useState(() => createDefaultPaymentSchedule());
  const [invoiceSavedNotice, setInvoiceSavedNotice] = useState('');
  const [copiedFieldId, setCopiedFieldId] = useState(null);

  const handleCopyText = (text, id) => {
    if (!text || text === 'N/A' || text === '—') return;
    navigator.clipboard.writeText(text);
    setCopiedFieldId(id);
    setTimeout(() => setCopiedFieldId(null), 2000);
  };

  // Summary modal & Tech-Assisted Client Authorization modal
  const [showSummary, setShowSummary] = useState(false);
  const [showClientAuthModal, setShowClientAuthModal] = useState(false);
  const [techAuthNotice, setTechAuthNotice] = useState('');
  const [sendingSignedEmailKind, setSendingSignedEmailKind] = useState('');
  const [showSmsConsentModal, setShowSmsConsentModal] = useState(false);
  const [smsComposerModalTarget, setSmsComposerModalTarget] = useState(null);
  const [alsoSendChatViaSms, setAlsoSendChatViaSms] = useState(false);
  const [unmatchedSmsList, setUnmatchedSmsList] = useState([]);
  const [assigningSmsId, setAssigningSmsId] = useState('');
  const [assignTicketChoice, setAssignTicketChoice] = useState({});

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

  useEffect(() => {
    loadTickets();
    fetchUnmatchedSmsMessages().then(setUnmatchedSmsList).catch(() => {});
  }, [loadTickets]);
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
    const unsubFiles = subscribeTicketFiles(ticketId, () => {
      fetchTicketFiles(ticketId).then(setFiles).catch(() => {});
    });
    return () => { cancelled = true; unsub(); unsubFiles(); };
  }, [selectedTicket?.id]);

  // Load events, files, & client profile for selected ticket
  useEffect(() => {
    if (!selectedTicket || !isSupabaseConfigured()) {
      setEvents([]);
      setFiles([]);
      setPreviewFile(null);
      setClientProfile(null);
      setEditingClient(false);
      setEditingIntake(false);
      return;
    }
    setPreviewFile(null);
    
    // Sync Invoice & Payment Schedule Editor State
    setTicketTab('overview');
    setInvoiceSavedNotice('');
    setTechAuthNotice('');
    setInvoiceStatus(selectedTicket.invoiceStatus || 'Estimate. Not final.');
    setPaymentSchedule(extractPaymentSchedule(selectedTicket));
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
    fetchClientProfileByEmail(selectedTicket.email).then(setClientProfile).catch(() => setClientProfile(null));

    const ticketId = selectedTicket.id;
    const unsubEvents = subscribeTicketEvents(ticketId, () => {
      fetchTicketEvents(ticketId).then(setEvents).catch(() => {});
    });
    return () => {
      unsubEvents();
    };
  }, [selectedTicket?.id]);

  const handleNavigateCrossLink = (kind, id) => {
    if (kind === 'credentials') {
      setTicketTab('credentials');
    } else if (kind === 'objectives' || kind === 'resources') {
      setTicketTab('objectives');
      if (id) {
        const targetId = kind === 'objectives' ? `obj-card-${id}` : `res-card-${id}`;
        setTimeout(() => {
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
      }
    } else if (kind === 'devices') {
      setTicketTab('devices');
    } else if (kind === 'events') {
      setTicketTab('log');
    }
  };

  const filteredTickets = tickets.filter((t) => {
    if (statusTagFilter !== 'ALL' && (t.status || 'Pending') !== statusTagFilter) {
      return false;
    }
    if (priorityTagFilter !== 'ALL' && (t.priority || 'Normal') !== priorityTagFilter) {
      return false;
    }
    if (serviceTagFilter !== 'ALL' && (t.rawService || '') !== serviceTagFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.displayId.toLowerCase().includes(q) ||
      (t.ticket_code || '').toLowerCase().includes(q) ||
      t.client.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q) ||
      (t.service || '').toLowerCase().includes(q) ||
      (t.intake.brand && t.intake.brand.toLowerCase().includes(q)) ||
      (t.intake.imei && t.intake.imei.includes(q))
    );
  });

  const sendTechReply = async (e) => {
    e.preventDefault();
    if (!techReply.trim() || !selectedTicket) return;
    setMsgSending(true);
    try {
      const replyText = techReply.trim();
      if (alsoSendChatViaSms) {
        const consent = getTicketSmsConsent(selectedTicket, clientProfile);
        if (!consent.authorized || consent.optedOut) {
          alert(consent.optedOut ? 'Client opted out of SMS (STOP).' : 'Client has not authorized SMS updates yet. Record verbal consent first.');
          setMsgSending(false);
          return;
        }
        const smsRes = await sendClientSmsUpdate({
          ticket: selectedTicket,
          toPhone: consent.phoneE164,
          body: `[6th Sense${selectedTicket.ticket_code ? ` · ${selectedTicket.ticket_code}` : ''}] ${replyText}`,
          postToChat: true,
        });
        if (smsRes?.chatMessage) {
          const m = mapDbMessage(smsRes.chatMessage);
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        }
      } else {
        const row = await insertMessage({ ticketId: selectedTicket.id, sender: 'Tech', text: replyText, isTech: true });
        const m = mapDbMessage(row);
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      }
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
      if (status === 'Needs Authorization' || status === 'Authorized') {
        const nextIntake = {
          ...(selectedTicket.raw?.intake || {}),
          authorizationStatus: status === 'Needs Authorization' ? 'Pending Authorization' : 'Authorized',
        };
        const payload = {
          status,
          intake: nextIntake,
          accepted_at: status === 'Authorized' ? (selectedTicket.raw?.accepted_at || new Date().toISOString()) : null,
        };
        const updated = await updateTicketInfo(selectedTicket.id, payload);
        const mapped = mapRowToTicket(updated);
        setSelectedTicket(mapped);
        setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
      } else {
        await updateTicketStatus(selectedTicket.id, status);
        setSelectedTicket((t) => (t ? { ...t, status, raw: { ...t.raw, status } } : t));
        setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? { ...x, status } : x)));
      }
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

  const onServiceTypeChange = async (e) => {
    const nextService = e.target.value;
    if (!selectedTicket) return;
    try {
      const nextIntake = { ...(selectedTicket.raw?.intake || {}), serviceType: nextService };
      const updated = await updateTicketInfo(selectedTicket.id, {
        job_type: nextService,
        service: nextService,
        intake: nextIntake,
      });
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
    } catch (err) {
      alert(err.message || 'Could not update service type');
    }
  };

  const onAuthorizationChange = async (e) => {
    const authStatus = e.target.value;
    if (!selectedTicket) return;
    try {
      const nextIntake = { ...(selectedTicket.raw?.intake || {}), authorizationStatus: authStatus };
      const payload = { intake: nextIntake };
      if (authStatus === 'Authorized') {
        payload.accepted_at = selectedTicket.raw?.accepted_at || new Date().toISOString();
        if (['Pending', 'Needs Authorization', 'Estimated'].includes(selectedTicket.status)) {
          payload.status = 'Authorized';
        }
      } else if (authStatus === 'Pending Authorization') {
        payload.accepted_at = null;
        if (selectedTicket.status === 'Pending' || selectedTicket.status === 'Authorized') {
          payload.status = 'Needs Authorization';
        }
      } else if (authStatus === 'Declined') {
        payload.accepted_at = null;
      }
      const updated = await updateTicketInfo(selectedTicket.id, payload);
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
    } catch (err) {
      alert(err.message || 'Could not update authorization status');
    }
  };

  const startEditClient = () => {
    if (!selectedTicket) return;
    const parsed = parseIntakeData(selectedTicket);
    const notifPrefs = getTicketNotificationPrefs(selectedTicket);
    const portalAccess =
      selectedTicket.intake?.portalAccess ||
      selectedTicket.intake?.rawIntake?.portalAccess ||
      selectedTicket.raw?.intake?.portalAccess ||
      {};
    setClientForm({
      name: selectedTicket.client || '',
      phone: selectedTicket.raw?.phone || selectedTicket.phone || '',
      email: selectedTicket.email || '',
      address: selectedTicket.address || selectedTicket.raw?.address || '',
      snapMedicaid: selectedTicket.raw?.snap_medicaid || '',
      hardshipFinancing: Boolean(selectedTicket.raw?.hardship_financing),
      hardshipDetails: selectedTicket.raw?.hardship_details || '',
      emailClientAuthorized: Boolean(notifPrefs.emailClientAuthorized),
      childInfo: parsed.childInfo.length > 0 ? JSON.parse(JSON.stringify(parsed.childInfo)) : [],
      portalAccess: {
        includeOnReports: Boolean(portalAccess.includeOnReports || selectedTicket.magicLinkRequested),
        authMethod: portalAccess.authMethod === 'email_password' ? 'email_password' : 'magic_link',
        magicLinkUrl: portalAccess.magicLinkUrl || '',
        portalEmail: portalAccess.portalEmail || selectedTicket.email || '',
        portalPassword: portalAccess.portalPassword || '',
      },
    });
    setEditingClient(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSavingClient(true);
    try {
      const cleanedChildren = (clientForm.childInfo || []).filter(
        (c) => (c.name || '').trim() || (c.dob || '').trim() || (c.email || '').trim()
      );
      const existingPrefs = getTicketNotificationPrefs(selectedTicket);
      const portalForm = clientForm.portalAccess || {};
      const nextPortalAccess = {
        includeOnReports: Boolean(portalForm.includeOnReports),
        authMethod: portalForm.authMethod === 'email_password' ? 'email_password' : 'magic_link',
        magicLinkUrl: String(portalForm.magicLinkUrl || '').trim(),
        portalEmail: String(portalForm.portalEmail || clientForm.email || '').trim().toLowerCase(),
        portalPassword: String(portalForm.portalPassword || ''),
      };
      const nextIntake = {
        ...(selectedTicket.raw?.intake || {}),
        childInfo: cleanedChildren,
        portalAccess: nextPortalAccess,
        notificationPrefs: {
          ...existingPrefs,
          emailClientAuthorized: Boolean(clientForm.emailClientAuthorized),
        },
      };
      const payload = {
        name: clientForm.name.trim(),
        phone: clientForm.phone.trim(),
        email: clientForm.email.trim().toLowerCase(),
        address: clientForm.address ? clientForm.address.trim() : null,
        snap_medicaid: clientForm.snapMedicaid || null,
        hardship_financing: Boolean(clientForm.hardshipFinancing),
        hardship_details: clientForm.hardshipDetails ? clientForm.hardshipDetails.trim() : null,
        ...(nextPortalAccess.includeOnReports && nextPortalAccess.authMethod === 'magic_link'
          ? { magic_link_requested: true }
          : {}),
        intake: nextIntake,
      };
      const updated = await updateTicketInfo(selectedTicket.id, payload);
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));

      // Sync to client_profiles if profile exists
      if (clientProfile) {
        const synced = await upsertClientProfile({
          ...clientProfile,
          email: payload.email,
          name: payload.name,
          phone: payload.phone,
          address: payload.address,
          snap_medicaid: payload.snap_medicaid,
          hardship_financing: payload.hardship_financing,
          hardship_details: payload.hardship_details,
          child_info: cleanedChildren,
        }).catch(() => null);
        if (synced) setClientProfile(synced);
      }

      setEditingClient(false);
    } catch (err) {
      alert(err.message || 'Could not save client details');
    } finally {
      setSavingClient(false);
    }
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

  const handleCredentialsSyncedFromLog = async (updatedCreds, latestCredObj) => {
    if (!selectedTicket) return;
    await updateTicketInfo(selectedTicket.id, { credentials: updatedCreds });
    setSelectedTicket((t) => (t ? { ...t, intake: { ...t.intake, credentials: updatedCreds } } : t));
    setTickets((list) =>
      list.map((t) => (t.id === selectedTicket.id ? { ...t, intake: { ...t.intake, credentials: updatedCreds } } : t))
    );
    if (latestCredObj && clientProfile) {
      const synced = await syncAccountsToClientProfile(selectedTicket.email, [latestCredObj]);
      if (synced) setClientProfile(synced);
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

  const updateCredFormRow = (index, nextObj) => {
    const next = [...credForm];
    next[index] = nextObj;
    setCredForm(next);
  };

  const deleteCredFormRow = (index) => {
    setCredForm(credForm.filter((_, i) => i !== index));
  };

  const addCredFormRow = () => {
    setCredForm([...credForm, { type: 'Device Account', accountStatus: 'New', username: '', password: '', notes: '', requires2FA: false }]);
  };

  const addFinancialCredFormRow = () => {
    setCredForm([...credForm, createEmptyFinancialCredential('Bank Account')]);
  };

  const handleSaveCreds = async () => {
    if (!selectedTicket) return;
    setSavingCreds(true);
    try {
      const normalizedCreds = credForm.map((c) => {
        if (isFinancialCredential(c)) {
          const title = getFinancialDisplayTitle(c);
          return {
            ...c,
            ...pickFinancialFields(c),
            category: 'Financial',
            type: title,
            accountName: title,
            accountStatus: c.accountStatus || c.status || 'New',
          };
        }
        return c;
      });
      await updateTicketInfo(selectedTicket.id, { credentials: normalizedCreds });
      setSelectedTicket(t => t ? {
        ...t,
        intake: { ...t.intake, credentials: normalizedCreds }
      } : t);
      setTickets(list => list.map(t => t.id === selectedTicket.id ? {
        ...t,
        intake: { ...t.intake, credentials: normalizedCreds }
      } : t));
      if (clientProfile) {
        const synced = await syncAccountsToClientProfile(selectedTicket.email, normalizedCreds);
        if (synced) setClientProfile(synced);
      }
      setEditingCreds(false);
      alert('Credentials updated successfully!');
    } catch (err) {
      alert(err.message || 'Failed to save credentials');
    } finally {
      setSavingCreds(false);
    }
  };

  const openSingleCredEditor = (idx, credObj) => {
    setEditingSingleCredIdx(idx);
    setSingleCredDraft(JSON.parse(JSON.stringify(credObj || {})));
  };

  const handleSaveSingleCred = async (e) => {
    e.preventDefault();
    if (!selectedTicket || editingSingleCredIdx === null || !singleCredDraft) return;
    setSavingSingleCred(true);
    try {
      const existingList = Array.isArray(selectedTicket.intake?.credentials)
        ? [...selectedTicket.intake.credentials]
        : [];
      let item = { ...singleCredDraft };
      if (isFinancialCredential(item)) {
        const title = getFinancialDisplayTitle(item);
        item = {
          ...item,
          ...pickFinancialFields(item),
          category: 'Financial',
          type: title,
          accountName: title,
          accountStatus: item.accountStatus || item.status || 'New',
        };
      }
      existingList[editingSingleCredIdx] = item;
      await updateTicketInfo(selectedTicket.id, { credentials: existingList });
      setSelectedTicket((t) =>
        t ? { ...t, intake: { ...t.intake, credentials: existingList } } : t
      );
      setTickets((list) =>
        list.map((t) =>
          t.id === selectedTicket.id
            ? { ...t, intake: { ...t.intake, credentials: existingList } }
            : t
        )
      );
      if (clientProfile) {
        const synced = await syncAccountsToClientProfile(selectedTicket.email, existingList);
        if (synced) setClientProfile(synced);
      }
      setEditingSingleCredIdx(null);
      setSingleCredDraft(null);
    } catch (err) {
      alert(err.message || 'Failed to save credential');
    } finally {
      setSavingSingleCred(false);
    }
  };

  const handleDeleteSingleCred = async () => {
    if (!selectedTicket || editingSingleCredIdx === null) return;
    if (!window.confirm('Remove this credential from the ticket?')) return;
    setSavingSingleCred(true);
    try {
      const existingList = Array.isArray(selectedTicket.intake?.credentials)
        ? selectedTicket.intake.credentials.filter((_, idx) => idx !== editingSingleCredIdx)
        : [];
      await updateTicketInfo(selectedTicket.id, { credentials: existingList });
      setSelectedTicket((t) =>
        t ? { ...t, intake: { ...t.intake, credentials: existingList } } : t
      );
      setTickets((list) =>
        list.map((t) =>
          t.id === selectedTicket.id
            ? { ...t, intake: { ...t.intake, credentials: existingList } }
            : t
        )
      );
      setEditingSingleCredIdx(null);
      setSingleCredDraft(null);
    } catch (err) {
      alert(err.message || 'Failed to delete credential');
    } finally {
      setSavingSingleCred(false);
    }
  };

  const handleAddNewCred = async (e) => {
    e.preventDefault();
    const isFin = isFinancialCredential(newCredItem);
    if (isFin) {
      if (!hasFinancialContent(newCredItem)) {
        alert('Please fill in financial account or card details.');
        return;
      }
    } else if (!newCredItem.type || (!newCredItem.username && !newCredItem.password && !newCredItem.accountName)) {
      alert('Please fill in credential details.');
      return;
    }

    const credToSave = isFin
      ? {
          ...newCredItem,
          ...pickFinancialFields(newCredItem),
          category: 'Financial',
          type: getFinancialDisplayTitle(newCredItem),
          accountName: getFinancialDisplayTitle(newCredItem),
          accountStatus: newCredItem.accountStatus || 'New',
          id: Date.now(),
        }
      : { ...newCredItem, id: Date.now() };

    const current = Array.isArray(selectedTicket?.intake?.credentials) 
      ? [...selectedTicket.intake.credentials] 
      : [];
    const updated = [...current, credToSave];
    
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
      if (clientProfile) {
        const synced = await syncAccountsToClientProfile(selectedTicket.email, [credToSave]);
        if (synced) setClientProfile(synced);
      }
      setNewCredItem({
        type: 'Device Account',
        accountStatus: 'New',
        accountName: '',
        serviceUrl: '',
        username: '',
        password: '',
        securityPin: '',
        recoveryInfo: '',
        twoFaMethod: 'None / Off',
        notes: '',
        requires2FA: false,
        linkedEventId: '',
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

  const handleSaveConsultingPlan = async (nextObjectives, nextResources) => {
    if (!selectedTicket) return;
    try {
      const nextIntake = {
        ...(selectedTicket.raw?.intake || {}),
        objectives: nextObjectives,
        resources: nextResources,
      };
      const updated = await updateTicketInfo(selectedTicket.id, { intake: nextIntake });
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
    } catch (err) {
      alert(err.message || 'Could not save objectives and resources');
      throw err;
    }
  };

  const handleLinkFilesToResource = async (resourceId, fileObjs = []) => {
    if (!selectedTicket || !resourceId || !Array.isArray(fileObjs) || fileObjs.length === 0) return;
    const currentObjs = selectedTicket.intake?.rawIntake?.objectives || selectedTicket.raw?.intake?.objectives || [];
    const currentRes = getTicketResources(selectedTicket);
    const nextRes = currentRes.map((r) => {
      if (String(r.id) !== String(resourceId)) return r;
      const existingAtts = Array.isArray(r.attachments) ? r.attachments : [];
      const merged = [...existingAtts];
      fileObjs.forEach((f) => {
        const url = f.url || f.storage_path || '';
        const fileName = f.fileName || f.file_name || 'Attachment';
        if (!merged.some((a) => (a.id && f.id && String(a.id) === String(f.id)) || (a.url && url && a.url === url))) {
          merged.push({ id: f.id || null, fileName, url });
        }
      });
      return { ...r, attachments: merged };
    });
    await handleSaveConsultingPlan(currentObjs, nextRes);
  };

  const handleUpdateNotificationPrefs = async (nextPrefs) => {
    if (!selectedTicket) return;
    try {
      const nextIntake = {
        ...(selectedTicket.raw?.intake || {}),
        notificationPrefs: {
          ...getTicketNotificationPrefs(selectedTicket),
          ...nextPrefs,
        },
      };
      const updated = await updateTicketInfo(selectedTicket.id, { intake: nextIntake });
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
    } catch (err) {
      alert(err.message || 'Could not update notification preferences');
    }
  };

  const handleSaveIntake = async (e) => {
    e.preventDefault();
    setSavingIntake(true);
    try {
      const nextLines = (intakeForm.lines || []).map((l, idx) => normalizeDeviceLine(l, idx));
      const primary = nextLines[0] || {};
      const primaryIsMobile = isMobileDeviceType(primary.type);
      const primaryProvider = primaryIsMobile
        ? ((primary.provider === 'Other' ? primary.otherProvider : primary.provider) || null)
        : null;
      const childInfo = extractChildList(nextLines, selectedTicket.raw?.intake?.childInfo || []);

      const nextIntake = {
        ...(selectedTicket.raw?.intake || {}),
        deviceType: primary.type || 'Unknown',
        brand: primary.brand || '',
        model: primary.model || '',
        os: primary.os || '',
        provider: primaryProvider,
        imei: primaryIsMobile ? (primary.imei || null) : null,
        imei2: primaryIsMobile ? (primary.imei2 || null) : null,
        iccid: primaryIsMobile ? (primary.iccid || null) : null,
        iccid2: primaryIsMobile ? (primary.iccid2 || null) : null,
        lines: nextLines,
        childInfo,
      };

      const dbPayload = {
        device_type: primary.type || 'Unknown',
        brand: primary.brand || 'Unknown',
        os: primary.os || 'Unknown',
        provider: primaryProvider,
        imei: primaryIsMobile ? (primary.imei || null) : null,
        imei2: primaryIsMobile ? (primary.imei2 || null) : null,
        iccid: primaryIsMobile ? (primary.iccid || null) : null,
        iccid2: primaryIsMobile ? (primary.iccid2 || null) : null,
        notes: intakeForm.notes || null,
        eligible_for_unlock: primaryIsMobile
          ? (intakeForm.eligibleForUnlock === 'yes' ? true : intakeForm.eligibleForUnlock === 'no' ? false : null)
          : false,
        intake: nextIntake,
      };
      const updated = await updateTicketInfo(selectedTicket.id, dbPayload);
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));

      // Sync devices & child info to client_profiles if client has an account
      if (clientProfile) {
        const synced = await syncDevicesToClientProfile(
          selectedTicket.email,
          nextLines,
          { child_info: childInfo },
          { createIfMissing: false }
        );
        if (synced) setClientProfile(synced);
      }

      setEditingIntake(false);
      alert('Intake details updated successfully!');
    } catch (err) {
      alert(err.message || 'Could not save intake information');
    } finally {
      setSavingIntake(false);
    }
  };

  const startEditIntake = () => {
    const parsed = parseIntakeData(selectedTicket);
    setIntakeForm({
      lines: parsed.lines.length > 0 ? JSON.parse(JSON.stringify(parsed.lines)) : [normalizeDeviceLine({}, 0)],
      notes: parsed.cleanNotes || '',
      eligibleForUnlock:
        selectedTicket.intake.eligibleForUnlock === true
          ? 'yes'
          : selectedTicket.intake.eligibleForUnlock === false
            ? 'no'
            : 'unsure',
    });
    setEditingIntake(true);
  };

  const handleSaveInvoice = async (e) => {
    if (e) e.preventDefault();
    if (!selectedTicket) return;
    setSavingInvoice(true);
    setInvoiceSavedNotice('');
    try {
      const itemsToSave = [...invoiceFormItems.map(it => ({ description: it.description, qty: it.qty, price: it.price }))];
      // Append all payment entries
      paymentForms.forEach((pf) => {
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

      const currentIntakeObj =
        (selectedTicket.raw?.intake && typeof selectedTicket.raw.intake === 'object' ? selectedTicket.raw.intake : null) ||
        (selectedTicket.intake?.rawIntake && typeof selectedTicket.intake.rawIntake === 'object' ? selectedTicket.intake.rawIntake : {});

      const nextIntake = {
        ...currentIntakeObj,
        paymentSchedule,
        businessRepSnapshot: buildPublicBusinessRepSnapshot(),
      };

      const updated = await updateTicketInfo(selectedTicket.id, {
        invoice_status: invoiceStatus,
        invoice_items: itemsToSave,
        intake: nextIntake,
      });
      const mapped = mapRowToTicket(updated);
      setSelectedTicket(mapped);
      setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
      setInvoiceSavedNotice('Invoice, billing schedule, and payment plan saved!');
    } catch (err) {
      alert(err.message || 'Could not save invoice');
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleTechCollectClientAuth = async (authInput) => {
    if (!selectedTicket) return;
    const rawIntakeObj =
      (selectedTicket.raw?.intake && typeof selectedTicket.raw.intake === 'object' ? selectedTicket.raw.intake : null) ||
      (selectedTicket.intake?.rawIntake && typeof selectedTicket.intake.rawIntake === 'object' ? selectedTicket.intake.rawIntake : {});
    const ticketPayload = {
      ...(selectedTicket.raw || {}),
      id: selectedTicket.id,
      name: selectedTicket.client,
      email: selectedTicket.email,
      phone: selectedTicket.raw?.phone || selectedTicket.phone,
      job_type: selectedTicket.rawService || selectedTicket.raw?.job_type,
      service: selectedTicket.rawService || selectedTicket.service,
      ticket_code: selectedTicket.ticket_code,
      invoice_items: selectedTicket.invoiceItems || selectedTicket.raw?.invoice_items || [],
      estimate_amount: selectedTicket.raw?.estimate_amount ?? null,
      intake: rawIntakeObj,
    };

    const res = await authorizeTicketFromPortal(ticketPayload, {
      ...authInput,
      source: 'tech-portal',
      method: 'In-Person Digital Signature (Tech Portal)',
      authMethod: 'In-Person Digital Signature',
      skipTechNotify: true,
    });

    const updatedTicket = res?.ticket || ticketPayload;
    const mapped = mapRowToTicket(updatedTicket);
    setSelectedTicket(mapped);
    setTickets((list) => list.map((x) => (x.id === selectedTicket.id ? mapped : x)));
    if (res?.event) {
      setEvents((prev) => (prev.some((ev) => ev.id === res.event.id) ? prev : [...prev, res.event]));
    } else {
      fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => {});
    }
    fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {});
    setTechAuthNotice(
      `Client authorization signed in person by ${res?.authorization?.signedBy || selectedTicket.client} (${res?.authorization?.authorizationId || 'Confirmed'}).`
    );
    return res;
  };

  const handleTechSendSignedDocsEmail = async (kind) => {
    if (!selectedTicket) return;
    const clientAuth = getTicketClientAuthorization(selectedTicket);
    const defaultTo = clientAuth?.signedEmail || selectedTicket.email || '';
    const to = window.prompt('Send signed copy to email address:', defaultTo);
    if (!to || !to.trim()) return;
    setSendingSignedEmailKind(kind);
    try {
      const res = await sendSignedDocumentsEmail({
        ticket: selectedTicket,
        to: to.trim(),
        sendInvoice: kind === 'invoice' || kind === 'both',
        sendActionPlan: kind === 'action-plan' || kind === 'both',
        logEvent: true,
      });
      if (res?.success) {
        if (res.event) {
          setEvents((prev) => (prev.some((ev) => ev.id === res.event.id) ? prev : [...prev, res.event]));
        }
        fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {});
        setTechAuthNotice(
          `Emailed ${(res.documentsSent || []).join(' & ')} to ${res.sentTo}${res.provider === 'logged' ? ' (logged — configure RESEND_API_KEY in Vercel for live inbox delivery)' : ''}.`
        );
      } else {
        alert(res?.error || 'Could not send signed documents email');
      }
    } finally {
      setSendingSignedEmailKind('');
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

  const calculateInvoiceSubtotal = () => calculateInvoiceTotals(invoiceFormItems, paymentForms).subtotal;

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
      <div className="tech-sidebar-rail">
        <div className="tech-sidebar">
          <div className="tech-profile">
            <img src="/logo.png" alt="6th Sense Personal" className="tech-brand-emblem" />
            <div className="tech-brand-text">
              <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--deep-slate)' }}>
                6th Sense
              </h3>
              <p className="text-muted text-sm" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', letterSpacing: '0.12em', color: 'var(--command-blue-hover)', margin: 0 }}>
                TECH PORTAL
              </p>
            </div>
          </div>
          <nav className="tech-nav">
            <button
              type="button"
              title="Service Tickets"
              className={`tech-nav-btn ${activeView === 'tickets' ? 'active' : ''}`}
              onClick={() => { setActiveView('tickets'); setSelectedTicket(null); }}
            >
              <FileText size={18} className="tech-nav-icon" />
              <span className="tech-nav-label">Service Tickets</span>
            </button>
            <button
              type="button"
              title="Info Requests"
              className={`tech-nav-btn ${activeView === 'quotes' ? 'active' : ''}`}
              onClick={() => { setActiveView('quotes'); setSelectedTicket(null); }}
            >
              <ClipboardList size={18} className="tech-nav-icon" />
              <span className="tech-nav-label">Info Requests</span>
            </button>
            <button
              type="button"
              title="Promotions"
              className={`tech-nav-btn ${activeView === 'promotions' ? 'active' : ''}`}
              onClick={() => { setActiveView('promotions'); setSelectedTicket(null); }}
            >
              <Megaphone size={18} className="tech-nav-icon" />
              <span className="tech-nav-label">Promotions</span>
            </button>
            <button
              type="button"
              title="Audit Programs"
              className={`tech-nav-btn ${activeView === 'audit-programs' ? 'active' : ''}`}
              onClick={() => { setActiveView('audit-programs'); setSelectedTicket(null); }}
            >
              <BadgePercent size={18} className="tech-nav-icon" />
              <span className="tech-nav-label">Audit Programs</span>
            </button>
            <button type="button" title="Knowledge Base" className="tech-nav-btn" disabled>
              <Database size={18} className="tech-nav-icon" />
              <span className="tech-nav-label">Knowledge Base</span>
            </button>
            <button
              type="button"
              title="Gemini AI & MCP"
              className={`tech-nav-btn ${activeView === 'gemini' ? 'active' : ''}`}
              onClick={() => setActiveView('gemini')}
            >
              <Sparkles size={18} className="tech-nav-icon" style={{ color: '#60A5FA' }} />
              <span className="tech-nav-label">Gemini AI &amp; MCP</span>
            </button>
            <button
              type="button"
              title="Settings"
              className={`tech-nav-btn ${activeView === 'settings' ? 'active' : ''}`}
              onClick={() => { setActiveView('settings'); setSelectedTicket(null); }}
            >
              <Settings size={18} className="tech-nav-icon" />
              <span className="tech-nav-label">Settings</span>
            </button>
          </nav>
        </div>
      </div>

      <div className="tech-content">
        {activeView === 'quotes' ? (
          <QuoteRequestsPanel />
        ) : activeView === 'promotions' ? (
          <PromotionsPanel />
        ) : activeView === 'audit-programs' ? (
          <AuditProgramsConfig />
        ) : activeView === 'gemini' ? (
          <GeminiAssistantPanel
            tickets={tickets}
            selectedTicket={selectedTicket}
            initialSubTab={geminiInitialSubTab}
            messagesProp={geminiMessages}
            onMessagesChange={setGeminiMessages}
            onDataMutated={() => {
              loadTickets();
              if (selectedTicket?.id) {
                fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => {});
                fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {});
              }
            }}
          />
        ) : activeView === 'settings' ? (
          <SettingsPanel />
        ) : (
          <>
            {loadError && <p style={{ color: '#FCA5A5', marginBottom: '1rem' }}>{loadError}</p>}

            {!selectedTicket ? (
              /* ── Ticket List + KPI Command Strip + Tag Filter Bar ── */
              <div className="ticket-list-view animate-fade-in">
                {(() => {
                  const needsActionCount = tickets.filter((t) => ['Pending', 'Estimated', 'Needs Authorization'].includes(t.status)).length;
                  const inProgressCount = tickets.filter((t) => ['Authorized', 'In Progress'].includes(t.status)).length;
                  const urgentHighCount = tickets.filter((t) => ['Urgent', 'High'].includes(t.priority)).length;
                  const activeValue = tickets
                    .filter((t) => t.status !== 'Cancelled')
                    .reduce((sum, t) => sum + calculateInvoiceTotals(t.invoiceItems).subtotal, 0);
                  const hasActiveFilters = statusTagFilter !== 'ALL' || priorityTagFilter !== 'ALL' || serviceTagFilter !== 'ALL' || search.trim() !== '';

                  return (
                    <>
                      <div className="tech-kpi-strip">
                        <div className="tech-kpi-card">
                          <span className="tech-kpi-label">Total Tickets</span>
                          <strong className="tech-kpi-val">{tickets.length}</strong>
                        </div>
                        <div className="tech-kpi-card accent-orange">
                          <span className="tech-kpi-label">Needs Action</span>
                          <strong className="tech-kpi-val">{needsActionCount}</strong>
                        </div>
                        <div className="tech-kpi-card accent-cobalt">
                          <span className="tech-kpi-label">In Progress</span>
                          <strong className="tech-kpi-val">{inProgressCount}</strong>
                        </div>
                        <div className="tech-kpi-card">
                          <span className="tech-kpi-label">Urgent / High</span>
                          <strong className="tech-kpi-val">{urgentHighCount}</strong>
                        </div>
                        <div className="tech-kpi-card accent-emerald">
                          <span className="tech-kpi-label">Pipeline Billing</span>
                          <strong className="tech-kpi-val">${activeValue.toFixed(0)}</strong>
                        </div>
                      </div>

                      {unmatchedSmsList.length > 0 && (
                        <div className="sms-unmatched-banner animate-fade-in">
                          <div className="flex justify-between items-center flex-wrap gap-2">
                            <strong className="text-xs" style={{ color: '#FB923C', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <Smartphone size={14} /> Unmatched Inbound SMS / MMS ({unmatchedSmsList.length})
                            </strong>
                            <span className="text-xs text-muted">Assign incoming texts from unrecognized numbers to a ticket:</span>
                          </div>
                          {unmatchedSmsList.map((u) => (
                            <div key={u.id} className="sms-unmatched-row">
                              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                                <div className="text-xs font-bold" style={{ color: '#F8FAFC' }}>
                                  {formatPhone(u.from_phone) || u.from_phone}
                                  {Array.isArray(u.media_items) && u.media_items.length > 0 && (
                                    <span className="dev-badge blue" style={{ marginLeft: '0.4rem', fontSize: '0.64rem' }}>
                                      📎 {u.media_items.length} file{u.media_items.length > 1 ? 's' : ''}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-muted truncate">{u.body || '(Media attachment only)'}</div>
                              </div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <select
                                  className="form-input text-xs"
                                  style={{ width: '210px', padding: '0.3rem 0.5rem' }}
                                  value={assignTicketChoice[u.id] || ''}
                                  onChange={(e) => setAssignTicketChoice({ ...assignTicketChoice, [u.id]: e.target.value })}
                                >
                                  <option value="">-- Choose Ticket --</option>
                                  {tickets.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.ticket_code || t.displayId} — {t.client}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="button small-btn"
                                  disabled={assigningSmsId === u.id || !assignTicketChoice[u.id]}
                                  onClick={async () => {
                                    const targetT = tickets.find((t) => t.id === assignTicketChoice[u.id]);
                                    if (!targetT) return;
                                    setAssigningSmsId(u.id);
                                    try {
                                      await assignUnmatchedSmsToTicket(u, targetT);
                                      setUnmatchedSmsList((prev) => prev.filter((item) => item.id !== u.id));
                                      if (selectedTicket?.id === targetT.id) {
                                        fetchTicketEvents(targetT.id).then(setEvents).catch(() => {});
                                        fetchTicketFiles(targetT.id).then(setFiles).catch(() => {});
                                      }
                                    } catch (err) {
                                      alert(err?.message || 'Could not assign SMS to ticket');
                                    } finally {
                                      setAssigningSmsId('');
                                    }
                                  }}
                                >
                                  Assign to Ticket
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="tech-header" style={{ marginBottom: '1rem' }}>
                        <div>
                          <h2 style={{ margin: 0 }}>Service Queue</h2>
                          <p className="text-muted text-xs" style={{ margin: '0.25rem 0 0' }}>
                            Click any ticket card to open its full-page 8-tab workspace.
                          </p>
                        </div>
                        <div className="tech-actions">
                          <div className="client-view-toggle" role="group" aria-label="Service queue view mode">
                            <button
                              type="button"
                              className={`client-view-toggle-btn ${ticketsViewMode === 'cards' ? 'active' : ''}`}
                              onClick={() => changeTicketsViewMode('cards')}
                            >
                              <LayoutGrid size={13} /> Cards
                            </button>
                            <button
                              type="button"
                              className={`client-view-toggle-btn ${ticketsViewMode === 'table' ? 'active' : ''}`}
                              onClick={() => changeTicketsViewMode('table')}
                            >
                              <TableIcon size={13} /> Table
                            </button>
                          </div>
                          <div className="search-bar">
                            <Search size={16} className="search-icon" />
                            <input
                              type="text"
                              placeholder="Search code, client, service, IMEI..."
                              className="form-input tech-search"
                              value={search}
                              onChange={(e) => setSearch(e.target.value)}
                            />
                          </div>
                          <select
                            className="form-input text-xs"
                            style={{ width: '210px', padding: '0.55rem 0.75rem' }}
                            value={serviceTagFilter}
                            onChange={(e) => setServiceTagFilter(e.target.value)}
                          >
                            <option value="ALL">All Service Types</option>
                            {serviceCategories.map((cat) => (
                              <optgroup key={cat.name} label={cat.name}>
                                {cat.items.map((item) => (
                                  <option key={item.id} value={item.id}>{item.title}</option>
                                ))}
                              </optgroup>
                            ))}
                            <option value="other">Other</option>
                          </select>
                        </div>
                      </div>

                      <div className="tech-tag-filter-bar">
                        <div className="tech-filter-group">
                          <span className="tech-filter-caption"><Tag size={12} /> Status:</span>
                          {['ALL', ...STATUS_OPTIONS].map((st) => {
                            const cnt = st === 'ALL' ? tickets.length : tickets.filter((t) => (t.status || 'Pending') === st).length;
                            return (
                              <button
                                key={st}
                                type="button"
                                className={`tech-filter-pill ${statusTagFilter === st ? 'active' : ''}`}
                                onClick={() => setStatusTagFilter(st)}
                              >
                                {st === 'ALL' ? 'All Statuses' : st} <span className="tech-pill-cnt">{cnt}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="tech-filter-group">
                          <span className="tech-filter-caption"><Filter size={12} /> Priority:</span>
                          {['ALL', ...PRIORITY_OPTIONS].map((pr) => (
                            <button
                              key={pr}
                              type="button"
                              className={`tech-filter-pill ${priorityTagFilter === pr ? 'active' : ''}`}
                              onClick={() => setPriorityTagFilter(pr)}
                            >
                              {pr === 'ALL' ? 'All' : pr}
                            </button>
                          ))}
                          {hasActiveFilters && (
                            <button
                              type="button"
                              className="tech-filter-pill clear"
                              onClick={() => {
                                setStatusTagFilter('ALL');
                                setPriorityTagFilter('ALL');
                                setServiceTagFilter('ALL');
                                setSearch('');
                              }}
                            >
                              <X size={12} /> Clear Filters
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  );
                })()}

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
                      <TicketGroup title="Needs Action" items={needsAction} onSelect={setSelectedTicket} accent="#FCA5A5" viewMode={ticketsViewMode} />
                      <TicketGroup title="In Progress" items={inProgress} onSelect={setSelectedTicket} accent="#FB923C" viewMode={ticketsViewMode} />
                      <TicketGroup title="Closed" items={closed} onSelect={setSelectedTicket} defaultOpen={false} accent="#9ca3af" viewMode={ticketsViewMode} />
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
                        <span className={`status-badge ${(selectedTicket.status || 'pending').replace(/ /g, '-').toLowerCase()}`}>
                          {selectedTicket.status}
                        </span>
                        <span className={`priority-badge ${(selectedTicket.priority || 'normal').toLowerCase()}`}>
                          {selectedTicket.priority} Priority
                        </span>
                      </div>
                      <h2 style={{ margin: '0.15rem 0 0', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        {selectedTicket.client} — <span style={{ color: 'var(--text-secondary)' }}>{selectedTicket.service}</span>
                      </h2>
                      {selectedTicket.raw?.converted_from_quote_id && (
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                          📋 Converted from Info Request
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap items-center">
                    {/* Client Sign Auth + Invoice + Summary buttons */}
                    <button
                      type="button"
                      className={`button ${getTicketClientAuthorization(selectedTicket) ? 'secondary' : 'accept-btn'} small-btn flex items-center gap-2`}
                      onClick={() => setShowClientAuthModal(true)}
                      title="Collect client signature on screen (no Client Portal account required)"
                    >
                      <ShieldCheck size={16} />
                      {getTicketClientAuthorization(selectedTicket) ? 'Re-Sign Auth' : 'Client Sign Auth'}
                    </button>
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
                      onClick={() => generateServiceSummaryPrint(selectedTicket, selectedTicket.raw?.summary || '', events, null, files)}
                      title="Print Branded Service Summary"
                    >
                      <Printer size={16} /> Print Summary
                    </button>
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

                {techAuthNotice && (
                  <div
                    className="flex justify-between items-center flex-wrap gap-3 mb-4"
                    style={{
                      padding: '0.75rem 1rem',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.12)',
                      border: '1px solid rgba(52, 211, 153, 0.4)',
                      color: '#34D399',
                      fontSize: '0.85rem',
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <CheckCircle size={16} /> {techAuthNotice}
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        className="button secondary small-btn"
                        onClick={() => generateInvoicePrint(selectedTicket, selectedTicket.raw?.estimate_amount)}
                      >
                        <Printer size={14} /> Print Signed Invoice
                      </button>
                      <button
                        type="button"
                        className="button secondary small-btn"
                        disabled={Boolean(sendingSignedEmailKind)}
                        onClick={() => handleTechSendSignedDocsEmail('invoice')}
                      >
                        <Mail size={14} /> {sendingSignedEmailKind === 'invoice' ? 'Sending...' : 'Email Signed Invoice'}
                      </button>
                      {(selectedTicket.intake?.rawIntake?.objectives || selectedTicket.raw?.intake?.objectives || []).length > 0 && (
                        <>
                          <button
                            type="button"
                            className="button secondary small-btn"
                            onClick={() =>
                              generateConsultingActionPlanPrint(
                                selectedTicket,
                                selectedTicket.intake?.rawIntake?.objectives || selectedTicket.raw?.intake?.objectives || [],
                                selectedTicket.intake?.rawIntake?.resources || selectedTicket.raw?.intake?.resources || []
                              )
                            }
                          >
                            <Printer size={14} /> Print Signed Action Plan
                          </button>
                          <button
                            type="button"
                            className="button secondary small-btn"
                            disabled={Boolean(sendingSignedEmailKind)}
                            onClick={() => handleTechSendSignedDocsEmail('action-plan')}
                          >
                            <Mail size={14} /> {sendingSignedEmailKind === 'action-plan' ? 'Sending...' : 'Email Signed Plan'}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="slog-icon-btn"
                        onClick={() => setTechAuthNotice('')}
                        title="Dismiss"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}

                {/* ── Dedicated Full-Page 8-Tab Navigation Strip ── */}
                {(() => {
                  const parsedLinesCount = parseIntakeData(selectedTicket).lines.length;
                  const objectivesCount = (selectedTicket.intake?.rawIntake?.objectives || selectedTicket.raw?.intake?.objectives || []).length;
                  const credsCount = selectedTicket.intake?.credentials?.length || 0;
                  const workspaceTabs = [
                    { id: 'overview', label: 'Overview & Contact', icon: User, count: null },
                    { id: 'devices', label: 'Devices & Intake', icon: Smartphone, count: parsedLinesCount },
                    { id: 'objectives', label: 'Objectives & Plan', icon: Layers, count: objectivesCount },
                    { id: 'log', label: 'Service Log', icon: ClipboardList, count: events.length },
                    { id: 'credentials', label: 'Credentials', icon: Shield, count: credsCount },
                    { id: 'files', label: 'Files', icon: Paperclip, count: files.length },
                    { id: 'invoice', label: 'Invoice & Schedule', icon: ReceiptText, count: invoiceFormItems.length },
                    { id: 'chat', label: 'Client Messages', icon: MessageSquare, count: messages.length },
                  ];

                  return (
                    <div className="tech-workspace-tabs" role="tablist" aria-label="Ticket workspace sections">
                      {workspaceTabs.map((tab) => {
                        const TabIcon = tab.icon;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={ticketTab === tab.id}
                            className={`tech-tab-btn ${ticketTab === tab.id ? 'active' : ''}`}
                            onClick={() => setTicketTab(tab.id)}
                          >
                            <TabIcon size={15} />
                            <span>{tab.label}</span>
                            {tab.count !== null && (
                              <span className="tech-tab-count">{tab.count}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}

                <div className="ticket-detail-grid mt-4">
                  {/* Tab 1: Overview & Contact */}
                  {ticketTab === 'overview' && (
                    <>
                  {(() => {
                    const isAuditTicket =
                      selectedTicket.rawService === 'cost-saving-audit' ||
                      selectedTicket.raw?.service === 'cost-saving-audit' ||
                      selectedTicket.raw?.job_type === 'cost-saving-audit' ||
                      Boolean(
                        selectedTicket.intake?.rawIntake?.auditAnswers ||
                        selectedTicket.intake?.rawIntake?.breakdown ||
                        selectedTicket.raw?.intake?.auditAnswers ||
                        selectedTicket.raw?.intake?.breakdown
                      );
                    if (!isAuditTicket) return null;
                    return (
                      <div className="detail-panel glass-panel span-3">
                        <ClientAuditReportView record={selectedTicket} forceUnlocked />
                      </div>
                    );
                  })()}
                  {(() => {
                    const scheduledMeetings = events.filter((e) => isScheduledEventType(e.event_type));
                    if (scheduledMeetings.length === 0) return null;
                    return (
                      <div className="detail-panel glass-panel span-3">
                        <ClientMeetingsCard meetings={scheduledMeetings} />
                      </div>
                    );
                  })()}
                  {/* Column 1: Client Info (Fully Editable + Address, SNAP/Medicaid, Hardship, Child Info) */}
                  <div className="detail-panel glass-panel">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-emerald-400" style={{ margin: 0 }}>
                        <User size={18} className="panel-icon" /> Client Contact
                      </h3>
                      {!editingClient && (
                        <button type="button" onClick={startEditClient} className="button secondary small-btn">
                          <Pencil size={12} /> Edit
                        </button>
                      )}
                    </div>

                    {!editingClient ? (
                      (() => {
                        const parsed = parseIntakeData(selectedTicket);
                        const snapVal = selectedTicket.raw?.snap_medicaid;
                        const hardshipReq = Boolean(selectedTicket.raw?.hardship_financing);
                        const hardshipDetails = selectedTicket.raw?.hardship_details;
                        const addressVal = selectedTicket.address || selectedTicket.raw?.address;

                        return (
                          <div
                            className="info-list"
                            style={{ cursor: 'pointer' }}
                            title="Click to edit client contact & portal login info"
                            onClick={(e) => {
                              if (e.target.closest('button, a, input, select')) return;
                              startEditClient();
                            }}
                          >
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
                            <div className="info-item">
                              <label>Physical Address</label>
                              <p className="text-sm">{addressVal || <span className="text-muted">Not provided</span>}</p>
                            </div>

                            {/* SNAP / Medicaid & Hardship Badges */}
                            <div className="meta-badges-row">
                              <span
                                className={`dev-badge ${snapVal === 'yes' ? 'emerald' : ''}`}
                                title="SNAP / Medicaid Eligibility"
                              >
                                SNAP / Medicaid: {snapVal === 'yes' ? 'Eligible (Yes)' : snapVal === 'no' ? 'No' : 'Not Specified'}
                              </span>
                              <span
                                className={`dev-badge ${hardshipReq ? 'amber' : ''}`}
                                title="Hardship Consideration"
                              >
                                Hardship: {hardshipReq ? 'Requested' : 'No'}
                              </span>
                              {(() => {
                                const np = getTicketNotificationPrefs(selectedTicket);
                                const smsState = getTicketSmsConsent(selectedTicket, clientProfile);
                                return (
                                  <>
                                    <span
                                      className={`dev-badge ${np.emailClientAuthorized ? 'blue' : ''}`}
                                      title="Client Email Notification Authorization"
                                    >
                                      Email Alerts: {np.emailClientAuthorized ? 'Authorized' : 'Chat Default Only'}
                                    </span>
                                    <span
                                      className={`dev-badge ${smsState.optedOut ? 'danger' : smsState.authorized ? 'emerald' : ''}`}
                                      title="Client SMS/MMS Consent Status"
                                    >
                                      SMS Alerts: {smsState.optedOut ? 'Opted Out (STOP)' : smsState.authorized ? `Authorized (${smsState.methodLabel})` : 'Not Authorized'}
                                    </span>
                                    {!smsState.optedOut && (
                                      <button
                                        type="button"
                                        className="slog-mini-btn"
                                        onClick={() => setShowSmsConsentModal(true)}
                                      >
                                        <Smartphone size={11} /> {smsState.authorized ? 'Manage SMS Consent' : 'Record Verbal SMS Consent'}
                                      </button>
                                    )}
                                  </>
                                );
                              })()}
                            </div>

                            {(() => {
                              const portalAccess =
                                selectedTicket.intake?.portalAccess ||
                                selectedTicket.intake?.rawIntake?.portalAccess ||
                                selectedTicket.raw?.intake?.portalAccess ||
                                {};
                              const showPortalBox = Boolean(
                                portalAccess.includeOnReports ||
                                  selectedTicket.magicLinkRequested ||
                                  portalAccess.portalPassword
                              );
                              if (!showPortalBox) return null;

                              const origin =
                                typeof window !== 'undefined' && window.location?.origin
                                  ? window.location.origin
                                  : 'https://6th-sense-personal.vercel.app';
                              const tCode = selectedTicket.ticket_code || selectedTicket.displayId || '';
                              const cEmail = portalAccess.portalEmail || selectedTicket.email || '';
                              const defaultMagic = `${origin}/portal?${[
                                tCode ? `code=${encodeURIComponent(tCode)}` : '',
                                cEmail ? `email=${encodeURIComponent(cEmail)}` : '',
                              ]
                                .filter(Boolean)
                                .join('&')}`;
                              const magicUrl = portalAccess.magicLinkUrl || defaultMagic;

                              return (
                                <div className="client-child-card" style={{ borderColor: 'rgba(249, 115, 22,0.35)', background: 'rgba(249, 115, 22,0.06)' }}>
                                  <div className="flex justify-between items-center mb-1">
                                    <span className="client-child-card-title" style={{ color: 'var(--primary)' }}>
                                      Client Portal Access {portalAccess.includeOnReports ? '(Included on Reports)' : ''}
                                    </span>
                                  </div>
                                  {portalAccess.authMethod === 'email_password' ? (
                                    <div className="text-xs flex flex-col gap-1">
                                      <div>Email: <strong className="monospace">{cEmail || '—'}</strong></div>
                                      <div className="flex items-center gap-2">
                                        <span>Password: <strong className="monospace">{portalAccess.portalPassword ? (showPortalPassword ? portalAccess.portalPassword : '••••••••') : 'Registered (not stored)'}</strong></span>
                                        {portalAccess.portalPassword && (
                                          <button
                                            type="button"
                                            className="slog-mini-btn"
                                            onClick={() => setShowPortalPassword((v) => !v)}
                                          >
                                            {showPortalPassword ? <EyeOff size={10} /> : <Eye size={10} />}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-xs flex items-center justify-between gap-2 flex-wrap">
                                      <a href={magicUrl} target="_blank" rel="noreferrer" className="text-primary underline truncate" style={{ maxWidth: '240px' }} title={magicUrl}>
                                        {magicUrl}
                                      </a>
                                      <button
                                        type="button"
                                        className="slog-mini-btn"
                                        onClick={() => handleCopyText(magicUrl, 'portal-magic-link')}
                                      >
                                        {copiedFieldId === 'portal-magic-link' ? <Check size={10} /> : <Copy size={10} />} Copy Link
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {hardshipReq && hardshipDetails && (
                              <div className="client-hardship-box">
                                <strong style={{ display: 'block', fontSize: '0.7rem', textTransform: 'uppercase', marginBottom: '0.2rem' }}>
                                  Hardship Consideration Details
                                </strong>
                                {hardshipDetails}
                              </div>
                            )}

                            {/* Parental-Managed Child Information */}
                            {parsed.childInfo.length > 0 && (
                              <div className="client-child-card">
                                <div className="client-child-card-title">
                                  Parental-Managed Child Info
                                </div>
                                {parsed.childInfo.map((c, ci) => {
                                  const age = calculateAgeFromDob(c.dob);
                                  return (
                                    <div key={ci} style={{ marginBottom: ci < parsed.childInfo.length - 1 ? '0.5rem' : 0 }}>
                                      <div style={{ fontWeight: 700, color: '#F8FAFC' }}>
                                        {c.name || 'Child'}{c.deviceLabel ? ` — ${c.deviceLabel}` : ''}
                                      </div>
                                      <div className="text-xs text-muted">
                                        {c.dob ? `DOB: ${c.dob}${age !== null ? ` (Age ${age})` : ''}` : 'DOB: —'}
                                      </div>
                                      {c.email && (
                                        <div className="text-xs" style={{ color: '#F8FAFC' }}>ID/Email: {c.email}</div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <form onSubmit={handleSaveClient} className="animate-fade-in">
                        <div className="flex flex-col gap-3">
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Name</label>
                            <input
                              type="text"
                              className="form-input text-xs"
                              required
                              value={clientForm.name || ''}
                              onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Phone</label>
                            <input
                              type="text"
                              className="form-input text-xs"
                              value={clientForm.phone || ''}
                              onChange={(e) => setClientForm({ ...clientForm, phone: formatPhone(e.target.value) })}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Email</label>
                            <input
                              type="email"
                              className="form-input text-xs"
                              required
                              value={clientForm.email || ''}
                              onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Physical Address</label>
                            <input
                              type="text"
                              className="form-input text-xs"
                              placeholder="123 Main St, City, State ZIP"
                              value={clientForm.address || ''}
                              onChange={(e) => setClientForm({ ...clientForm, address: e.target.value })}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">SNAP / Medicaid Eligible</label>
                            <select
                              className="form-input text-xs"
                              value={clientForm.snapMedicaid || ''}
                              onChange={(e) => setClientForm({ ...clientForm, snapMedicaid: e.target.value })}
                            >
                              <option value="">Not Specified</option>
                              <option value="yes">Yes</option>
                              <option value="no">No</option>
                            </select>
                          </div>
                          <label className="checkbox-label text-xs" style={{ gap: '0.45rem' }}>
                            <input
                              type="checkbox"
                              checked={!!clientForm.hardshipFinancing}
                              onChange={(e) => setClientForm({ ...clientForm, hardshipFinancing: e.target.checked })}
                              style={{ width: '15px', height: '15px' }}
                            />
                            <span>Requesting Hardship Consideration</span>
                          </label>
                          <label className="checkbox-label text-xs" style={{ gap: '0.45rem' }}>
                            <input
                              type="checkbox"
                              checked={!!clientForm.emailClientAuthorized}
                              onChange={(e) => setClientForm({ ...clientForm, emailClientAuthorized: e.target.checked })}
                              style={{ width: '15px', height: '15px' }}
                            />
                            <span>Client Email Notifications Authorized</span>
                          </label>

                          {/* Client Portal Access / Magic Link vs Email & Password for Reports */}
                          <div style={{ borderTop: '1px dashed rgba(200, 194, 184, 0.14)', paddingTop: '0.6rem' }}>
                            <label className="checkbox-label text-xs" style={{ gap: '0.45rem', marginBottom: '0.45rem' }}>
                              <input
                                type="checkbox"
                                checked={!!clientForm.portalAccess?.includeOnReports}
                                onChange={(e) =>
                                  setClientForm({
                                    ...clientForm,
                                    portalAccess: {
                                      ...(clientForm.portalAccess || {}),
                                      includeOnReports: e.target.checked,
                                    },
                                  })
                                }
                                style={{ width: '15px', height: '15px' }}
                              />
                              <span>Include Client Portal Access on Client Info &amp; Printed Reports</span>
                            </label>
                            {clientForm.portalAccess?.includeOnReports && (
                              <div className="flex flex-col gap-2 mt-1">
                                <select
                                  className="form-input text-xs"
                                  value={clientForm.portalAccess?.authMethod || 'magic_link'}
                                  onChange={(e) =>
                                    setClientForm({
                                      ...clientForm,
                                      portalAccess: {
                                        ...(clientForm.portalAccess || {}),
                                        authMethod: e.target.value,
                                      },
                                    })
                                  }
                                >
                                  <option value="magic_link">Magic Link (Direct Ticket Link)</option>
                                  <option value="email_password">Email &amp; Password Registration</option>
                                </select>
                                {clientForm.portalAccess?.authMethod === 'email_password' ? (
                                  <>
                                    <input
                                      type="email"
                                      className="form-input text-xs"
                                      placeholder="Portal Login Email"
                                      value={clientForm.portalAccess?.portalEmail || ''}
                                      onChange={(e) =>
                                        setClientForm({
                                          ...clientForm,
                                          portalAccess: {
                                            ...(clientForm.portalAccess || {}),
                                            portalEmail: e.target.value,
                                          },
                                        })
                                      }
                                    />
                                    <input
                                      type="text"
                                      className="form-input text-xs monospace"
                                      placeholder="Client Password (optional for report)"
                                      value={clientForm.portalAccess?.portalPassword || ''}
                                      onChange={(e) =>
                                        setClientForm({
                                          ...clientForm,
                                          portalAccess: {
                                            ...(clientForm.portalAccess || {}),
                                            portalPassword: e.target.value,
                                          },
                                        })
                                      }
                                    />
                                  </>
                                ) : (
                                  <input
                                    type="url"
                                    className="form-input text-xs"
                                    placeholder="Custom Magic Link URL (leave blank for automatic ticket link)"
                                    value={clientForm.portalAccess?.magicLinkUrl || ''}
                                    onChange={(e) =>
                                      setClientForm({
                                        ...clientForm,
                                        portalAccess: {
                                          ...(clientForm.portalAccess || {}),
                                          magicLinkUrl: e.target.value,
                                        },
                                      })
                                    }
                                  />
                                )}
                              </div>
                            )}
                          </div>
                          {clientForm.hardshipFinancing && (
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label text-xs">Hardship Details</label>
                              <textarea
                                className="form-input text-xs"
                                rows={2}
                                value={clientForm.hardshipDetails || ''}
                                onChange={(e) => setClientForm({ ...clientForm, hardshipDetails: e.target.value })}
                              />
                            </div>
                          )}

                          {/* Child Info Editor */}
                          <div style={{ borderTop: '1px dashed rgba(200, 194, 184, 0.14)', paddingTop: '0.6rem' }}>
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-xs font-bold" style={{ color: '#C084FC' }}>Child Info (Parental Managed)</span>
                              <button
                                type="button"
                                className="slog-mini-btn"
                                onClick={() => setClientForm({
                                  ...clientForm,
                                  childInfo: [...(clientForm.childInfo || []), { name: '', dob: '', email: '' }],
                                })}
                              >
                                + Add Child
                              </button>
                            </div>
                            {(clientForm.childInfo || []).map((child, ci) => (
                              <div key={ci} className="client-child-card" style={{ marginTop: '0.4rem' }}>
                                <div className="flex justify-between items-center mb-1">
                                  <span className="text-xs font-bold">Child #{ci + 1}</span>
                                  <button
                                    type="button"
                                    className="slog-icon-btn danger"
                                    style={{ width: '22px', height: '22px' }}
                                    onClick={() => setClientForm({
                                      ...clientForm,
                                      childInfo: clientForm.childInfo.filter((_, idx) => idx !== ci),
                                    })}
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  className="form-input text-xs mb-1"
                                  placeholder="Child's Full Name"
                                  value={child.name || ''}
                                  onChange={(e) => {
                                    const next = [...clientForm.childInfo];
                                    next[ci] = { ...next[ci], name: e.target.value };
                                    setClientForm({ ...clientForm, childInfo: next });
                                  }}
                                />
                                <input
                                  type="date"
                                  className="form-input text-xs mb-1"
                                  value={child.dob || ''}
                                  onChange={(e) => {
                                    const next = [...clientForm.childInfo];
                                    next[ci] = { ...next[ci], dob: e.target.value };
                                    setClientForm({ ...clientForm, childInfo: next });
                                  }}
                                />
                                <input
                                  type="text"
                                  className="form-input text-xs"
                                  placeholder="Child's Email / ID"
                                  value={child.email || ''}
                                  onChange={(e) => {
                                    const next = [...clientForm.childInfo];
                                    next[ci] = { ...next[ci], email: e.target.value };
                                    setClientForm({ ...clientForm, childInfo: next });
                                  }}
                                />
                              </div>
                            ))}
                          </div>

                          <div className="flex gap-2 mt-2">
                            <button type="submit" className="button small-btn" disabled={savingClient}>
                              {savingClient ? 'Saving...' : 'Save'}
                            </button>
                            <button type="button" className="button secondary small-btn" onClick={() => setEditingClient(false)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Column 2: Device Details Summary */}
                  <div className="detail-panel glass-panel">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-emerald-400" style={{ margin: 0 }}>
                        {(() => {
                          const dt = selectedTicket.intake.deviceType;
                          if (dt === 'Laptop') return <Laptop size={18} className="panel-icon" />;
                          if (dt === 'Desktop') return <Monitor size={18} className="panel-icon" />;
                          if (dt === 'Tablet') return <Tablet size={18} className="panel-icon" />;
                          if (dt === 'Other') return <Cpu size={18} className="panel-icon" />;
                          return <Smartphone size={18} className="panel-icon" />;
                        })()} Device Data
                      </h3>
                      {!editingIntake && (
                        <button
                          type="button"
                          onClick={() => {
                            startEditIntake();
                            setTicketTab('devices');
                          }}
                          className="button secondary small-btn"
                        >
                          <Pencil size={12}/> Edit Inventory
                        </button>
                      )}
                    </div>
                    {!editingIntake ? (
                      (() => {
                        const parsed = parseIntakeData(selectedTicket);
                        if (parsed.lines.length === 0) {
                          return (
                            <div className="info-list">
                              <div className="info-item">
                                <label>Devices Attached</label>
                                <p className="text-sm text-muted">No devices attached (Consulting / Custom)</p>
                              </div>
                            </div>
                          );
                        }
                        const primary = parsed.lines[0] || {};
                        const isComp = isComputerDeviceType(primary.type);
                        return (
                          <div
                            className="info-list"
                            style={{ cursor: 'pointer' }}
                            title="Click to edit devices & intake inventory"
                            onClick={() => {
                              startEditIntake();
                              setTicketTab('devices');
                            }}
                          >
                            <div className="info-item">
                              <label>Type / Brand / Model</label>
                              <p>
                                {primary.type || selectedTicket.intake.deviceType || '—'}{' '}
                                {[primary.brand || selectedTicket.intake.brand, primary.model].filter(Boolean).join(' ')}
                              </p>
                            </div>
                            <div className="info-item">
                              <label>Operating System</label>
                              <p>{primary.os || selectedTicket.intake.os || '—'}</p>
                            </div>
                            {isComp ? (
                              <div className="info-item">
                                <label>CPU / RAM / Storage</label>
                                <p className="text-sm">
                                  {[primary.cpu, primary.ram, primary.storage].filter(Boolean).join(' • ') || 'See Inventory Below'}
                                </p>
                              </div>
                            ) : (
                              <div className="info-item">
                                <label>Carrier / Provider</label>
                                <p>{primary.provider || selectedTicket.intake.provider || 'N/A'}</p>
                              </div>
                            )}
                            {parsed.lines.length > 1 && (
                              <div className="info-item">
                                <label>Total Devices / Lines</label>
                                <p className="text-sm" style={{ color: 'var(--primary)' }}>{parsed.lines.length} devices/lines on ticket</p>
                              </div>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <p className="text-muted text-sm">Editing intake inventory below...</p>
                    )}
                  </div>

                  {/* Column 3: Service Meta (Editable Service Type, Status, Authorization Status, Priority) */}
                  <div className="detail-panel glass-panel">
                    <h3 className="text-emerald-400"><Tag size={18} className="panel-icon" /> Service Meta</h3>
                    <div className="info-list mt-4">
                      <div className="info-item">
                        <label>Service Type / Category</label>
                        <select
                          className="form-input text-xs"
                          style={{ color: 'var(--primary)', fontWeight: 700, padding: '0.45rem 0.65rem' }}
                          value={selectedTicket.rawService || ''}
                          onChange={onServiceTypeChange}
                        >
                          <option value="">Select Service Type...</option>
                          {serviceCategories.map((cat) => (
                            <optgroup key={cat.name} label={cat.name}>
                              {cat.items.map((item) => (
                                <option key={item.id} value={item.id}>{item.title}</option>
                              ))}
                            </optgroup>
                          ))}
                          <option value="other">Other</option>
                          {selectedTicket.rawService &&
                            !serviceCategories.some((c) => c.items.some((i) => i.id === selectedTicket.rawService)) &&
                            selectedTicket.rawService !== 'other' && (
                              <option value={selectedTicket.rawService}>{formatJobType(selectedTicket.rawService)}</option>
                            )}
                        </select>
                      </div>

                      <div className="info-item">
                        <label>Ticket Status</label>
                        <select
                          className={`select-badge status-${(selectedTicket.status || 'pending').toLowerCase().replace(/ /g, '-')}`}
                          value={selectedTicket.status}
                          onChange={onStatusChange}
                          style={{ width: '100%' }}
                        >
                          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>

                      <div className="info-item">
                        <label>Authorization Status</label>
                        {(() => {
                          const authStatus = getAuthorizationStatus(selectedTicket);
                          const authSlug = authStatus.toLowerCase().replace(/ /g, '-');
                          const clientAuth = getTicketClientAuthorization(selectedTicket);
                          return (
                            <div>
                              <select
                                className={`form-input text-xs auth-badge ${authSlug}`}
                                value={authStatus}
                                onChange={onAuthorizationChange}
                                style={{ width: '100%', padding: '0.4rem 0.65rem', cursor: 'pointer' }}
                              >
                                {AUTHORIZATION_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                              {clientAuth ? (
                                <div className="text-xs" style={{ marginTop: '0.35rem', color: '#34D399' }}>
                                  <div>
                                    ✔ Digitally Signed by <strong>{clientAuth.signedBy}</strong>
                                  </div>
                                  <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                                    {formatAuthorizationDateTime(clientAuth.signedAt)} · {clientAuth.authorizationId}
                                  </div>
                                  {clientAuth.signatureType === 'drawn' && clientAuth.signatureDataUrl && (
                                    <img
                                      src={clientAuth.signatureDataUrl}
                                      alt="Client digital signature"
                                      style={{
                                        marginTop: '0.35rem',
                                        maxHeight: '38px',
                                        maxWidth: '160px',
                                        background: '#ffffff',
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        border: '1px solid rgba(148, 163, 184, 0.35)',
                                        objectFit: 'contain',
                                      }}
                                    />
                                  )}
                                </div>
                              ) : selectedTicket.acceptedAt && (
                                <div className="text-xs text-muted" style={{ marginTop: '0.25rem' }}>
                                  Authorized: {new Date(selectedTicket.acceptedAt).toLocaleDateString()}
                                </div>
                              )}
                              <button
                                type="button"
                                className={`button ${clientAuth ? 'secondary' : 'accept-btn'} small-btn mt-2`}
                                style={{ width: '100%', justifyContent: 'center', fontSize: '0.73rem' }}
                                onClick={() => setShowClientAuthModal(true)}
                              >
                                <PenTool size={12} />{' '}
                                {clientAuth
                                  ? 'Collect New Client Signature'
                                  : 'Collect Client Signature (No Portal Account)'}
                              </button>
                              {clientAuth && (
                                <div className="flex gap-1 mt-1" style={{ flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    className="slog-mini-btn"
                                    style={{ flex: '1 1 48%', justifyContent: 'center' }}
                                    disabled={Boolean(sendingSignedEmailKind)}
                                    onClick={() => handleTechSendSignedDocsEmail('invoice')}
                                  >
                                    <Mail size={10} /> Email Invoice
                                  </button>
                                  <button
                                    type="button"
                                    className="slog-mini-btn"
                                    style={{ flex: '1 1 48%', justifyContent: 'center' }}
                                    disabled={Boolean(sendingSignedEmailKind)}
                                    onClick={() => handleTechSendSignedDocsEmail('action-plan')}
                                  >
                                    <Mail size={10} /> Email Plan
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      <div className="info-item">
                        <label>Priority</label>
                        <select
                          className={`select-badge priority-${(selectedTicket.priority || 'normal').toLowerCase()}`}
                          value={selectedTicket.priority}
                          onChange={onPriorityChange}
                          style={{ width: '100%' }}
                        >
                          {PRIORITY_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </div>

                      <div className="info-item">
                        <label>Submission Date</label>
                        <p className="text-sm">{selectedTicket.date}</p>
                      </div>
                      <div className="info-item">
                        <label>Invoice Status</label>
                        <p className="text-sm font-semibold text-emerald-400">{selectedTicket.invoiceStatus || 'Draft / Estimate'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Overview Scheduled Meetings & Consults Summary */}
                  {(() => {
                    const scheduled = events.filter((ev) => isScheduledEventType(ev.event_type));
                    const parsedOverview = parseIntakeData(selectedTicket);
                    return (
                      <div className="detail-panel glass-panel span-3">
                        <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                          <h3 className="text-emerald-400 m-0" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Calendar size={18} className="panel-icon" /> Scheduled Meetings &amp; Consults ({scheduled.length})
                          </h3>
                          <button type="button" className="button secondary small-btn" onClick={() => setTicketTab('log')}>
                            Open Service Log
                          </button>
                        </div>
                        {scheduled.length === 0 ? (
                          <p className="text-muted text-xs" style={{ margin: 0 }}>
                            No Meeting or Consult events scheduled yet. Use the Service Log tab to schedule with auto-calendar invites.
                          </p>
                        ) : (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
                            {scheduled.map((ev) => {
                              const m = ev.metadata || {};
                              const dtDisp = m.scheduledDateTime ? String(m.scheduledDateTime).replace('T', ' ') : [m.entryDate, m.entryTime].filter(Boolean).join(' ');
                              return (
                                <div key={ev.id} style={{ background: 'rgba(8,11,18,0.68)', border: '1px solid rgba(191,219,254,0.16)', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
                                  <div className="flex justify-between items-center gap-2 mb-1">
                                    <span className="dev-badge blue" style={{ fontSize: '0.68rem' }}>{ev.event_type}</span>
                                    <span className={`dev-badge ${m.meetingStatus === 'Canceled' ? 'danger' : m.meetingStatus === 'Tentative' || m.meetingStatus === 'Moved' ? 'orange' : 'emerald'}`} style={{ fontSize: '0.68rem' }}>
                                      {m.meetingStatus || 'Confirmed'}
                                    </span>
                                  </div>
                                  <div className="font-semibold text-sm" style={{ color: '#F8FAFC' }}>
                                    {m.meetingTitle || m.topic || `${ev.event_type} Session`}
                                  </div>
                                  <div className="text-xs text-muted" style={{ marginTop: '0.25rem' }}>
                                    {dtDisp || 'Date TBD'}{m.durationMinutes ? ` · ${m.durationMinutes}m` : ''}{m.location ? ` · ${m.location}` : ''}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {parsedOverview.cleanNotes && (
                          <div className="mt-4">
                            <div className="intake-group-title">Client Request Summary</div>
                            <div className="intake-notes-card">{parsedOverview.cleanNotes}</div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                    </>
                  )}

                  {/* Tab 2: Devices & Comprehensive Intake */}
                  {ticketTab === 'devices' && (
                  <div className="detail-panel glass-panel span-3">
                    {(() => {
                      const parsed = parseIntakeData(selectedTicket);

                      if (editingIntake) {
                        const hasMobileLine = (intakeForm.lines || []).some((l) => isMobileDeviceType(l.type));
                        return (
                          <form onSubmit={handleSaveIntake} className="animate-fade-in">
                            <div className="flex justify-between items-center mb-4">
                              <h4 className="flex items-center gap-2 m-0 text-muted uppercase tracking-widest text-xs font-bold">
                                <Pencil size={15} /> Edit Device Inventory &amp; Intake Details
                              </h4>
                              <div className="flex gap-2">
                                <button type="submit" className="button small-btn" disabled={savingIntake}>{savingIntake ? 'Saving...' : 'Save Changes'}</button>
                                <button type="button" className="button secondary small-btn" onClick={() => setEditingIntake(false)}>Cancel</button>
                              </div>
                            </div>

                            <DeviceLineEditor
                              lines={intakeForm.lines || []}
                              onChange={(nextLines) => setIntakeForm({ ...intakeForm, lines: nextLines })}
                              title="Devices & Lines"
                              subtitle="Changing device type dynamically switches between Mobile (IMEI/ICCID/Carrier) and Computer (CPU/GPU/RAM/Storage/Ports/Networking) fields."
                            />

                            {hasMobileLine && (
                              <div className="form-group mt-4">
                                <label className="form-label text-xs">Eligible for Carrier Unlock?</label>
                                <select
                                  className="form-input text-sm"
                                  style={{ maxWidth: '240px' }}
                                  value={intakeForm.eligibleForUnlock || 'unsure'}
                                  onChange={(e) => setIntakeForm({ ...intakeForm, eligibleForUnlock: e.target.value })}
                                >
                                  <option value="yes">Yes</option>
                                  <option value="no">No</option>
                                  <option value="unsure">Unsure</option>
                                </select>
                              </div>
                            )}

                            <div className="form-group mt-3">
                              <label className="form-label text-xs">Client Remarks &amp; Notes</label>
                              <textarea
                                className="form-input text-sm"
                                rows="3"
                                value={intakeForm.notes || ''}
                                onChange={(e) => setIntakeForm({ ...intakeForm, notes: e.target.value })}
                              />
                            </div>
                            <div className="flex gap-2 mt-4 justify-end">
                              <button type="submit" className="button" disabled={savingIntake}>{savingIntake ? 'Saving...' : 'Save Changes'}</button>
                              <button type="button" className="button secondary" onClick={() => setEditingIntake(false)}>Cancel</button>
                            </div>
                          </form>
                        );
                      }

                      const hasMobileLine = parsed.lines.some((l) => isMobileDeviceType(l.type));

                      return (
                        <div>
                          <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                            <div className="flex items-center gap-3 flex-wrap">
                              <h4 className="flex items-center gap-2 m-0 text-muted uppercase tracking-widest text-xs font-bold">
                                <ClipboardList size={16} /> Comprehensive Intake &amp; Device Inventory
                              </h4>
                              {hasMobileLine && parsed.eligibleForUnlock !== undefined && (
                                <span className="dev-badge blue">
                                  Unlock Eligible: {parsed.eligibleForUnlock === true || parsed.eligibleForUnlock === 'yes' ? 'Yes' : parsed.eligibleForUnlock === false || parsed.eligibleForUnlock === 'no' ? 'No' : 'Unsure'}
                                </span>
                              )}
                            </div>
                            <button type="button" onClick={startEditIntake} className="button secondary small-btn flex items-center gap-1.5 text-xs">
                              <Pencil size={13} /> Edit Intake
                            </button>
                          </div>

                          <div
                            style={{ cursor: 'pointer' }}
                            title="Click to edit devices"
                            onClick={(e) => {
                              if (e.target.closest('button, a, input, select')) return;
                              startEditIntake();
                            }}
                          >
                            <DeviceLineDisplay
                              lines={parsed.lines}
                              copiedFieldId={copiedFieldId}
                              onCopy={handleCopyText}
                              emptyText="No devices attached to this consulting/custom ticket."
                            />
                          </div>

                          {/* Porting Details Card if present */}
                          {parsed.portingDetails && (
                            <div className="intake-device-card" style={{ marginTop: '1rem', borderColor: 'rgba(59, 130, 246, 0.3)', background: 'rgba(59, 130, 246, 0.05)' }}>
                              <div className="intake-group-title" style={{ color: '#60A5FA' }}>Number Porting Information</div>
                              <div className="text-xs leading-relaxed text-gray-300 font-mono whitespace-pre-wrap">{parsed.portingDetails}</div>
                            </div>
                          )}

                          {/* Audit Report Card if present */}
                          {(() => {
                            const isAuditTicket =
                              selectedTicket.rawService === 'cost-saving-audit' ||
                              selectedTicket.raw?.service === 'cost-saving-audit' ||
                              selectedTicket.raw?.job_type === 'cost-saving-audit' ||
                              Boolean(
                                selectedTicket.intake?.rawIntake?.auditAnswers ||
                                selectedTicket.intake?.rawIntake?.breakdown ||
                                selectedTicket.raw?.intake?.auditAnswers ||
                                selectedTicket.raw?.intake?.breakdown
                              );
                            if (!parsed.auditDetails && !isAuditTicket) return null;
                            return (
                              <div className="intake-device-card" style={{ marginTop: '1rem', borderColor: 'rgba(52, 211, 153, 0.3)', background: 'rgba(15, 23, 42, 0.36)' }}>
                                <ClientAuditReportView record={selectedTicket} forceUnlocked />
                              </div>
                            );
                          })()}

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
                  )}

                  {/* Tab 3: Objectives & Plan */}
                  {ticketTab === 'objectives' && (
                  <ConsultingObjectivesPanel
                    ticket={selectedTicket}
                    events={events}
                    ticketFiles={files}
                    previousTickets={tickets.filter(
                      (t) =>
                        t.id !== selectedTicket.id &&
                        selectedTicket.email &&
                        (t.email || '').toLowerCase() === (selectedTicket.email || '').toLowerCase()
                    )}
                    onSave={handleSaveConsultingPlan}
                    onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
                    onFilesChanged={() => fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {})}
                    onPreviewFile={(fileObj) => setPreviewFile(fileObj)}
                    onChatMessageSent={(msgRow) => {
                      if (!msgRow) return;
                      const mapped = mapDbMessage(msgRow);
                      setMessages((prev) => (prev.some((x) => x.id === mapped.id) ? prev : [...prev, mapped]));
                    }}
                  />
                  )}

                  {/* Tab 5: Credentials & Account Access */}
                  {ticketTab === 'credentials' && (
                  <div className="detail-panel glass-panel span-3">
                    <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                      <h3 className="text-amber-400 m-0" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Shield size={18} className="panel-icon" /> Credentials &amp; Account Access
                        <span className="dev-badge">{selectedTicket.intake?.credentials?.length || 0}</span>
                      </h3>
                      <div className="flex gap-2 flex-wrap">
                        {!editingCreds ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowCredSecrets((v) => !v)}
                              className="button secondary small-btn"
                              title={showCredSecrets ? 'Mask passwords & PINs' : 'Reveal passwords & PINs'}
                            >
                              {showCredSecrets ? <EyeOff size={12} /> : <Eye size={12} />}
                              {showCredSecrets ? 'Hide Secrets' : 'Show Secrets'}
                            </button>
                            {(selectedTicket.intake?.credentials?.length || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  exportCredentialsPasswordManagerCsv(
                                    selectedTicket.intake.credentials,
                                    `${selectedTicket.ticket_code || selectedTicket.displayId || 'Ticket'}_Credentials.csv`
                                  )
                                }
                                className="button secondary small-btn"
                                title="Download CSV for importing into Chrome, Bitwarden, 1Password, or Apple Passwords"
                              >
                                <Download size={12} /> Download CSV
                              </button>
                            )}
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
                      <form onSubmit={handleAddNewCred} className="mb-4 p-3 glass-panel animate-fade-in" style={{ background: 'rgba(249, 115, 22,0.06)', border: '1px solid rgba(249, 115, 22,0.25)', borderRadius: '8px' }}>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-bold text-primary">Add New Credential</span>
                          <button type="button" onClick={() => setShowAddCredModal(false)} className="text-muted hover:text-white"><X size={14}/></button>
                        </div>

                        <div className="form-group mb-2">
                          <label className="form-label text-xs">Credential Category</label>
                          <select
                            className="form-input text-xs"
                            value={isFinancialCredential(newCredItem) ? 'Financial' : 'Standard'}
                            onChange={(e) => {
                              if (e.target.value === 'Financial') {
                                setNewCredItem(createEmptyFinancialCredential('Bank Account'));
                              } else {
                                setNewCredItem({
                                  type: 'Device Account',
                                  accountStatus: 'New',
                                  accountName: '',
                                  username: '',
                                  password: '',
                                  notes: '',
                                  requires2FA: false,
                                  targetDevice: 'all',
                                });
                              }
                            }}
                          >
                            <option value="Standard">Standard Account / Login / PIN</option>
                            <option value="Financial">Financial Account (Bank / Debit / Credit / Pay App)</option>
                          </select>
                        </div>

                        {isFinancialCredential(newCredItem) ? (
                          <div>
                            <FinancialCredentialFields
                              value={newCredItem}
                              onChange={setNewCredItem}
                              compact
                              showStatusField
                            />
                            <div className="flex justify-end mt-2">
                              <button type="submit" disabled={savingCreds} className="button small-btn">
                                Add Financial Account
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="form-grid grid-cols-2 gap-2 mb-2">
                              <div>
                                <label className="form-label text-xs">Site / App / Service</label>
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
                                <label className="form-label text-xs">Account Status</label>
                                <select
                                  className="form-input text-xs"
                                  value={newCredItem.accountStatus || 'New'}
                                  onChange={e => setNewCredItem({ ...newCredItem, accountStatus: e.target.value })}
                                >
                                  <option value="New">New</option>
                                  <option value="Updated">Updated</option>
                                  <option value="Recovered">Recovered</option>
                                  <option value="Verified">Verified</option>
                                  <option value="Closed">Closed</option>
                                </select>
                              </div>
                              <div>
                                <label className="form-label text-xs">Site / Login URL</label>
                                <input
                                  type="text"
                                  className="form-input text-xs"
                                  placeholder="https://..."
                                  value={newCredItem.serviceUrl || ''}
                                  onChange={e => setNewCredItem({ ...newCredItem, serviceUrl: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="form-label text-xs">Username / Email / Login ID</label>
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
                                <label className="form-label text-xs">Security PIN / Support Code</label>
                                <input
                                  type="text"
                                  className="form-input text-xs monospace"
                                  placeholder="Optional security PIN"
                                  value={newCredItem.securityPin || ''}
                                  onChange={e => setNewCredItem({ ...newCredItem, securityPin: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="form-label text-xs">Recovery Email / Phone</label>
                                <input
                                  type="text"
                                  className="form-input text-xs"
                                  placeholder="Recovery method"
                                  value={newCredItem.recoveryInfo || ''}
                                  onChange={e => setNewCredItem({ ...newCredItem, recoveryInfo: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="form-label text-xs">2FA Method</label>
                                <select
                                  className="form-input text-xs"
                                  value={newCredItem.twoFaMethod || 'None / Off'}
                                  onChange={e => setNewCredItem({ ...newCredItem, twoFaMethod: e.target.value })}
                                >
                                  <option value="None / Off">None / Off</option>
                                  <option value="SMS Text">SMS Text</option>
                                  <option value="Authenticator App">Authenticator App</option>
                                  <option value="Email">Email</option>
                                  <option value="Security Key">Security Key</option>
                                  <option value="Backup Codes">Backup Codes</option>
                                </select>
                              </div>
                              <div>
                                <label className="form-label text-xs">Cross-Link Service Event</label>
                                <select
                                  className="form-input text-xs"
                                  value={newCredItem.linkedEventId || ''}
                                  onChange={e => setNewCredItem({ ...newCredItem, linkedEventId: e.target.value })}
                                >
                                  <option value="">None (Optional)</option>
                                  {events.map((evItem) => (
                                    <option key={evItem.id} value={evItem.id}>
                                      [{evItem.event_type}] {stripLegacyPrefixes(evItem.note || '').slice(0, 42)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="form-label text-xs">Notes (optional)</label>
                                <input
                                  type="text"
                                  className="form-input text-xs"
                                  placeholder="e.g. Recovery notes, hints"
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
                          </>
                        )}
                      </form>
                    )}

                    <div className="mt-2">
                      {!editingCreds ? (
                        (!selectedTicket.intake?.credentials || selectedTicket.intake.credentials.length === 0) ? (
                          <div className="consulting-empty-box">
                            No credentials saved for this ticket.
                          </div>
                        ) : (
                          <div className="cred-cards-grid">
                            {selectedTicket.intake.credentials.map((cred, idx) => {
                              const isFin = isFinancialCredential(cred);
                              const finLines = isFin ? getFinancialDetailLines(cred) : [];
                              const title = isFin
                                ? getFinancialDisplayTitle(cred)
                                : (cred.accountName || cred.type || 'Credential');
                              const maskValue = (val) => (showCredSecrets ? val : '••••••••');
                              return (
                                <div
                                  key={idx}
                                  className={`cred-card ${isFin ? 'financial' : ''}`}
                                  style={{ cursor: 'pointer' }}
                                  title="Click anywhere on this credential card to edit it immediately"
                                  onClick={(e) => {
                                    if (e.target.closest('button, a, input, select')) return;
                                    openSingleCredEditor(idx, cred);
                                  }}
                                >
                                  <div className="cred-card-header">
                                    <div className="cred-card-title-wrap">
                                      <span className={`cred-type-icon ${isFin ? 'financial' : ''}`}>
                                        {isFin ? <CreditCard size={14} /> : <Key size={14} />}
                                      </span>
                                      <div>
                                        <div className="cred-card-title">{title}</div>
                                        {cred.type && cred.accountName && !isFin && (
                                          <div className="cred-card-subtitle">{cred.type}</div>
                                        )}
                                      </div>
                                    </div>
                                    <div className="cred-card-badges">
                                      {isFin && (
                                        <span className="cred-financial-badge">
                                          {cred.financialSubType || 'Financial'}
                                        </span>
                                      )}
                                      {cred.targetDevice && cred.targetDevice !== 'all' && (
                                        <span className="dev-badge">{cred.targetDevice}</span>
                                      )}
                                      {(cred.accountStatus || cred.status) && (
                                        <span className="dev-badge emerald">{cred.accountStatus || cred.status}</span>
                                      )}
                                      {cred.twoFaMethod && cred.twoFaMethod !== 'None / Off' && (
                                        <span className="cred-2fa-badge">2FA: {cred.twoFaMethod}</span>
                                      )}
                                      {cred.requires2FA && (!cred.twoFaMethod || cred.twoFaMethod === 'None / Off') && (
                                        <span className="cred-2fa-badge">2FA</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="cred-card-body">
                                    {isFin ? (
                                      finLines.map((line, lIdx) => {
                                        const copyId = `cred-${idx}-fin-${lIdx}`;
                                        const isSecret = /pin|cvv|password|account|card/i.test(line.label);
                                        return (
                                          <div key={lIdx} className="cred-field-row">
                                            <span className="cred-field-label">{line.label}</span>
                                            <div className="cred-field-value-wrap">
                                              <span className={`cred-field-value ${line.monospace ? 'monospace' : ''}`}>
                                                {isSecret ? maskValue(line.value) : line.value}
                                              </span>
                                              <button
                                                type="button"
                                                className="cred-copy-btn"
                                                onClick={() => handleCopyText(line.value, copyId)}
                                                title={`Copy ${line.label}`}
                                              >
                                                {copiedFieldId === copyId ? <Check size={12} /> : <Copy size={12} />}
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <>
                                        {cred.username && (
                                          <div className="cred-field-row">
                                            <span className="cred-field-label">Login / ID</span>
                                            <div className="cred-field-value-wrap">
                                              <span className="cred-field-value monospace">{cred.username}</span>
                                              <button
                                                type="button"
                                                className="cred-copy-btn"
                                                onClick={() => handleCopyText(cred.username, `cred-${idx}-user`)}
                                                title="Copy Login / ID"
                                              >
                                                {copiedFieldId === `cred-${idx}-user` ? <Check size={12} /> : <Copy size={12} />}
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                        {cred.password && (
                                          <div className="cred-field-row">
                                            <span className="cred-field-label">Password / PIN</span>
                                            <div className="cred-field-value-wrap">
                                              <span className="cred-field-value monospace">{maskValue(cred.password)}</span>
                                              <button
                                                type="button"
                                                className="cred-copy-btn"
                                                onClick={() => handleCopyText(cred.password, `cred-${idx}-pass`)}
                                                title="Copy Password / PIN"
                                              >
                                                {copiedFieldId === `cred-${idx}-pass` ? <Check size={12} /> : <Copy size={12} />}
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                        {cred.serviceUrl && (
                                          <div className="cred-field-row">
                                            <span className="cred-field-label">Site URL</span>
                                            <div className="cred-field-value-wrap">
                                              <span className="cred-field-value truncate" title={cred.serviceUrl}>{cred.serviceUrl}</span>
                                              <button
                                                type="button"
                                                className="cred-copy-btn"
                                                onClick={() => handleCopyText(cred.serviceUrl, `cred-${idx}-url`)}
                                                title="Copy URL"
                                              >
                                                {copiedFieldId === `cred-${idx}-url` ? <Check size={12} /> : <Copy size={12} />}
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                        {cred.securityPin && (
                                          <div className="cred-field-row">
                                            <span className="cred-field-label">Security PIN</span>
                                            <div className="cred-field-value-wrap">
                                              <span className="cred-field-value monospace">{maskValue(cred.securityPin)}</span>
                                              <button
                                                type="button"
                                                className="cred-copy-btn"
                                                onClick={() => handleCopyText(cred.securityPin, `cred-${idx}-pin`)}
                                                title="Copy Security PIN"
                                              >
                                                {copiedFieldId === `cred-${idx}-pin` ? <Check size={12} /> : <Copy size={12} />}
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                        {cred.recoveryInfo && (
                                          <div className="cred-field-row">
                                            <span className="cred-field-label">Recovery</span>
                                            <div className="cred-field-value-wrap">
                                              <span className="cred-field-value">{cred.recoveryInfo}</span>
                                            </div>
                                          </div>
                                        )}
                                        {cred.linkedEventId && (
                                          <div className="cred-field-row">
                                            <span className="cred-field-label">Cross-Link</span>
                                            <button
                                              type="button"
                                              className="dev-badge blue"
                                              style={{ cursor: 'pointer', fontSize: '0.68rem' }}
                                              onClick={() => setTicketTab('log')}
                                            >
                                              <Link2 size={10} /> Open Linked Event in Log
                                            </button>
                                          </div>
                                        )}
                                      </>
                                    )}
                                    {cred.notes && (
                                      <div className="cred-notes-box">{cred.notes}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )
                      ) : (
                        <div className="cred-cards-grid">
                          {credForm.map((c, i) =>
                            isFinancialCredential(c) ? (
                              <div key={i} className="cred-edit-card">
                                <div className="flex justify-between items-center mb-2">
                                  <span className="cred-financial-badge">
                                    <CreditCard size={11} /> Financial Account
                                  </span>
                                  <button type="button" onClick={() => deleteCredFormRow(i)} className="text-red-400 hover:text-red-300" title="Remove financial account">
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                                <FinancialCredentialFields
                                  value={c}
                                  onChange={(updated) => updateCredFormRow(i, updated)}
                                  compact
                                  showStatusField
                                />
                              </div>
                            ) : (
                              <div key={i} className="cred-edit-card standard">
                                <div className="flex justify-between items-center mb-2">
                                  <span className="text-xs font-bold text-primary">
                                    <Key size={11} style={{ display: 'inline', marginRight: '4px' }} />
                                    Credential #{i + 1}
                                  </span>
                                  <button type="button" onClick={() => deleteCredFormRow(i)} className="text-red-400 hover:text-red-300" title="Remove credential">
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                                <div className="obj-form-grid">
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Type / Account</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs"
                                      value={c.type || ''}
                                      onChange={e => updateCredFormField(i, 'type', e.target.value)}
                                      placeholder="Type"
                                    />
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Username / ID</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs"
                                      value={c.username || ''}
                                      onChange={e => updateCredFormField(i, 'username', e.target.value)}
                                      placeholder="Username"
                                    />
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Password / PIN</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs monospace"
                                      value={c.password || ''}
                                      onChange={e => updateCredFormField(i, 'password', e.target.value)}
                                      placeholder="Password"
                                    />
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Account Status</label>
                                    <select
                                      className="form-input text-xs"
                                      value={c.accountStatus || 'New'}
                                      onChange={e => updateCredFormField(i, 'accountStatus', e.target.value)}
                                    >
                                      <option value="New">New</option>
                                      <option value="Updated">Updated</option>
                                      <option value="Recovered">Recovered</option>
                                      <option value="Verified">Verified</option>
                                      <option value="Closed">Closed</option>
                                    </select>
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Site / Login URL</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs"
                                      value={c.serviceUrl || ''}
                                      onChange={e => updateCredFormField(i, 'serviceUrl', e.target.value)}
                                      placeholder="https://..."
                                    />
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Security PIN</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs monospace"
                                      value={c.securityPin || ''}
                                      onChange={e => updateCredFormField(i, 'securityPin', e.target.value)}
                                      placeholder="Security PIN"
                                    />
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Recovery Contact</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs"
                                      value={c.recoveryInfo || ''}
                                      onChange={e => updateCredFormField(i, 'recoveryInfo', e.target.value)}
                                      placeholder="Recovery email/phone"
                                    />
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">2FA Method</label>
                                    <select
                                      className="form-input text-xs"
                                      value={c.twoFaMethod || 'None / Off'}
                                      onChange={e => updateCredFormField(i, 'twoFaMethod', e.target.value)}
                                    >
                                      <option value="None / Off">None / Off</option>
                                      <option value="SMS Text">SMS Text</option>
                                      <option value="Authenticator App">Authenticator App</option>
                                      <option value="Email">Email</option>
                                      <option value="Security Key">Security Key</option>
                                      <option value="Backup Codes">Backup Codes</option>
                                    </select>
                                  </div>
                                  <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label text-xs">Notes</label>
                                    <input
                                      type="text"
                                      className="form-input text-xs"
                                      value={c.notes || ''}
                                      onChange={e => updateCredFormField(i, 'notes', e.target.value)}
                                      placeholder="Notes"
                                    />
                                  </div>
                                </div>
                              </div>
                            )
                          )}
                          <div className="flex gap-3 flex-wrap mt-2" style={{ gridColumn: '1 / -1' }}>
                            <button type="button" onClick={addCredFormRow} className="text-emerald-400 hover:text-emerald-300 text-xs font-semibold">
                              + Add Standard Credential
                            </button>
                            <button type="button" onClick={addFinancialCredFormRow} className="text-emerald-400 hover:text-emerald-300 text-xs font-semibold">
                              + Add Financial Account / Card / Pay App
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Zero-Scroll Single Credential Editor Modal */}
                    {editingSingleCredIdx !== null && singleCredDraft && (
                      <div
                        className="modal-overlay"
                        style={{ zIndex: 1100 }}
                        onClick={() => { setEditingSingleCredIdx(null); setSingleCredDraft(null); }}
                      >
                        <div
                          className="modal-panel glass-panel animate-fade-in"
                          style={{ maxWidth: '640px', width: '94vw', maxHeight: '90vh', overflowY: 'auto' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <form onSubmit={handleSaveSingleCred}>
                            <div className="flex justify-between items-center mb-3">
                              <h4 style={{ margin: 0, color: 'var(--primary)', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <Key size={16} /> Edit Credential #{editingSingleCredIdx + 1}
                              </h4>
                              <button
                                type="button"
                                className="icon-button"
                                onClick={() => { setEditingSingleCredIdx(null); setSingleCredDraft(null); }}
                                title="Close"
                              >
                                <X size={18} />
                              </button>
                            </div>

                            {isFinancialCredential(singleCredDraft) ? (
                              <FinancialCredentialFields
                                value={singleCredDraft}
                                onChange={setSingleCredDraft}
                                compact
                                showStatusField
                              />
                            ) : (
                              <div className="obj-form-grid">
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Account / App Name</label>
                                  <input
                                    type="text"
                                    className="form-input text-xs"
                                    value={singleCredDraft.accountName || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, accountName: e.target.value })}
                                    placeholder="e.g., Google, Bank of America"
                                  />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Type</label>
                                  <input
                                    type="text"
                                    className="form-input text-xs"
                                    value={singleCredDraft.type || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, type: e.target.value })}
                                  />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Account Status</label>
                                  <select
                                    className="form-input text-xs"
                                    value={singleCredDraft.accountStatus || singleCredDraft.status || 'New'}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, accountStatus: e.target.value })}
                                  >
                                    <option value="New">New</option>
                                    <option value="Updated">Updated</option>
                                    <option value="Recovered">Recovered</option>
                                    <option value="Verified">Verified</option>
                                    <option value="Closed">Closed</option>
                                  </select>
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Username / Login ID</label>
                                  <input
                                    type="text"
                                    className="form-input text-xs"
                                    value={singleCredDraft.username || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, username: e.target.value })}
                                  />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Password / PIN</label>
                                  <input
                                    type="text"
                                    className="form-input text-xs monospace"
                                    value={singleCredDraft.password || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, password: e.target.value })}
                                  />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Site / Login URL</label>
                                  <input
                                    type="text"
                                    className="form-input text-xs"
                                    value={singleCredDraft.serviceUrl || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, serviceUrl: e.target.value })}
                                    placeholder="https://..."
                                  />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">Security PIN</label>
                                  <input
                                    type="text"
                                    className="form-input text-xs monospace"
                                    value={singleCredDraft.securityPin || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, securityPin: e.target.value })}
                                  />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                  <label className="form-label text-xs">2FA Method</label>
                                  <select
                                    className="form-input text-xs"
                                    value={singleCredDraft.twoFaMethod || 'None / Off'}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, twoFaMethod: e.target.value })}
                                  >
                                    <option value="None / Off">None / Off</option>
                                    <option value="SMS Text">SMS Text</option>
                                    <option value="Authenticator App">Authenticator App</option>
                                    <option value="Email">Email</option>
                                    <option value="Security Key">Security Key</option>
                                    <option value="Backup Codes">Backup Codes</option>
                                  </select>
                                </div>
                                <div className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                                  <label className="form-label text-xs">Notes / Recovery Info</label>
                                  <textarea
                                    className="form-input text-xs"
                                    rows={2}
                                    value={singleCredDraft.notes || ''}
                                    onChange={(e) => setSingleCredDraft({ ...singleCredDraft, notes: e.target.value })}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="flex justify-between items-center flex-wrap gap-2 mt-4">
                              <button
                                type="button"
                                className="button secondary small-btn"
                                style={{ color: '#FCA5A5', borderColor: 'rgba(248,113,113,0.4)' }}
                                onClick={handleDeleteSingleCred}
                                disabled={savingSingleCred}
                              >
                                <Trash2 size={13} /> Delete
                              </button>
                              <div className="flex gap-2">
                                <button type="submit" className="button small-btn" disabled={savingSingleCred}>
                                  {savingSingleCred ? 'Saving...' : 'Save Credential'}
                                </button>
                                <button
                                  type="button"
                                  className="button secondary small-btn"
                                  onClick={() => { setEditingSingleCredIdx(null); setSingleCredDraft(null); }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                  )}

                  {/* Tab 4: Service Progress Log */}
                  {ticketTab === 'log' && (
                  <ServiceLogPanel
                    ticket={selectedTicket}
                    events={events}
                    clientProfile={clientProfile}
                    ticketFiles={files}
                    ticketDevices={parseIntakeData(selectedTicket).lines}
                    onEventsChanged={() => fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => {})}
                    onCredentialsSynced={handleCredentialsSyncedFromLog}
                    onFilesChanged={() => fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {})}
                    onPreviewFile={(fileObj) => setPreviewFile(fileObj)}
                    onNavigateCrossLink={handleNavigateCrossLink}
                    onSmsConsentChanged={() => {
                      loadTickets();
                      if (selectedTicket?.email) {
                        fetchClientProfileByEmail(selectedTicket.email).then(setClientProfile).catch(() => {});
                      }
                    }}
                    onLinkFileToResource={handleLinkFilesToResource}
                    onChatMessageSent={(msgRow) => {
                      if (!msgRow) return;
                      const mapped = mapDbMessage(msgRow);
                      setMessages((prev) => (prev.some((x) => x.id === mapped.id) ? prev : [...prev, mapped]));
                    }}
                  />
                  )}

                  {/* Tab 6: Files Panel with Upload & Preview */}
                  {ticketTab === 'files' && (
                  <div className="detail-panel glass-panel span-3">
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
                      <p className="text-muted text-xs mb-2">Ticket Attachments (Click to Preview)</p>
                      <ul className="file-list">
                         {files.length === 0 ? <li className="text-muted text-xs py-2">No files attached yet.</li> : (() => {
                           const ticketResourcesList = getTicketResources(selectedTicket);
                           return files.map(f => {
                           const fileUrl = f.storage_path || f.url;
                           const fileName = f.file_name || f.name || 'Attachment';
                           const info = classifyFile(fileName, fileUrl);
                           const linkedCount = events.filter((ev) => {
                             const atts = Array.isArray(ev.metadata?.attachments) ? ev.metadata.attachments : [];
                             const inAtts = atts.some((a) => (a.id && f.id && a.id === f.id) || (a.url && fileUrl && a.url === fileUrl));
                             const inTrans = ev.metadata?.transcriptFile?.url && fileUrl && ev.metadata.transcriptFile.url === fileUrl;
                             return inAtts || inTrans;
                           }).length;
                           const linkedResources = ticketResourcesList.filter((res) =>
                             (res.attachments || []).some(
                               (a) =>
                                 (a.id && f.id && String(a.id) === String(f.id)) ||
                                 (a.url && fileUrl && a.url === fileUrl)
                             )
                           );
                           const openPreview = () => setPreviewFile({ id: f.id, fileName, url: fileUrl });
                           return (
                             <li key={f.id} className="file-item file-item-rich">
                               <button
                                 type="button"
                                 className="file-preview-trigger"
                                 onClick={openPreview}
                                 title={`Preview ${fileName}`}
                               >
                                 {info.isImage && fileUrl ? (
                                   <img src={fileUrl} alt={fileName} className="file-thumb" />
                                 ) : (
                                   <span className={`file-type-icon cat-${info.category}`}>
                                     <FileText size={15} />
                                   </span>
                                 )}
                                 <span className="file-meta-col">
                                   <span className="file-name text-xs" title={fileName}>{fileName}</span>
                                   <span className="file-ext-badge">{info.label}</span>
                                 </span>
                               </button>
                               <div className="flex items-center gap-1 flex-wrap" style={{ flexShrink: 0 }}>
                                 {linkedResources.map((res) => (
                                   <button
                                     key={res.id}
                                     type="button"
                                     className="dev-badge blue"
                                     style={{ cursor: 'pointer' }}
                                     onClick={() => handleNavigateCrossLink('resources', res.id)}
                                     title={`Linked to Required Resource ${res.code}: ${res.name}`}
                                   >
                                     <Link2 size={10} /> {res.code}
                                   </button>
                                 ))}
                                 {linkedCount > 0 && (
                                   <span className="dev-badge purple" title="Cross-linked in Service Progress Log">
                                     Log ×{linkedCount}
                                   </span>
                                 )}
                                 {(f.source === 'sms_inbound' || String(fileName).startsWith('sms_')) && (
                                   <span className="sms-badge-inbound" title="Received from client via SMS/MMS">
                                     SMS
                                   </span>
                                 )}
                                 {ticketResourcesList.length > 0 && (
                                   <select
                                     className="form-input text-xs"
                                     style={{ width: 'auto', padding: '0.16rem 0.4rem', fontSize: '0.68rem' }}
                                     value=""
                                     onChange={(e) => {
                                       if (e.target.value) {
                                         handleLinkFilesToResource(e.target.value, [{ id: f.id, fileName, url: fileUrl }]);
                                       }
                                     }}
                                     title="Link file to Required Resource"
                                   >
                                     <option value="">+ Resource</option>
                                     {ticketResourcesList.map((res) => (
                                       <option key={res.id} value={res.id}>
                                         {res.code}
                                       </option>
                                     ))}
                                   </select>
                                 )}
                                 <button
                                   type="button"
                                   onClick={() => setSmsComposerModalTarget({ files: [{ id: f.id, fileName, url: fileUrl }] })}
                                   className="icon-button"
                                   title="Send this file to client via SMS/MMS"
                                 >
                                   <Send size={14} />
                                 </button>
                                 <button
                                   type="button"
                                   onClick={openPreview}
                                   className="icon-button"
                                   title="Preview file"
                                 >
                                   <Eye size={14} />
                                 </button>
                                 <a href={fileUrl} target="_blank" rel="noreferrer" className="icon-button" title="Download">
                                   <Download size={14}/>
                                 </a>
                               </div>
                             </li>
                           );
                         });
                         })()}
                      </ul>
                    </div>
                  </div>
                  )}

                  {/* Tab 7: Invoice, Retainer, Milestones & Payment Plan */}
                  {ticketTab === 'invoice' && (
                  <div className="detail-panel glass-panel span-3">
                    <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                      <h3 className="text-emerald-400"><ReceiptText size={18} className="panel-icon" /> Financial / Invoice Configuration</h3>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          className="button secondary small-btn"
                          onClick={() => setShowClientAuthModal(true)}
                          title="Have client sign invoice & scope authorization on screen"
                        >
                          <ShieldCheck size={14} /> Client Sign Auth
                        </button>
                        <button onClick={handleSaveInvoice} disabled={savingInvoice} className="button small-btn">
                          {savingInvoice ? 'Saving...' : 'Save Configuration'}
                        </button>
                      </div>
                    </div>
                    {invoiceSavedNotice && (
                      <div className="text-xs mb-4" style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', color: '#34D399' }}>
                        ✓ {invoiceSavedNotice}
                      </div>
                    )}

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

                    {/* Retainer Due Immediately, Milestone Payments & Custom Payment Plan */}
                    <InvoiceScheduleEditor
                      schedule={paymentSchedule}
                      subtotal={calculateInvoiceSubtotal()}
                      onChange={setPaymentSchedule}
                    />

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
                  )}
                </div>

                {ticketTab === 'chat' && (
                <div className="detail-panel glass-panel mt-4">
                  <h3><MessageSquare size={18} className="panel-icon" /> Client Communications (Real-time)</h3>
                  <div className="tech-msg-list mt-4" style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                    {messages.length === 0 ? (
                      <p className="text-muted text-sm text-center py-8">No messages exchanged yet.</p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className={`message-bubble ${m.isTech ? 'tech' : 'client'}`}>
                          <div className="message-sender">
                            {m.isTech ? 'You (Technician)' : selectedTicket.client}
                            {m.channel === 'sms' && <span className="sms-chat-channel-pill">SMS</span>}
                            <span className="message-time">{m.time}</span>
                          </div>
                          <div className="message-text">{m.text}</div>
                          {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-2">
                              {m.attachments.map((att, aIdx) => (
                                <a
                                  key={`${att.url || att.fileName}-${aIdx}`}
                                  href={att.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="dev-badge blue"
                                  style={{ textDecoration: 'none', fontSize: '0.7rem' }}
                                >
                                  <Paperclip size={11} /> {att.fileName || 'Attachment'}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex items-center justify-between flex-wrap gap-2 mt-4">
                    <label className="checkbox-label text-xs" style={{ marginBottom: 0, gap: '0.4rem', color: '#34D399' }}>
                      <input
                        type="checkbox"
                        checked={alsoSendChatViaSms}
                        onChange={(e) => setAlsoSendChatViaSms(e.target.checked)}
                        style={{ width: '15px', height: '15px' }}
                      />
                      <span>Also send reply via SMS to client</span>
                    </label>
                    <button
                      type="button"
                      className="slog-mini-btn"
                      onClick={() => setSmsComposerModalTarget({ initialBody: techReply.trim() })}
                    >
                      <Paperclip size={11} /> Send SMS + Attachment / .ics
                    </button>
                  </div>
                  <form onSubmit={sendTechReply} className="message-input-area mt-3">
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
                )}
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
          files={files}
          onClose={() => setShowSummary(false)}
          onSave={handleSaveSummary}
        />
      )}

      {/* In-Ticket File Preview Modal */}
      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          files={collectTicketAttachments(files, events, getTicketResources(selectedTicket))}
          onSelectFile={(f) => setPreviewFile(f)}
          onClose={() => setPreviewFile(null)}
        />
      )}

      {/* Tech-Assisted / In-Person Client Authorization Modal */}
      {showClientAuthModal && selectedTicket && (
        <ClientAuthorizationModal
          open={showClientAuthModal}
          mode="tech-assisted"
          ticket={{
            ...(selectedTicket.raw || {}),
            id: selectedTicket.id,
            name: selectedTicket.client,
            email: selectedTicket.email,
            phone: selectedTicket.raw?.phone || selectedTicket.phone,
            job_type: selectedTicket.rawService || selectedTicket.raw?.job_type,
            service: selectedTicket.rawService || selectedTicket.service,
            ticket_code: selectedTicket.ticket_code,
            invoice_items: selectedTicket.invoiceItems || selectedTicket.raw?.invoice_items || [],
            estimate_amount: selectedTicket.raw?.estimate_amount ?? null,
            intake: selectedTicket.intake?.rawIntake || selectedTicket.raw?.intake || {},
          }}
          onClose={() => setShowClientAuthModal(false)}
          onAuthorized={handleTechCollectClientAuth}
        />
      )}

      {showSmsConsentModal && selectedTicket && (
        <SmsConsentModal
          open={showSmsConsentModal}
          mode="tech-verbal"
          ticket={selectedTicket}
          clientProfile={clientProfile}
          onClose={() => setShowSmsConsentModal(false)}
          onSaved={async () => {
            await loadTickets();
            fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => {});
            if (selectedTicket.email) {
              fetchClientProfileByEmail(selectedTicket.email).then(setClientProfile).catch(() => {});
            }
          }}
        />
      )}

      {smsComposerModalTarget && selectedTicket && (
        <SmsComposerModal
          open={Boolean(smsComposerModalTarget)}
          ticket={selectedTicket}
          clientProfile={clientProfile}
          initialEvent={smsComposerModalTarget.event || null}
          initialFiles={smsComposerModalTarget.files || []}
          ticketFiles={files}
          initialBody={smsComposerModalTarget.initialBody || ''}
          onClose={() => setSmsComposerModalTarget(null)}
          onOpenConsentModal={() => setShowSmsConsentModal(true)}
          onSent={async (res) => {
            if (res?.chatMessage) {
              const m = mapDbMessage(res.chatMessage);
              setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
            }
            if (res?.icsFile) {
              fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {});
            }
            fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => {});
            setTechAuthNotice(
              `SMS update ${res?.provider === 'logged' ? 'logged' : `sent to ${res?.to || selectedTicket.phone}`}.`
            );
          }}
        />
      )}
      <GeminiFloatingAssistant
        tickets={tickets}
        selectedTicket={selectedTicket}
        activeView={activeView}
        messages={geminiMessages}
        onMessagesChange={setGeminiMessages}
        onDataMutated={() => {
          loadTickets();
          if (selectedTicket?.id) {
            fetchTicketEvents(selectedTicket.id).then(setEvents).catch(() => {});
            fetchTicketFiles(selectedTicket.id).then(setFiles).catch(() => {});
          }
        }}
        onOpenFullView={(tab = 'assistant') => {
          setGeminiInitialSubTab(tab);
          setActiveView('gemini');
        }}
      />
    </div>
  );
}

