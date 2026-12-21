import { useState, useEffect, useCallback } from 'react';
import { MessageSquare, FileText, CheckCircle, Clock, ThumbsUp, FileCheck, Search, ClipboardList, ReceiptText, Download, Smartphone, Bell, AlertCircle, ChevronDown, ChevronUp, TrendingUp, User, Plus, Trash2, Shield, CreditCard, Target, Package, Printer, Circle, ExternalLink, Calendar, Layers, ShieldCheck, Paperclip, Mail, Key, Eye, EyeOff, Archive } from 'lucide-react';
import {
  fetchTicketsByEmail,
  fetchQuotesByEmail,
  fetchMessages,
  fetchTicketEvents,
  fetchTicketFiles,
  insertMessage,
  subscribeTickets,
  subscribeQuotes,
  subscribeMessages,
  subscribeTicketEvents,
  subscribeTicketFiles,
  authorizeTicketFromPortal,
  sendSignedDocumentsEmail,
  fetchPublicSmsInfo,
  markMagicLinkRequested,
  updateTicketInfo,
  updateQuote,
  convertQuoteToTicket,
  lookupByCode,
  fetchClientProfileByEmail,
  upsertClientProfile,
  syncDevicesToClientProfile,
  generateInvoicePrint,
  generateCostSavingAuditPrint,
} from '../api/data';
import {
  ticketRequiresAuthorization,
  getTicketClientAuthorization,
  formatAuthorizationDateTime,
} from '../lib/authorization';
import { getTicketSmsConsent } from '../lib/smsUtils';
import ClientAuthorizationModal from '../components/ClientAuthorizationModal';
import SmsConsentModal from '../components/SmsConsentModal';
import {
  extractPaymentSchedule,
  calculateInvoiceTotals,
  computeRetainerAmount,
  computeMilestoneBreakdown,
} from '../lib/invoiceSchedule';
import {
  isScheduledEventType,
  formatEntryDateTime,
  deriveCardHeadline,
} from '../lib/serviceLogSchema';
import {
  buildMeetingInterval,
  buildGoogleCalendarUrl,
  downloadMeetingIcs,
} from '../lib/calendarUtils';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatTicketId } from '../lib/ticketId';
import { formatJobType } from '../lib/formatJobType';
import { generateTicketCode } from '../lib/ticketCode';
import { formatPhone } from '../lib/formatPhone';
import { useAuth } from '../context/AuthContext.jsx';
import { LookupResultCard } from './SuccessPage';
import DeviceLineDisplay from '../components/DeviceLineDisplay';
import DeviceLineEditor from '../components/DeviceLineEditor';
import FinancialCredentialFields from '../components/FinancialCredentialFields';
import {
  createEmptyFinancialCredential,
  isFinancialCredential,
  getFinancialDisplayTitle,
  getFinancialDetailLines,
  hasFinancialContent,
  pickFinancialFields,
  exportCredentialsPasswordManagerCsv,
} from '../lib/credentialSchema';
import { formatDocumentTitle } from '../lib/filePreviewUtils';
import { buildZipBlob } from '../lib/zipBuilder';
import {
  normalizeDeviceLine,
  isMobileDeviceType,
  extractChildList,
  calculateAgeFromDob,
  mergeDeviceLists,
} from '../lib/deviceSchema';
import {
  getTicketObjectives,
  getTicketResources,
  CLIENT_TIER_DISPLAY,
  resolveAssigneeDisplay,
} from '../lib/consultingSchema';
import { generateConsultingActionPlanPrint } from '../lib/consultingExport';
import Skeleton from '../components/Skeleton';
import './ClientPortal.css';

const PORTAL_EMAIL_KEY = 'portal_email';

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

export default function ClientDashboard() {
  const { user, loading: authLoading, signInWithOtp, signInWithPassword, signUpWithPassword, signOut: authSignOut } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [newMessage, setNewMessage] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [portalEmail, setPortalEmail] = useState(() => sessionStorage.getItem(PORTAL_EMAIL_KEY) || '');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [loginMethod, setLoginMethod] = useState('magic'); // 'magic' | 'password'
  const [pwdMode, setPwdMode] = useState('signin'); // 'signin' | 'signup'
  const [pwdEmail, setPwdEmail] = useState('');
  const [pwdValue, setPwdValue] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [downloadingAllZip, setDownloadingAllZip] = useState(false);
  const [showTicketCredSecrets, setShowTicketCredSecrets] = useState(false);
  const [tickets, setTickets] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [messages, setMessages] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState(null);
  const [authModalTarget, setAuthModalTarget] = useState(null);
  const [authSuccessNotice, setAuthSuccessNotice] = useState('');
  const [ticketFiles, setTicketFiles] = useState([]);
  const [sendingClientDocKind, setSendingClientDocKind] = useState('');
  
  const [editingIntake, setEditingIntake] = useState(false);
  const [intakeForm, setIntakeForm] = useState({ lines: [], notes: '', eligibleForUnlock: 'unsure' });
  const [savingIntake, setSavingIntake] = useState(false);

  // Client Profile & Devices state (for registered accounts)
  const [clientProfile, setClientProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: '',
    phone: '',
    address: '',
    snap_medicaid: '',
    hardship_financing: false,
    hardship_details: '',
    child_info: [],
    devices: [],
    accounts: [],
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveMsg, setProfileSaveMsg] = useState('');
  const [notifications, setNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem('6s_notif_prefs');
      return saved ? JSON.parse(saved) : { email: true, text: false };
    } catch { return { email: true, text: false }; }
  });
  const [notifSaved, setNotifSaved] = useState(false);
  const [showSmsConsentModal, setShowSmsConsentModal] = useState(false);
  const [publicSmsInfo, setPublicSmsInfo] = useState({ configured: false, publicSmsNumber: '' });
  const [chatOpen, setChatOpen] = useState(false);
  const [clientTicketTab, setClientTicketTab] = useState('overview');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('ALL');
  const [ticketEvents, setTicketEvents] = useState([]);

  // Code-based lookup
  const [lookupCode, setLookupCode] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const effectiveEmail = user?.email?.toLowerCase() || portalEmail || '';

  const loadData = useCallback(async () => {
    if (!effectiveEmail || !isSupabaseConfigured()) return;
    setLoading(true);
    setLoadError('');
    try {
      const [ticketRows, quoteRows] = await Promise.all([
        fetchTicketsByEmail(effectiveEmail),
        fetchQuotesByEmail(effectiveEmail).catch(() => []),
      ]);
      setTickets(ticketRows);
      setQuotes(quoteRows);
      setSelectedTicketId((prev) => {
        if (!ticketRows.length) return null;
        if (prev && ticketRows.some((r) => r.id === prev)) return prev;
        return ticketRows[0].id;
      });

      // If signed in as a registered user, load & hydrate client_profiles with devices from tickets/quotes
      if (user?.email) {
        const collectedDevices = [];
        ticketRows.forEach((t) => {
          if (Array.isArray(t.intake?.lines) && t.intake.lines.length > 0) {
            t.intake.lines.forEach((l, i) => collectedDevices.push(normalizeDeviceLine(l, i)));
          } else if (t.device_type || t.brand) {
            collectedDevices.push(normalizeDeviceLine({
              type: t.device_type || 'Smartphone',
              brand: t.brand || '',
              model: t.intake?.model || '',
              os: t.os || '',
              provider: t.provider || '',
              imei: t.imei || '',
              imei2: t.imei2 || '',
              iccid: t.iccid || '',
              iccid2: t.iccid2 || '',
            }, 0));
          }
        });
        quoteRows.forEach((q) => {
          if (Array.isArray(q.intake?.lines) && q.intake.lines.length > 0) {
            q.intake.lines.forEach((l, i) => collectedDevices.push(normalizeDeviceLine(l, i)));
          } else if (q.device_type || q.brand || q.model) {
            collectedDevices.push(normalizeDeviceLine({
              type: q.device_type || 'Smartphone',
              brand: q.brand || '',
              model: q.model || '',
              os: q.os || '',
            }, 0));
          }
        });

        const firstRow = ticketRows[0] || quoteRows[0] || {};
        const hydrated = await syncDevicesToClientProfile(
          user.email,
          collectedDevices,
          {
            name: firstRow.name || null,
            phone: firstRow.phone || null,
            address: firstRow.address || null,
            snap_medicaid: firstRow.snap_medicaid || null,
            hardship_financing: Boolean(firstRow.hardship_financing),
            hardship_details: firstRow.hardship_details || null,
            child_info: extractChildList(collectedDevices, firstRow.intake?.childInfo || []),
          },
          { createIfMissing: true, userId: user.id }
        );
        const profile = hydrated || await fetchClientProfileByEmail(user.email).catch(() => null);
        if (profile) {
          setClientProfile(profile);
          setProfileForm({
            name: profile.name || '',
            phone: profile.phone || '',
            address: profile.address || '',
            snap_medicaid: profile.snap_medicaid || '',
            hardship_financing: Boolean(profile.hardship_financing),
            hardship_details: profile.hardship_details || '',
            child_info: Array.isArray(profile.child_info) ? profile.child_info : [],
            devices: (Array.isArray(profile.devices) ? profile.devices : []).map((d, i) => normalizeDeviceLine(d, i)),
            accounts: Array.isArray(profile.accounts) ? profile.accounts : [],
          });
        }
      }
    } catch (e) {
      setLoadError(e.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [effectiveEmail, user?.email, user?.id]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    fetchPublicSmsInfo().then(setPublicSmsInfo).catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paramCode = String(params.get('code') || '').trim().toUpperCase();
    const paramEmail = String(params.get('email') || '').trim().toLowerCase();
    if (paramEmail && !portalEmail && !user?.email) {
      sessionStorage.setItem(PORTAL_EMAIL_KEY, paramEmail);
      setPortalEmail(paramEmail);
      setOtpEmail(paramEmail);
      setPwdEmail(paramEmail);
      setEmailInput(paramEmail);
    }
    if (paramCode) {
      setLookupCode(paramCode);
    }
  }, [portalEmail, user?.email]);

  useEffect(() => {
    if (typeof window === 'undefined' || !tickets.length) return;
    const paramCode = String(new URLSearchParams(window.location.search).get('code') || '').trim().toUpperCase();
    if (!paramCode) return;
    const match = tickets.find(
      (t) => String(t.ticket_code || '').toUpperCase() === paramCode || formatTicketId(t.id) === paramCode
    );
    if (match && selectedTicketId !== match.id) {
      setSelectedTicketId(match.id);
      setActiveTab('ticketDetail');
    }
  }, [tickets, selectedTicketId]);

  useEffect(() => {
    if (!effectiveEmail || !isSupabaseConfigured()) return undefined;
    const unsub1 = subscribeTickets(() => loadData());
    const unsub2 = subscribeQuotes(() => loadData());
    return () => { unsub1(); unsub2(); };
  }, [effectiveEmail, loadData]);

  useEffect(() => {
    if (!selectedTicketId || !isSupabaseConfigured()) {
      setMessages([]);
      setTicketEvents([]);
      setTicketFiles([]);
      return undefined;
    }
    setClientTicketTab('overview');
    let cancelled = false;
    (async () => {
      try {
        const [rows, evRows, fileRows] = await Promise.all([
          fetchMessages(selectedTicketId),
          fetchTicketEvents(selectedTicketId).catch(() => []),
          fetchTicketFiles(selectedTicketId).catch(() => []),
        ]);
        if (!cancelled) {
          setMessages(rows.map(mapDbMessage));
          setTicketEvents(Array.isArray(evRows) ? evRows : []);
          setTicketFiles(Array.isArray(fileRows) ? fileRows : []);
        }
      } catch {
        if (!cancelled) {
          setMessages([]);
          setTicketEvents([]);
          setTicketFiles([]);
        }
      }
    })();
    const unsub = subscribeMessages(selectedTicketId, (row) => {
      const m = mapDbMessage(row);
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    });
    const unsubEvents = subscribeTicketEvents(selectedTicketId, () => {
      fetchTicketEvents(selectedTicketId)
        .then((rows) => { if (!cancelled) setTicketEvents(Array.isArray(rows) ? rows : []); })
        .catch(() => {});
    });
    const unsubFiles = subscribeTicketFiles(selectedTicketId, () => {
      fetchTicketFiles(selectedTicketId)
        .then((rows) => { if (!cancelled) setTicketFiles(Array.isArray(rows) ? rows : []); })
        .catch(() => {});
    });
    return () => { cancelled = true; unsub(); unsubEvents(); unsubFiles(); };
  }, [selectedTicketId]);

  const handleEmailGate = (e) => {
    e.preventDefault();
    const next = emailInput.trim().toLowerCase();
    if (!next) return;
    sessionStorage.setItem(PORTAL_EMAIL_KEY, next);
    setPortalEmail(next);
  };

  const handleMagicLink = async (e) => {
    e.preventDefault();
    setOtpError('');
    if (!isSupabaseConfigured()) { setOtpError('Supabase is not configured.'); return; }
    setOtpSending(true);
    try {
      await signInWithOtp(otpEmail);
      await markMagicLinkRequested(otpEmail);
      setOtpSent(true);
    } catch (err) {
      setOtpError(err.message || 'Could not send sign-in email');
    } finally {
      setOtpSending(false);
    }
  };

  const handlePasswordAuth = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdMsg('');
    if (!isSupabaseConfigured()) { setPwdError('Supabase is not configured.'); return; }
    const cleanEmail = pwdEmail.trim().toLowerCase();
    if (!cleanEmail || !pwdValue) return;
    setPwdBusy(true);
    try {
      if (pwdMode === 'signup') {
        const res = await signUpWithPassword(cleanEmail, pwdValue);
        await upsertClientProfile({
          email: cleanEmail,
          ...(res?.user?.id ? { user_id: res.user.id } : {}),
        }).catch(() => null);
        if (!res?.session) {
          setPwdMsg('Account created! Check your email to confirm your address, or sign in once confirmed.');
        }
      } else {
        await signInWithPassword(cleanEmail, pwdValue);
      }
    } catch (err) {
      setPwdError(err.message || 'Authentication failed');
    } finally {
      setPwdBusy(false);
    }
  };

  const handleDownloadAllTicketFilesZip = async (ticketObj, fileList = []) => {
    if (!ticketObj || !Array.isArray(fileList) || fileList.length === 0) return;
    setDownloadingAllZip(true);
    const codeTag = ticketObj.ticket_code || formatTicketId(ticketObj.id) || 'Ticket';
    const zipFilename = `${codeTag}_Documents.zip`;

    try {
      const apiUrl = `/api/ticket-files-zip?ticketId=${encodeURIComponent(ticketObj.id)}&code=${encodeURIComponent(codeTag)}`;
      const resp = await fetch(apiUrl);
      if (resp.ok && (resp.headers.get('content-type') || '').includes('zip')) {
        const blob = await resp.blob();
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = zipFilename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
        return;
      }

      // Client-side ZIP assembly fallback
      const entries = [];
      for (const f of fileList) {
        if (!f?.storage_path) continue;
        try {
          const r = await fetch(f.storage_path);
          if (!r.ok) continue;
          const buf = await r.arrayBuffer();
          entries.push({ name: f.file_name || 'Attachment', data: new Uint8Array(buf) });
        } catch {
          // ignore individual fetch issue
        }
      }
      if (entries.length === 0) {
        throw new Error('Could not download ticket attachments.');
      }
      const zipBlob = buildZipBlob(entries);
      const dlUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = zipFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
    } catch (err) {
      alert(err?.message || 'Could not download ZIP archive.');
    } finally {
      setDownloadingAllZip(false);
    }
  };

  const leavePortal = async () => {
    await authSignOut();
    sessionStorage.removeItem(PORTAL_EMAIL_KEY);
    setPortalEmail('');
    setOtpSent(false);
    setOtpEmail('');
    setTickets([]);
    setQuotes([]);
    setSelectedTicketId(null);
    setMessages([]);
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedTicketId) return;
    try {
      const row = await insertMessage({ ticketId: selectedTicketId, sender: 'You', text: newMessage.trim(), isTech: false });
      const m = mapDbMessage(row);
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      setNewMessage('');
    } catch (err) {
      alert(err.message || 'Could not send message');
    }
  };

  const handleAccept = (ticketId) => {
    const found = tickets.find((t) => t.id === ticketId);
    if (!found) return;
    setAuthModalTarget({ kind: 'ticket', item: found });
  };

  const handleAcceptQuote = (quoteId) => {
    const found = quotes.find((q) => q.id === quoteId);
    if (!found) return;
    setAuthModalTarget({ kind: 'quote', item: found });
  };

  const handleConfirmAuthorization = async (authInput) => {
    if (!authModalTarget?.item) return null;
    if (authModalTarget.kind === 'ticket') {
      const targetTicket = authModalTarget.item;
      const res = await authorizeTicketFromPortal(targetTicket, authInput);
      const updatedTicket = res?.ticket || targetTicket;
      setTickets((prev) => prev.map((t) => (t.id === targetTicket.id ? { ...t, ...updatedTicket } : t)));
      if (res?.event) {
        setTicketEvents((prev) => (prev.some((ev) => ev.id === res.event.id) ? prev : [...prev, res.event]));
      } else {
        fetchTicketEvents(targetTicket.id)
          .then((rows) => setTicketEvents(Array.isArray(rows) ? rows : []))
          .catch(() => {});
      }
      fetchTicketFiles(targetTicket.id)
        .then((rows) => setTicketFiles(Array.isArray(rows) ? rows : []))
        .catch(() => {});
      setSelectedTicketId(targetTicket.id);
      setActiveTab('ticketDetail');
      setAuthSuccessNotice(
        `Authorized & digitally signed (${res?.authorization?.authorizationId || 'Confirmed'}). Invoice and Action Plan & Guide are signed, and your ticket status is now Authorized.`
      );
      return res;
    }

    if (authModalTarget.kind === 'quote') {
      const targetQuote = authModalTarget.item;
      const ticketCode = generateTicketCode();
      const createdTicket = await convertQuoteToTicket(targetQuote, ticketCode, authInput);
      await loadData();
      if (createdTicket?.id) {
        setSelectedTicketId(createdTicket.id);
        setActiveTab('ticketDetail');
        fetchTicketFiles(createdTicket.id)
          .then((rows) => setTicketFiles(Array.isArray(rows) ? rows : []))
          .catch(() => {});
      }
      setAuthSuccessNotice(
        `Service authorized & digitally signed! Ticket ${ticketCode} has been created with status Authorized.`
      );
      return createdTicket?.__authResult || { ticket: createdTicket };
    }
    return null;
  };

  const handleClientEmailSignedDoc = async (ticket, kind) => {
    const defaultTo = ticket?.email || effectiveEmail || '';
    const to = window.prompt('Send signed copy to email address:', defaultTo);
    if (!to || !to.trim()) return;
    setSendingClientDocKind(kind);
    try {
      const res = await sendSignedDocumentsEmail({
        ticket,
        to: to.trim(),
        sendInvoice: kind === 'invoice' || kind === 'both',
        sendActionPlan: kind === 'action-plan' || kind === 'both',
        logEvent: true,
      });
      if (res?.success) {
        if (res.event) {
          setTicketEvents((prev) => (prev.some((ev) => ev.id === res.event.id) ? prev : [...prev, res.event]));
        }
        setAuthSuccessNotice(
          `Emailed ${(res.documentsSent || []).join(' & ')} to ${res.sentTo}.`
        );
      } else {
        alert(res?.error || 'Could not send signed documents email');
      }
    } finally {
      setSendingClientDocKind('');
    }
  };

  const updateNotifications = (key, value) => {
    const next = { ...notifications, [key]: value };
    setNotifications(next);
    try { localStorage.setItem('6s_notif_prefs', JSON.stringify(next)); } catch {}
    setNotifSaved(true);
    setTimeout(() => setNotifSaved(false), 2000);
  };

  const calcSubtotal = (items) => {
    let sub = 0;
    for (const item of (items || [])) {
      if (!item.price || String(item.price).includes('/hr')) continue;
      const num = parseFloat(String(item.price).replace(/[^0-9.]/g, ''));
      if (!isNaN(num)) sub += num * (parseFloat(item.qty) || 1);
    }
    return sub;
  };

  const getTicketLines = (ticket) => {
    if (!ticket) return [];
    const hasNoDevices =
      ticket.intake?.hasDevices === false || ticket.device_type === 'None / Consulting';
    if (Array.isArray(ticket.intake?.lines) && ticket.intake.lines.length > 0) {
      return ticket.intake.lines.map((l, i) => normalizeDeviceLine(l, i));
    }
    if (hasNoDevices) return [];
    return [normalizeDeviceLine({
      type: ticket.device_type || 'Smartphone',
      brand: ticket.brand || '',
      model: ticket.intake?.model || '',
      os: ticket.os || '',
      provider: ticket.provider || '',
      imei: ticket.imei || '',
      imei2: ticket.imei2 || '',
      iccid: ticket.iccid || '',
      iccid2: ticket.iccid2 || '',
    }, 0)];
  };

  const getQuoteLines = (quote) => {
    if (!quote) return [];
    const hasNoDevices =
      quote.intake?.hasDevices === false || quote.device_type === 'None / Consulting';
    if (Array.isArray(quote.intake?.lines) && quote.intake.lines.length > 0) {
      return quote.intake.lines.map((l, i) => normalizeDeviceLine(l, i));
    }
    if (hasNoDevices) return [];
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

  const handleSaveIntake = async (e) => {
    e.preventDefault();
    const ticket = tickets.find(t => t.id === selectedTicketId) || tickets[0];
    if (!ticket) return;
    setSavingIntake(true);
    try {
      const nextLines = (intakeForm.lines || []).map((l, i) => normalizeDeviceLine(l, i));
      const primary = nextLines[0] || {};
      const primaryIsMobile = isMobileDeviceType(primary.type);
      const primaryProvider = primaryIsMobile
        ? ((primary.provider === 'Other' ? primary.otherProvider : primary.provider) || null)
        : null;
      const childInfo = extractChildList(nextLines, ticket.intake?.childInfo || []);

      const nextIntake = {
        ...(ticket.intake || {}),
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

      const updated = await updateTicketInfo(ticket.id, dbPayload);
      setTickets(prev => prev.map(t => t.id === ticket.id ? { ...t, ...updated } : t));

      if (user?.email) {
        await syncDevicesToClientProfile(
          user.email,
          nextLines,
          { child_info: childInfo },
          { createIfMissing: true, userId: user.id }
        );
      }

      setEditingIntake(false);
    } catch (err) {
      alert(err.message || 'Could not save intake information');
    } finally {
      setSavingIntake(false);
    }
  };

  const startEditIntake = (ticket) => {
    const lines = getTicketLines(ticket);
    setIntakeForm({
      lines: lines.length > 0 ? JSON.parse(JSON.stringify(lines)) : [normalizeDeviceLine({}, 0)],
      notes: ticket.notes || '',
      eligibleForUnlock: ticket.eligible_for_unlock === true ? 'yes' : ticket.eligible_for_unlock === false ? 'no' : 'unsure',
    });
    setEditingIntake(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user?.email) return;
    setSavingProfile(true);
    setProfileSaveMsg('');
    try {
      const normalizedDevices = (profileForm.devices || []).map((d, i) => normalizeDeviceLine(d, i));
      const mergedChildren = extractChildList(normalizedDevices, profileForm.child_info || []);
      const saved = await upsertClientProfile({
        email: user.email,
        user_id: user.id,
        name: profileForm.name?.trim() || null,
        phone: profileForm.phone?.trim() || null,
        address: profileForm.address?.trim() || null,
        snap_medicaid: profileForm.snap_medicaid || null,
        hardship_financing: Boolean(profileForm.hardship_financing),
        hardship_details: profileForm.hardship_details?.trim() || null,
        child_info: mergedChildren,
        devices: normalizedDevices,
        accounts: (profileForm.accounts || [])
          .filter((a) => hasFinancialContent(a))
          .map((a) => {
            if (isFinancialCredential(a)) {
              const title = getFinancialDisplayTitle(a);
              return {
                ...a,
                ...pickFinancialFields(a),
                category: 'Financial',
                appSite: title,
                type: title,
              };
            }
            return a;
          }),
      });
      setClientProfile(saved);
      setProfileForm({
        name: saved.name || '',
        phone: saved.phone || '',
        address: saved.address || '',
        snap_medicaid: saved.snap_medicaid || '',
        hardship_financing: Boolean(saved.hardship_financing),
        hardship_details: saved.hardship_details || '',
        child_info: Array.isArray(saved.child_info) ? saved.child_info : [],
        devices: (Array.isArray(saved.devices) ? saved.devices : []).map((d, i) => normalizeDeviceLine(d, i)),
        accounts: Array.isArray(saved.accounts) ? saved.accounts : [],
      });
      setEditingProfile(false);
      setProfileSaveMsg('Profile & devices saved!');
      setTimeout(() => setProfileSaveMsg(''), 3000);
    } catch (err) {
      alert(err.message || 'Could not save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCodeLookup = async (e) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setLookupError('');
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const result = await lookupByCode(lookupCode);
      if (!result) {
        setLookupError('No request found with that code.');
      } else {
        setLookupResult(result);
      }
    } catch (err) {
      setLookupError(err.message || 'Lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const allItems = [...tickets, ...quotes];
  const firstName = (allItems[0]?.name || 'there').split(' ')[0];
  const activeJobs = tickets.filter((t) => ['Pending', 'In Progress', 'Authorized'].includes(t.status)).length;
  const completedJobs = tickets.filter((t) => t.status === 'Completed').length;
  const techMsgCount = messages.filter((m) => m.isTech).length;
  const pendingRequests = quotes.filter(q => ['Pending', 'Replied', 'Estimated'].includes(q.status)).length;
  const pendingEstimates = [
    ...tickets.filter((t) => ticketRequiresAuthorization(t)),
    ...quotes.filter((q) => q.estimate_amount && !q.accepted_at && q.status !== 'Authorized' && q.status !== 'Converted'),
  ];

  if (!isSupabaseConfigured()) {
    return (
      <div className="portal-container page-container animate-fade-in">
        <div className="glass-panel" style={{ padding: '2rem', maxWidth: '36rem', margin: '0 auto' }}>
          <h2 className="portal-title">Client Portal</h2>
          <p className="text-muted" style={{ marginTop: '1rem' }}>
            Connect Supabase to load your real tickets and messages.
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="portal-container page-container animate-fade-in">
        <p className="text-muted">Loading session…</p>
      </div>
    );
  }

  if (!effectiveEmail) {
    return (
      <div className="portal-container page-container animate-fade-in">
        <div className="glass-panel" style={{ padding: '2rem', maxWidth: '28rem', margin: '0 auto' }}>
          <h2 className="portal-title">Client Portal</h2>
          {user?.email === 'jmcc5271@gmail.com' && (
            <div style={{ padding: '1rem', background: '#fef3c7', color: '#92400e', borderRadius: '8px', marginBottom: '1rem' }}>
              <strong>Testing as Tech:</strong> You are globally authenticated as admin. Please sign out from below or use incognito to view a client's portal.
              <button onClick={leavePortal} className="button secondary w-full mt-2" style={{borderColor: '#92400e', color: '#92400e'}}>Clear Global Session</button>
            </div>
          )}

          {/* ── Code Lookup (top, easiest access) ── */}
          <div style={{
            background: 'rgba(249, 115, 22, 0.06)',
            border: '1px solid rgba(249, 115, 22, 0.2)',
            borderRadius: '10px',
            padding: '1.25rem',
            marginBottom: '1.5rem',
          }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Search size={16} style={{ color: 'var(--primary)' }} /> Look Up by Request Code
            </h3>
            <form onSubmit={handleCodeLookup} style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 6S-A3K7"
                value={lookupCode}
                onChange={e => setLookupCode(e.target.value.toUpperCase())}
                style={{ textAlign: 'center', fontFamily: 'monospace', letterSpacing: '2px', fontWeight: 600 }}
              />
              <button type="submit" className="button" disabled={lookupLoading || !lookupCode.trim()}>
                {lookupLoading ? '...' : 'Go'}
              </button>
            </form>
            {lookupError && <p style={{ color: '#FCA5A5', fontSize: '0.85rem', marginTop: '0.5rem' }}>{lookupError}</p>}
            {lookupResult && <LookupResultCard lookupResult={lookupResult} />}
          </div>

          {/* ── Sign In / Create Account (Magic Link OR Email & Password) ── */}
          <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.85rem' }}>
            <button
              type="button"
              className={`button small-btn ${loginMethod === 'magic' ? '' : 'secondary'}`}
              style={{ flex: 1 }}
              onClick={() => setLoginMethod('magic')}
            >
              Magic Link
            </button>
            <button
              type="button"
              className={`button small-btn ${loginMethod === 'password' ? '' : 'secondary'}`}
              style={{ flex: 1 }}
              onClick={() => setLoginMethod('password')}
            >
              Email &amp; Password
            </button>
          </div>

          {loginMethod === 'magic' ? (
            <>
              <p className="text-muted" style={{ marginBottom: '0.75rem', fontSize: '0.9rem' }}>
                <strong>Sign in or create an account</strong> with a one-click email link to view all your requests, messages, and files.
              </p>
              <form onSubmit={handleMagicLink} className="form-grid" style={{ marginBottom: '1.5rem' }}>
                <input type="email" className="form-input" required value={otpEmail} onChange={(ev) => setOtpEmail(ev.target.value)} placeholder="you@example.com" />
                <button type="submit" className="button submit-button w-full" disabled={otpSending}>
                  {otpSending ? 'Sending…' : 'Email me a sign-in link'}
                </button>
              </form>
              {otpSent && <p style={{ color: 'var(--primary)', marginBottom: '1rem', fontSize: '0.95rem' }}>Check your inbox for the login link. After you open it, return here to see your tickets.</p>}
              {otpError && <p style={{ color: '#FCA5A5', marginBottom: '1rem' }}>{otpError}</p>}
            </>
          ) : (
            <form onSubmit={handlePasswordAuth} className="form-grid" style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
                <span className="text-sm font-semibold">
                  {pwdMode === 'signin' ? 'Sign In with Password' : 'Create Portal Account'}
                </span>
                <button
                  type="button"
                  onClick={() => { setPwdMode((m) => (m === 'signin' ? 'signup' : 'signin')); setPwdError(''); setPwdMsg(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  {pwdMode === 'signin' ? 'Need an account? Sign up' : 'Already registered? Sign in'}
                </button>
              </div>
              <input type="email" className="form-input" required value={pwdEmail} onChange={(ev) => setPwdEmail(ev.target.value)} placeholder="you@example.com" />
              <input type="password" className="form-input" required minLength={6} value={pwdValue} onChange={(ev) => setPwdValue(ev.target.value)} placeholder="Password (6+ characters)" />
              <button type="submit" className="button submit-button w-full" disabled={pwdBusy}>
                {pwdBusy ? 'Please wait…' : pwdMode === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
              {pwdMsg && <p style={{ color: '#34D399', fontSize: '0.85rem', margin: 0 }}>{pwdMsg}</p>}
              {pwdError && <p style={{ color: '#FCA5A5', fontSize: '0.85rem', margin: 0 }}>{pwdError}</p>}
            </form>
          )}

          <p className="text-muted text-sm" style={{ marginBottom: '0.75rem' }}>Or continue without an account</p>
          <form onSubmit={handleEmailGate} className="form-grid">
            <input type="email" className="form-input" required value={emailInput} onChange={(ev) => setEmailInput(ev.target.value)} placeholder="Same email as your intake" />
            <button type="submit" className="button secondary w-full">Continue with this email</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="portal-container page-container animate-fade-in">
      <div className="portal-sidebar glass-panel">
        <div className="client-info">
          <div className="avatar">{firstName.slice(0, 2).toUpperCase()}</div>
          <div>
            <h3>{allItems[0]?.name || 'Client'}</h3>
            <p className="text-muted">{effectiveEmail}</p>
            {user?.email && <p className="text-muted text-sm" style={{ marginTop: '0.25rem' }}>Signed in with magic link</p>}
            <button type="button" className="button secondary small-btn" style={{ marginTop: '0.5rem' }} onClick={leavePortal}>
              Sign out / change email
            </button>
          </div>
        </div>

        <nav className="portal-nav">
          <button type="button" className={`portal-nav-btn ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
            <LayoutDashboardIcon /> Overview
          </button>
          <button type="button" className={`portal-nav-btn ${activeTab === 'tickets' || activeTab === 'ticketDetail' ? 'active' : ''}`} onClick={() => { setActiveTab('tickets'); setSelectedTicketId(tickets[0]?.id || null); }}>
            <FileText size={18} /> Service Tickets
          </button>
          <button type="button" className={`portal-nav-btn ${activeTab === 'requests' ? 'active' : ''}`} onClick={() => setActiveTab('requests')}>
            <ClipboardList size={18} /> Info Requests
            {pendingRequests > 0 && <span className="badge">{pendingRequests}</span>}
          </button>
          <button type="button" className={`portal-nav-btn ${activeTab === 'intake' ? 'active' : ''}`} onClick={() => setActiveTab('intake')}>
            <Smartphone size={18} /> Intake Info
          </button>
          <button type="button" className={`portal-nav-btn ${activeTab === 'profile' ? 'active' : ''}`} onClick={() => setActiveTab('profile')}>
            <User size={18} /> My Profile &amp; Devices
          </button>
          <button type="button" className={`portal-nav-btn ${activeTab === 'messages' ? 'active' : ''}`} onClick={() => setActiveTab('messages')}>
            <MessageSquare size={18} /> Messages
            {techMsgCount > 0 && <span className="badge">{techMsgCount}</span>}
          </button>
        </nav>
        
        <div className="client-notifications" style={{ marginTop: 'auto', paddingTop: '2rem', fontSize: '0.85rem' }}>
          <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', color: 'var(--text-muted)' }}><Bell size={14}/> Notifications</h4>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={notifications.email} onChange={e => updateNotifications('email', e.target.checked)} style={{ accentColor: 'var(--primary)' }} />
            Email Updates
          </label>
          {(() => {
            const activeT = tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null;
            const smsState = getTicketSmsConsent(activeT, clientProfile);
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={smsState.authorized}
                    onChange={() => setShowSmsConsentModal(true)}
                    style={{ accentColor: 'var(--primary)' }}
                  />
                  <span>Text/SMS Updates</span>
                </label>
                <div className="text-xs" style={{ paddingLeft: '1.35rem', color: smsState.optedOut ? '#FCA5A5' : smsState.authorized ? '#34D399' : 'var(--text-muted)' }}>
                  {smsState.optedOut
                    ? 'Opted Out (STOP)'
                    : smsState.authorized
                      ? `Authorized (${smsState.phoneDisplay || smsState.phoneE164})`
                      : 'Click to authorize SMS'}
                </div>
              </div>
            );
          })()}
          {notifSaved && <p style={{ color: 'var(--primary)', fontSize: '0.75rem', marginTop: '0.5rem', fontWeight: 600 }}>✓ Preferences saved</p>}
        </div>
      </div>

      <div className="portal-content">
        {loadError && <p style={{ color: '#FCA5A5', marginBottom: '1rem' }}>{loadError}</p>}
        {loading && tickets.length === 0 && quotes.length === 0 && (
          <div className="overview-tab animate-fade-in">
            <Skeleton style={{ width: '200px', height: '32px', marginBottom: '1.5rem' }} />
            <div className="dashboard-stats">
              <Skeleton className="stat-card glass-panel" style={{ height: '80px' }} />
              <Skeleton className="stat-card glass-panel" style={{ height: '80px' }} />
            </div>
            <Skeleton style={{ width: '150px', height: '24px', marginTop: '2rem', marginBottom: '1rem' }} />
            <div className="requests-list">
              {[1, 2].map(i => <Skeleton key={i} className="request-card glass-panel" style={{ height: '100px' }} />)}
            </div>
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="overview-tab animate-fade-in">
            <h2 className="portal-title">Welcome back, {firstName}</h2>

            {/* ── Estimate Alert Banner ── */}
            {pendingEstimates.length > 0 && (
              <div style={{
                background: 'linear-gradient(135deg, rgba(249, 115, 22,0.18), rgba(249, 115, 22,0.07))',
                border: '2px solid rgba(249, 115, 22,0.55)',
                borderRadius: '10px',
                padding: '1.5rem',
                marginBottom: '1.5rem',
                animation: 'pulseGlow 2.5s ease-in-out infinite',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                  <AlertCircle size={28} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ flex: 1, minWidth: '200px' }}>
                    <strong style={{ color: 'var(--primary)', fontSize: '1.05rem', display: 'block', marginBottom: '0.3rem' }}>
                      ⚡ Action Required — {pendingEstimates.length} estimate{pendingEstimates.length > 1 ? 's' : ''} awaiting your authorization
                    </strong>
                    <p className="text-muted" style={{ fontSize: '0.875rem', margin: 0 }}>
                      {pendingEstimates.map(e => e.estimate_amount ? `$${e.estimate_amount}` : null).filter(Boolean).join(', ')}
                      {' '}Review and authorize to begin service.
                    </p>
                  </div>
                  <button className="button small-btn" style={{ flexShrink: 0 }} onClick={() => {
                    const firstTicket = pendingEstimates.find(e => e.job_type || e.service);
                    if (firstTicket && tickets.some(t => t.id === firstTicket.id)) {
                      setSelectedTicketId(firstTicket.id); setActiveTab('ticketDetail');
                    } else {
                      setActiveTab('requests');
                    }
                  }}>Review &amp; Authorize →</button>
                </div>
              </div>
            )}

            <div className="dashboard-stats">
              <div className="stat-card glass-panel">
                <Clock className="stat-icon text-warning" size={24} />
                <div className="stat-details">
                  <h4>Active Jobs</h4>
                  <span className="stat-number">{activeJobs}</span>
                </div>
              </div>
              <div className="stat-card glass-panel">
                <CheckCircle className="stat-icon text-success" size={24} />
                <div className="stat-details">
                  <h4>Completed</h4>
                  <span className="stat-number">{completedJobs}</span>
                </div>
              </div>
              <div className="stat-card glass-panel">
                <ClipboardList className="stat-icon" size={24} style={{color:'var(--primary)'}} />
                <div className="stat-details">
                  <h4>Info Requests</h4>
                  <span className="stat-number">{quotes.length}</span>
                </div>
              </div>
            </div>

            {/* ── Service Tickets ── */}
            {tickets.length > 0 && (
              <>
                <h3 style={{ marginTop: '2rem', marginBottom: '1rem', fontSize: '1rem' }}>Service Tickets</h3>
                <div className="requests-list">
                  {tickets.map((req) => (
                    <div key={req.id} className="request-card glass-panel" style={{cursor: 'pointer'}} onClick={() => { setSelectedTicketId(req.id); setActiveTab('ticketDetail'); }}>
                      <div className="request-header">
                        <span className="request-id">
                          <FileText size={16} /> {req.ticket_code || formatTicketId(req.id)}
                        </span>
                        <span className={`status-badge ${req.status.replace(/ /g, '-').toLowerCase()}`}>{req.status}</span>
                      </div>
                      <div className="request-body">
                        <h4>{formatJobType(req.job_type || req.service)}</h4>
                        <p className="text-muted">{req.brand} {req.device_type ? `• ${req.device_type}` : ''}</p>
                        <p className="request-date">Submitted: {new Date(req.created_at).toLocaleDateString()}</p>
                      </div>

                      {ticketRequiresAuthorization(req) && (
                        <div className="accept-quote-section">
                          <div className="accept-quote-info">
                            <p className="text-sm" style={{ color: '#FB923C', marginBottom: '0.5rem' }}>
                              💰 Service authorization &amp; digital signature required.
                              {req.estimate_amount ? ` Quoted: $${req.estimate_amount}` : ''}
                            </p>
                          </div>
                          <button
                            className="button accept-btn w-full"
                            onClick={(e) => { e.stopPropagation(); handleAccept(req.id); }}
                          >
                            <ThumbsUp size={16} />
                            Review &amp; Authorize Service
                          </button>
                        </div>
                      )}

                      {getTicketClientAuthorization(req) && (
                        <div className="accepted-badge">
                          <CheckCircle size={16} />
                          Digitally authorized on {formatAuthorizationDateTime(getTicketClientAuthorization(req).signedAt)}
                        </div>
                      )}

                      {req.status === 'Completed' && req.summary && (
                        <div className="summary-section" style={{ marginTop: '1rem' }}>
                          <div className="summary-header">
                            <FileCheck size={16} />
                            <span>Service Log</span>
                          </div>
                          <pre className="summary-text" style={{ maxHeight: '100px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{req.summary}</pre>
                          <p className="text-sm text-muted" style={{ marginTop: '0.5rem' }}>Click to view full details</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* ── Info Requests (Quotes) ── */}
            {quotes.length > 0 && (
              <>
                <h3 style={{ marginTop: '2rem', marginBottom: '1rem', fontSize: '1rem' }}>Information Requests</h3>
                <div className="requests-list">
                  {quotes.map((q) => (
                    <div key={q.id} className="request-card glass-panel" onClick={() => { setSelectedQuoteId(q.id); setActiveTab('requestDetail'); }} style={{cursor:'pointer'}}>
                      <div className="request-header">
                        <span className="request-id">
                          <ClipboardList size={16} /> {q.ticket_code || formatTicketId(q.id)}
                        </span>
                        <span className={`status-badge ${q.status.replace(/ /g, '-').toLowerCase()}`}>{q.status}</span>
                      </div>
                      <div className="request-body">
                        <h4>{formatJobType(q.service) || 'General Request'}</h4>
                        <p className="text-muted">{q.description?.substring(0, 80)}{q.description?.length > 80 ? '…' : ''}</p>
                        <p className="request-date">Submitted: {new Date(q.created_at).toLocaleDateString()}</p>
                      </div>
                      {q.tech_response && (
                        <div style={{ marginTop: '0.5rem', padding: '0.5rem 0.75rem', background: 'rgba(249, 115, 22,0.08)', borderRadius: '8px', fontSize: '0.85rem' }}>
                          <strong style={{ color: 'var(--primary)' }}>Tech Response:</strong> {q.tech_response.substring(0, 100)}{q.tech_response.length > 100 ? '…' : ''}
                        </div>
                      )}
                      {q.estimate_amount && (
                        <div style={{ marginTop: '0.75rem', padding: '0.75rem 1rem', background: 'rgba(249, 115, 22,0.1)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--primary)' }}>💰 Estimate: ${q.estimate_amount}</span>
                          {!q.accepted_at && q.status !== 'Authorized' && (
                            <button className="button small-btn accept-btn" onClick={(e) => { e.stopPropagation(); handleAcceptQuote(q.id); }} style={{ fontSize: '0.8rem', padding: '0.5rem 1rem' }}>
                              <ThumbsUp size={14} /> Review &amp; Authorize
                            </button>
                          )}
                          {q.accepted_at && <span style={{ color: '#34D399', fontSize: '0.85rem' }}>✓ Authorized</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            {tickets.length === 0 && quotes.length === 0 && !loading && (
              <p className="text-muted" style={{marginTop:'1.5rem'}}>No tickets or requests yet for this email. Submit an intake or info request to create one.</p>
            )}
          </div>
        )}

        {/* ── Tickets List Tab ── */}
        {activeTab === 'tickets' && (() => {
          const clientFilteredTickets = tickets.filter((t) =>
            ticketStatusFilter === 'ALL' ? true : (t.status || 'Pending') === ticketStatusFilter
          );
          const statusOpts = ['ALL', 'Pending', 'Needs Authorization', 'Authorized', 'In Progress', 'Completed'];
          return (
          <div className="overview-tab animate-fade-in">
            <h2 className="portal-title" style={{ marginBottom: '1rem' }}>Service Tickets</h2>
            {tickets.length > 0 && (
              <div className="client-filter-bar">
                {statusOpts.map((st) => {
                  const cnt = st === 'ALL' ? tickets.length : tickets.filter((t) => (t.status || 'Pending') === st).length;
                  return (
                    <button
                      key={st}
                      type="button"
                      className={`client-filter-pill ${ticketStatusFilter === st ? 'active' : ''}`}
                      onClick={() => setTicketStatusFilter(st)}
                    >
                      {st === 'ALL' ? 'All Tickets' : st} <span className="client-pill-cnt">{cnt}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {clientFilteredTickets.length === 0 ? (
              <p className="text-muted">No service tickets match the selected status.</p>
            ) : (
              <div className="requests-list">
                {clientFilteredTickets.map((req) => (
                  <div key={req.id} className="request-card glass-panel" style={{cursor: 'pointer'}} onClick={() => { setSelectedTicketId(req.id); setActiveTab('ticketDetail'); }}>
                    <div className="request-header">
                      <span className="request-id">
                        <FileText size={16} /> {req.ticket_code || formatTicketId(req.id)}
                      </span>
                      <span className={`status-badge ${req.status.replace(/ /g, '-').toLowerCase()}`}>{req.status}</span>
                    </div>
                    <div className="request-body">
                      <h4>{formatJobType(req.job_type || req.service)}</h4>
                      <p className="text-muted">{req.brand} {req.device_type ? `• ${req.device_type}` : ''}</p>
                      <p className="request-date">Submitted: {new Date(req.created_at).toLocaleDateString()}</p>
                    </div>
                    {ticketRequiresAuthorization(req) && (
                      <div className="accept-quote-section" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <span className="dev-badge orange">Authorization Required</span>
                        <button
                          type="button"
                          className="button small-btn accept-btn"
                          style={{ padding: '0.45rem 0.9rem', fontSize: '0.8rem' }}
                          onClick={(e) => { e.stopPropagation(); handleAccept(req.id); }}
                        >
                          <ShieldCheck size={14} /> Review &amp; Authorize
                        </button>
                      </div>
                    )}
                    {getTicketClientAuthorization(req) && (
                      <div className="accepted-badge" style={{ marginTop: '0.75rem' }}>
                        <CheckCircle size={15} />
                        Digitally authorized by {getTicketClientAuthorization(req).signedBy}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          );
        })()}

        {/* ── Dedicated Full-Page 5-Tab Ticket Workspace ── */}
        {activeTab === 'ticketDetail' && (() => {
          const ticket = tickets.find(t => t.id === selectedTicketId) || tickets[0];
          if (!ticket) return <p className="text-muted">No ticket selected.</p>;

          const visibleObjectives = getTicketObjectives(ticket).filter((o) => o.clientVisible !== false);
          const ticketResources = getTicketResources(ticket);
          const ticketLines = getTicketLines(ticket);
          const scheduledEvents = ticketEvents.filter((ev) => isScheduledEventType(ev.event_type));
          const totals = calculateInvoiceTotals(ticket.invoice_items || []);
          const paymentSchedule = extractPaymentSchedule(ticket);
          const retainerAmount = computeRetainerAmount(paymentSchedule, totals.subtotal);
          const milestoneBreakdown = computeMilestoneBreakdown(paymentSchedule, totals.subtotal);
          const needsAuth = ticketRequiresAuthorization(ticket);
          const clientAuth = getTicketClientAuthorization(ticket);

          const workspaceTabs = [
            { id: 'overview', label: 'Overview & Schedule', icon: Calendar, count: scheduledEvents.length || null },
            { id: 'devices', label: 'Devices & Intake', icon: Smartphone, count: ticketLines.length },
            { id: 'plan', label: 'Action Plan', icon: Layers, count: visibleObjectives.length + ticketResources.length },
            { id: 'invoice', label: 'Invoice & Payments', icon: ReceiptText, count: totals.billableItems.length },
            { id: 'messages', label: 'Messages', icon: MessageSquare, count: messages.length },
          ];

          return (
            <div className="overview-tab animate-fade-in">
              <button className="button secondary small-btn" style={{ marginBottom: '1rem' }} onClick={() => setActiveTab('tickets')}>
                &larr; Back to Tickets
              </button>

              {authSuccessNotice && (
                <div className="client-signed-banner" style={{ marginBottom: '1rem', justifyContent: 'space-between' }}>
                  <div className="flex items-center gap-2">
                    <CheckCircle size={18} style={{ flexShrink: 0 }} />
                    <span>{authSuccessNotice}</span>
                  </div>
                  <button type="button" className="slog-mini-btn" onClick={() => setAuthSuccessNotice('')}>Dismiss</button>
                </div>
              )}

              <div className="glass-panel" style={{ padding: '2rem' }}>
                <div className="flex justify-between items-start flex-wrap gap-4 mb-4">
                  <div>
                    <div className="flex items-center gap-3 flex-wrap mb-1">
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.15rem', fontWeight: 800, color: 'var(--primary)' }}>
                        {ticket.ticket_code || formatTicketId(ticket.id)}
                      </span>
                      <span className={`status-badge ${ticket.status.replace(/ /g, '-').toLowerCase()}`}>
                        {ticket.status}
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold mb-1">{formatJobType(ticket.job_type || ticket.service)}</h2>
                    <p className="text-muted text-sm">Submitted {new Date(ticket.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {(ticket.service === 'cost-saving-audit' || ticket.job_type === 'cost-saving-audit') &&
                      (ticket.intake?.reportUnlocked ||
                        ticket.status === 'Authorized' ||
                        ticket.status === 'Completed' ||
                        totals.totalPaid > 0) && (
                        <button
                          type="button"
                          className="button small-btn flex items-center gap-1.5"
                          onClick={() => generateCostSavingAuditPrint(ticket)}
                        >
                          <Printer size={15} /> View / Print Full Audit Report
                        </button>
                      )}
                    {needsAuth && (
                      <button
                        className="button accept-btn"
                        onClick={(e) => { e.stopPropagation(); handleAccept(ticket.id); }}
                      >
                        <ShieldCheck size={16} />
                        Review &amp; Authorize Service
                      </button>
                    )}
                  </div>
                </div>

                {needsAuth && (
                  <div className="client-auth-banner">
                    <div style={{ flex: 1, minWidth: '220px' }}>
                      <strong style={{ color: '#FB923C', display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.25rem' }}>
                        <AlertCircle size={17} /> Authorization &amp; Digital Signature Required
                      </strong>
                      <p className="text-xs text-muted" style={{ margin: 0, lineHeight: 1.5 }}>
                        Review your invoice estimate and action plan, then digitally sign to authorize service. Signing updates the Invoice, Action Plan &amp; Guide, Service Event Log, and ticket status automatically.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="button accept-btn"
                      style={{ padding: '0.65rem 1.15rem', fontSize: '0.85rem' }}
                      onClick={() => handleAccept(ticket.id)}
                    >
                      <ShieldCheck size={15} /> Review &amp; Digitally Sign
                    </button>
                  </div>
                )}

                {clientAuth && (
                  <div className="client-signed-banner" style={{ marginBottom: '1rem', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <div>
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <CheckCircle size={16} />
                        Digitally Authorized &amp; Signed by {clientAuth.signedBy}
                      </div>
                      <div className="text-xs" style={{ opacity: 0.85, marginTop: '0.2rem' }}>
                        {formatAuthorizationDateTime(clientAuth.signedAt)} · Ref: <span style={{ fontFamily: 'var(--font-mono)' }}>{clientAuth.authorizationId}</span> · Signed: {(clientAuth.documentsSigned || []).join(', ')}
                      </div>
                      {((ticket.intake?.signedDocuments && ticket.intake.signedDocuments.length > 0) || ticketFiles.some((f) => String(f.file_name || '').startsWith('Signed_'))) && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {(ticket.intake?.signedDocuments?.length ? ticket.intake.signedDocuments : ticketFiles.filter((f) => String(f.file_name || '').startsWith('Signed_')).map((f) => ({ id: f.id, fileName: f.file_name, url: f.storage_path })))
                            .filter((d) => d?.url)
                            .map((d, dIdx) => (
                              <a
                                key={`${d.id || d.fileName}-${dIdx}`}
                                href={d.url}
                                target="_blank"
                                rel="noreferrer"
                                className="dev-badge emerald"
                                style={{ textDecoration: 'none', fontSize: '0.7rem' }}
                              >
                                <Paperclip size={11} /> {d.fileName}
                              </a>
                            ))}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <button
                        type="button"
                        className="button secondary small-btn"
                        style={{ fontSize: '0.75rem' }}
                        onClick={() => generateInvoicePrint({ ...ticket, invoiceStatus: ticket.invoice_status, invoiceItems: ticket.invoice_items })}
                      >
                        <ReceiptText size={13} /> View Signed Invoice
                      </button>
                      <button
                        type="button"
                        className="button secondary small-btn"
                        style={{ fontSize: '0.75rem' }}
                        disabled={Boolean(sendingClientDocKind)}
                        onClick={() => handleClientEmailSignedDoc(ticket, 'invoice')}
                      >
                        <Mail size={13} /> {sendingClientDocKind === 'invoice' ? 'Sending...' : 'Email Invoice'}
                      </button>
                      {(visibleObjectives.length > 0 || ticketResources.length > 0) && (
                        <>
                          <button
                            type="button"
                            className="button secondary small-btn"
                            style={{ fontSize: '0.75rem' }}
                            onClick={() => generateConsultingActionPlanPrint(ticket, visibleObjectives, ticketResources, { clientOnly: true })}
                          >
                            <Printer size={13} /> View Signed Plan &amp; Guide
                          </button>
                          <button
                            type="button"
                            className="button secondary small-btn"
                            style={{ fontSize: '0.75rem' }}
                            disabled={Boolean(sendingClientDocKind)}
                            onClick={() => handleClientEmailSignedDoc(ticket, 'action-plan')}
                          >
                            <Mail size={13} /> {sendingClientDocKind === 'action-plan' ? 'Sending...' : 'Email Plan'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* 5-Tab Bar */}
                <div className="client-workspace-tabs" role="tablist">
                  {workspaceTabs.map((tb) => {
                    const TbIcon = tb.icon;
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        role="tab"
                        aria-selected={clientTicketTab === tb.id}
                        className={`client-tab-btn ${clientTicketTab === tb.id ? 'active' : ''}`}
                        onClick={() => setClientTicketTab(tb.id)}
                      >
                        <TbIcon size={15} />
                        <span>{tb.label}</span>
                        {tb.count !== null && <span className="client-pill-cnt">{tb.count}</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Overview & Scheduled Meetings / Consults */}
                {clientTicketTab === 'overview' && (
                  <div className="flex flex-col gap-6 mt-4">
                    <div className="dashboard-stats">
                      <div className="stat-card glass-panel">
                        <ReceiptText className="stat-icon" size={22} style={{ color: 'var(--primary)' }} />
                        <div className="stat-details">
                          <h4>Invoice Total</h4>
                          <span className="stat-number" style={{ fontSize: '1.35rem' }}>
                            {totals.hasHourly && totals.subtotal <= 0 ? 'TBD' : `$${totals.subtotal.toFixed(2)}`}
                          </span>
                        </div>
                      </div>
                      <div className="stat-card glass-panel">
                        <ShieldCheck className="stat-icon" size={22} style={{ color: '#34D399' }} />
                        <div className="stat-details">
                          <h4>Balance Due</h4>
                          <span className="stat-number" style={{ fontSize: '1.35rem', color: totals.balanceDue > 0 ? '#F97316' : '#34D399' }}>
                            ${totals.balanceDue.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="stat-card glass-panel">
                        <Calendar className="stat-icon" size={22} style={{ color: '#60A5FA' }} />
                        <div className="stat-details">
                          <h4>Scheduled Sessions</h4>
                          <span className="stat-number" style={{ fontSize: '1.35rem' }}>{scheduledEvents.length}</span>
                        </div>
                      </div>
                    </div>

                    {/* SMS Updates Authorization & Reply Instructions */}
                    {(() => {
                      const smsState = getTicketSmsConsent(ticket, clientProfile);
                      return (
                        <div className="p-5 glass-panel" style={{ borderRadius: '12px', border: smsState.authorized ? '1px solid rgba(52,211,153,0.3)' : '1px solid rgba(147,197,253,0.2)' }}>
                          <div className="flex justify-between items-center flex-wrap gap-3">
                            <div>
                              <div className="flex items-center gap-2 font-semibold text-sm" style={{ color: smsState.optedOut ? '#FCA5A5' : smsState.authorized ? '#34D399' : '#F8FAFC' }}>
                                <Smartphone size={16} />
                                {smsState.optedOut
                                  ? 'SMS Updates Opted Out (STOP)'
                                  : smsState.authorized
                                    ? `SMS/MMS Updates Authorized (${smsState.phoneDisplay || smsState.phoneE164})`
                                    : 'Get Real-Time Updates & Calendar Invites via SMS'}
                              </div>
                              <p className="text-xs text-muted mt-1" style={{ marginBottom: 0 }}>
                                {smsState.authorized
                                  ? `Need to send a photo or document for this ticket? Text it${publicSmsInfo.publicSmsNumber ? ` to ${publicSmsInfo.publicSmsNumber}` : ''} with code ${ticket.ticket_code || formatTicketId(ticket.id)} to update your ticket automatically.`
                                  : 'Authorize SMS/MMS updates to receive progress texts, .ics meeting invites, and reply with photos or documents.'}
                              </p>
                            </div>
                            <button
                              type="button"
                              className={`button ${smsState.authorized ? 'secondary' : 'accept-btn'} small-btn`}
                              onClick={() => setShowSmsConsentModal(true)}
                            >
                              {smsState.authorized ? 'Manage SMS Settings' : 'Authorize SMS Updates'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Scheduled Meetings & Consults */}
                    <div className="p-6 glass-panel" style={{ borderRadius: '12px' }}>
                      <h3 className="flex items-center gap-2 mb-4 text-lg font-semibold">
                        <Calendar size={20} style={{ color: '#60A5FA' }} /> Scheduled Meetings &amp; Consultations
                      </h3>
                      {scheduledEvents.length === 0 ? (
                        <p className="text-muted text-sm" style={{ margin: 0 }}>
                          No consultations or meetings scheduled on this ticket yet.
                        </p>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.9rem' }}>
                          {scheduledEvents.map((ev) => {
                            const m = ev.metadata || {};
                            const resolvedDate = m.entryDate || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[0] : '');
                            const resolvedTime = m.entryTime || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[1]?.slice(0, 5) : '') || '09:00';
                            const iv = buildMeetingInterval(resolvedDate, resolvedTime, m.durationMinutes || 60);
                            const evTitle = deriveCardHeadline(ev) || m.meetingTitle || m.topic || `${ev.event_type} Session`;
                            const whenText = formatEntryDateTime(resolvedDate, resolvedTime, m.dateTime, ev.created_at);
                            const meetStatus = m.meetingStatus || 'Confirmed';
                            const gcalUrl = iv.isValid
                              ? buildGoogleCalendarUrl({
                                  title: `${evTitle} (${meetStatus})`,
                                  start: iv.start,
                                  end: iv.end,
                                  location: m.location || '',
                                  description: m.notes || ev.note || '',
                                  attendees: m.attendees || '',
                                })
                              : '';
                            return (
                              <div key={ev.id} className="client-meeting-card">
                                <div className="flex justify-between items-center gap-2 mb-2">
                                  <span className="dev-badge blue" style={{ fontSize: '0.7rem' }}>{ev.event_type}</span>
                                  <span className={`dev-badge ${meetStatus === 'Confirmed' ? 'emerald' : meetStatus === 'Canceled' ? 'danger' : 'orange'}`} style={{ fontSize: '0.7rem' }}>
                                    {meetStatus}
                                  </span>
                                </div>
                                <div style={{ fontWeight: 700, fontSize: '1rem', color: '#F8FAFC' }}>{evTitle}</div>
                                <div className="text-xs text-muted mt-1">
                                  {whenText || 'Scheduled'}{m.durationMinutes ? ` · ${m.durationMinutes} mins` : ''}
                                </div>
                                {m.location && (
                                  <div className="text-xs mt-1" style={{ color: '#94A3B8' }}>Location / Link: {m.location}</div>
                                )}
                                {m.notes && (
                                  <div className="text-xs text-muted mt-2" style={{ whiteSpace: 'pre-wrap' }}>{m.notes}</div>
                                )}
                                {iv.isValid && (
                                  <div className="flex gap-2 flex-wrap mt-3">
                                    <a
                                      href={gcalUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="button secondary small-btn"
                                      style={{ textDecoration: 'none', fontSize: '0.75rem' }}
                                    >
                                      <ExternalLink size={12} /> Add to Google Calendar
                                    </a>
                                    <button
                                      type="button"
                                      className="button secondary small-btn"
                                      style={{ fontSize: '0.75rem' }}
                                      onClick={() =>
                                        downloadMeetingIcs({
                                          uid: `${String(ev.event_type).toLowerCase()}-${ev.id}@6thsensepersonal`,
                                          title: evTitle,
                                          start: iv.start,
                                          end: iv.end,
                                          location: m.location || '',
                                          description: m.notes || ev.note || '',
                                          attendees: m.attendees || '',
                                          meetingStatus: meetStatus,
                                        })
                                      }
                                    >
                                      <Download size={12} /> Download .ics
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Service Log Summary */}
                    {ticket.summary && (
                      <div className="p-6 glass-panel" style={{ borderRadius: '12px' }}>
                        <h3 className="flex items-center gap-2 mb-4 text-lg font-semibold">
                          <FileCheck size={20} style={{ color: 'var(--primary)' }} /> Service Log Summary
                        </h3>
                        <pre className="summary-text">{ticket.summary}</pre>
                      </div>
                    )}

                    {/* Ticket Accounts & Credentials + Password Manager CSV Export */}
                    {Array.isArray(ticket.intake?.credentials) && ticket.intake.credentials.length > 0 && (
                      <div className="p-6 glass-panel" style={{ borderRadius: '12px' }}>
                        <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
                          <h3 className="flex items-center gap-2 text-lg font-semibold m-0">
                            <Key size={20} style={{ color: '#60A5FA' }} /> Ticket Credentials &amp; Accounts ({ticket.intake.credentials.length})
                          </h3>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              className="button secondary small-btn"
                              onClick={() => setShowTicketCredSecrets((v) => !v)}
                            >
                              {showTicketCredSecrets ? <EyeOff size={13} /> : <Eye size={13} />}
                              {showTicketCredSecrets ? 'Hide Secrets' : 'Show Secrets'}
                            </button>
                            <button
                              type="button"
                              className="button small-btn"
                              onClick={() =>
                                exportCredentialsPasswordManagerCsv(
                                  ticket.intake.credentials,
                                  `${ticket.ticket_code || formatTicketId(ticket.id)}_Credentials.csv`
                                )
                              }
                            >
                              <Download size={13} /> Download CSV (Password Manager)
                            </button>
                          </div>
                        </div>
                        <div className="dev-table-wrap">
                          <table className="dev-spec-table">
                            <thead>
                              <tr>
                                <th>App / Account</th>
                                <th>Status</th>
                                <th>Login / Details</th>
                                <th>Password / PIN</th>
                              </tr>
                            </thead>
                            <tbody>
                              {ticket.intake.credentials.map((cred, ci) => {
                                const isFin = isFinancialCredential(cred);
                                const title = isFin ? getFinancialDisplayTitle(cred) : (cred.accountName || cred.type || 'Account');
                                const statusLabel = cred.accountStatus || cred.status || 'On File';
                                return (
                                  <tr key={ci}>
                                    <td style={{ fontWeight: 600 }}>{title}</td>
                                    <td><span className="dev-badge blue">{statusLabel}</span></td>
                                    <td className="monospace">{cred.username || cred.userId || cred.accountNumber || cred.cardNumber || '—'}</td>
                                    <td className="monospace">{cred.password ? (showTicketCredSecrets ? cred.password : '••••••••') : '—'}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Ticket Files & SMS Attachments */}
                    {ticketFiles.length > 0 && (
                      <div className="p-6 glass-panel" style={{ borderRadius: '12px' }}>
                        <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
                          <h3 className="flex items-center gap-2 text-lg font-semibold m-0">
                            <Paperclip size={20} style={{ color: '#C084FC' }} /> Ticket Files &amp; Attachments ({ticketFiles.length})
                          </h3>
                          <button
                            type="button"
                            className="button small-btn"
                            disabled={downloadingAllZip}
                            onClick={() => handleDownloadAllTicketFilesZip(ticket, ticketFiles)}
                          >
                            <Archive size={14} /> {downloadingAllZip ? 'Building ZIP...' : 'Download All Files (.zip)'}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ticketFiles.map((f) => {
                            const docTitle = formatDocumentTitle(f.file_name);
                            return (
                              <div key={f.id} className="dev-badge blue" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem' }}>
                                <a
                                  href={f.storage_path}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}
                                  title={`View ${docTitle}`}
                                >
                                  <Paperclip size={12} /> {docTitle}
                                  {(f.source === 'sms_inbound' || String(f.file_name || '').startsWith('sms_')) && (
                                    <span style={{ color: '#34D399', fontWeight: 700 }}>· SMS</span>
                                  )}
                                </a>
                                <a
                                  href={f.storage_path}
                                  download={f.file_name}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: '#FB923C', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                                  title={`Download ${f.file_name}`}
                                >
                                  <Download size={12} />
                                </a>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2: Devices & Intake */}
                {clientTicketTab === 'devices' && (
                  <div className="p-6 glass-panel mt-4" style={{ borderRadius: '12px' }}>
                    <div className="flex justify-between items-center flex-wrap gap-3 mb-5">
                      <h3 className="flex items-center gap-2 text-lg font-semibold m-0">
                        <Smartphone size={20} style={{ color: 'var(--primary)' }} /> Device &amp; Line Details
                      </h3>
                      <button type="button" className="button secondary small-btn" onClick={() => setActiveTab('intake')}>
                        Edit Devices / Intake
                      </button>
                    </div>
                    <DeviceLineDisplay lines={ticketLines} emptyText="No devices listed for this consulting request." />
                  </div>
                )}

                {/* Tab 3: Action Plan */}
                {clientTicketTab === 'plan' && (
                  <div className="mt-4">
                    {visibleObjectives.length === 0 && ticketResources.length === 0 ? (
                      <div className="p-6 glass-panel text-muted text-sm" style={{ borderRadius: '12px' }}>
                        No consulting action plan items have been published for this ticket yet.
                      </div>
                    ) : (
                      <div className="p-6 glass-panel client-action-plan-card" style={{ borderRadius: '12px' }}>
                        <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
                          <h3 className="flex items-center gap-2 text-lg font-semibold" style={{ margin: 0 }}>
                            <Target size={20} style={{ color: 'var(--primary)' }} /> Your Goals, Steps &amp; Needed Items
                          </h3>
                          <div className="flex items-center gap-2 flex-wrap">
                            {clientAuth && (
                              <span className="dev-badge emerald" style={{ fontSize: '0.72rem' }}>
                                ✔ Digitally Signed by {clientAuth.signedBy} ({clientAuth.authorizationId})
                              </span>
                            )}
                            {needsAuth && (
                              <button
                                type="button"
                                className="button small-btn accept-btn"
                                style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
                                onClick={() => handleAccept(ticket.id)}
                              >
                                <ShieldCheck size={14} /> Authorize &amp; Sign Plan
                              </button>
                            )}
                            <button
                              type="button"
                              className="button secondary small-btn"
                              onClick={() => generateConsultingActionPlanPrint(ticket, visibleObjectives, ticketResources, { clientOnly: true })}
                            >
                              <Printer size={14} /> Print / Save Action Plan
                            </button>
                          </div>
                        </div>
                        {visibleObjectives.length > 0 && (
                          <div className="flex flex-col gap-3 mb-4">
                            {visibleObjectives.map((obj) => (
                              <div key={obj.id} className="client-portal-obj-card">
                                <div className="flex justify-between items-center flex-wrap gap-2 mb-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="obj-code-pill">{obj.code}</span>
                                    <span className={`obj-tier-badge obj-tier-${(obj.tier || 'Primary').toLowerCase()}`}>
                                      {CLIENT_TIER_DISPLAY[obj.tier] || obj.tier}
                                    </span>
                                  </div>
                                  <span className="status-badge" style={{ fontSize: '0.72rem', padding: '0.15rem 0.55rem' }}>{obj.status}</span>
                                </div>
                                <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#F8FAFC', marginTop: '0.3rem' }}>{obj.title}</div>
                                {obj.description && (
                                  <div className="text-sm text-muted mt-1" style={{ whiteSpace: 'pre-wrap' }}>{obj.description}</div>
                                )}
                                <div className="text-xs text-muted mt-2 flex gap-4 flex-wrap">
                                  <span>Handled by: <strong style={{ color: '#F8FAFC' }}>{resolveAssigneeDisplay(obj.assignedTo, ticket.name)}</strong></span>
                                  {obj.dueDate && <span>Target Date: <strong style={{ color: '#F8FAFC' }}>{obj.dueDate}</strong></span>}
                                </div>
                                {(obj.steps || []).length > 0 && (
                                  <div className="obj-steps-box" style={{ marginTop: '0.65rem' }}>
                                    <div className="obj-steps-header">Action Steps</div>
                                    {obj.steps.map((s) => (
                                      <div key={s.id} className={`obj-step-row ${s.completed ? 'completed' : ''}`}>
                                        <span className="obj-step-check" style={{ cursor: 'default' }}>
                                          {s.completed ? <CheckCircle size={15} /> : <Circle size={15} />}
                                        </span>
                                        <div className="obj-step-content">
                                          <div className="obj-step-title-line">
                                            <span className="obj-step-num">Step {s.order}:</span>
                                            <span className="obj-step-title">{s.title}</span>
                                            <span className="obj-step-owner">{resolveAssigneeDisplay(s.assignedTo, ticket.name)}</span>
                                          </div>
                                          {s.instructions && <div className="obj-step-inst">{s.instructions}</div>}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {ticketResources.length > 0 && (
                          <div>
                            <h4 className="flex items-center gap-2 text-sm font-semibold mb-2" style={{ color: '#38bdf8' }}>
                              <Package size={15} /> Required Resources &amp; Preparation Checklist
                            </h4>
                            <div className="flex flex-col gap-2">
                              {ticketResources.map((r) => {
                                const isUrl = /^https?:\/\//i.test(r.contactOrLocation || '');
                                return (
                                  <div key={r.id} className="res-card" style={{ padding: '0.7rem 0.85rem' }}>
                                    <div className="flex justify-between items-center gap-2 flex-wrap">
                                      <div className="flex items-center gap-2">
                                        <span className="obj-code-pill res">{r.code}</span>
                                        <strong style={{ fontSize: '0.9rem', color: '#F8FAFC' }}>{r.name}</strong>
                                      </div>
                                      <span className="res-cat-badge">{r.status}</span>
                                    </div>
                                    <div className="text-xs text-muted mt-1">
                                      {r.category} • Responsible: <strong style={{ color: '#F8FAFC' }}>{resolveAssigneeDisplay(r.assignedTo, ticket.name)}</strong>
                                    </div>
                                    {r.contactOrLocation && (
                                      <div className="text-xs mt-1">
                                        {isUrl ? (
                                          <a href={r.contactOrLocation} target="_blank" rel="noreferrer" className="res-link">
                                            <ExternalLink size={11} /> {r.contactOrLocation}
                                          </a>
                                        ) : (
                                          <span style={{ color: '#94A3B8' }}>Where / Contact: {r.contactOrLocation}</span>
                                        )}
                                      </div>
                                    )}
                                    {r.notes && <div className="text-xs text-muted mt-1">{r.notes}</div>}
                                    {Array.isArray(r.attachments) && r.attachments.length > 0 && (
                                      <div className="flex flex-wrap gap-2 mt-2">
                                        {r.attachments.map((att, aIdx) => (
                                          att.url ? (
                                            <a
                                              key={`${att.id || att.fileName}-${aIdx}`}
                                              href={att.url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="dev-badge blue"
                                              style={{ textDecoration: 'none', fontSize: '0.7rem' }}
                                            >
                                              <Paperclip size={11} /> {att.fileName}
                                            </a>
                                          ) : (
                                            <span
                                              key={`${att.id || att.fileName}-${aIdx}`}
                                              className="dev-badge"
                                              style={{ fontSize: '0.7rem' }}
                                            >
                                              <Paperclip size={11} /> {att.fileName}
                                            </span>
                                          )
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 4: Invoice, Retainer, Milestones & Payment Plan */}
                {clientTicketTab === 'invoice' && (
                  <div className="flex flex-col gap-5 mt-4">
                    <div className="p-6 glass-panel" style={{ borderRadius: '12px' }}>
                      <div className="flex justify-between items-center flex-wrap gap-3 mb-5 pb-4" style={{ borderBottom: '1px solid rgba(191,219,254,0.14)' }}>
                        <h3 className="flex items-center gap-2 text-lg font-semibold m-0">
                          <ReceiptText size={20} style={{ color: 'var(--primary)' }} /> Invoice &amp; Payment Schedule
                        </h3>
                        <strong className="px-3 py-1 rounded-full text-sm" style={{ background: ticket.invoice_status === 'Paid In Full' ? 'rgba(16,185,129,0.14)' : 'rgba(249, 115, 22,0.14)', color: ticket.invoice_status === 'Paid In Full' ? '#34D399' : 'var(--primary)' }}>
                          {ticket.invoice_status || 'Estimate. Not final.'}
                        </strong>
                      </div>

                      {totals.billableItems.length > 0 ? (
                        <div className="mb-4">
                          {totals.billableItems.map((item, idx) => (
                            <div key={idx} className="flex justify-between mb-3 text-sm items-center" style={{ paddingBottom: '0.5rem', borderBottom: '1px solid rgba(200, 194, 184, 0.12)' }}>
                              <span className="text-gray-300"><span className="text-muted mr-2">{item.qty || 1}x</span> {item.description}</span>
                              <span className="font-medium text-gray-200">{item.price || 'TBD'}</span>
                            </div>
                          ))}
                          <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(191,219,254,0.18)' }}>
                            <div className="flex justify-between items-center">
                              <span style={{ fontWeight: 700, fontSize: '1rem' }}>Invoice Total</span>
                              <span style={{ fontWeight: 800, fontSize: '1.25rem', color: 'var(--primary)' }}>
                                {totals.hasHourly && totals.subtotal <= 0 ? 'TBD' : `$${totals.subtotal.toFixed(2)}`}
                              </span>
                            </div>
                            {totals.totalPaid > 0 && (
                              <div className="flex justify-between items-center mt-2 text-sm">
                                <span style={{ color: '#34D399' }}>Payments Applied</span>
                                <strong style={{ color: '#34D399' }}>-${totals.totalPaid.toFixed(2)}</strong>
                              </div>
                            )}
                            {totals.totalPaid > 0 && (
                              <div className="flex justify-between items-center mt-1 text-sm">
                                <span style={{ color: '#94A3B8', fontWeight: 700 }}>Remaining Balance</span>
                                <strong style={{ color: '#FB923C' }}>${totals.balanceDue.toFixed(2)}</strong>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-muted mb-4 italic text-center p-4 bg-black bg-opacity-20 rounded">Estimate pending evaluation.</p>
                      )}

                      {/* Immediate Retainer Box */}
                      {paymentSchedule.retainer.enabled && (
                        <div className="client-schedule-box retainer">
                          <div className="flex justify-between items-center flex-wrap gap-2">
                            <div>
                              <div className="text-xs font-bold" style={{ color: '#FB923C', textTransform: 'uppercase' }}>
                                Retainer · {paymentSchedule.retainer.dueTiming || 'Due Immediately'}
                              </div>
                              <div className="text-sm font-semibold" style={{ color: '#F8FAFC' }}>
                                {paymentSchedule.retainer.label || 'Retainer due upon authorization'} ({paymentSchedule.retainer.mode === 'percent' ? `${paymentSchedule.retainer.value}%` : `$${paymentSchedule.retainer.value}`})
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#F97316' }}>${retainerAmount.toFixed(2)}</div>
                              <span className={`dev-badge ${paymentSchedule.retainer.paid ? 'emerald' : 'orange'}`} style={{ fontSize: '0.68rem' }}>
                                {paymentSchedule.retainer.paid ? 'PAID' : 'DUE IMMEDIATELY'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Milestones */}
                      {milestoneBreakdown.rows.length > 0 && (
                        <div className="client-schedule-box">
                          <div className="flex justify-between items-center mb-2">
                            <strong className="text-xs" style={{ color: '#60A5FA', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                              Milestone Payment Schedule
                            </strong>
                            <span className="text-xs text-muted">
                              {milestoneBreakdown.totalPercent.toFixed(1)}% (${milestoneBreakdown.totalAmount.toFixed(2)})
                            </span>
                          </div>
                          <div className="flex flex-col gap-2">
                            {milestoneBreakdown.rows.map((m) => (
                              <div key={m.id} className="flex justify-between items-center flex-wrap gap-2 text-xs" style={{ padding: '0.5rem 0.65rem', background: 'rgba(8,11,18,0.65)', borderRadius: '8px', border: '1px solid rgba(191,219,254,0.12)' }}>
                                <div>
                                  <strong style={{ color: '#F8FAFC' }}>{m.title}</strong>
                                  <span className="text-muted"> ({m.mode === 'percent' ? `${m.value}%` : `$${m.value}`})</span>
                                  {m.condition && <div className="text-muted">{m.condition}{m.dueDate ? ` · Target: ${m.dueDate}` : ''}</div>}
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className={`dev-badge ${m.status === 'Paid' ? 'emerald' : m.status === 'Due Now' ? 'orange' : 'blue'}`} style={{ fontSize: '0.68rem' }}>
                                    {m.status}
                                  </span>
                                  <strong style={{ color: '#34D399', fontFamily: 'var(--font-mono)' }}>${m.computedAmount.toFixed(2)}</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Payment Plan Installments */}
                      {paymentSchedule.paymentPlan.enabled && paymentSchedule.paymentPlan.schedule.length > 0 && (
                        <div className="client-schedule-box">
                          <div className="flex justify-between items-center mb-2">
                            <strong className="text-xs" style={{ color: '#60A5FA', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                              Payment Plan ({paymentSchedule.paymentPlan.frequency})
                            </strong>
                            {paymentSchedule.paymentPlan.downPayment && (
                              <span className="text-xs text-muted">Down Payment: ${Number(paymentSchedule.paymentPlan.downPayment).toFixed(2)}</span>
                            )}
                          </div>
                          <div className="flex flex-col gap-2">
                            {paymentSchedule.paymentPlan.schedule.map((row, idx) => (
                              <div key={row.id || idx} className="flex justify-between items-center text-xs" style={{ padding: '0.45rem 0.65rem', background: 'rgba(8,11,18,0.65)', borderRadius: '8px', border: '1px solid rgba(191,219,254,0.12)' }}>
                                <span style={{ color: '#F8FAFC', fontWeight: 600 }}>Installment #{row.number || idx + 1} · Due {row.dueDate || 'TBD'}</span>
                                <div className="flex items-center gap-2">
                                  <span className={`dev-badge ${row.status === 'Paid' ? 'emerald' : row.status === 'Due Now' ? 'orange' : 'blue'}`} style={{ fontSize: '0.68rem' }}>
                                    {row.status || 'Pending'}
                                  </span>
                                  <strong style={{ color: '#34D399', fontFamily: 'var(--font-mono)' }}>${(parseFloat(row.amount) || 0).toFixed(2)}</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                          {paymentSchedule.paymentPlan.notes && (
                            <p className="text-xs text-muted mt-2" style={{ marginBottom: 0 }}>{paymentSchedule.paymentPlan.notes}</p>
                          )}
                        </div>
                      )}

                      <div className="flex gap-3 flex-wrap mt-5 items-center">
                        {needsAuth && (
                          <button
                            type="button"
                            className="button accept-btn flex-1 flex items-center justify-center gap-2 py-3"
                            onClick={() => handleAccept(ticket.id)}
                          >
                            <ShieldCheck size={18} /> Approve &amp; Digitally Sign Invoice
                          </button>
                        )}
                        <button className="button flex-1 flex items-center justify-center gap-2 py-3" onClick={() => generateInvoicePrint({ ...ticket, invoiceStatus: ticket.invoice_status, invoiceItems: ticket.invoice_items })}>
                          <Download size={18}/> Print / Save {clientAuth ? 'Signed ' : ''}Invoice
                        </button>
                        {(ticket.service === 'cost-saving-audit' || ticket.job_type === 'cost-saving-audit' || ticket.intake?.auditAnswers || ticket.intake?.breakdown) && (
                          <button
                            className="button secondary flex-1 flex items-center justify-center gap-2 py-3"
                            onClick={() => generateCostSavingAuditPrint(ticket)}
                          >
                            <TrendingUp size={18} className="text-primary"/> Print / Save Audit Report
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 5: Direct Ticket Messages */}
                {clientTicketTab === 'messages' && (
                  <div className="p-6 glass-panel mt-4" style={{ borderRadius: '12px' }}>
                    <h3 className="flex items-center gap-2 mb-4 text-lg font-semibold">
                      <MessageSquare size={20} style={{ color: 'var(--primary)' }} /> Support Chat for {ticket.ticket_code || formatTicketId(ticket.id)}
                    </h3>
                    <div className="message-list" style={{ maxHeight: '360px', overflowY: 'auto' }}>
                      {messages.length === 0 && <p className="text-muted text-sm">No messages yet. Start the conversation.</p>}
                      {messages.map((msg) => (
                        <div key={msg.id} className={`message-bubble ${msg.isTech ? 'tech' : 'client'}`}>
                          <div className="message-sender">
                            {msg.sender}
                            {msg.channel === 'sms' && <span className="sms-chat-channel-pill">SMS</span>}
                            <span className="message-time">{msg.time}</span>
                          </div>
                          <div className="message-text">{msg.text}</div>
                          {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-2">
                              {msg.attachments.map((att, aIdx) => (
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
                      ))}
                    </div>
                    <form onSubmit={sendMessage} className="message-input-area" style={{ marginTop: '1rem' }}>
                      <input
                        type="text"
                        className="form-input chat-input"
                        placeholder="Type your message to Jonathan…"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                      />
                      <button type="submit" className="button square-btn" disabled={!newMessage.trim()}>
                        <MessageSquare size={18} />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ── Info Requests Tab ── */}
        {activeTab === 'requests' && (
          <div className="overview-tab animate-fade-in">
            <h2 className="portal-title">Information Requests</h2>
            {quotes.length === 0 ? (
              <p className="text-muted">No information requests found for this email.</p>
            ) : (
              <div className="requests-list">
                {quotes.map((q) => (
                  <div key={q.id} className="request-card glass-panel" style={{cursor: 'pointer'}} onClick={() => { setSelectedQuoteId(q.id); setActiveTab('requestDetail'); }}>
                    <div className="request-header">
                      <span className="request-id" style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary)' }}>
                        {q.ticket_code || formatTicketId(q.id)}
                      </span>
                      <span className={`status-badge ${q.status.replace(/ /g, '-').toLowerCase()}`}>{q.status}</span>
                    </div>
                    <div className="request-body" style={{ marginBottom: '0.75rem' }}>
                      <h4>{formatJobType(q.service) || 'General Request'}</h4>
                      <p className="request-date">Submitted: {new Date(q.created_at).toLocaleDateString()}</p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                      {q.device_type && <div><span className="text-muted">Device:</span> {q.device_type}</div>}
                      {q.brand && <div><span className="text-muted">Brand:</span> {q.brand}</div>}
                      {q.os && <div><span className="text-muted">OS:</span> {q.os}</div>}
                      {q.priority && <div><span className="text-muted">Priority:</span> {q.priority}</div>}
                      {q.preferred_contact && <div><span className="text-muted">Contact Via:</span> {q.preferred_contact}</div>}
                    </div>
                    {q.estimate_amount && (
                      <div style={{ padding: '0.75rem 1rem', background: 'rgba(249, 115, 22,0.1)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '1.05rem' }}>💰 Estimate: ${q.estimate_amount}</span>
                        {!q.accepted_at && q.status !== 'Authorized' && (
                          <button className="button small-btn accept-btn" onClick={(e) => { e.stopPropagation(); handleAcceptQuote(q.id); }} disabled={acceptingQuote === q.id} style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}>
                            <ThumbsUp size={14} /> {acceptingQuote === q.id ? '...' : 'Authorize'}
                          </button>
                        )}
                        {q.accepted_at && <span style={{ color: '#34D399', fontSize: '0.85rem' }}>✓ Authorized</span>}
                      </div>
                    )}
                    {q.tech_response && (
                      <div style={{ padding: '0.75rem', background: 'rgba(249, 115, 22,0.08)', borderRadius: '8px', fontSize: '0.85rem' }}>
                        <strong style={{ color: 'var(--primary)' }}>Tech Response:</strong>
                        <p style={{ marginTop: '0.25rem' }}>{q.tech_response.substring(0, 150)}{q.tech_response.length > 150 ? '…' : ''}</p>
                      </div>
                    )}
                    <p className="text-sm text-muted" style={{ marginTop: '0.5rem' }}>Click to view full details →</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Request Detail Tab ── */}
        {activeTab === 'requestDetail' && (() => {
          const q = quotes.find(x => x.id === selectedQuoteId) || quotes[0];
          if (!q) return <p className="text-muted">No request selected.</p>;
          return (
            <div className="overview-tab animate-fade-in">
              <button className="button secondary small-btn" style={{ marginBottom: '1rem' }} onClick={() => setActiveTab('requests')}>
                &larr; Back to Requests
              </button>
              <div className="glass-panel" style={{ padding: '2rem' }}>
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h2 className="text-2xl font-bold mb-2">{formatJobType(q.service) || 'General Request'}</h2>
                    <p className="text-muted text-lg">{q.ticket_code || formatTicketId(q.id)} • Submitted {new Date(q.created_at).toLocaleDateString()}</p>
                  </div>
                  <span className={`status-badge ${q.status.replace(/ /g, '-').toLowerCase()}`} style={{ fontSize: '1rem', padding: '0.5rem 1rem' }}>
                    {q.status}
                  </span>
                </div>

                {/* Device & Line Details */}
                <div style={{ marginBottom: '1.5rem' }}>
                  <DeviceLineDisplay lines={getQuoteLines(q)} emptyText="No devices listed for this request." />
                </div>

                {/* Submitted Goals / Objectives */}
                {(() => {
                  const quoteObjs = getTicketObjectives(q).filter((o) => o.clientVisible !== false);
                  if (quoteObjs.length === 0) return null;
                  return (
                    <div style={{ padding: '1rem', background: 'rgba(249, 115, 22,0.06)', border: '1px solid rgba(249, 115, 22,0.2)', borderRadius: '8px', marginBottom: '1.5rem' }}>
                      <strong style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.65rem' }}>
                        <Target size={16} /> Your Goals &amp; Objectives
                      </strong>
                      <div className="flex flex-col gap-2">
                        {quoteObjs.map((obj) => (
                          <div key={obj.id} className="client-portal-obj-card">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="obj-code-pill">{obj.code}</span>
                              <span className={`obj-tier-badge obj-tier-${(obj.tier || 'Primary').toLowerCase()}`}>
                                {CLIENT_TIER_DISPLAY[obj.tier] || obj.tier}
                              </span>
                            </div>
                            <div style={{ fontWeight: 600, color: '#F8FAFC' }}>{obj.title}</div>
                            {obj.description && <div className="text-xs text-muted mt-1" style={{ whiteSpace: 'pre-wrap' }}>{obj.description}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Details Grid */}
                <div className="grid grid-cols-2 gap-4 mb-6" style={{ fontSize: '0.9rem' }}>
                  {q.priority && <div><span className="text-muted block text-xs uppercase tracking-wider mb-1">Priority</span>{q.priority}</div>}
                  {q.preferred_contact && <div><span className="text-muted block text-xs uppercase tracking-wider mb-1">Preferred Contact</span>{q.preferred_contact}</div>}
                  {q.request_type && <div><span className="text-muted block text-xs uppercase tracking-wider mb-1">Request Type</span>{q.request_type}</div>}
                </div>

                {/* Description */}
                {q.description && (() => {
                  const cleanedDesc = q.description
                    .replace(/--- Client Goals \/ Objectives ---[\s\S]*?(?=---|$)/i, '')
                    .replace(/--- Per-Line Device & Service Details ---[\s\S]*$/i, '')
                    .trim();
                  if (!cleanedDesc) return null;
                  return (
                    <div style={{ padding: '1rem', background: 'rgba(200, 194, 184, 0.12)', borderRadius: '8px', marginBottom: '1.5rem' }}>
                      <strong className="text-muted" style={{ display: 'block', marginBottom: '0.5rem' }}>Description</strong>
                      <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{cleanedDesc}</p>
                    </div>
                  );
                })()}

                {/* Tech Response */}
                {q.tech_response && (
                  <div style={{ padding: '1rem', background: 'rgba(249, 115, 22,0.08)', borderRadius: '8px', marginBottom: '1.5rem', border: '1px solid rgba(249, 115, 22,0.15)' }}>
                    <strong style={{ color: 'var(--primary)', display: 'block', marginBottom: '0.5rem' }}>Tech Response</strong>
                    <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{q.tech_response}</p>
                  </div>
                )}

                {/* Estimate & Authorization */}
                {q.estimate_amount && (
                  <div style={{
                    padding: '1.5rem',
                    background: 'linear-gradient(135deg, rgba(249, 115, 22,0.1), rgba(249, 115, 22,0.03))',
                    border: '1px solid rgba(249, 115, 22,0.25)',
                    borderRadius: '12px',
                    marginBottom: '1.5rem',
                  }}>
                    <div className="flex justify-between items-center mb-4">
                      <span className="text-muted uppercase tracking-wider text-xs font-semibold">Quoted Price</span>
                      <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)' }}>${q.estimate_amount}</span>
                    </div>
                    {q.accepted_at ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#34D399', fontWeight: 600 }}>
                        <CheckCircle size={18} /> Service authorized on {new Date(q.accepted_at).toLocaleDateString()}
                      </div>
                    ) : q.status !== 'Authorized' ? (
                      <button
                        className="button accept-btn w-full flex items-center justify-center gap-2 py-3"
                        onClick={() => handleAcceptQuote(q.id)}
                      >
                        <ThumbsUp size={18} />
                        Review &amp; Digitally Authorize Service
                      </button>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#34D399', fontWeight: 600 }}>
                        <CheckCircle size={18} /> Authorized
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {activeTab === 'intake' && (() => {
          const ticket = tickets.find(t => t.id === selectedTicketId) || tickets[0];
          if (!ticket) return <p className="text-muted">No tickets found.</p>;
          return (
            <div className="intake-tab glass-panel animate-fade-in" style={{padding: '2rem'}}>
              <div className="flex justify-between items-center mb-6">
                <h3>Intake Information</h3>
                {tickets.length > 1 && (
                  <select className="form-input" style={{width: '200px'}} value={ticket.id} onChange={(e) => { setSelectedTicketId(e.target.value); setEditingIntake(false); }}>
                    {tickets.map(t => <option key={t.id} value={t.id}>{t.ticket_code || formatTicketId(t.id)}</option>)}
                  </select>
                )}
              </div>
              
              {!editingIntake ? (
                <div>
                  {(() => {
                    const intakeObjs = getTicketObjectives(ticket).filter((o) => o.clientVisible !== false);
                    if (intakeObjs.length === 0) return null;
                    return (
                      <div className="mb-6">
                        <label className="text-muted block text-sm mb-2">Your Goals &amp; Objectives</label>
                        <div className="flex flex-col gap-2">
                          {intakeObjs.map((obj) => (
                            <div key={obj.id} className="client-portal-obj-card">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <span className="obj-code-pill">{obj.code}</span>
                                <span className={`obj-tier-badge obj-tier-${(obj.tier || 'Primary').toLowerCase()}`}>
                                  {CLIENT_TIER_DISPLAY[obj.tier] || obj.tier}
                                </span>
                              </div>
                              <div style={{ fontWeight: 600, color: '#F8FAFC' }}>{obj.title}</div>
                              {obj.description && <div className="text-xs text-muted mt-1" style={{ whiteSpace: 'pre-wrap' }}>{obj.description}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="mb-6">
                    <DeviceLineDisplay lines={getTicketLines(ticket)} emptyText="No devices listed for this consulting request." />
                  </div>
                  <div className="mb-6">
                    <label className="text-muted block text-sm">Notes</label>
                    <div style={{whiteSpace:'pre-wrap'}}>
                      {(ticket.notes || '').replace(/--- Client Goals \/ Objectives ---[\s\S]*?(?=---|$)/i, '').trim() || '—'}
                    </div>
                  </div>
                  <button onClick={() => startEditIntake(ticket)} className="button">Edit Information</button>
                </div>
              ) : (
                <form onSubmit={handleSaveIntake}>
                  <DeviceLineEditor
                    lines={intakeForm.lines || []}
                    onChange={(nextLines) => setIntakeForm({ ...intakeForm, lines: nextLines })}
                    title="Edit Devices & Lines"
                  />
                  <div className="form-group mb-4 mt-4">
                    <label className="form-label">Notes</label>
                    <textarea className="form-input" rows="4" value={intakeForm.notes || ''} onChange={e=>setIntakeForm({...intakeForm, notes: e.target.value})}></textarea>
                  </div>
                  <div className="flex justify-end gap-3">
                    <button type="submit" className="button" disabled={savingIntake}>{savingIntake ? 'Saving...' : 'Save Changes'}</button>
                    <button type="button" className="button secondary" onClick={() => setEditingIntake(false)}>Cancel</button>
                  </div>
                </form>
              )}
            </div>
          );
        })()}

        {activeTab === 'profile' && (
          <div className="intake-tab glass-panel animate-fade-in" style={{ padding: '2rem' }}>
            <div className="flex justify-between items-center mb-6" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h2 className="portal-title" style={{ marginBottom: '0.25rem' }}>My Profile &amp; Saved Devices</h2>
                <p className="text-muted text-sm" style={{ margin: 0 }}>
                  Your contact details, saved devices &amp; lines, and account credentials.
                </p>
              </div>
              {user?.email && !editingProfile && (
                <button type="button" className="button small-btn" onClick={() => setEditingProfile(true)}>
                  Edit Profile &amp; Devices
                </button>
              )}
            </div>

            {profileSaveMsg && (
              <div style={{ padding: '0.75rem 1rem', background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.35)', borderRadius: '8px', color: '#34D399', marginBottom: '1rem', fontSize: '0.88rem' }}>
                ✓ {profileSaveMsg}
              </div>
            )}

            {!user?.email ? (
              <div style={{ padding: '1.5rem', background: 'rgba(249, 115, 22, 0.08)', border: '1px solid rgba(249, 115, 22, 0.25)', borderRadius: '10px' }}>
                <h3 style={{ color: 'var(--primary)', marginBottom: '0.5rem' }}>Register / Sign In to Save Your Profile</h3>
                <p className="text-muted text-sm" style={{ marginBottom: '1rem' }}>
                  You are currently viewing tickets without signing in. Sign in with a magic link to save your devices, line details, and profile across all future tickets and requests.
                </p>
                <form onSubmit={handleMagicLink} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', maxWidth: '460px' }}>
                  <input
                    type="email"
                    className="form-input"
                    required
                    value={otpEmail || effectiveEmail}
                    onChange={(ev) => setOtpEmail(ev.target.value)}
                    placeholder="you@example.com"
                    style={{ flex: 1, minWidth: '200px' }}
                  />
                  <button type="submit" className="button small-btn" disabled={otpSending}>
                    {otpSending ? 'Sending...' : 'Email Sign-In Link'}
                  </button>
                </form>
                {otpSent && <p style={{ color: 'var(--primary)', marginTop: '0.75rem', fontSize: '0.88rem' }}>Check your inbox for the sign-in link!</p>}
              </div>
            ) : !editingProfile ? (
              <div className="flex flex-col gap-6">
                {/* Contact & Benefits Summary */}
                <div className="dev-card">
                  <div className="dev-card-header">
                    <span className="dev-card-title"><User size={16} /> Personal &amp; Eligibility Details</span>
                  </div>
                  <div className="dev-card-body">
                    <div className="dev-spec-grid">
                      <div><span className="text-muted block text-xs">Name</span><strong>{profileForm.name || allItems[0]?.name || '—'}</strong></div>
                      <div><span className="text-muted block text-xs">Email</span><strong>{user.email}</strong></div>
                      <div><span className="text-muted block text-xs">Phone</span><strong>{profileForm.phone || '—'}</strong></div>
                      <div><span className="text-muted block text-xs">Physical Address</span><strong>{profileForm.address || '—'}</strong></div>
                      <div><span className="text-muted block text-xs">SNAP / Medicaid</span><strong>{profileForm.snap_medicaid === 'yes' ? 'Yes' : profileForm.snap_medicaid === 'no' ? 'No' : 'Not Specified'}</strong></div>
                      <div><span className="text-muted block text-xs">Hardship Consideration</span><strong>{profileForm.hardship_financing ? 'Requested' : 'No'}</strong></div>
                      <div>
                        <span className="text-muted block text-xs">SMS / Text Updates</span>
                        <div className="flex items-center gap-2 flex-wrap mt-0.5">
                          <strong style={{ color: clientProfile?.sms_authorized ? '#34D399' : '#94A3B8' }}>
                            {clientProfile?.sms_authorized ? `Authorized (${clientProfile.sms_phone_e164 || profileForm.phone || 'Active'})` : 'Not Authorized'}
                          </strong>
                          <button type="button" className="slog-mini-btn" onClick={() => setShowSmsConsentModal(true)}>
                            {clientProfile?.sms_authorized ? 'Manage' : 'Enable SMS'}
                          </button>
                        </div>
                      </div>
                    </div>
                    {profileForm.hardship_financing && profileForm.hardship_details && (
                      <div className="client-hardship-box" style={{ marginTop: '0.75rem' }}>{profileForm.hardship_details}</div>
                    )}
                    {profileForm.child_info && profileForm.child_info.length > 0 && (
                      <div className="client-child-card" style={{ marginTop: '0.75rem' }}>
                        <div className="client-child-card-title">Parental-Managed Child Information</div>
                        {profileForm.child_info.map((c, ci) => {
                          const age = calculateAgeFromDob(c.dob);
                          return (
                            <div key={ci} style={{ marginBottom: ci < profileForm.child_info.length - 1 ? '0.4rem' : 0 }}>
                              <strong>{c.name || 'Child'}</strong> — {c.dob ? `DOB: ${c.dob}${age !== null ? ` (Age ${age})` : ''}` : 'DOB: —'}
                              {c.email ? ` • ${c.email}` : ''}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Saved Devices & Lines */}
                <div>
                  <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Smartphone size={18} style={{ color: 'var(--primary)' }} /> My Devices &amp; Lines ({profileForm.devices.length})
                  </h3>
                  <DeviceLineDisplay
                    lines={profileForm.devices}
                    emptyText="No devices saved on your profile yet. Click 'Edit Profile & Devices' to add one."
                  />
                </div>

                {/* Saved Accounts */}
                <div className="dev-card">
                  <div className="dev-card-header">
                    <span className="dev-card-title"><Shield size={16} /> Saved Accounts ({profileForm.accounts.length})</span>
                    {profileForm.accounts.length > 0 && (
                      <button
                        type="button"
                        className="button secondary small-btn"
                        onClick={() => exportCredentialsPasswordManagerCsv(profileForm.accounts, '6th_Sense_Saved_Credentials.csv')}
                        title="Export credentials as a CSV ready to import into Chrome, Bitwarden, 1Password, or Apple Passwords"
                      >
                        <Download size={13} /> Download CSV (Password Manager)
                      </button>
                    )}
                  </div>
                  <div className="dev-card-body">
                    {profileForm.accounts.length === 0 ? (
                      <p className="text-muted text-sm" style={{ margin: 0 }}>No saved accounts on your profile yet.</p>
                    ) : (
                      <div className="dev-table-wrap">
                        <table className="dev-spec-table">
                          <thead>
                            <tr>
                              <th>App / Site</th>
                              <th>Status</th>
                              <th>User ID / Login</th>
                              <th>Notes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {profileForm.accounts.map((acc, ai) => {
                              const isFin = isFinancialCredential(acc);
                              const finLines = isFin ? getFinancialDetailLines(acc) : [];
                              return (
                                <tr key={ai}>
                                  <td style={{ fontWeight: 600 }}>
                                    {isFin && (
                                      <div style={{ marginBottom: '0.2rem' }}>
                                        <span className="cred-financial-badge">
                                          <CreditCard size={10} /> {acc.financialSubType || 'Financial'}
                                        </span>
                                      </div>
                                    )}
                                    {isFin ? getFinancialDisplayTitle(acc) : (acc.appSite || 'Account')}
                                  </td>
                                  <td><span className="dev-badge blue">{acc.status || 'Saved'}</span></td>
                                  <td className="monospace">
                                    {isFin ? (
                                      finLines.length > 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', fontSize: '0.75rem' }}>
                                          {finLines.map((l, li) => (
                                            <span key={li} style={{ fontFamily: l.monospace ? 'monospace' : 'inherit' }}>
                                              <span className="text-muted">{l.label}:</span> {l.value}
                                            </span>
                                          ))}
                                        </div>
                                      ) : '—'
                                    ) : (
                                      acc.userId || '—'
                                    )}
                                  </td>
                                  <td>{acc.notes || '—'}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="flex flex-col gap-6">
                <div className="dev-card">
                  <div className="dev-card-header">
                    <span className="dev-card-title"><User size={16} /> Personal &amp; Eligibility Details</span>
                  </div>
                  <div className="dev-card-body">
                    <div className="dev-spec-grid">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Full Name</label>
                        <input type="text" className="form-input text-sm" value={profileForm.name} onChange={e => setProfileForm({ ...profileForm, name: e.target.value })} />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Phone Number</label>
                        <input type="tel" className="form-input text-sm" value={profileForm.phone} onChange={e => setProfileForm({ ...profileForm, phone: formatPhone(e.target.value) })} />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Physical Address</label>
                        <input type="text" className="form-input text-sm" value={profileForm.address} onChange={e => setProfileForm({ ...profileForm, address: e.target.value })} placeholder="123 Main St, City, State ZIP" />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">SNAP / Medicaid</label>
                        <select className="form-input text-sm" value={profileForm.snap_medicaid} onChange={e => setProfileForm({ ...profileForm, snap_medicaid: e.target.value })}>
                          <option value="">Not Specified</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ marginTop: '0.9rem' }}>
                      <label className="checkbox-label text-sm" style={{ gap: '0.5rem' }}>
                        <input
                          type="checkbox"
                          checked={!!profileForm.hardship_financing}
                          onChange={e => setProfileForm({ ...profileForm, hardship_financing: e.target.checked })}
                          style={{ width: '16px', height: '16px' }}
                        />
                        <span>Request hardship consideration for future services</span>
                      </label>
                      {profileForm.hardship_financing && (
                        <textarea
                          className="form-input text-sm"
                          rows={2}
                          style={{ marginTop: '0.5rem' }}
                          placeholder="Optional hardship details..."
                          value={profileForm.hardship_details}
                          onChange={e => setProfileForm({ ...profileForm, hardship_details: e.target.value })}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Devices & Lines Editor */}
                <DeviceLineEditor
                  lines={profileForm.devices}
                  onChange={(nextDevices) => setProfileForm({ ...profileForm, devices: nextDevices })}
                  title="My Devices & Lines"
                  subtitle="Add or update any smartphones, tablets, laptops, desktops, or other devices on your account."
                />

                {/* Saved Accounts Editor */}
                <div className="dev-card">
                  <div className="dev-card-header">
                    <span className="dev-card-title"><Shield size={16} /> Saved Accounts</span>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="button secondary small-btn"
                        onClick={() => setProfileForm({
                          ...profileForm,
                          accounts: [...profileForm.accounts, { appSite: '', status: 'Saved', userId: '', password: '', notes: '' }],
                        })}
                      >
                        <Plus size={14} /> Add Account
                      </button>
                      <button
                        type="button"
                        className="button secondary small-btn"
                        onClick={() => setProfileForm({
                          ...profileForm,
                          accounts: [...profileForm.accounts, { ...createEmptyFinancialCredential('Bank Account'), userId: '', status: 'Saved' }],
                        })}
                      >
                        <CreditCard size={14} /> Add Financial Account
                      </button>
                    </div>
                  </div>
                  <div className="dev-card-body">
                    {profileForm.accounts.length === 0 ? (
                      <p className="text-muted text-xs" style={{ margin: 0 }}>Click &quot;Add Account&quot; or &quot;Add Financial Account&quot; to store logins, bank accounts, cards, or pay apps on your profile.</p>
                    ) : (
                      profileForm.accounts.map((acc, ai) => (
                        isFinancialCredential(acc) ? (
                          <div key={ai} className="cred-edit-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
                              <span className="cred-financial-badge">
                                <CreditCard size={11} /> Financial Account
                              </span>
                              <button
                                type="button"
                                className="slog-icon-btn danger"
                                onClick={() => setProfileForm({
                                  ...profileForm,
                                  accounts: profileForm.accounts.filter((_, idx) => idx !== ai),
                                })}
                                title="Remove financial account"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                            <FinancialCredentialFields
                              value={acc}
                              loginFieldKey="userId"
                              onChange={(updated) => {
                                const next = [...profileForm.accounts];
                                next[ai] = { ...next[ai], ...updated };
                                setProfileForm({ ...profileForm, accounts: next });
                              }}
                              compact
                            />
                          </div>
                        ) : (
                          <div key={ai} className="dev-spec-grid" style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px dashed rgba(200, 194, 184, 0.12)' }}>
                            <input
                              type="text"
                              className="form-input text-xs"
                              placeholder="App / Site (e.g. Gmail, Verizon)"
                              value={acc.appSite || ''}
                              onChange={e => {
                                const next = [...profileForm.accounts];
                                next[ai] = { ...next[ai], appSite: e.target.value };
                                setProfileForm({ ...profileForm, accounts: next });
                              }}
                            />
                            <input
                              type="text"
                              className="form-input text-xs"
                              placeholder="User ID / Email"
                              value={acc.userId || ''}
                              onChange={e => {
                                const next = [...profileForm.accounts];
                                next[ai] = { ...next[ai], userId: e.target.value };
                                setProfileForm({ ...profileForm, accounts: next });
                              }}
                            />
                            <input
                              type="text"
                              className="form-input text-xs monospace"
                              placeholder="Password / PIN (optional)"
                              value={acc.password || ''}
                              onChange={e => {
                                const next = [...profileForm.accounts];
                                next[ai] = { ...next[ai], password: e.target.value };
                                setProfileForm({ ...profileForm, accounts: next });
                              }}
                            />
                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                              <input
                                type="text"
                                className="form-input text-xs"
                                placeholder="Notes"
                                value={acc.notes || ''}
                                onChange={e => {
                                  const next = [...profileForm.accounts];
                                  next[ai] = { ...next[ai], notes: e.target.value };
                                  setProfileForm({ ...profileForm, accounts: next });
                                }}
                              />
                              <button
                                type="button"
                                className="slog-icon-btn danger"
                                onClick={() => setProfileForm({
                                  ...profileForm,
                                  accounts: profileForm.accounts.filter((_, idx) => idx !== ai),
                                })}
                                title="Remove account"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        )
                      ))
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-3">
                  <button type="submit" className="button" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Profile & Devices'}
                  </button>
                  <button type="button" className="button secondary" onClick={() => setEditingProfile(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="messaging-tab glass-panel animate-fade-in">
            <div className="messaging-header">
              <h3>Support chat</h3>
              {tickets.length > 1 && (
                <label className="text-muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Ticket:{' '}
                  <select
                    className="form-input"
                    style={{ maxWidth: '100%', marginTop: '0.35rem' }}
                    value={selectedTicketId || ''}
                    onChange={(ev) => setSelectedTicketId(ev.target.value)}
                  >
                    {tickets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.ticket_code || formatTicketId(t.id)} — {formatJobType(t.job_type || t.service)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className="text-muted">Messages sync in real time for the selected ticket.</p>
            </div>

            <div className="message-list">
              {messages.map((msg) => (
                <div key={msg.id} className={`message-bubble ${msg.isTech ? 'tech' : 'client'}`}>
                  <div className="message-sender">
                    {msg.sender}
                    {msg.channel === 'sms' && <span className="sms-chat-channel-pill">SMS</span>}
                    <span className="message-time">{msg.time}</span>
                  </div>
                  <div className="message-text">{msg.text}</div>
                  {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {msg.attachments.map((att, aIdx) => (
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
              ))}
            </div>

            <form onSubmit={sendMessage} className="message-input-area">
              <input
                type="text"
                className="form-input chat-input"
                placeholder={selectedTicketId ? 'Type your message…' : 'No ticket selected'}
                value={newMessage}
                disabled={!selectedTicketId}
                onChange={(e) => setNewMessage(e.target.value)}
              />
              <button type="submit" className="button square-btn" disabled={!selectedTicketId}>
                <MessageSquare size={18} />
              </button>
            </form>
          </div>
        )}
      </div>

      <ClientAuthorizationModal
        open={Boolean(authModalTarget)}
        ticket={authModalTarget?.kind === 'ticket' ? authModalTarget.item : null}
        quote={authModalTarget?.kind === 'quote' ? authModalTarget.item : null}
        onClose={() => setAuthModalTarget(null)}
        onAuthorized={handleConfirmAuthorization}
        onRequestChanges={
          authModalTarget?.kind === 'ticket'
            ? () => {
                setSelectedTicketId(authModalTarget.item.id);
                setActiveTab('ticketDetail');
                setClientTicketTab('messages');
              }
            : null
        }
      />

      <SmsConsentModal
        open={showSmsConsentModal}
        mode="client-portal"
        ticket={tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null}
        clientProfile={clientProfile}
        initialPhone={clientProfile?.phone || tickets[0]?.phone || ''}
        clientEmail={effectiveEmail}
        clientName={allItems[0]?.name || 'Client'}
        onClose={() => setShowSmsConsentModal(false)}
        onSaved={async (res) => {
          await loadData();
          if (selectedTicketId) {
            fetchTicketEvents(selectedTicketId)
              .then((rows) => setTicketEvents(Array.isArray(rows) ? rows : []))
              .catch(() => {});
          }
          setAuthSuccessNotice(
            res?.authorized
              ? `SMS/MMS updates authorized for ${res.phoneE164}.${publicSmsInfo.publicSmsNumber ? ` Text updates, photos, or docs anytime to ${publicSmsInfo.publicSmsNumber}.` : ''}`
              : 'SMS/MMS updates have been turned off.'
          );
        }}
      />
    </div>
  );
}

function LayoutDashboardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  );
}
