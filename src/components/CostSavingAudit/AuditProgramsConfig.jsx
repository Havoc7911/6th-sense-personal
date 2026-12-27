import React, { useState, useEffect, useCallback, useId } from 'react';
import {
  BadgePercent,
  Plus,
  UploadCloud,
  Globe,
  FileSpreadsheet,
  FileText,
  Search,
  Trash2,
  Edit3,
  ToggleLeft,
  ToggleRight,
  Download,
  Paperclip,
  X,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Clock,
  DollarSign,
  Layers,
  Sparkles,
  Settings,
  Video,
  CreditCard,
  Gift,
  Play,
  Unlock,
  Lock,
  LayoutGrid,
  Table as TableIcon,
} from 'lucide-react';
import {
  fetchAuditPrograms,
  saveAuditProgram,
  deleteAuditProgram,
  bulkImportAuditPrograms,
  resetToCuratedSeedCatalog,
  exportProgramsToCsv,
  buildMasterCsvTemplate,
  parseTabularData,
  parseWebOrTextContent,
  BENEFIT_TYPES,
  AUDIT_PILLARS,
  VALUE_BUCKETS,
  CALC_MODES,
  EXCLUSIVITY_GROUPS,
  ASSISTANCE_TAGS,
  AFFINITY_TAGS,
  CARRIER_OPTIONS,
  SUBSCRIPTION_CATALOG,
  REFERRAL_APP_CATALOG,
} from '../../lib/auditPrograms';
import {
  loadAuditPortalSettings,
  saveAuditPortalSettings,
} from '../../lib/auditCatalogSeed';
import {
  pushTechUiPref,
  SITE_SETTINGS_SYNC_EVENT,
} from '../../lib/siteSettingsSync';
import { runAuditScreening } from '../../lib/auditScreeningEngine';
import {
  extractTextFromAnyDocument,
  readFileAsDataUrl,
} from '../../lib/pdfTextExtractor';
import './AuditProgramsConfig.css';

const EMPTY_RULES = {
  qualifying_assistance_any: [],
  max_fpl_percent: '',
  requires_student: false,
  qualifying_affinities_any: [],
  required_providers_any: [],
  excluded_providers: [],
  excluded_existing_fintechs: [],
  requires_direct_deposit: false,
  requires_device_balance: false,
  requires_upgrade_intent: false,
  requires_home_internet: false,
  requires_carrier_insurance: false,
  included_service_keys: [],
  bundle_cost_monthly: '',
};

function createEmptyProgramForm() {
  return {
    program_code: '',
    pillar: 'GOV_SUBSIDY',
    name: '',
    public_teaser_title: '',
    provider: '',
    value_bucket: 'recurring_monthly',
    calc_mode: 'flat_monthly',
    amount: 20,
    max_units: 1,
    agreement_months: 0,
    allowed_states: ['PA', 'WV', 'MD'],
    exclusivity_group: 'NONE',
    unlock_immediately: false,
    referral_url: '',
    promo_code: '',
    benefit_type: 'Monthly Discount',
    benefit_amount: '',
    timeframe: 'Ongoing Monthly',
    verification_channel: '',
    inclusion_criteria: '',
    description: '',
    tc_notes: '',
    active: true,
    document: null,
    eligibility_rules: { ...EMPTY_RULES },
  };
}

export default function AuditProgramsConfig({ defaultOpenSettingsPanel = false }) {
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedPillar, setSelectedPillar] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem('6s_audit_programs_view');
      return saved === 'cards' ? 'cards' : 'table';
    } catch {
      return 'table';
    }
  });
  const changeViewMode = (mode) => {
    setViewMode(mode);
    try { localStorage.setItem('6s_audit_programs_view', mode); } catch { /* ignore */ }
    pushTechUiPref('6s_audit_programs_view', mode);
  };

  // Conversion, Google Meet, Direct-Pay & Referral Links Settings
  const [showPortalSettings, setShowPortalSettings] = useState(defaultOpenSettingsPanel);
  const [portalSettings, setPortalSettings] = useState(() => loadAuditPortalSettings());
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  // Live Rule Simulator state
  const [showSimulator, setShowSimulator] = useState(false);
  const [simAnswers, setSimAnswers] = useState({
    state: 'PA',
    assistance_programs: ['snap'],
    affinity_badges: ['first_responder'],
    lines_count: 2,
    device_ecosystem: 'samsung_android',
    current_carrier: 'verizon',
    wireless_spend_bracket: '150_to_220',
    device_status: 'owing_balance',
    device_payoff_bracket: '250_to_650',
    has_carrier_insurance: true,
    has_home_internet: true,
    active_subscriptions: ['walmart_plus', 'paramount_plus', 'netflix', 'max'],
    existing_fintechs: ['paypal'],
    has_direct_deposit: true,
    bill_payment_method: 'card_missing_autopay',
  });

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isIngestModalOpen, setIsIngestModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState(null);
  const [tcViewerFile, setTcViewerFile] = useState(null);

  // Add/Edit Program Form
  const [formData, setFormData] = useState(createEmptyProgramForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Ingestion Modal State
  const [ingestTab, setIngestTab] = useState('web'); // 'web' | 'doc' | 'table'
  const [webUrl, setWebUrl] = useState('');
  const [rawWebContent, setRawWebContent] = useState('');
  const [tabularText, setTabularText] = useState('');
  const [parsedCandidates, setParsedCandidates] = useState([]);
  const [extractionModeLabel, setExtractionModeLabel] = useState('');
  const [selectedCandidateIdxs, setSelectedCandidateIdxs] = useState(new Set());
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState('');
  const [ingestSuccessMsg, setIngestSuccessMsg] = useState('');

  const singleTcInputId = useId();
  const docInputId = useId();
  const tabularInputId = useId();

  const loadPrograms = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAuditPrograms();
      setPrograms(data);
    } catch (err) {
      console.error('Failed to load audit programs:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPrograms();
  }, [loadPrograms]);

  useEffect(() => {
    const onSynced = () => {
      setPortalSettings(loadAuditPortalSettings());
      try {
        const saved = localStorage.getItem('6s_audit_programs_view');
        if (saved === 'cards' || saved === 'table') setViewMode(saved);
      } catch { /* ignore */ }
    };
    window.addEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
  }, []);

  const handleSavePortalSettings = (e) => {
    e.preventDefault();
    const saved = saveAuditPortalSettings(portalSettings);
    setPortalSettings(saved);
    setSettingsSavedMsg('Audit fee, Google Meet, Direct-Pay & Referral Links saved & syncing across devices!');
    loadPrograms();
    setTimeout(() => setSettingsSavedMsg(''), 3200);
  };

  const updateReferralOverride = (appKey, field, val) => {
    setPortalSettings((prev) => ({
      ...prev,
      referralOverrides: {
        ...(prev.referralOverrides || {}),
        [appKey]: {
          ...(prev.referralOverrides?.[appKey] || {}),
          [field]: val,
        },
      },
    }));
  };

  const handleOpenAddModal = () => {
    setEditingProgram(null);
    setFormData(createEmptyProgramForm());
    setFormError('');
    setIsEditModalOpen(true);
  };

  const handleOpenEditModal = (prog) => {
    const r = prog.eligibility_rules || {};
    setEditingProgram(prog);
    setFormData({
      id: prog.id,
      program_code: prog.program_code || '',
      pillar: prog.pillar || 'BILL_OPTIMIZATION',
      name: prog.name || '',
      public_teaser_title: prog.public_teaser_title || '',
      provider: prog.provider || '',
      value_bucket: prog.value_bucket || 'recurring_monthly',
      calc_mode: prog.calc_mode || 'flat_monthly',
      amount: prog.amount ?? 15,
      max_units: prog.max_units ?? 1,
      agreement_months: prog.agreement_months ?? 0,
      allowed_states:
        Array.isArray(prog.allowed_states) && prog.allowed_states.length > 0
          ? prog.allowed_states
          : ['ALL'],
      exclusivity_group: prog.exclusivity_group || 'NONE',
      unlock_immediately: Boolean(prog.unlock_immediately),
      referral_url: prog.referral_url || '',
      promo_code: prog.promo_code || '',
      benefit_type: prog.benefit_type || 'Monthly Discount',
      benefit_amount: prog.benefit_amount || '',
      timeframe: prog.timeframe || 'Ongoing Monthly',
      verification_channel: prog.verification_channel || '',
      inclusion_criteria: prog.inclusion_criteria || '',
      description: prog.description || '',
      tc_notes: prog.tc_notes || '',
      active: prog.active !== false,
      document: prog.document?.fileName ? prog.document : null,
      created_at: prog.created_at,
      eligibility_rules: {
        ...EMPTY_RULES,
        ...r,
        max_fpl_percent: r.max_fpl_percent ?? '',
        bundle_cost_monthly: r.bundle_cost_monthly ?? '',
      },
    });
    setFormError('');
    setIsEditModalOpen(true);
  };

  const toggleRuleArrayItem = (ruleKey, itemVal) => {
    setFormData((prev) => {
      const cur = Array.isArray(prev.eligibility_rules?.[ruleKey])
        ? prev.eligibility_rules[ruleKey]
        : [];
      const next = cur.includes(itemVal)
        ? cur.filter((x) => x !== itemVal)
        : [...cur, itemVal];
      return {
        ...prev,
        eligibility_rules: {
          ...prev.eligibility_rules,
          [ruleKey]: next,
        },
      };
    });
  };

  const toggleAllowedState = (st) => {
    setFormData((prev) => {
      if (st === 'ALL') {
        return { ...prev, allowed_states: ['ALL'] };
      }
      const withoutAll = (prev.allowed_states || []).filter((x) => x !== 'ALL');
      const next = withoutAll.includes(st)
        ? withoutAll.filter((x) => x !== st)
        : [...withoutAll, st];
      return { ...prev, allowed_states: next.length === 0 ? ['ALL'] : next };
    });
  };

  const handleToggleActive = async (prog) => {
    try {
      const updated = { ...prog, active: !prog.active };
      await saveAuditProgram(updated);
      setPrograms((prev) => prev.map((p) => (p.id === prog.id ? updated : p)));
    } catch (e) {
      alert('Failed to toggle status: ' + e.message);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete screening program "${name}"?`)) return;
    try {
      await deleteAuditProgram(id);
      setPrograms((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      alert('Failed to delete program: ' + e.message);
    }
  };

  const handleSaveProgram = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Program Name is required.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      // Clean empty rule fields before saving so empty values don't act as constraints
      const rawR = formData.eligibility_rules || {};
      const cleanRules = {};
      Object.entries(rawR).forEach(([k, v]) => {
        if (v === '' || v === null || v === undefined || v === false) return;
        if (Array.isArray(v) && v.length === 0) return;
        if (k === 'max_fpl_percent' || k === 'bundle_cost_monthly') {
          const n = Number(v);
          if (!Number.isNaN(n) && n >= 0) cleanRules[k] = n;
          return;
        }
        cleanRules[k] = v;
      });
      if (cleanRules.included_service_keys?.length >= 2 && !cleanRules.min_overlap_count) {
        cleanRules.min_overlap_count = 2;
      }

      await saveAuditProgram({
        ...formData,
        amount: Number(formData.amount) || 0,
        max_units: Number(formData.max_units) || 1,
        agreement_months: Number(formData.agreement_months) || 0,
        inclusion_criteria:
          formData.inclusion_criteria.trim() || 'Configured via structured v2 eligibility rules.',
        eligibility_rules: cleanRules,
      });
      setIsEditModalOpen(false);
      await loadPrograms();
    } catch (err) {
      setFormError(err.message || 'Failed to save program.');
    } finally {
      setSaving(false);
    }
  };

  const handleTcFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormData((prev) => ({
        ...prev,
        document: {
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || 'application/pdf',
          uploadedAt: new Date().toISOString(),
          dataUrl,
        },
      }));
    } catch (err) {
      alert('Could not attach file: ' + err.message);
    }
  };

  // Export Master Lookup Table CSV
  const handleDownloadCsv = (templateOnly = false) => {
    const csv = templateOnly ? buildMasterCsvTemplate() : exportProgramsToCsv(programs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = templateOnly
      ? '6th-sense-audit-lookup-template.csv'
      : `6th-sense-audit-programs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Ingestion 1: Web Address (URL) or Pasted Text via Server Structured Extractor
  const handleRunWebIngestion = async () => {
    setIngestError('');
    setIngestSuccessMsg('');
    setIngesting(true);
    setParsedCandidates([]);
    setExtractionModeLabel('');

    try {
      const cleanUrl = webUrl.trim();
      const manualText = rawWebContent.trim();

      if (!cleanUrl && !manualText) {
        setIngestError('Enter a webpage URL or paste promo text below to auto-extract programs.');
        setIngesting(false);
        return;
      }

      let extracted = [];
      let modeUsed = '';

      try {
        const apiRes = await fetch('/api/ingest-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: cleanUrl || undefined,
            rawText: manualText || undefined,
            sourceName: cleanUrl || 'Pasted Web Content',
          }),
        });
        if (apiRes.ok) {
          const data = await apiRes.json();
          if (Array.isArray(data.programs) && data.programs.length > 0) {
            extracted = data.programs;
            modeUsed = data.extractionMode || 'server-structured';
          } else if (data.html || data.cleanText) {
            extracted = parseWebOrTextContent(data.cleanText || data.html, cleanUrl);
            modeUsed = 'deterministic-rule-compiler';
          }
        } else {
          const errPayload = await apiRes.json().catch(() => ({}));
          if (!manualText) {
            throw new Error(
              errPayload.error ||
                `Remote site returned HTTP ${apiRes.status}. Paste the webpage text into the fallback box below.`
            );
          }
        }
      } catch (fetchErr) {
        if (manualText) {
          extracted = parseWebOrTextContent(manualText, cleanUrl);
          modeUsed = 'local-rule-compiler';
        } else {
          throw fetchErr;
        }
      }

      if (extracted.length === 0) {
        setIngestError('No clear discount, benefit, or referral offers were detected.');
      } else {
        setParsedCandidates(extracted);
        setExtractionModeLabel(modeUsed);
        setSelectedCandidateIdxs(new Set(extracted.map((_, i) => i)));
      }
    } catch (err) {
      setIngestError(err.message || 'Web ingestion failed.');
    } finally {
      setIngesting(false);
    }
  };

  // Ingestion 2: Document Upload (PDF, DOCX, TXT, HTML, CSV, TSV, JSON)
  const handleDocumentUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIngesting(true);
    setIngestError('');
    setIngestSuccessMsg('');
    setParsedCandidates([]);
    setExtractionModeLabel('');

    try {
      const lowerName = file.name.toLowerCase();
      const extractedText = await extractTextFromAnyDocument(file);

      if (!extractedText || extractedText.trim().length < 15) {
        setIngestError(
          'Could not extract readable text from this file. If it is a scanned image PDF, copy/paste its text or use CSV.'
        );
        setIngesting(false);
        return;
      }

      // If tabular spreadsheet / JSON file, use lossless tabular parser directly
      if (
        lowerName.endsWith('.csv') ||
        lowerName.endsWith('.tsv') ||
        lowerName.endsWith('.json')
      ) {
        const rows = parseTabularData(extractedText);
        if (rows.length === 0) {
          setIngestError('No valid program rows found in spreadsheet/JSON file.');
        } else {
          setParsedCandidates(rows);
          setExtractionModeLabel('lossless-tabular-schema');
          setSelectedCandidateIdxs(new Set(rows.map((_, i) => i)));
        }
        setIngesting(false);
        return;
      }

      // Otherwise route document text through /api/ingest-url for Gemini/deterministic v2 rule compilation
      let extracted = [];
      let modeUsed = 'deterministic-rule-compiler';
      try {
        const apiRes = await fetch('/api/ingest-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: extractedText,
            sourceName: file.name,
          }),
        });
        if (apiRes.ok) {
          const data = await apiRes.json();
          if (Array.isArray(data.programs) && data.programs.length > 0) {
            extracted = data.programs;
            modeUsed = data.extractionMode || 'server-structured';
          }
        }
      } catch {
        // local fallback
      }

      if (extracted.length === 0) {
        extracted = parseWebOrTextContent(extractedText, file.name);
      }

      if (extracted.length === 0) {
        setIngestError('Document text did not contain recognizable discount or benefit rules.');
      } else {
        const dataUrl =
          file.size <= 3 * 1024 * 1024 ? await readFileAsDataUrl(file).catch(() => null) : null;
        const withDoc = extracted.map((p) => ({
          ...p,
          ...(dataUrl
            ? {
                document: {
                  fileName: file.name,
                  fileSize: file.size,
                  fileType: file.type || 'application/octet-stream',
                  uploadedAt: new Date().toISOString(),
                  dataUrl,
                },
              }
            : {}),
        }));
        setParsedCandidates(withDoc);
        setExtractionModeLabel(modeUsed);
        setSelectedCandidateIdxs(new Set(withDoc.map((_, i) => i)));
      }
    } catch (err) {
      setIngestError('Failed to process document: ' + err.message);
    } finally {
      setIngesting(false);
      e.target.value = '';
    }
  };

  // Ingestion 3: Master Spreadsheet CSV / TSV / JSON Paste or Upload
  const handleRunTabularIngestion = (text) => {
    setIngestError('');
    setIngestSuccessMsg('');
    const content = text || tabularText;
    if (!content.trim()) {
      setIngestError('Paste or upload CSV, TSV, or JSON rows.');
      return;
    }
    try {
      const parsed = parseTabularData(content);
      if (parsed.length === 0) {
        setIngestError('Could not parse rows. Download the Master CSV Template above for exact headers.');
      } else {
        setParsedCandidates(parsed);
        setExtractionModeLabel('lossless-tabular-schema');
        setSelectedCandidateIdxs(new Set(parsed.map((_, i) => i)));
      }
    } catch (err) {
      setIngestError('Error parsing table: ' + err.message);
    }
  };

  const handleImportSelected = async () => {
    const toImport = parsedCandidates.filter((_, idx) => selectedCandidateIdxs.has(idx));
    if (toImport.length === 0) {
      alert('Select at least one program row to import.');
      return;
    }
    setIngesting(true);
    try {
      await bulkImportAuditPrograms(toImport);
      setIngestSuccessMsg(
        `Imported ${toImport.length} structured program(s) into the live screening lookup table!`
      );
      await loadPrograms();
      setTimeout(() => {
        setIsIngestModalOpen(false);
        setParsedCandidates([]);
        setIngestSuccessMsg('');
      }, 1200);
    } catch (err) {
      setIngestError('Failed to import programs: ' + err.message);
    } finally {
      setIngesting(false);
    }
  };

  const handleResetSeedCatalog = async () => {
    if (
      window.confirm(
        'Sync / restore all 30 curated PA, WV, MD & referral screening programs into your lookup table?'
      )
    ) {
      setLoading(true);
      try {
        await resetToCuratedSeedCatalog();
        await loadPrograms();
      } catch (e) {
        alert('Catalog sync failed: ' + e.message);
      } finally {
        setLoading(false);
      }
    }
  };

  const filteredPrograms = programs.filter((p) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      p.name?.toLowerCase().includes(q) ||
      p.program_code?.toLowerCase().includes(q) ||
      p.provider?.toLowerCase().includes(q) ||
      p.inclusion_criteria?.toLowerCase().includes(q) ||
      p.benefit_amount?.toLowerCase().includes(q);

    const matchesPillar = selectedPillar === 'ALL' || p.pillar === selectedPillar;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && p.active !== false) ||
      (statusFilter === 'inactive' && p.active === false);

    return matchesSearch && matchesPillar && matchesStatus;
  });

  const activeCount = programs.filter((p) => p.active !== false).length;
  const referralCount = programs.filter(
    (p) => p.active !== false && (p.pillar === 'FINTECH_REFERRAL' || p.unlock_immediately)
  ).length;
  const simResult = showSimulator
    ? runAuditScreening(simAnswers, programs, portalSettings)
    : null;

  return (
    <div className="audit-config-container animate-fade-in">
      {/* ── Top Header & Toolbar ── */}
      <div className="audit-config-header">
        <div>
          <h2 className="flex items-center gap-2 m-0 text-white font-bold">
            <BadgePercent size={26} className="text-primary" /> Cost-Saving Audit Lookup Table &amp; Settings
          </h2>
          <p className="text-muted text-sm mt-1 max-w-2xl">
            Manage structured PA/WV/MD &amp; national eligibility rules, immediate-unlock referral links, Google Meet booking, direct-pay report unlocks, and automated document/web ingestion.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            className={`button ${showPortalSettings ? '' : 'secondary'} small-btn flex items-center gap-1.5`}
            onClick={() => setShowPortalSettings((v) => !v)}
          >
            <Settings size={15} /> Booking, Direct-Pay &amp; Referral Links
          </button>
          <button
            type="button"
            className={`button ${showSimulator ? '' : 'secondary'} small-btn flex items-center gap-1.5`}
            onClick={() => setShowSimulator((v) => !v)}
          >
            <Play size={14} /> Test Screener
          </button>
          <button
            type="button"
            className="button secondary small-btn flex items-center gap-1.5"
            onClick={() => handleDownloadCsv(false)}
            title="Export entire lookup table to CSV spreadsheet"
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            type="button"
            className="button secondary small-btn flex items-center gap-1.5"
            onClick={() => {
              setParsedCandidates([]);
              setIngestError('');
              setIngestSuccessMsg('');
              setIsIngestModalOpen(true);
            }}
          >
            <UploadCloud size={16} /> Ingest Web / Document
          </button>
          <button
            type="button"
            className="button small-btn flex items-center gap-1.5"
            onClick={handleOpenAddModal}
          >
            <Plus size={16} /> Add Program
          </button>
        </div>
      </div>

      {/* ── Collapsible Audit Checkout, Google Meet & 8 Referral Links Settings Panel ── */}
      {showPortalSettings && (
        <form
          onSubmit={handleSavePortalSettings}
          className="glass-panel p-6 animate-fade-in"
          style={{ borderTop: '3px solid var(--primary)' }}
        >
          <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-white m-0 flex items-center gap-2">
                <Settings size={18} className="text-primary" /> Audit Conversion, Google Meet, Direct-Pay &amp; Referral Links
              </h3>
              <p className="text-xs text-muted m-0 mt-1">
                Configure your flat audit price, Google Meet calendar/room link, direct no-meeting payment links, and your personal referral URLs/codes (unlocked immediately on every client report).
              </p>
            </div>
            <button
              type="button"
              className="icon-button text-muted hover:text-white"
              onClick={() => setShowPortalSettings(false)}
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
            <div className="form-group mb-0">
              <label className="form-label text-xs">Flat Audit Fee ($ USD)</label>
              <input
                type="number"
                min="0"
                step="1"
                className="form-input text-xs"
                value={portalSettings.auditServicePrice}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, auditServicePrice: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="form-group mb-0">
              <label className="form-label text-xs flex items-center gap-1">
                <Video size={13} className="text-emerald-400" /> Google Meet Room Link
              </label>
              <input
                type="url"
                className="form-input text-xs"
                placeholder="https://meet.google.com/xxx-xxxx-xxx"
                value={portalSettings.googleMeetRoomUrl || ''}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, googleMeetRoomUrl: e.target.value })
                }
              />
            </div>
            <div className="form-group mb-0">
              <label className="form-label text-xs">
                Optional Embedded Google Appointment Calendar URL
              </label>
              <input
                type="url"
                className="form-input text-xs"
                placeholder="https://calendar.google.com/calendar/appointments/schedules/..."
                value={portalSettings.googleMeetBookingUrl || ''}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, googleMeetBookingUrl: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
            <div className="form-group mb-0">
              <label className="form-label text-xs flex items-center gap-1">
                <CreditCard size={13} className="text-sky-400" /> Direct-Pay Card / Stripe Link
              </label>
              <input
                type="url"
                className="form-input text-xs"
                placeholder="https://buy.stripe.com/..."
                value={portalSettings.directPayCheckoutUrl || ''}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, directPayCheckoutUrl: e.target.value })
                }
              />
            </div>
            <div className="form-group mb-0">
              <label className="form-label text-xs">PayPal.Me Link</label>
              <input
                type="url"
                className="form-input text-xs"
                placeholder="https://paypal.me/6thsense/35"
                value={portalSettings.paypalMeUrl || ''}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, paypalMeUrl: e.target.value })
                }
              />
            </div>
            <div className="form-group mb-0">
              <label className="form-label text-xs">Cash App $Cashtag</label>
              <input
                type="text"
                className="form-input text-xs"
                placeholder="$6thSensePersonal"
                value={portalSettings.cashAppHandle || ''}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, cashAppHandle: e.target.value })
                }
              />
            </div>
            <div className="form-group mb-0">
              <label className="form-label text-xs">Venmo @Handle</label>
              <input
                type="text"
                className="form-input text-xs"
                placeholder="@6thSensePersonal"
                value={portalSettings.venmoHandle || ''}
                onChange={(e) =>
                  setPortalSettings({ ...portalSettings, venmoHandle: e.target.value })
                }
              />
            </div>
          </div>

          <div className="mb-4">
            <label className="form-label text-xs uppercase tracking-wider text-emerald-400 flex items-center gap-1.5 mb-2">
              <Gift size={14} /> Immediate-Unlock Referral Links &amp; Promo Codes (SoFi, Cash App, PayPal, Chime, Venmo, Instacart, Uber, Samsung Wallet)
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {REFERRAL_APP_CATALOG.map((app) => {
                const cur = portalSettings.referralOverrides?.[app.key] || { url: '', code: '' };
                return (
                  <div
                    key={app.key}
                    className="flex items-center gap-2 p-2.5 rounded-lg"
                    style={{
                      background: 'rgba(14, 20, 32, 0.7)',
                      border: '1px solid rgba(226, 232, 240, 0.14)',
                    }}
                  >
                    <strong className="text-xs text-white" style={{ minWidth: '108px' }}>
                      {app.label}
                    </strong>
                    <input
                      type="url"
                      className="form-input text-xs flex-1"
                      style={{ padding: '0.35rem 0.55rem' }}
                      placeholder={app.defaultUrl}
                      value={cur.url || ''}
                      onChange={(e) => updateReferralOverride(app.key, 'url', e.target.value)}
                    />
                    <input
                      type="text"
                      className="form-input text-xs"
                      style={{ width: '110px', padding: '0.35rem 0.5rem', fontFamily: 'monospace' }}
                      placeholder="Code (opt)"
                      value={cur.code || ''}
                      onChange={(e) => updateReferralOverride(app.key, 'code', e.target.value)}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button type="submit" className="button small-btn">
              Save Audit &amp; Referral Settings
            </button>
            <button
              type="button"
              className="button secondary small-btn flex items-center gap-1.5"
              onClick={handleResetSeedCatalog}
            >
              <RefreshCw size={14} /> Sync / Restore 30 Curated Seed Programs
            </button>
            {settingsSavedMsg && (
              <span className="text-emerald-400 text-xs font-semibold">✓ {settingsSavedMsg}</span>
            )}
          </div>
        </form>
      )}

      {/* ── Live Rule Simulator Panel ── */}
      {showSimulator && simResult && (
        <div
          className="glass-panel p-5 animate-fade-in"
          style={{ borderTop: '3px solid #60A5FA' }}
        >
          <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-sky-400 uppercase tracking-wider m-0 flex items-center gap-1.5">
                <Play size={14} /> Live Deterministic Rule Tester
              </h3>
              <p className="text-xs text-muted m-0 mt-0.5">
                Toggle sample client traits below to verify newly added or ingested programs trigger and stack accurately.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-emerald-400 font-bold">
                Monthly: ${Math.round(simResult.totalMonthlyRecurring)}/mo
              </span>
              <span className="text-amber-400 font-bold">
                Upfront/Hardware: +${simResult.totalUpfrontAndHardware}
              </span>
              <span className="text-white">
                ({simResult.matchedPrograms.length} winners, {simResult.runnerUpAlternatives.length} deduplicated runner-ups)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-3 text-xs">
            <select
              className="form-input text-xs"
              value={simAnswers.state}
              onChange={(e) => setSimAnswers({ ...simAnswers, state: e.target.value })}
            >
              <option value="PA">State: PA</option>
              <option value="WV">State: WV</option>
              <option value="MD">State: MD</option>
              <option value="OTHER">State: Other</option>
            </select>
            <select
              className="form-input text-xs"
              value={simAnswers.assistance_programs?.[0] || 'none'}
              onChange={(e) =>
                setSimAnswers({
                  ...simAnswers,
                  assistance_programs: e.target.value === 'none' ? [] : [e.target.value],
                })
              }
            >
              <option value="snap">SNAP / Medicaid</option>
              <option value="liheap">LIHEAP</option>
              <option value="none">No Assistance</option>
            </select>
            <select
              className="form-input text-xs"
              value={simAnswers.affinity_badges?.[0] || 'none'}
              onChange={(e) =>
                setSimAnswers({
                  ...simAnswers,
                  affinity_badges: e.target.value === 'none' ? [] : [e.target.value],
                })
              }
            >
              <option value="first_responder">First Responder</option>
              <option value="military_veteran">Military / Veteran</option>
              <option value="nurse_physician">Nurse / Physician</option>
              <option value="student">College Student</option>
              <option value="educator">Teacher / Educator</option>
              <option value="none">No Affinity</option>
            </select>
            <select
              className="form-input text-xs"
              value={simAnswers.current_carrier}
              onChange={(e) => setSimAnswers({ ...simAnswers, current_carrier: e.target.value })}
            >
              {CARRIER_OPTIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  Carrier: {c.label.split('/')[0].trim()}
                </option>
              ))}
            </select>
            <select
              className="form-input text-xs"
              value={simAnswers.device_status}
              onChange={(e) => setSimAnswers({ ...simAnswers, device_status: e.target.value })}
            >
              <option value="paid_off">Phones Paid Off</option>
              <option value="owing_balance">Owes Carrier Balance</option>
              <option value="want_upgrade">Wants New Phone Upgrade</option>
            </select>
            <select
              className="form-input text-xs"
              value={simAnswers.has_direct_deposit ? 'yes' : 'no'}
              onChange={(e) =>
                setSimAnswers({ ...simAnswers, has_direct_deposit: e.target.value === 'yes' })
              }
            >
              <option value="yes">Has Direct Deposit</option>
              <option value="no">No Direct Deposit</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {simResult.matchedPrograms.map((m) => (
              <span
                key={m.id}
                className="cat-pill active"
                style={{ fontSize: '0.72rem' }}
                title={m.matchReason}
              >
                ✓ {m.name} ({m.benefit_amount})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── KPI Summary Cards ── */}
      <div className="audit-stats-grid">
        <div className="audit-stat-card">
          <div className="audit-stat-icon">
            <BadgePercent size={20} />
          </div>
          <div>
            <span className="text-xs text-muted block uppercase tracking-wider font-semibold">
              Active Lookup Programs
            </span>
            <span className="text-xl font-bold font-mono text-white">
              {activeCount} / {programs.length}
            </span>
          </div>
        </div>

        <div className="audit-stat-card">
          <div
            className="audit-stat-icon"
            style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#34D399' }}
          >
            <Gift size={20} />
          </div>
          <div>
            <span className="text-xs text-muted block uppercase tracking-wider font-semibold">
              Unlocked Referral Programs
            </span>
            <span className="text-xl font-bold font-mono text-emerald-400">
              {referralCount} Active
            </span>
          </div>
        </div>

        <div className="audit-stat-card">
          <div
            className="audit-stat-icon"
            style={{ background: 'rgba(14, 165, 233, 0.14)', color: '#38BDF8' }}
          >
            <Layers size={20} />
          </div>
          <div>
            <span className="text-xs text-muted block uppercase tracking-wider font-semibold">
              Regional Coverage
            </span>
            <span className="text-base font-bold font-mono text-sky-400">
              PA · WV · MD + Federal
            </span>
          </div>
        </div>
      </div>

      {/* ── Search & Status Filter ── */}
      <div className="audit-filter-bar glass-panel p-3">
        <div className="search-bar" style={{ minWidth: '280px', flex: '1 1 300px' }}>
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="form-input tech-search"
            placeholder="Search program code, name, provider, rules, PA/WV/MD…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="form-input text-xs"
          style={{ width: 'auto', padding: '0.45rem 0.75rem' }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Disabled Only</option>
        </select>

        <div className="client-view-toggle" role="group" aria-label="Audit programs view mode">
          <button
            type="button"
            className={`client-view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => changeViewMode('table')}
          >
            <TableIcon size={13} /> Table
          </button>
          <button
            type="button"
            className={`client-view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
            onClick={() => changeViewMode('cards')}
          >
            <LayoutGrid size={13} /> Cards
          </button>
        </div>
      </div>

      {/* ── Pillar Filter Pills ── */}
      <div className="category-pills">
        <button
          type="button"
          className={`cat-pill ${selectedPillar === 'ALL' ? 'active' : ''}`}
          onClick={() => setSelectedPillar('ALL')}
        >
          All Pillars ({programs.length})
        </button>
        {Object.entries(AUDIT_PILLARS).map(([pKey, label]) => {
          const count = programs.filter((p) => p.pillar === pKey).length;
          return (
            <button
              key={pKey}
              type="button"
              className={`cat-pill ${selectedPillar === pKey ? 'active' : ''}`}
              onClick={() => setSelectedPillar(pKey)}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {/* ── Programs Grid ── */}
      {loading ? (
        <div className="glass-panel p-8 text-center text-muted">
          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary" />
          Loading structured screening lookup table…
        </div>
      ) : filteredPrograms.length === 0 ? (
        <div className="glass-panel p-10 text-center">
          <AlertCircle size={34} className="mx-auto mb-3 text-muted" />
          <h3 className="text-lg font-bold text-white mb-1">No Matching Programs</h3>
          <p className="text-muted text-sm max-w-md mx-auto mb-4">
            Clear your filters, add a new program rule, or restore the 30 curated PA/WV/MD &amp; referral programs.
          </p>
          <div className="flex justify-center gap-3 flex-wrap">
            <button type="button" className="button small-btn" onClick={handleOpenAddModal}>
              <Plus size={15} /> Add Program
            </button>
            <button
              type="button"
              className="button secondary small-btn"
              onClick={handleResetSeedCatalog}
            >
              <RefreshCw size={15} /> Restore Curated Seed Catalog
            </button>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <div className="dev-card">
          <div className="dev-table-wrap">
            <table className="dev-spec-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '210px' }}>Code &amp; Program</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Benefit &amp; Term</th>
                  <th style={{ minWidth: '190px' }}>Eligibility &amp; Rules</th>
                  <th style={{ minWidth: '160px' }}>Verification &amp; Docs</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Status</th>
                  <th style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPrograms.map((prog) => {
                  const r = prog.eligibility_rules || {};
                  const ruleChips = [];
                  if (Array.isArray(prog.allowed_states) && !prog.allowed_states.includes('ALL')) {
                    ruleChips.push(`States: ${prog.allowed_states.join(', ')}`);
                  }
                  if (r.max_fpl_percent) ruleChips.push(`≤${r.max_fpl_percent}% FPL`);
                  if (r.qualifying_assistance_any?.length) {
                    ruleChips.push(`Assist: ${r.qualifying_assistance_any.join('/')}`);
                  }
                  if (r.requires_student) ruleChips.push('Student (.edu)');
                  if (r.qualifying_affinities_any?.length) {
                    ruleChips.push(`Affinity: ${r.qualifying_affinities_any.join(', ')}`);
                  }
                  if (r.requires_device_balance) ruleChips.push('Owes Balance');
                  if (r.requires_upgrade_intent) ruleChips.push('Upgrade Intent');
                  if (r.included_service_keys?.length) {
                    ruleChips.push(`Bundle: ${r.included_service_keys.join(' + ')}`);
                  }
                  return (
                    <tr key={prog.id} style={{ opacity: prog.active ? 1 : 0.6 }}>
                      <td style={{ verticalAlign: 'top', borderLeft: `3px solid ${prog.active ? '#34D399' : '#64748B'}` }}>
                        <div className="monospace" style={{ fontSize: '0.68rem', color: '#38BDF8', fontWeight: 700 }}>
                          {prog.program_code}
                        </div>
                        <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.86rem' }}>{prog.name}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="dev-badge blue" style={{ fontSize: '0.62rem' }}>
                            {AUDIT_PILLARS[prog.pillar] || prog.pillar}
                          </span>
                          {prog.provider && (
                            <span className="dev-badge" style={{ fontSize: '0.62rem' }}>{prog.provider}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                        <div className="monospace" style={{ fontWeight: 800, color: '#34D399', fontSize: '0.86rem' }}>
                          {prog.benefit_amount}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.68rem' }}>{prog.timeframe || 'Ongoing'}</div>
                        <div className="text-xs text-muted">{prog.benefit_type || ''}</div>
                      </td>
                      <td style={{ verticalAlign: 'top', fontSize: '0.74rem' }}>
                        <div className="flex flex-wrap gap-1 mb-1">
                          {ruleChips.map((chip, idx) => (
                            <span key={idx} className="dev-badge" style={{ fontSize: '0.62rem' }}>{chip}</span>
                          ))}
                        </div>
                        {prog.inclusion_criteria && (
                          <div className="text-xs text-muted" style={{ lineHeight: 1.4 }}>{prog.inclusion_criteria}</div>
                        )}
                      </td>
                      <td style={{ verticalAlign: 'top', fontSize: '0.74rem' }}>
                        {prog.verification_channel && (
                          <div style={{ color: '#7DD3FC', fontWeight: 600, marginBottom: '0.25rem' }}>
                            {prog.verification_channel}
                          </div>
                        )}
                        {prog.referral_url && (
                          <a
                            href={prog.referral_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs"
                            style={{ color: '#34D399', wordBreak: 'break-all' }}
                          >
                            Link ↗
                          </a>
                        )}
                        {prog.promo_code && (
                          <div className="monospace text-xs text-muted">Code: {prog.promo_code}</div>
                        )}
                        {prog.document?.fileName && (
                          <button
                            type="button"
                            className="slog-mini-btn mt-1"
                            onClick={() => setTcViewerFile(prog.document)}
                          >
                            <Paperclip size={10} /> T&amp;C
                          </button>
                        )}
                      </td>
                      <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                        <div className="flex flex-col gap-1 items-start">
                          <button
                            type="button"
                            className={`dev-badge ${prog.active ? 'emerald' : ''}`}
                            style={{ cursor: 'pointer', fontSize: '0.66rem' }}
                            onClick={() => handleToggleActive(prog)}
                            title={prog.active ? 'Disable Program' : 'Enable Program'}
                          >
                            {prog.active ? 'Active' : 'Disabled'}
                          </button>
                          <span className={`dev-badge ${prog.unlock_immediately ? 'blue' : 'amber'}`} style={{ fontSize: '0.62rem' }}>
                            {prog.unlock_immediately ? 'Unlocked' : 'Teaser'}
                          </span>
                        </div>
                      </td>
                      <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap', textAlign: 'right' }}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            className="slog-icon-btn"
                            onClick={() => handleOpenEditModal(prog)}
                            title="Edit Structured Rules"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            className="slog-icon-btn danger"
                            onClick={() => handleDelete(prog.id, prog.name)}
                            title="Delete Program"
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
        </div>
      ) : (
        <div className="programs-grid">
          {filteredPrograms.map((prog) => {
            const r = prog.eligibility_rules || {};
            const ruleChips = [];
            if (Array.isArray(prog.allowed_states) && !prog.allowed_states.includes('ALL')) {
              ruleChips.push(`States: ${prog.allowed_states.join(', ')}`);
            }
            if (r.max_fpl_percent) ruleChips.push(`≤${r.max_fpl_percent}% FPL`);
            if (r.qualifying_assistance_any?.length) {
              ruleChips.push(`Assistance: ${r.qualifying_assistance_any.join('/')}`);
            }
            if (r.requires_student) ruleChips.push('Student (.edu)');
            if (r.qualifying_affinities_any?.length) {
              ruleChips.push(`Affinity: ${r.qualifying_affinities_any.join(', ')}`);
            }
            if (r.excluded_existing_fintechs?.length) {
              ruleChips.push(`New to: ${r.excluded_existing_fintechs.join(', ')}`);
            }
            if (r.requires_direct_deposit) ruleChips.push('Requires Direct Deposit');
            if (r.requires_device_balance) ruleChips.push('Owes Phone Balance');
            if (r.requires_upgrade_intent) ruleChips.push('Wants Phone Upgrade');
            if (r.included_service_keys?.length) {
              ruleChips.push(`Bundle: ${r.included_service_keys.join(' + ')}`);
            }
            if (prog.exclusivity_group && prog.exclusivity_group !== 'NONE') {
              ruleChips.push(`Group: ${prog.exclusivity_group}`);
            }

            return (
              <div
                key={prog.id}
                className={`program-card ${!prog.active ? 'inactive' : ''}`}
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-1">
                    <div>
                      <span className="text-xs font-mono text-sky-400 block">
                        {prog.program_code}
                      </span>
                      <h3 className="text-base font-bold text-white m-0 leading-snug">
                        {prog.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      className="icon-button text-muted hover:text-primary"
                      onClick={() => handleToggleActive(prog)}
                      title={prog.active ? 'Disable Program' : 'Enable Program'}
                    >
                      {prog.active ? (
                        <ToggleRight size={26} className="text-primary" />
                      ) : (
                        <ToggleLeft size={26} />
                      )}
                    </button>
                  </div>

                  <div className="text-xs font-semibold text-muted mb-2 flex items-center justify-between">
                    <span>{AUDIT_PILLARS[prog.pillar] || prog.pillar}</span>
                    {prog.unlock_immediately ? (
                      <span className="text-emerald-400 inline-flex items-center gap-1">
                        <Unlock size={11} /> Unlocked Immediately
                      </span>
                    ) : (
                      <span className="text-amber-400/80 inline-flex items-center gap-1">
                        <Lock size={11} /> Teaser Pre-Sale
                      </span>
                    )}
                  </div>

                  <div className="prog-badges">
                    <span className="badge-benefit-type">
                      {VALUE_BUCKETS[prog.value_bucket] || prog.benefit_type}
                    </span>
                    <span className="badge-amount">{prog.benefit_amount}</span>
                    <span className="badge-timeframe flex items-center gap-1">
                      <Clock size={11} /> {prog.timeframe}
                    </span>
                  </div>

                  {ruleChips.length > 0 && (
                    <div className="flex flex-wrap gap-1 my-2">
                      {ruleChips.map((chip, idx) => (
                        <span key={idx} className="rule-chip-tag">
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="prog-criteria-box">
                    <strong className="text-white block mb-0.5 text-xs">
                      Teaser Title: <span className="font-normal text-gray-300">{prog.public_teaser_title}</span>
                    </strong>
                    <div className="mt-1">{prog.inclusion_criteria}</div>
                  </div>

                  {prog.referral_url && (
                    <div className="text-xs text-emerald-400 font-mono truncate mt-1">
                      🔗 {prog.referral_url} {prog.promo_code ? `[${prog.promo_code}]` : ''}
                    </div>
                  )}

                  {prog.document?.fileName && (
                    <div className="prog-tc-attachment">
                      <Paperclip size={14} />
                      <span className="truncate flex-1 font-medium">
                        {prog.document.fileName}
                      </span>
                      <button
                        type="button"
                        className="icon-button text-primary hover:underline text-xs"
                        onClick={() => setTcViewerFile(prog.document)}
                      >
                        View
                      </button>
                    </div>
                  )}
                </div>

                <div className="prog-footer">
                  <span className="text-xs text-muted">
                    {prog.active ? (
                      <span className="text-emerald-400 font-semibold">● Active in Screener</span>
                    ) : (
                      <span className="text-gray-500 font-semibold">○ Disabled</span>
                    )}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="button secondary square-btn"
                      style={{ padding: '6px' }}
                      onClick={() => handleOpenEditModal(prog)}
                      title="Edit Structured Rules"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="button secondary square-btn text-rose-400"
                      style={{ padding: '6px' }}
                      onClick={() => handleDelete(prog.id, prog.name)}
                      title="Delete Program"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 1: VISUAL STRUCTURED RULE BUILDER (ADD / EDIT PROGRAM)
         ═══════════════════════════════════════════════════════════════════════ */}
      {isEditModalOpen && (
        <div className="modal-overlay" onClick={() => setIsEditModalOpen(false)}>
          <div
            className="modal-content animate-fade-in"
            style={{ maxWidth: '820px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="text-lg font-bold text-white m-0 flex items-center gap-2">
                <BadgePercent size={20} className="text-primary" />
                {editingProgram ? 'Edit Structured Program & Rules' : 'New Structured Screening Program'}
              </h3>
              <button
                type="button"
                className="icon-button text-muted hover:text-white"
                onClick={() => setIsEditModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            {formError && (
              <div className="p-3 mb-4 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center gap-2">
                <AlertCircle size={16} /> {formError}
              </div>
            )}

            <form onSubmit={handleSaveProgram}>
              {/* Identity & Pillar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Pillar *</label>
                  <select
                    className="form-input text-xs"
                    value={formData.pillar}
                    onChange={(e) => {
                      const p = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        pillar: p,
                        unlock_immediately:
                          p === 'FINTECH_REFERRAL' ? true : prev.unlock_immediately,
                        value_bucket:
                          p === 'FINTECH_REFERRAL'
                            ? 'one_time_cash'
                            : p === 'DEVICE_SUBSIDY'
                              ? 'hardware_subsidy'
                              : prev.value_bucket,
                      }));
                    }}
                  >
                    {Object.entries(AUDIT_PILLARS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Program Code (Unique Slug)</label>
                  <input
                    type="text"
                    className="form-input text-xs font-mono"
                    placeholder="e.g. GOV-PA-LIHEAP"
                    value={formData.program_code}
                    onChange={(e) =>
                      setFormData({ ...formData, program_code: e.target.value.toUpperCase() })
                    }
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Provider Slug</label>
                  <input
                    type="text"
                    className="form-input text-xs"
                    placeholder="e.g. sofi, verizon, att, walmart"
                    value={formData.provider}
                    onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Full Program Name (Unlocked View) *</label>
                  <input
                    type="text"
                    required
                    className="form-input text-xs"
                    placeholder="e.g. AT&T FirstNet & Family 25% Discount"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">
                    Anonymized Pre-Sale Teaser Title
                  </label>
                  <input
                    type="text"
                    className="form-input text-xs"
                    placeholder="e.g. Priority First Responder Family Rate Cut (25% Off)"
                    value={formData.public_teaser_title}
                    onChange={(e) =>
                      setFormData({ ...formData, public_teaser_title: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Value Formula & Exclusivity */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Value Bucket</label>
                  <select
                    className="form-input text-xs"
                    value={formData.value_bucket}
                    onChange={(e) => setFormData({ ...formData, value_bucket: e.target.value })}
                  >
                    {Object.entries(VALUE_BUCKETS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Calculation Formula</label>
                  <select
                    className="form-input text-xs"
                    value={formData.calc_mode}
                    onChange={(e) => setFormData({ ...formData, calc_mode: e.target.value })}
                  >
                    {Object.entries(CALC_MODES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Numeric Amount ($ or 0.25)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input text-xs"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Max Lines / Units</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    className="form-input text-xs"
                    value={formData.max_units}
                    onChange={(e) => setFormData({ ...formData, max_units: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Display Badge Text</label>
                  <input
                    type="text"
                    className="form-input text-xs"
                    placeholder="e.g. $25 / mo or $100 Cash Bonus"
                    value={formData.benefit_amount}
                    onChange={(e) => setFormData({ ...formData, benefit_amount: e.target.value })}
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Timeframe</label>
                  <input
                    type="text"
                    className="form-input text-xs"
                    placeholder="Ongoing Monthly / 24-36 Mo Agreement"
                    value={formData.timeframe}
                    onChange={(e) => setFormData({ ...formData, timeframe: e.target.value })}
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Exclusivity / Conflict Group</label>
                  <select
                    className="form-input text-xs"
                    value={formData.exclusivity_group}
                    onChange={(e) =>
                      setFormData({ ...formData, exclusivity_group: e.target.value })
                    }
                  >
                    {Object.entries(EXCLUSIVITY_GROUPS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Referral Link & Immediate Unlock */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Referral / Claim URL</label>
                  <input
                    type="url"
                    className="form-input text-xs"
                    placeholder="https://..."
                    value={formData.referral_url}
                    onChange={(e) => setFormData({ ...formData, referral_url: e.target.value })}
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Promo / Referral Code</label>
                  <input
                    type="text"
                    className="form-input text-xs font-mono"
                    placeholder="Optional code"
                    value={formData.promo_code}
                    onChange={(e) => setFormData({ ...formData, promo_code: e.target.value })}
                  />
                </div>
                <div className="flex items-center pt-4">
                  <label className="checkbox-label text-xs m-0">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.unlock_immediately)}
                      onChange={(e) =>
                        setFormData({ ...formData, unlock_immediately: e.target.checked })
                      }
                    />
                    <span>Unlock link immediately on client teaser report</span>
                  </label>
                </div>
              </div>

              {/* Structured Eligibility Rules Builder */}
              <div className="p-3.5 mb-4 rounded-lg border border-white/10 bg-black/20">
                <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400 mb-3">
                  Deterministic Screening Rules (Leave blank if unrestricted)
                </h4>

                {/* Allowed States */}
                <div className="mb-3">
                  <label className="form-label text-xs">Allowed States</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['ALL', 'PA', 'WV', 'MD'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`cat-pill ${(formData.allowed_states || []).includes(st) ? 'active' : ''}`}
                        onClick={() => toggleAllowedState(st)}
                      >
                        {st === 'ALL' ? 'Nationwide (ALL)' : st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Assistance & FPL */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                  <div className="md:col-span-2">
                    <label className="form-label text-xs">
                      Qualifying Public Assistance (Any Match)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ASSISTANCE_TAGS.map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          className={`cat-pill ${formData.eligibility_rules.qualifying_assistance_any?.includes(t.key) ? 'active' : ''}`}
                          onClick={() => toggleRuleArrayItem('qualifying_assistance_any', t.key)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="form-label text-xs">Or Max Household FPL %</label>
                    <select
                      className="form-input text-xs"
                      value={formData.eligibility_rules.max_fpl_percent}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          eligibility_rules: {
                            ...formData.eligibility_rules,
                            max_fpl_percent: e.target.value,
                          },
                        })
                      }
                    >
                      <option value="">No Income Cap</option>
                      <option value="135">≤ 135% FPL (Lifeline)</option>
                      <option value="150">≤ 150% FPL (LIHEAP)</option>
                      <option value="175">≤ 175% FPL</option>
                      <option value="200">≤ 200% FPL (ISP Broadband)</option>
                    </select>
                  </div>
                </div>

                {/* Student & First Responder / Affinities */}
                <div className="mb-3">
                  <label className="form-label text-xs">
                    Student &amp; Occupational Affinities
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className={`cat-pill ${formData.eligibility_rules.requires_student ? 'active' : ''}`}
                      onClick={() =>
                        setFormData({
                          ...formData,
                          eligibility_rules: {
                            ...formData.eligibility_rules,
                            requires_student: !formData.eligibility_rules.requires_student,
                          },
                        })
                      }
                    >
                      College Student (.edu)
                    </button>
                    {AFFINITY_TAGS.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`cat-pill ${formData.eligibility_rules.qualifying_affinities_any?.includes(t.key) ? 'active' : ''}`}
                        onClick={() => toggleRuleArrayItem('qualifying_affinities_any', t.key)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Referral New-User Exclusions */}
                <div className="mb-3">
                  <label className="form-label text-xs">
                    Must Be New User To (Disqualify if Client Already Uses App):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {REFERRAL_APP_CATALOG.map((a) => (
                      <button
                        key={a.key}
                        type="button"
                        className={`cat-pill ${formData.eligibility_rules.excluded_existing_fintechs?.includes(a.key) ? 'active' : ''}`}
                        onClick={() => toggleRuleArrayItem('excluded_existing_fintechs', a.key)}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Boolean Condition Toggles */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-3 text-xs">
                  {[
                    ['requires_direct_deposit', 'Requires Direct Deposit'],
                    ['requires_device_balance', 'Owes Carrier Phone Balance'],
                    ['requires_upgrade_intent', 'Wants Phone Upgrade'],
                    ['requires_carrier_insurance', 'Pays Carrier Insurance'],
                    ['requires_home_internet', 'Pays $50+/mo Home Internet'],
                  ].map(([rk, label]) => (
                    <label key={rk} className="checkbox-label m-0">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.eligibility_rules[rk])}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            eligibility_rules: {
                              ...formData.eligibility_rules,
                              [rk]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                {/* Bundle Overlap Subscriptions */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-3">
                    <label className="form-label text-xs">
                      Bundle Included Subscriptions (Matches When Client Pays Overlapping Retail Fees)
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {SUBSCRIPTION_CATALOG.map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          className={`cat-pill ${formData.eligibility_rules.included_service_keys?.includes(s.key) ? 'active' : ''}`}
                          style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                          onClick={() => toggleRuleArrayItem('included_service_keys', s.key)}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="form-label text-xs">Bundle Monthly Cost ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-input text-xs"
                      placeholder="e.g. 19.95"
                      value={formData.eligibility_rules.bundle_cost_monthly}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          eligibility_rules: {
                            ...formData.eligibility_rules,
                            bundle_cost_monthly: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Human Descriptions & Official T&C Attachment */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Inclusion Criteria Summary</label>
                  <textarea
                    className="form-input text-xs"
                    rows={2}
                    placeholder="Plain-language summary for unlocked report & technician notes…"
                    value={formData.inclusion_criteria}
                    onChange={(e) =>
                      setFormData({ ...formData, inclusion_criteria: e.target.value })
                    }
                  />
                </div>
                <div className="form-group mb-0">
                  <label className="form-label text-xs">Terms, Verification &amp; Caveats</label>
                  <textarea
                    className="form-input text-xs"
                    rows={2}
                    placeholder="Verification portal, lock-in period, or direct-deposit rules…"
                    value={formData.tc_notes}
                    onChange={(e) => setFormData({ ...formData, tc_notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                <label
                  htmlFor={singleTcInputId}
                  className="button secondary small-btn cursor-pointer"
                >
                  <Paperclip size={14} />{' '}
                  {formData.document?.fileName
                    ? `Attached: ${formData.document.fileName}`
                    : 'Attach Official T&C Document (Optional)'}
                  <input
                    id={singleTcInputId}
                    type="file"
                    accept=".pdf,.doc,.docx,.txt"
                    className="hidden"
                    onChange={handleTcFileChange}
                  />
                </label>

                <label className="checkbox-label text-xs m-0">
                  <input
                    type="checkbox"
                    checked={formData.active !== false}
                    onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  />
                  <span>Active in live Cost-Saving Audit screening</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  className="button secondary small-btn"
                  onClick={() => setIsEditModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="button small-btn" disabled={saving}>
                  {saving ? 'Saving Program…' : editingProgram ? 'Update Program' : 'Save Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 2: AUTOMATED INGESTION (WEB URL, DOCUMENT PDF/DOCX/TXT, OR CSV)
         ═══════════════════════════════════════════════════════════════════════ */}
      {isIngestModalOpen && (
        <div className="modal-overlay" onClick={() => setIsIngestModalOpen(false)}>
          <div
            className="modal-content animate-fade-in"
            style={{ maxWidth: '820px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="text-lg font-bold text-white m-0 flex items-center gap-2">
                <Sparkles size={20} className="text-primary" /> Automated Program &amp; Rule Ingestion
              </h3>
              <button
                type="button"
                className="icon-button text-muted hover:text-white"
                onClick={() => setIsIngestModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="tab-nav">
              <button
                type="button"
                className={`tab-btn ${ingestTab === 'web' ? 'active' : ''}`}
                onClick={() => {
                  setIngestTab('web');
                  setParsedCandidates([]);
                  setIngestError('');
                }}
              >
                <Globe size={15} /> Web Address (URL)
              </button>
              <button
                type="button"
                className={`tab-btn ${ingestTab === 'doc' ? 'active' : ''}`}
                onClick={() => {
                  setIngestTab('doc');
                  setParsedCandidates([]);
                  setIngestError('');
                }}
              >
                <FileText size={15} /> Document (PDF / DOCX / TXT)
              </button>
              <button
                type="button"
                className={`tab-btn ${ingestTab === 'table' ? 'active' : ''}`}
                onClick={() => {
                  setIngestTab('table');
                  setParsedCandidates([]);
                  setIngestError('');
                }}
              >
                <FileSpreadsheet size={15} /> Master CSV / Spreadsheet
              </button>
            </div>

            {ingestError && (
              <div className="p-3 mb-4 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle size={16} /> {ingestError}
              </div>
            )}
            {ingestSuccessMsg && (
              <div className="p-3 mb-4 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 size={16} /> {ingestSuccessMsg}
              </div>
            )}

            {ingestTab === 'web' && (
              <div>
                <div className="form-group mb-3">
                  <label className="form-label text-xs">
                    Promotion, Subsidy, or Carrier Offer Web Address (URL)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      className="form-input text-xs flex-1"
                      placeholder="https://www.pa.gov/... or carrier/fintech promo webpage URL"
                      value={webUrl}
                      onChange={(e) => setWebUrl(e.target.value)}
                    />
                    <button
                      type="button"
                      className="button small-btn"
                      onClick={handleRunWebIngestion}
                      disabled={ingesting}
                    >
                      {ingesting ? 'Extracting Rules…' : 'Fetch & Extract Rules'}
                    </button>
                  </div>
                </div>

                <div className="form-group mb-3">
                  <label className="form-label text-xs text-muted">
                    Or paste raw webpage / promo terms text directly (bypasses bot/login walls):
                  </label>
                  <textarea
                    className="form-input text-xs"
                    rows={4}
                    placeholder="Paste promo copy, eligibility terms, or bullet points here and click Fetch & Extract Rules…"
                    value={rawWebContent}
                    onChange={(e) => setRawWebContent(e.target.value)}
                  />
                </div>
              </div>
            )}

            {ingestTab === 'doc' && (
              <div>
                <p className="text-xs text-muted mb-3">
                  Upload an official program flyer, Terms &amp; Conditions PDF, Word document (<code>.docx</code>), HTML, or text file. The engine extracts the text and compiles structured v2 screening rules automatically.
                </p>
                <label htmlFor={docInputId} className="dropzone-box block">
                  <UploadCloud size={34} className="mx-auto mb-2 text-primary" />
                  <span className="text-sm font-bold text-white block">
                    {ingesting
                      ? 'Analyzing document & compiling structured rules…'
                      : 'Click to Select Document (.pdf, .docx, .txt, .html, .csv, .json)'}
                  </span>
                  <span className="text-xs text-muted block mt-1">
                    Source file is attached to extracted programs for reference
                  </span>
                  <input
                    id={docInputId}
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.html,.htm,.csv,.tsv,.json"
                    className="hidden"
                    onChange={handleDocumentUpload}
                    disabled={ingesting}
                  />
                </label>
              </div>
            )}

            {ingestTab === 'table' && (
              <div>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                  <span className="text-xs text-muted">
                    Use our lossless 36-column Master CSV Template for 100% deterministic spreadsheet editing:
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="button secondary small-btn text-xs"
                      onClick={() => handleDownloadCsv(true)}
                    >
                      <Download size={13} /> Download Master CSV Template
                    </button>
                    <label
                      htmlFor={tabularInputId}
                      className="button small-btn text-xs cursor-pointer"
                    >
                      <UploadCloud size={13} /> Upload CSV / TSV / JSON
                      <input
                        id={tabularInputId}
                        type="file"
                        accept=".csv,.tsv,.txt,.json"
                        className="hidden"
                        onChange={handleDocumentUpload}
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  className="form-input text-xs font-mono mb-2"
                  rows={5}
                  placeholder="Or paste CSV, Excel/Sheets TSV rows, or JSON array here…"
                  value={tabularText}
                  onChange={(e) => setTabularText(e.target.value)}
                />
                <button
                  type="button"
                  className="button secondary small-btn"
                  onClick={() => handleRunTabularIngestion()}
                >
                  Parse Spreadsheet Rows
                </button>
              </div>
            )}

            {/* Extracted Structured Candidates Preview & Inline Pillar/Amount Editor */}
            {parsedCandidates.length > 0 && (
              <div className="mt-5 pt-4 border-t border-white/10 animate-fade-in">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <span className="text-xs font-bold text-emerald-400">
                    Extracted {parsedCandidates.length} Structured Program(s)
                    {extractionModeLabel ? ` · Mode: ${extractionModeLabel}` : ''}
                  </span>
                  <span className="text-xs text-muted">
                    Review compiled pillars &amp; rules before importing
                  </span>
                </div>

                <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                  <table className="preview-table">
                    <thead>
                      <tr>
                        <th style={{ width: '32px' }}>Use</th>
                        <th>Program Name</th>
                        <th>Compiled Pillar</th>
                        <th>Amount</th>
                        <th>Auto-Compiled Screening Rules</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedCandidates.map((cand, idx) => {
                        const checked = selectedCandidateIdxs.has(idx);
                        const r = cand.eligibility_rules || {};
                        const summaryRules = [
                          cand.allowed_states?.join('/'),
                          r.max_fpl_percent ? `≤${r.max_fpl_percent}%FPL` : '',
                          r.qualifying_assistance_any?.join('/'),
                          r.requires_student ? 'Student' : '',
                          r.qualifying_affinities_any?.join('/'),
                          r.excluded_existing_fintechs?.length
                            ? `New:${r.excluded_existing_fintechs.join('/')}`
                            : '',
                          r.requires_direct_deposit ? 'DirectDeposit' : '',
                          r.included_service_keys?.length
                            ? `Bundle:${r.included_service_keys.join('+')}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <tr key={idx}>
                            <td>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = new Set(selectedCandidateIdxs);
                                  if (next.has(idx)) next.delete(idx);
                                  else next.add(idx);
                                  setSelectedCandidateIdxs(next);
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="form-input text-xs"
                                style={{ padding: '3px 6px' }}
                                value={cand.name}
                                onChange={(e) => {
                                  const copy = [...parsedCandidates];
                                  copy[idx] = { ...copy[idx], name: e.target.value };
                                  setParsedCandidates(copy);
                                }}
                              />
                            </td>
                            <td>
                              <select
                                className="form-input text-xs"
                                style={{ padding: '3px 6px' }}
                                value={cand.pillar || 'BILL_OPTIMIZATION'}
                                onChange={(e) => {
                                  const copy = [...parsedCandidates];
                                  copy[idx] = { ...copy[idx], pillar: e.target.value };
                                  setParsedCandidates(copy);
                                }}
                              >
                                {Object.entries(AUDIT_PILLARS).map(([k, v]) => (
                                  <option key={k} value={k}>
                                    {v.split(' ')[0]} ({k})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <input
                                type="text"
                                className="form-input text-xs font-mono"
                                style={{ width: '92px', padding: '3px 6px' }}
                                value={cand.benefit_amount || `$${cand.amount || 15}`}
                                onChange={(e) => {
                                  const copy = [...parsedCandidates];
                                  copy[idx] = { ...copy[idx], benefit_amount: e.target.value };
                                  setParsedCandidates(copy);
                                }}
                              />
                            </td>
                            <td className="text-xs text-sky-300 font-mono">
                              {summaryRules || 'General Optimization'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-3 mt-4">
                  <button
                    type="button"
                    className="button small-btn"
                    disabled={ingesting || selectedCandidateIdxs.size === 0}
                    onClick={handleImportSelected}
                  >
                    Import {selectedCandidateIdxs.size} Selected Program(s) into Screener
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Attached T&C Document Viewer Modal ── */}
      {tcViewerFile && (
        <div className="modal-overlay" onClick={() => setTcViewerFile(null)}>
          <div
            className="modal-content animate-fade-in"
            style={{ maxWidth: '840px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="text-base font-bold text-white m-0">{tcViewerFile.fileName}</h3>
              <div className="flex items-center gap-2">
                {tcViewerFile.dataUrl && (
                  <a
                    href={tcViewerFile.dataUrl}
                    download={tcViewerFile.fileName}
                    className="button secondary small-btn"
                  >
                    <Download size={14} /> Download
                  </a>
                )}
                <button
                  type="button"
                  className="icon-button text-muted hover:text-white"
                  onClick={() => setTcViewerFile(null)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            {tcViewerFile.dataUrl && tcViewerFile.fileType?.includes('pdf') ? (
              <iframe
                src={tcViewerFile.dataUrl}
                title={tcViewerFile.fileName}
                style={{ width: '100%', height: '65vh', border: 'none', borderRadius: '8px' }}
              />
            ) : (
              <div className="p-6 text-center text-muted text-sm">
                Document attached ({tcViewerFile.fileName}). Click Download above to open locally.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
