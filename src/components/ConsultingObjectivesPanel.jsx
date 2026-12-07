import { useState, useMemo, useEffect } from 'react';
import {
  Target, Plus, Pencil, Trash2, CheckCircle, Circle, ChevronUp, ChevronDown,
  FileSpreadsheet, FileText, Download, Printer, Package, ExternalLink, Eye, EyeOff,
  User, Calendar, CornerDownRight, Bell, Sparkles, CalendarCheck, MessageSquare, Mail,
  Paperclip, X,
} from 'lucide-react';
import {
  TECHNICIAN_NAME,
  TECHNICIAN_EMAIL,
  OBJECTIVE_TIERS,
  OBJECTIVE_ORIGINS,
  OBJECTIVE_STATUSES,
  RESOURCE_CATEGORIES,
  RESOURCE_STATUSES,
  isConsultingService,
  createObjective,
  createObjectiveStep,
  createResource,
  getTicketObjectives,
  getTicketResources,
  getTicketNotificationPrefs,
  resolveAssigneeDisplay,
  inferAssigneeRole,
  buildAssigneeOptions,
} from '../lib/consultingSchema';
import {
  exportConsultingCSV,
  exportConsultingExcel,
  exportConsultingJSON,
  generateConsultingActionPlanPrint,
} from '../lib/consultingExport';
import {
  buildMeetingInterval,
  buildGoogleCalendarUrl,
  downloadMeetingIcs,
  checkCalendarAvailability,
} from '../lib/calendarUtils';
import { generateStepByStepGuide } from '../lib/guideGenerator';
import { sendAssignmentNotification, fetchAllScheduledMeetings, uploadTicketFile } from '../api/data';
import './PortalComponents.css';

function buildHierarchy(objectives = []) {
  const byId = new Map();
  objectives.forEach((o) => byId.set(o.id, o));
  const childrenMap = new Map();
  const roots = [];

  objectives.forEach((o) => {
    if (o.parentObjectiveId && byId.has(o.parentObjectiveId) && o.parentObjectiveId !== o.id) {
      if (!childrenMap.has(o.parentObjectiveId)) childrenMap.set(o.parentObjectiveId, []);
      childrenMap.get(o.parentObjectiveId).push(o);
    } else {
      roots.push(o);
    }
  });

  return { roots, childrenMap, byId };
}

function AssigneeSelector({ value, onChange, clientName }) {
  const options = buildAssigneeOptions(clientName);
  const resolved = resolveAssigneeDisplay(value, clientName);
  const isPreset = options.some((o) => o.value === resolved);
  const [customMode, setCustomMode] = useState(!isPreset && Boolean(resolved));

  useEffect(() => {
    const r = resolveAssigneeDisplay(value, clientName);
    const matched = buildAssigneeOptions(clientName).some((o) => o.value === r);
    if (matched) setCustomMode(false);
  }, [value, clientName]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      <select
        className="form-input text-sm"
        value={customMode ? '__custom__' : (isPreset ? resolved : options[0].value)}
        onChange={(e) => {
          if (e.target.value === '__custom__') {
            setCustomMode(true);
            onChange('');
          } else {
            setCustomMode(false);
            onChange(e.target.value);
          }
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
        <option value="__custom__">Other / Custom Person...</option>
      </select>
      {customMode && (
        <input
          type="text"
          className="form-input text-xs"
          placeholder="Enter person or partner name..."
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

export default function ConsultingObjectivesPanel({
  ticket,
  events = [],
  ticketFiles = [],
  previousTickets = [],
  onSave,
  onUpdateNotificationPrefs,
  onChatMessageSent,
  onFilesChanged = null,
  onPreviewFile = null,
}) {
  const objectives = useMemo(() => getTicketObjectives(ticket), [ticket]);
  const resources = useMemo(() => getTicketResources(ticket), [ticket]);
  const notifPrefs = useMemo(() => getTicketNotificationPrefs(ticket), [ticket]);
  const clientName = ticket?.client || ticket?.name || ticket?.raw?.name || 'Client';
  const clientEmail = ticket?.email || ticket?.raw?.email || '';
  const ticketCode = ticket?.ticket_code || ticket?.raw?.ticket_code || ticket?.displayId || '';

  const isConsulting = isConsultingService(ticket?.rawService || ticket?.raw?.service || ticket?.raw?.job_type);
  const hasAnyPlanData = objectives.length > 0 || resources.length > 0;

  const [expanded, setExpanded] = useState(isConsulting || hasAnyPlanData);
  const [activeView, setActiveView] = useState('all'); // 'all' | 'objectives' | 'resources'
  const [filterMode, setFilterMode] = useState('All');
  const [saving, setSaving] = useState(false);
  const [notifyToast, setNotifyToast] = useState('');

  // Objective Add/Edit state
  const [showObjForm, setShowObjForm] = useState(false);
  const [editingObjId, setEditingObjId] = useState(null);
  const [objForm, setObjForm] = useState(() => createObjective());
  const [notifyOnObjSave, setNotifyOnObjSave] = useState(true);

  // Step Add/Edit state
  const [stepTargetObjId, setStepTargetObjId] = useState(null);
  const [editingStepId, setEditingStepId] = useState(null);
  const [stepForm, setStepForm] = useState(() => createObjectiveStep());
  const [notifyOnStepSave, setNotifyOnStepSave] = useState(false);

  // Resource Add/Edit state
  const [showResForm, setShowResForm] = useState(false);
  const [editingResId, setEditingResId] = useState(null);
  const [resForm, setResForm] = useState(() => createResource({ assignedTo: clientName }));
  const [notifyOnResSave, setNotifyOnResSave] = useState(true);
  const [uploadingResFile, setUploadingResFile] = useState(false);

  // Objective Due-Date Conflict Check state
  const [objCalCheck, setObjCalCheck] = useState(null);
  const [checkingObjCalId, setCheckingObjCalId] = useState(null);

  // Auto-Generate Guide state
  const [generatingGuide, setGeneratingGuide] = useState(false);
  const [generatedGuide, setGeneratedGuide] = useState(null);
  const [guideApplyMode, setGuideApplyMode] = useState('append'); // 'append' | 'replace'
  const [selectedGuideSteps, setSelectedGuideSteps] = useState({});
  const [selectedGuideObjs, setSelectedGuideObjs] = useState({});
  const [selectedGuideRes, setSelectedGuideRes] = useState({});

  useEffect(() => {
    setExpanded(isConsulting || objectives.length > 0 || resources.length > 0);
    setShowObjForm(false);
    setEditingObjId(null);
    setStepTargetObjId(null);
    setEditingStepId(null);
    setShowResForm(false);
    setEditingResId(null);
    setGeneratedGuide(null);
    setObjCalCheck(null);
  }, [ticket?.id]);

  const showToast = (msg) => {
    setNotifyToast(msg);
    setTimeout(() => setNotifyToast(''), 3500);
  };

  const persist = async (nextObjectives, nextResources) => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(nextObjectives, nextResources);
    } finally {
      setSaving(false);
    }
  };

  const dispatchNotification = async ({
    itemType,
    itemCode,
    itemTitle,
    details,
    dueDate,
    assignedTo,
  }) => {
    const assigneeName = resolveAssigneeDisplay(assignedTo, clientName);
    const assigneeRole = inferAssigneeRole(assignedTo, clientName);
    const res = await sendAssignmentNotification({
      ticketId: ticket?.id,
      ticketCode,
      itemType,
      itemCode,
      itemTitle,
      details,
      dueDate,
      assigneeRole,
      assigneeName,
      clientName,
      clientEmail,
      clientPhone: ticket?.raw?.phone || ticket?.phone || '',
      clientEmailAuthorized: notifPrefs.emailClientAuthorized,
      clientSmsAuthorized: Boolean(notifPrefs.smsClientAuthorized && !notifPrefs.smsOptedOut),
      inTicketChat: notifPrefs.inTicketChat,
      techEmail: TECHNICIAN_EMAIL,
    });
    if (res?.chatMessage && onChatMessageSent) {
      onChatMessageSent(res.chatMessage);
    }
    const emailTargets = res?.emailResult?.sentTo || [];
    const parts = [];
    if (res?.chatMessage) parts.push('Ticket Chat');
    if (emailTargets.length > 0) parts.push(`Email (${emailTargets.join(', ')})`);
    if (res?.smsResult?.success) parts.push(`SMS (${res.smsResult.to || 'sent'})`);
    showToast(parts.length > 0 ? `Notified via ${parts.join(' + ')}` : 'Notification logged');
  };

  // ── Objective CRUD ───────────────────────────────────────────────────────
  const openAddObjective = (overrides = {}) => {
    setEditingObjId(null);
    setObjForm(
      createObjective(
        {
          tier: overrides.tier || 'Primary',
          origin: overrides.origin || 'Technician-Identified',
          parentObjectiveId: overrides.parentObjectiveId || '',
          assignedTo: overrides.assignedTo || TECHNICIAN_NAME,
          ...overrides,
        },
        objectives
      )
    );
    setNotifyOnObjSave(true);
    setShowObjForm(true);
    setActiveView((prev) => (prev === 'resources' ? 'all' : prev));
  };

  const openEditObjective = (obj) => {
    setEditingObjId(obj.id);
    setObjForm({ ...obj, assignedTo: resolveAssigneeDisplay(obj.assignedTo, clientName) });
    setNotifyOnObjSave(false);
    setShowObjForm(true);
  };

  const handleSaveObjective = async (e) => {
    e.preventDefault();
    if (!String(objForm.title || '').trim()) return;
    const cleaned = {
      ...objForm,
      title: String(objForm.title || '').trim(),
      description: String(objForm.description || '').trim(),
      assignedTo: resolveAssigneeDisplay(objForm.assignedTo || TECHNICIAN_NAME, clientName),
    };
    const nextObjectives = editingObjId
      ? objectives.map((o) => (o.id === editingObjId ? { ...o, ...cleaned } : o))
      : [...objectives, cleaned];
    await persist(nextObjectives, resources);
    if (notifyOnObjSave) {
      await dispatchNotification({
        itemType: 'objective',
        itemCode: cleaned.code,
        itemTitle: cleaned.title,
        details: cleaned.description,
        dueDate: cleaned.dueDate,
        assignedTo: cleaned.assignedTo,
      });
    }
    setShowObjForm(false);
    setEditingObjId(null);
  };

  const handleDeleteObjective = async (objId) => {
    if (!window.confirm('Delete this objective and its action steps?')) return;
    const nextObjectives = objectives
      .filter((o) => o.id !== objId)
      .map((o) => (o.parentObjectiveId === objId ? { ...o, parentObjectiveId: '' } : o));
    const nextResources = resources.map((r) => ({
      ...r,
      linkedObjectiveIds: (r.linkedObjectiveIds || []).filter((id) => id !== objId),
    }));
    await persist(nextObjectives, nextResources);
  };

  const handleObjectiveStatusChange = async (objId, status) => {
    const nextObjectives = objectives.map((o) => (o.id === objId ? { ...o, status } : o));
    await persist(nextObjectives, resources);
  };

  const handleToggleObjectiveVisible = async (objId) => {
    const nextObjectives = objectives.map((o) =>
      o.id === objId ? { ...o, clientVisible: o.clientVisible === false } : o
    );
    await persist(nextObjectives, resources);
  };

  const handleCheckObjectiveConflicts = async (obj) => {
    if (!obj?.dueDate) return;
    setCheckingObjCalId(obj.id);
    try {
      const iv = buildMeetingInterval(obj.dueDate, '09:00', 60);
      const internalMeetings = await fetchAllScheduledMeetings();
      const res = await checkCalendarAvailability({
        startIso: iv.startIso,
        endIso: iv.endIso,
        internalMeetings,
      });
      setObjCalCheck({ objId: obj.id, ...res });
    } catch (err) {
      setObjCalCheck({ objId: obj.id, error: err?.message || 'Could not check calendar' });
    } finally {
      setCheckingObjCalId(null);
    }
  };

  // ── Step CRUD ────────────────────────────────────────────────────────────
  const openAddStep = (obj) => {
    setStepTargetObjId(obj.id);
    setEditingStepId(null);
    setStepForm(createObjectiveStep({ assignedTo: TECHNICIAN_NAME }, obj.steps || []));
    setNotifyOnStepSave(false);
  };

  const openEditStep = (obj, step) => {
    setStepTargetObjId(obj.id);
    setEditingStepId(step.id);
    setStepForm({ ...step, assignedTo: resolveAssigneeDisplay(step.assignedTo, clientName) });
    setNotifyOnStepSave(false);
  };

  const handleSaveStep = async (e) => {
    e.preventDefault();
    if (!stepTargetObjId || !String(stepForm.title || '').trim()) return;
    const targetObj = objectives.find((o) => o.id === stepTargetObjId);
    const cleanedStep = {
      ...stepForm,
      title: String(stepForm.title || '').trim(),
      instructions: String(stepForm.instructions || '').trim(),
      assignedTo: resolveAssigneeDisplay(stepForm.assignedTo || TECHNICIAN_NAME, clientName),
    };
    const nextObjectives = objectives.map((o) => {
      if (o.id !== stepTargetObjId) return o;
      const existingSteps = Array.isArray(o.steps) ? o.steps : [];
      const updatedSteps = editingStepId
        ? existingSteps.map((s) => (s.id === editingStepId ? cleanedStep : s))
        : [...existingSteps, { ...cleanedStep, order: existingSteps.length + 1 }];
      return {
        ...o,
        steps: updatedSteps.map((s, idx) => ({ ...s, order: idx + 1 })),
      };
    });
    await persist(nextObjectives, resources);
    if (notifyOnStepSave) {
      await dispatchNotification({
        itemType: 'step',
        itemCode: targetObj ? `${targetObj.code}-S${cleanedStep.order}` : '',
        itemTitle: cleanedStep.title,
        details: cleanedStep.instructions,
        dueDate: targetObj?.dueDate || '',
        assignedTo: cleanedStep.assignedTo,
      });
    }
    setStepTargetObjId(null);
    setEditingStepId(null);
  };

  const handleToggleStep = async (objId, stepId) => {
    const nextObjectives = objectives.map((o) => {
      if (o.id !== objId) return o;
      return {
        ...o,
        steps: (o.steps || []).map((s) =>
          s.id === stepId ? { ...s, completed: !s.completed } : s
        ),
      };
    });
    await persist(nextObjectives, resources);
  };

  const handleMoveStep = async (objId, stepId, direction) => {
    const nextObjectives = objectives.map((o) => {
      if (o.id !== objId) return o;
      const list = [...(o.steps || [])];
      const idx = list.findIndex((s) => s.id === stepId);
      const swapIdx = idx + direction;
      if (idx === -1 || swapIdx < 0 || swapIdx >= list.length) return o;
      [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
      return {
        ...o,
        steps: list.map((s, i) => ({ ...s, order: i + 1 })),
      };
    });
    await persist(nextObjectives, resources);
  };

  const handleDeleteStep = async (objId, stepId) => {
    const nextObjectives = objectives.map((o) => {
      if (o.id !== objId) return o;
      return {
        ...o,
        steps: (o.steps || [])
          .filter((s) => s.id !== stepId)
          .map((s, i) => ({ ...s, order: i + 1 })),
      };
    });
    await persist(nextObjectives, resources);
  };

  // ── Resource CRUD ────────────────────────────────────────────────────────
  const openAddResource = (prelinkedObjId = '') => {
    setEditingResId(null);
    setResForm(
      createResource(
        {
          assignedTo: clientName,
          linkedObjectiveIds: prelinkedObjId ? [prelinkedObjId] : [],
        },
        resources
      )
    );
    setNotifyOnResSave(true);
    setShowResForm(true);
    setActiveView((prev) => (prev === 'objectives' ? 'all' : prev));
  };

  const openEditResource = (res) => {
    setEditingResId(res.id);
    setResForm({ ...res, assignedTo: resolveAssigneeDisplay(res.assignedTo, clientName) });
    setNotifyOnResSave(false);
    setShowResForm(true);
  };

  const handleSaveResource = async (e) => {
    e.preventDefault();
    if (!String(resForm.name || '').trim()) return;
    const cleaned = {
      ...resForm,
      name: String(resForm.name || '').trim(),
      assignedTo: resolveAssigneeDisplay(resForm.assignedTo || clientName, clientName),
      contactOrLocation: String(resForm.contactOrLocation || '').trim(),
      notes: String(resForm.notes || '').trim(),
      attachments: Array.isArray(resForm.attachments) ? resForm.attachments : [],
    };
    const nextResources = editingResId
      ? resources.map((r) => (r.id === editingResId ? cleaned : r))
      : [...resources, cleaned];
    await persist(objectives, nextResources);
    if (notifyOnResSave) {
      await dispatchNotification({
        itemType: 'resource',
        itemCode: cleaned.code,
        itemTitle: cleaned.name,
        details: [cleaned.contactOrLocation, cleaned.notes].filter(Boolean).join('\n'),
        assignedTo: cleaned.assignedTo,
      });
    }
    setShowResForm(false);
    setEditingResId(null);
  };

  const handleDeleteResource = async (resId) => {
    if (!window.confirm('Remove this required resource?')) return;
    const nextResources = resources.filter((r) => r.id !== resId);
    const nextObjectives = objectives.map((o) => ({
      ...o,
      steps: (o.steps || []).map((s) => ({
        ...s,
        linkedResourceIds: (s.linkedResourceIds || []).filter((id) => id !== resId),
      })),
    }));
    await persist(nextObjectives, nextResources);
  };

  const handleResourceStatusChange = async (resId, status) => {
    const nextResources = resources.map((r) => (r.id === resId ? { ...r, status } : r));
    await persist(objectives, nextResources);
  };

  const toggleResObjectiveLink = (objId) => {
    const cur = resForm.linkedObjectiveIds || [];
    const next = cur.includes(objId) ? cur.filter((x) => x !== objId) : [...cur, objId];
    setResForm({ ...resForm, linkedObjectiveIds: next });
  };

  const resAttachedFiles = Array.isArray(resForm.attachments) ? resForm.attachments : [];
  const availableResFiles = (Array.isArray(ticketFiles) ? ticketFiles : []).filter(
    (f) => !resAttachedFiles.some(
      (a) =>
        (a.id && f.id && String(a.id) === String(f.id)) ||
        (a.url && (a.url === f.storage_path || a.url === f.url))
    )
  );

  const handleCrossLinkResFile = (fileId) => {
    if (!fileId) return;
    const found = (ticketFiles || []).find((f) => String(f.id) === String(fileId));
    if (!found) return;
    const nextAtt = {
      id: found.id,
      fileName: found.file_name || found.name || 'Attachment',
      url: found.storage_path || found.url || '',
    };
    setResForm((prev) => ({
      ...prev,
      attachments: [...(Array.isArray(prev.attachments) ? prev.attachments : []), nextAtt],
    }));
  };

  const handleUploadResFiles = async (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    const targetTicketId = ticket?.id || ticket?.raw?.id;
    if (!selectedFiles.length || !targetTicketId) return;
    setUploadingResFile(true);
    try {
      const uploadedEntries = [];
      for (const file of selectedFiles) {
        const uploaded = await uploadTicketFile(targetTicketId, file);
        uploadedEntries.push({
          id: uploaded.id,
          fileName: uploaded.file_name,
          url: uploaded.storage_path,
        });
      }
      setResForm((prev) => ({
        ...prev,
        attachments: [...(Array.isArray(prev.attachments) ? prev.attachments : []), ...uploadedEntries],
      }));
      if (onFilesChanged) await onFilesChanged();
    } catch (err) {
      alert(err?.message || 'Could not upload file to ticket');
    } finally {
      setUploadingResFile(false);
      e.target.value = '';
    }
  };

  const handleRemoveResFile = (idx) => {
    setResForm((prev) => ({
      ...prev,
      attachments: (Array.isArray(prev.attachments) ? prev.attachments : []).filter((_, i) => i !== idx),
    }));
  };

  const toggleStepResourceLink = (resId) => {
    const cur = stepForm.linkedResourceIds || [];
    const next = cur.includes(resId) ? cur.filter((x) => x !== resId) : [...cur, resId];
    setStepForm({ ...stepForm, linkedResourceIds: next });
  };

  // ── Auto-Generate Step-by-Step Guide ─────────────────────────────────────
  const handleAutoGenerateGuide = async () => {
    if (objectives.length === 0) {
      alert('Add at least one objective first so the guide generator knows what to build.');
      return;
    }
    setGeneratingGuide(true);
    setGeneratedGuide(null);
    try {
      const devices = ticket?.raw?.intake?.lines || ticket?.intake?.rawIntake?.lines || [];
      const result = await generateStepByStepGuide({
        ticket,
        objectives,
        resources,
        devices,
        serviceLogEvents: events,
        previousTickets,
        useWebSearch: true,
      });
      setGeneratedGuide(result);

      const stepSel = {};
      (result.objectiveSteps || []).forEach((os) => {
        (os.steps || []).forEach((st, idx) => {
          stepSel[`${os.objectiveId}::${idx}`] = true;
        });
      });
      setSelectedGuideSteps(stepSel);

      const objSel = {};
      (result.suggestedObjectives || []).forEach((_, idx) => {
        objSel[idx] = true;
      });
      setSelectedGuideObjs(objSel);

      const resSel = {};
      (result.suggestedResources || []).forEach((_, idx) => {
        resSel[idx] = true;
      });
      setSelectedGuideRes(resSel);
    } catch (err) {
      alert(err?.message || 'Could not auto-generate step-by-step guide');
    } finally {
      setGeneratingGuide(false);
    }
  };

  const handleApplyGeneratedGuide = async () => {
    if (!generatedGuide) return;
    let nextObjectives = [...objectives];
    let nextResources = [...resources];

    // 1. Add selected suggested objectives
    (generatedGuide.suggestedObjectives || []).forEach((so, idx) => {
      if (!selectedGuideObjs[idx] || !String(so?.title || '').trim()) return;
      nextObjectives.push(
        createObjective(
          {
            title: so.title,
            description: so.description || '',
            tier: so.tier || 'Secondary',
            origin: 'Technician-Identified',
            parentObjectiveId: so.parentObjectiveId || '',
            assignedTo: resolveAssigneeDisplay(so.assignedTo || TECHNICIAN_NAME, clientName),
          },
          nextObjectives
        )
      );
    });

    // 2. Add selected suggested resources
    (generatedGuide.suggestedResources || []).forEach((sr, idx) => {
      if (!selectedGuideRes[idx] || !String(sr?.name || '').trim()) return;
      nextResources.push(
        createResource(
          {
            name: sr.name,
            category: sr.category || 'Other',
            linkedObjectiveIds: Array.isArray(sr.linkedObjectiveIds) ? sr.linkedObjectiveIds : [],
            assignedTo: resolveAssigneeDisplay(sr.assignedTo || clientName, clientName),
            contactOrLocation: sr.contactOrLocation || '',
            notes: sr.notes || '',
          },
          nextResources
        )
      );
    });

    // 3. Apply selected steps per objective
    nextObjectives = nextObjectives.map((obj) => {
      const match = (generatedGuide.objectiveSteps || []).find(
        (os) => os.objectiveId === obj.id || (os.objectiveCode && os.objectiveCode === obj.code)
      );
      if (!match) return obj;
      const incoming = (match.steps || [])
        .filter((_, idx) => selectedGuideSteps[`${match.objectiveId}::${idx}`])
        .map((st) =>
          createObjectiveStep(
            {
              title: st.title,
              instructions: st.instructions || '',
              assignedTo: resolveAssigneeDisplay(st.assignedTo || TECHNICIAN_NAME, clientName),
              linkedResourceIds: Array.isArray(st.linkedResourceIds) ? st.linkedResourceIds : [],
            },
            []
          )
        );
      if (incoming.length === 0) return obj;
      const combined = guideApplyMode === 'replace' ? incoming : [...(obj.steps || []), ...incoming];
      return {
        ...obj,
        steps: combined.map((s, i) => ({ ...s, order: i + 1 })),
      };
    });

    await persist(nextObjectives, nextResources);
    setGeneratedGuide(null);
    showToast('Step-by-step guide applied to ticket');
  };

  // ── Filtering & Hierarchy ────────────────────────────────────────────────
  const matchesFilter = (obj) => {
    if (filterMode === 'All') return true;
    if (['Primary', 'Secondary', 'Tertiary'].includes(filterMode)) return obj.tier === filterMode;
    return obj.origin === filterMode;
  };

  const { roots, childrenMap, byId } = useMemo(() => buildHierarchy(objectives), [objectives]);
  const resById = useMemo(() => {
    const m = new Map();
    resources.forEach((r) => m.set(r.id, r));
    return m;
  }, [resources]);

  if (!expanded) {
    return (
      <div className="detail-panel glass-panel span-3" style={{ padding: '1rem 1.25rem' }}>
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Target size={18} style={{ color: 'var(--primary)' }} />
            <span style={{ fontWeight: 700, color: '#f8fafc', fontSize: '0.95rem' }}>
              Objectives &amp; Required Resources Planner
            </span>
            <span className="text-xs text-muted">
              (Optional for non-consulting tickets — track Primary/Secondary/Tertiary goals, steps &amp; exports)
            </span>
          </div>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={() => setExpanded(true)}
          >
            <Plus size={14} /> Open Objectives &amp; Resources Planner
          </button>
        </div>
      </div>
    );
  }

  const renderObjectiveCard = (obj, isChild = false) => {
    const linkedResources = resources.filter((r) => (r.linkedObjectiveIds || []).includes(obj.id));
    const childObjectives = childrenMap.get(obj.id) || [];
    const showThis = matchesFilter(obj);
    const matchingChildren = childObjectives.filter(
      (ch) => matchesFilter(ch) || (childrenMap.get(ch.id) || []).some(matchesFilter)
    );

    if (!showThis && matchingChildren.length === 0) return null;

    const completedSteps = (obj.steps || []).filter((s) => s.completed).length;
    const totalSteps = (obj.steps || []).length;
    const displayOwner = resolveAssigneeDisplay(obj.assignedTo, clientName);

    const dueInterval = obj.dueDate ? buildMeetingInterval(obj.dueDate, '09:00', 60) : null;
    const objGcalUrl =
      dueInterval && dueInterval.isValid
        ? buildGoogleCalendarUrl({
            title: `${obj.code}: ${obj.title}`,
            start: dueInterval.start,
            end: dueInterval.end,
            description: obj.description || '',
            attendees: clientEmail || '',
          })
        : '';

    return (
      <div key={obj.id} id={`obj-card-${obj.id}`} className={`obj-tree-node ${isChild ? 'obj-tree-child' : ''}`}>
        {showThis && (
          <div
            className="obj-card"
            style={{ cursor: 'pointer' }}
            title="Click anywhere on this objective to view details or edit"
            onClick={(e) => {
              if (e.target.closest('button, a, input, select, textarea, label')) return;
              openEditObjective(obj);
            }}
          >
            <div className="obj-card-top">
              <div className="obj-badges-row">
                {isChild && <CornerDownRight size={14} style={{ color: '#60a5fa' }} />}
                <span className="obj-code-pill">{obj.code}</span>
                <span className={`obj-tier-badge obj-tier-${(obj.tier || 'Primary').toLowerCase()}`}>
                  {obj.tier}
                </span>
                <span
                  className={`obj-origin-badge ${
                    obj.origin === 'Client-Specified' ? 'obj-origin-client' : 'obj-origin-tech'
                  }`}
                >
                  {obj.origin}
                </span>
                {obj.parentObjectiveId && byId.get(obj.parentObjectiveId) && (
                  <span className="obj-parent-chip">
                    Supports {byId.get(obj.parentObjectiveId).code}
                  </span>
                )}
                {obj.clientVisible === false && (
                  <span className="obj-hidden-chip" title="Hidden from client portal">
                    <EyeOff size={11} /> Tech Only
                  </span>
                )}
              </div>

              <div className="obj-card-controls">
                <select
                  className="form-input obj-status-select"
                  value={obj.status}
                  onChange={(e) => handleObjectiveStatusChange(obj.id, e.target.value)}
                  disabled={saving}
                >
                  {OBJECTIVE_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="slog-icon-btn"
                  title={`Notify ${displayOwner} via Ticket Chat & Email`}
                  onClick={() =>
                    dispatchNotification({
                      itemType: 'objective',
                      itemCode: obj.code,
                      itemTitle: obj.title,
                      details: obj.description,
                      dueDate: obj.dueDate,
                      assignedTo: obj.assignedTo,
                    })
                  }
                >
                  <Bell size={13} />
                </button>
                <button
                  type="button"
                  className="slog-icon-btn"
                  title={obj.clientVisible === false ? 'Make visible to client' : 'Hide from client'}
                  onClick={() => handleToggleObjectiveVisible(obj.id)}
                >
                  {obj.clientVisible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
                <button
                  type="button"
                  className="slog-icon-btn"
                  title="Edit objective"
                  onClick={() => openEditObjective(obj)}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  className="slog-icon-btn danger"
                  title="Delete objective"
                  onClick={() => handleDeleteObjective(obj.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <div className="obj-title-text">{obj.title}</div>
            {obj.description && (
              <div className="obj-desc-text">{obj.description}</div>
            )}
            {obj.clientOriginalText && obj.clientOriginalText !== obj.title && (
              <div className="obj-client-quote">
                <strong>Client&apos;s intake wording:</strong> &ldquo;{obj.clientOriginalText}&rdquo;
              </div>
            )}

            <div className="obj-meta-strip">
              <span><User size={12} /> Assigned: <strong>{displayOwner}</strong></span>
              {obj.dueDate && <span><Calendar size={12} /> Target: <strong>{obj.dueDate}</strong></span>}
              {totalSteps > 0 && (
                <span>
                  <CheckCircle size={12} /> Steps: <strong>{completedSteps}/{totalSteps}</strong>
                </span>
              )}
            </div>

            {dueInterval && dueInterval.isValid && (
              <div className="slog-meeting-cal-strip">
                <a
                  href={objGcalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="slog-mini-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={11} /> Google Cal
                </a>
                <button
                  type="button"
                  className="slog-mini-btn"
                  onClick={() =>
                    downloadMeetingIcs({
                      uid: `obj-${obj.id}@6thsensepersonal`,
                      title: `${obj.code}: ${obj.title}`,
                      start: dueInterval.start,
                      end: dueInterval.end,
                      description: obj.description || '',
                      attendees: clientEmail || '',
                    })
                  }
                >
                  <Download size={11} /> .ics
                </button>
                <button
                  type="button"
                  className="slog-mini-btn"
                  onClick={() => handleCheckObjectiveConflicts(obj)}
                  disabled={checkingObjCalId === obj.id}
                >
                  <CalendarCheck size={11} /> {checkingObjCalId === obj.id ? 'Checking...' : 'Check Conflicts'}
                </button>
              </div>
            )}

            {objCalCheck && objCalCheck.objId === obj.id && (
              <div className="cal-result-wrap animate-fade-in">
                {objCalCheck.error ? (
                  <div className="text-xs" style={{ color: '#fca5a5' }}>{objCalCheck.error}</div>
                ) : (
                  <div className="cal-provider-pills">
                    {Object.entries(objCalCheck.providers || {}).map(([k, info]) => (
                      <span key={k} className={`cal-provider-pill cal-status-${info.status || 'unconfigured'}`}>
                        <strong>{info.label || k}:</strong>{' '}
                        {info.status === 'clear'
                          ? 'Clear'
                          : info.status === 'conflict'
                            ? `${info.conflictCount} Conflict(s)`
                            : info.status === 'error'
                              ? 'Unavailable'
                              : 'Not Configured'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {linkedResources.length > 0 && (
              <div className="obj-linked-res-row">
                <span className="text-xs text-muted">Resources:</span>
                {linkedResources.map((r) => (
                  <span key={r.id} className={`obj-res-chip res-status-${r.status.toLowerCase().replace(/[^a-z]/g, '-')}`}>
                    {r.code}: {r.name} ({r.status})
                  </span>
                ))}
              </div>
            )}

            {/* Step-by-Step Guide Checklist */}
            {(obj.steps || []).length > 0 && (
              <div className="obj-steps-box">
                <div className="obj-steps-header">Step-by-Step Guide</div>
                {(obj.steps || []).map((step, sIdx) => {
                  const stepResources = (step.linkedResourceIds || [])
                    .map((rid) => resById.get(rid))
                    .filter(Boolean);
                  const stepOwner = resolveAssigneeDisplay(step.assignedTo, clientName);
                  return (
                    <div
                      key={step.id}
                      className={`obj-step-row ${step.completed ? 'completed' : ''}`}
                      style={{ cursor: 'pointer' }}
                      title="Click to edit this step"
                      onClick={(e) => {
                        if (e.target.closest('button, a, input, select, textarea, label')) return;
                        openEditStep(obj, step);
                      }}
                    >
                      <button
                        type="button"
                        className="obj-step-check"
                        onClick={() => handleToggleStep(obj.id, step.id)}
                        title={step.completed ? 'Mark open' : 'Mark complete'}
                      >
                        {step.completed ? <CheckCircle size={16} /> : <Circle size={16} />}
                      </button>
                      <div className="obj-step-content">
                        <div className="obj-step-title-line">
                          <span className="obj-step-num">Step {step.order}:</span>
                          <span className="obj-step-title">{step.title}</span>
                          <span className="obj-step-owner">{stepOwner}</span>
                        </div>
                        {step.instructions && (
                          <div className="obj-step-inst">{step.instructions}</div>
                        )}
                        {stepResources.length > 0 && (
                          <div className="obj-step-res">
                            Needs: {stepResources.map((r) => `${r.code} (${r.name})`).join(', ')}
                          </div>
                        )}
                      </div>
                      <div className="obj-step-actions">
                        <button
                          type="button"
                          className="slog-icon-btn"
                          disabled={sIdx === 0}
                          onClick={() => handleMoveStep(obj.id, step.id, -1)}
                          title="Move up"
                        >
                          <ChevronUp size={12} />
                        </button>
                        <button
                          type="button"
                          className="slog-icon-btn"
                          disabled={sIdx === (obj.steps || []).length - 1}
                          onClick={() => handleMoveStep(obj.id, step.id, 1)}
                          title="Move down"
                        >
                          <ChevronDown size={12} />
                        </button>
                        <button
                          type="button"
                          className="slog-icon-btn"
                          onClick={() => openEditStep(obj, step)}
                          title="Edit step"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          className="slog-icon-btn danger"
                          onClick={() => handleDeleteStep(obj.id, step.id)}
                          title="Delete step"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inline Step Editor Modal (zero-scroll) */}
            {stepTargetObjId === obj.id && (
              <div
                className="modal-overlay"
                style={{ zIndex: 1100 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setStepTargetObjId(null);
                  setEditingStepId(null);
                }}
              >
                <div
                  className="modal-panel glass-panel animate-fade-in"
                  style={{ maxWidth: '640px', width: '94vw', maxHeight: '90vh', overflowY: 'auto' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <form onSubmit={handleSaveStep}>
                    <div className="flex justify-between items-center mb-3">
                      <h4 style={{ margin: 0, color: 'var(--primary)', fontSize: '1rem' }}>
                        {editingStepId ? `Edit Action Step (${obj.code})` : `Add Step to ${obj.code}`}
                      </h4>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => { setStepTargetObjId(null); setEditingStepId(null); }}
                        title="Close"
                      >
                        <X size={18} />
                      </button>
                    </div>
                    <div className="obj-form-grid">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Step Title *</label>
                        <input
                          type="text"
                          className="form-input text-xs"
                          required
                          placeholder="e.g., Obtain physical or digital Somerset County library card"
                          value={stepForm.title}
                          onChange={(e) => setStepForm({ ...stepForm, title: e.target.value })}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Assigned To</label>
                        <AssigneeSelector
                          value={stepForm.assignedTo}
                          onChange={(val) => setStepForm({ ...stepForm, assignedTo: val })}
                          clientName={clientName}
                        />
                      </div>
                    </div>
                    <div className="form-group mt-2" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Step-by-Step Instructions (optional)</label>
                      <textarea
                        className="form-input text-xs"
                        rows={3}
                        placeholder="Clear instructions anyone can follow..."
                        value={stepForm.instructions}
                        onChange={(e) => setStepForm({ ...stepForm, instructions: e.target.value })}
                      />
                    </div>
                    {resources.length > 0 && (
                      <div className="mt-2">
                        <label className="form-label text-xs">Resources Needed for This Step</label>
                        <div className="obj-link-checks">
                          {resources.map((r) => (
                            <label key={r.id} className="obj-link-check-item">
                              <input
                                type="checkbox"
                                checked={(stepForm.linkedResourceIds || []).includes(r.id)}
                                onChange={() => toggleStepResourceLink(r.id)}
                              />
                              <span>{r.code}: {r.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between items-center flex-wrap gap-2 mt-3">
                      <label className="checkbox-label text-xs" style={{ marginBottom: 0 }}>
                        <input
                          type="checkbox"
                          checked={notifyOnStepSave}
                          onChange={(e) => setNotifyOnStepSave(e.target.checked)}
                          style={{ width: '15px', height: '15px' }}
                        />
                        <span>Notify via Ticket Chat &amp; Email</span>
                      </label>
                      <div className="flex gap-2">
                        <button type="submit" className="button small-btn" disabled={saving}>
                          {editingStepId ? 'Update Step' : 'Add Step'}
                        </button>
                        <button
                          type="button"
                          className="button secondary small-btn"
                          onClick={() => { setStepTargetObjId(null); setEditingStepId(null); }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </div>
            )}

            <div className="obj-card-footer-actions">
              <button
                type="button"
                className="slog-mini-btn"
                onClick={() =>
                  openAddObjective({
                    tier: obj.tier === 'Primary' ? 'Secondary' : 'Tertiary',
                    origin: 'Technician-Identified',
                    parentObjectiveId: obj.id,
                  })
                }
              >
                <Plus size={12} /> Add Supporting Objective
              </button>
              <button
                type="button"
                className="slog-mini-btn"
                onClick={() => openAddStep(obj)}
              >
                <Plus size={12} /> Add Step
              </button>
              <button
                type="button"
                className="slog-mini-btn"
                onClick={() => openAddResource(obj.id)}
              >
                <Plus size={12} /> Add Resource for {obj.code}
              </button>
            </div>
          </div>
        )}

        {childObjectives.length > 0 && (
          <div className="obj-children-branch">
            {childObjectives.map((ch) => renderObjectiveCard(ch, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="detail-panel glass-panel span-3 consulting-planner-panel">
      {/* Header & Export Toolbar */}
      <div className="consulting-planner-header">
        <div>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--primary)' }}>
            <Target size={19} /> Consulting Objectives &amp; Required Resources
          </h3>
          <p className="text-xs text-muted" style={{ margin: '0.25rem 0 0 0' }}>
            Assign objectives &amp; resources to <strong>{TECHNICIAN_NAME}</strong> or <strong>{clientName}</strong>, notify via ticket chat &amp; email, auto-generate step-by-step guides with live web search, and export.
          </p>
        </div>

        <div className="consulting-export-toolbar">
          <button
            type="button"
            className="button small-btn"
            onClick={handleAutoGenerateGuide}
            disabled={generatingGuide || objectives.length === 0}
            title="Auto-generate step-by-step guide from objectives, resources, devices, prior history & live web search"
          >
            <Sparkles size={14} /> {generatingGuide ? 'Researching & Building...' : 'Auto-Generate Guide'}
          </button>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={() => exportConsultingCSV(ticket, objectives, resources)}
            disabled={objectives.length === 0 && resources.length === 0}
            title="Download flat task-ready CSV for Excel, Google Sheets, or Airtable"
          >
            <FileSpreadsheet size={14} /> CSV
          </button>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={() => exportConsultingExcel(ticket, objectives, resources)}
            disabled={objectives.length === 0 && resources.length === 0}
            title="Download 3-sheet Excel workbook (Objectives, Tasks & Steps, Required Resources)"
          >
            <Download size={14} /> Excel (3 Tabs)
          </button>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={() => exportConsultingJSON(ticket, objectives, resources)}
            disabled={objectives.length === 0 && resources.length === 0}
            title="Download structured JSON for databases or automation"
          >
            <FileText size={14} /> JSON
          </button>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={() => generateConsultingActionPlanPrint(ticket, objectives, resources)}
            disabled={objectives.length === 0 && resources.length === 0}
            title="Open printable / save-as-PDF Step-by-Step Guide"
          >
            <Printer size={14} /> Step-by-Step Guide
          </button>
        </div>
      </div>

      {/* Notification Routing Bar (Defaults to In-Ticket Chat + Email) */}
      <div className="consulting-notify-bar">
        <div className="consulting-notify-pills">
          <span className="notify-pill active">
            <MessageSquare size={12} /> Default: In-Ticket Chat
          </span>
          <span className="notify-pill">
            <Mail size={12} /> Tech: {TECHNICIAN_NAME} ({TECHNICIAN_EMAIL})
          </span>
          <span className="notify-pill">
            <User size={12} /> Client: {clientName}{clientEmail ? ` (${clientEmail})` : ''}
          </span>
          <span className={`notify-pill ${notifPrefs.smsClientAuthorized && !notifPrefs.smsOptedOut ? 'active' : ''}`}>
            SMS: {notifPrefs.smsOptedOut ? 'Opted Out' : notifPrefs.smsClientAuthorized ? 'Authorized' : 'Off'}
          </span>
        </div>

        <label className="checkbox-label text-xs" style={{ marginBottom: 0, gap: '0.4rem' }}>
          <input
            type="checkbox"
            checked={Boolean(notifPrefs.emailClientAuthorized)}
            onChange={(e) =>
              onUpdateNotificationPrefs &&
              onUpdateNotificationPrefs({ emailClientAuthorized: e.target.checked })
            }
            style={{ width: '15px', height: '15px' }}
          />
          <span>Client Email Notifications Authorized</span>
        </label>
      </div>

      {notifyToast && (
        <div className="notify-toast animate-fade-in">
          <Bell size={13} /> {notifyToast}
        </div>
      )}

      {/* Auto-Generated Guide Review Panel */}
      {generatedGuide && (
        <div className="guide-preview-panel animate-fade-in">
          <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
            <div>
              <h4 style={{ margin: 0, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.96rem' }}>
                <Sparkles size={16} /> Auto-Generated Step-by-Step Guide Preview
              </h4>
              <div className="text-xs text-muted mt-1">
                Mode: <strong>{generatedGuide.mode}</strong> • Review items below before applying to ticket.
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                className="form-input text-xs"
                style={{ width: 'auto', padding: '0.28rem 0.55rem' }}
                value={guideApplyMode}
                onChange={(e) => setGuideApplyMode(e.target.value)}
              >
                <option value="append">Append to existing steps</option>
                <option value="replace">Replace existing steps</option>
              </select>
              <button type="button" className="button small-btn" onClick={handleApplyGeneratedGuide} disabled={saving}>
                Apply Selected to Ticket
              </button>
              <button type="button" className="button secondary small-btn" onClick={() => setGeneratedGuide(null)}>
                Dismiss
              </button>
            </div>
          </div>

          {Array.isArray(generatedGuide.webSources) && generatedGuide.webSources.length > 0 && (
            <div className="guide-sources-list mb-3">
              <div className="text-xs font-bold mb-1" style={{ color: '#7dd3fc' }}>
                Live Web Sources Found:
              </div>
              <div className="flex flex-wrap gap-2">
                {generatedGuide.webSources.slice(0, 6).map((ws, idx) => (
                  <a
                    key={idx}
                    href={ws.url}
                    target="_blank"
                    rel="noreferrer"
                    className="guide-source-chip"
                  >
                    <ExternalLink size={11} /> {ws.title || ws.url}
                  </a>
                ))}
              </div>
            </div>
          )}

          {(generatedGuide.suggestedObjectives || []).length > 0 && (
            <div className="mb-3">
              <div className="text-xs font-bold mb-1" style={{ color: '#fcd34d' }}>
                Suggested Supporting Objectives:
              </div>
              {generatedGuide.suggestedObjectives.map((so, idx) => (
                <label key={idx} className="guide-check-row">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedGuideObjs[idx])}
                    onChange={(e) => setSelectedGuideObjs({ ...selectedGuideObjs, [idx]: e.target.checked })}
                  />
                  <span>
                    <strong>[{so.tier || 'Secondary'}]</strong> {so.title}
                    {so.description ? ` — ${so.description}` : ''}
                  </span>
                </label>
              ))}
            </div>
          )}

          {(generatedGuide.suggestedResources || []).length > 0 && (
            <div className="mb-3">
              <div className="text-xs font-bold mb-1" style={{ color: '#7dd3fc' }}>
                Suggested Required Resources:
              </div>
              {generatedGuide.suggestedResources.map((sr, idx) => (
                <label key={idx} className="guide-check-row">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedGuideRes[idx])}
                    onChange={(e) => setSelectedGuideRes({ ...selectedGuideRes, [idx]: e.target.checked })}
                  />
                  <span>
                    <strong>[{sr.category}]</strong> {sr.name}
                    {sr.notes ? ` — ${sr.notes}` : ''}
                  </span>
                </label>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2">
            {(generatedGuide.objectiveSteps || []).map((os) => (
              <div key={os.objectiveId} className="guide-obj-block">
                <div className="text-xs font-bold mb-1" style={{ color: '#f8fafc' }}>
                  {os.objectiveCode}: Proposed Steps
                </div>
                {(os.steps || []).map((st, idx) => {
                  const k = `${os.objectiveId}::${idx}`;
                  return (
                    <label key={k} className="guide-check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedGuideSteps[k])}
                        onChange={(e) => setSelectedGuideSteps({ ...selectedGuideSteps, [k]: e.target.checked })}
                      />
                      <span>
                        <strong>Step {idx + 1}: {st.title}</strong>{' '}
                        <span className="text-muted">({resolveAssigneeDisplay(st.assignedTo, clientName)})</span>
                        {st.instructions && (
                          <div className="text-xs text-muted" style={{ marginTop: '0.15rem', whiteSpace: 'pre-line' }}>
                            {st.instructions}
                          </div>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-navigation & Filters */}
      <div className="consulting-controls-bar">
        <div className="consulting-view-tabs">
          <button
            type="button"
            className={`consulting-tab-btn ${activeView === 'all' ? 'active' : ''}`}
            onClick={() => setActiveView('all')}
          >
            All ({objectives.length} Obj • {resources.length} Res)
          </button>
          <button
            type="button"
            className={`consulting-tab-btn ${activeView === 'objectives' ? 'active' : ''}`}
            onClick={() => setActiveView('objectives')}
          >
            Objectives ({objectives.length})
          </button>
          <button
            type="button"
            className={`consulting-tab-btn ${activeView === 'resources' ? 'active' : ''}`}
            onClick={() => setActiveView('resources')}
          >
            Required Resources ({resources.length})
          </button>
        </div>

        <div className="consulting-add-actions">
          <button
            type="button"
            className="button small-btn"
            onClick={() => openAddObjective({ tier: 'Primary', origin: 'Technician-Identified' })}
          >
            <Plus size={14} /> Add Objective
          </button>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={() => openAddResource('')}
          >
            <Plus size={14} /> Add Resource
          </button>
        </div>
      </div>

      {/* Add / Edit Objective Modal (zero-scroll) */}
      {showObjForm && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1100 }}
          onClick={() => { setShowObjForm(false); setEditingObjId(null); }}
        >
          <div
            className="modal-panel glass-panel animate-fade-in"
            style={{ maxWidth: '720px', width: '94vw', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSaveObjective}>
              <div className="flex justify-between items-center mb-3">
                <h4 style={{ margin: 0, color: 'var(--primary)', fontSize: '1rem' }}>
                  {editingObjId ? `Edit Objective (${objForm.code})` : `New Objective (${objForm.code})`}
                </h4>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => { setShowObjForm(false); setEditingObjId(null); }}
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
          <div className="obj-form-grid">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Objective Title *</label>
              <input
                type="text"
                className="form-input text-sm"
                required
                placeholder="e.g., Obtain Somerset County Public Library card before meeting"
                value={objForm.title}
                onChange={(e) => setObjForm({ ...objForm, title: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Tier</label>
              <select
                className="form-input text-sm"
                value={objForm.tier}
                onChange={(e) => setObjForm({ ...objForm, tier: e.target.value })}
              >
                {OBJECTIVE_TIERS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Identified By (Origin)</label>
              <select
                className="form-input text-sm"
                value={objForm.origin}
                onChange={(e) => setObjForm({ ...objForm, origin: e.target.value })}
              >
                {OBJECTIVE_ORIGINS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Supports Parent Objective (Optional)</label>
              <select
                className="form-input text-sm"
                value={objForm.parentObjectiveId || ''}
                onChange={(e) => setObjForm({ ...objForm, parentObjectiveId: e.target.value })}
              >
                <option value="">None (Top-level objective)</option>
                {objectives
                  .filter((o) => o.id !== editingObjId)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} ({o.tier}): {o.title}
                    </option>
                  ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Assigned To</label>
              <AssigneeSelector
                value={objForm.assignedTo}
                onChange={(val) => setObjForm({ ...objForm, assignedTo: val })}
                clientName={clientName}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Target / Due Date (Optional)</label>
              <input
                type="date"
                className="form-input text-sm"
                value={objForm.dueDate || ''}
                onChange={(e) => setObjForm({ ...objForm, dueDate: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group mt-3" style={{ marginBottom: 0 }}>
            <label className="form-label text-xs">Description &amp; Context</label>
            <textarea
              className="form-input text-sm"
              rows={2}
              placeholder="Explain why this objective matters, dependencies, or meeting details..."
              value={objForm.description}
              onChange={(e) => setObjForm({ ...objForm, description: e.target.value })}
            />
          </div>

          <div className="flex justify-between items-center flex-wrap gap-3 mt-3">
            <div className="flex gap-4 flex-wrap">
              <label className="checkbox-label text-xs" style={{ marginBottom: 0 }}>
                <input
                  type="checkbox"
                  checked={objForm.clientVisible !== false}
                  onChange={(e) => setObjForm({ ...objForm, clientVisible: e.target.checked })}
                  style={{ width: '16px', height: '16px' }}
                />
                <span>Visible in Client Portal</span>
              </label>
              <label className="checkbox-label text-xs" style={{ marginBottom: 0 }}>
                <input
                  type="checkbox"
                  checked={notifyOnObjSave}
                  onChange={(e) => setNotifyOnObjSave(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                <span>Notify via Ticket Chat &amp; Email</span>
              </label>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="button small-btn" disabled={saving}>
                {saving ? 'Saving...' : editingObjId ? 'Update Objective' : 'Save Objective'}
              </button>
              <button
                type="button"
                className="button secondary small-btn"
                onClick={() => { setShowObjForm(false); setEditingObjId(null); }}
              >
                Cancel
              </button>
            </div>
          </div>
            </form>
          </div>
        </div>
      )}

      {/* Objectives Section */}
      {activeView !== 'resources' && (
        <div className="consulting-section-block">
          <div className="consulting-filter-pills">
            {['All', 'Primary', 'Secondary', 'Tertiary', 'Client-Specified', 'Technician-Identified'].map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  className={`consulting-filter-pill ${filterMode === f ? 'active' : ''}`}
                  onClick={() => setFilterMode(f)}
                >
                  {f}
                </button>
              )
            )}
          </div>

          {objectives.length === 0 ? (
            <div className="consulting-empty-box">
              No objectives recorded yet. Click <strong>+ Add Objective</strong> to define Primary, Secondary, or Tertiary objectives for this consultation.
            </div>
          ) : (
            <div className="obj-tree-list">
              {roots.map((root) => renderObjectiveCard(root, false))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Resource Modal (zero-scroll) */}
      {showResForm && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1100 }}
          onClick={() => { setShowResForm(false); setEditingResId(null); }}
        >
          <div
            className="modal-panel glass-panel animate-fade-in"
            style={{ maxWidth: '720px', width: '94vw', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSaveResource}>
              <div className="flex justify-between items-center mb-3">
                <h4 style={{ margin: 0, color: '#38bdf8', fontSize: '1rem' }}>
                  {editingResId ? `Edit Resource (${resForm.code})` : `Add Required Resource (${resForm.code})`}
                </h4>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => { setShowResForm(false); setEditingResId(null); }}
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
          <div className="obj-form-grid">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Resource Name *</label>
              <input
                type="text"
                className="form-input text-sm"
                required
                placeholder="e.g., Somerset County Public Library Card, Photo ID, Transit Schedule"
                value={resForm.name}
                onChange={(e) => setResForm({ ...resForm, name: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Category</label>
              <select
                className="form-input text-sm"
                value={resForm.category}
                onChange={(e) => setResForm({ ...resForm, category: e.target.value })}
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Status</label>
              <select
                className="form-input text-sm"
                value={resForm.status}
                onChange={(e) => setResForm({ ...resForm, status: e.target.value })}
              >
                {RESOURCE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Responsible / Assigned To</label>
              <AssigneeSelector
                value={resForm.assignedTo}
                onChange={(val) => setResForm({ ...resForm, assignedTo: val })}
                clientName={clientName}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
              <label className="form-label text-xs">Location / URL / Phone / Contact (Optional)</label>
              <input
                type="text"
                className="form-input text-sm"
                placeholder="e.g., 6022 Glades Pike, Somerset, PA 15501 or https://..."
                value={resForm.contactOrLocation}
                onChange={(e) => setResForm({ ...resForm, contactOrLocation: e.target.value })}
              />
            </div>
          </div>

          {objectives.length > 0 && (
            <div className="mt-3">
              <label className="form-label text-xs">Required For Objective(s)</label>
              <div className="obj-link-checks">
                {objectives.map((o) => (
                  <label key={o.id} className="obj-link-check-item">
                    <input
                      type="checkbox"
                      checked={(resForm.linkedObjectiveIds || []).includes(o.id)}
                      onChange={() => toggleResObjectiveLink(o.id)}
                    />
                    <span>{o.code}: {o.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="slog-attachments-box mt-3">
            <label
              className="form-label text-xs"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#38bdf8', fontWeight: 700, marginBottom: '0.45rem' }}
            >
              <Paperclip size={13} /> Files — Cross-link Ticket Files or Upload (Auto-added to Files Section)
            </label>
            <div className="slog-attachments-controls">
              <select
                className="form-input text-xs"
                value=""
                onChange={(e) => handleCrossLinkResFile(e.target.value)}
                style={{ flex: '1 1 220px' }}
              >
                <option value="">
                  {availableResFiles.length > 0
                    ? '-- Cross-link existing ticket file --'
                    : ticketFiles.length > 0
                      ? 'All ticket files already linked'
                      : 'No existing ticket files yet'}
                </option>
                {availableResFiles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.file_name || f.name}
                  </option>
                ))}
              </select>
              <label
                className="button secondary small-btn"
                style={{
                  cursor: uploadingResFile ? 'wait' : 'pointer',
                  padding: '0.38rem 0.75rem',
                  fontSize: '0.75rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <Paperclip size={13} />
                {uploadingResFile ? 'Uploading...' : 'Upload & Attach File'}
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.rtf,.odt,.xls,.xlsx,.csv,image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleUploadResFiles}
                  disabled={uploadingResFile}
                />
              </label>
            </div>
            {resAttachedFiles.length > 0 && (
              <div className="slog-attachment-chips">
                {resAttachedFiles.map((att, idx) => (
                  <span key={`${att.id || att.fileName}-${idx}`} className="slog-attachment-chip">
                    <Paperclip size={11} />
                    {onPreviewFile ? (
                      <button
                        type="button"
                        onClick={() => onPreviewFile({ id: att.id, fileName: att.fileName, url: att.url })}
                        style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        {att.fileName}
                      </button>
                    ) : att.url ? (
                      <a href={att.url} target="_blank" rel="noreferrer">{att.fileName}</a>
                    ) : (
                      <span>{att.fileName}</span>
                    )}
                    <button
                      type="button"
                      className="slog-attachment-remove"
                      onClick={() => handleRemoveResFile(idx)}
                      title="Unlink file from this resource"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="form-group mt-3" style={{ marginBottom: 0 }}>
            <label className="form-label text-xs">Notes / Preparation Instructions</label>
            <textarea
              className="form-input text-sm"
              rows={2}
              placeholder="e.g., Bring photo ID and proof of Somerset County address; can apply online or at front desk before meeting."
              value={resForm.notes}
              onChange={(e) => setResForm({ ...resForm, notes: e.target.value })}
            />
          </div>

          <div className="flex justify-between items-center flex-wrap gap-2 mt-3">
            <label className="checkbox-label text-xs" style={{ marginBottom: 0 }}>
              <input
                type="checkbox"
                checked={notifyOnResSave}
                onChange={(e) => setNotifyOnResSave(e.target.checked)}
                style={{ width: '16px', height: '16px' }}
              />
              <span>Notify via Ticket Chat &amp; Email</span>
            </label>
            <div className="flex gap-2">
              <button type="submit" className="button small-btn" disabled={saving || uploadingResFile}>
                {saving ? 'Saving...' : uploadingResFile ? 'Uploading file...' : editingResId ? 'Update Resource' : 'Save Resource'}
              </button>
              <button
                type="button"
                className="button secondary small-btn"
                onClick={() => { setShowResForm(false); setEditingResId(null); }}
              >
                Cancel
              </button>
            </div>
          </div>
            </form>
          </div>
        </div>
      )}

      {/* Required Resources Section */}
      {activeView !== 'objectives' && (
        <div className="consulting-section-block" style={{ marginTop: activeView === 'all' ? '1.5rem' : 0 }}>
          <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
            <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#38bdf8', fontSize: '0.92rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <Package size={16} /> Required Resources ({resources.length})
            </h4>
          </div>

          {resources.length === 0 ? (
            <div className="consulting-empty-box">
              No required resources added yet. Track documents, IDs, library cards, transit options, contacts, or links needed to complete objectives.
            </div>
          ) : (
            <div className="res-grid">
              {resources.map((res) => {
                const linkedObjs = (res.linkedObjectiveIds || [])
                  .map((oid) => byId.get(oid))
                  .filter(Boolean);
                const isUrl = /^https?:\/\//i.test(res.contactOrLocation || '');
                const resOwner = resolveAssigneeDisplay(res.assignedTo, clientName);
                return (
                  <div
                    key={res.id}
                    id={`res-card-${res.id}`}
                    className="res-card"
                    style={{ cursor: 'pointer' }}
                    title="Click anywhere on this resource to view details or edit"
                    onClick={(e) => {
                      if (e.target.closest('button, a, input, select, textarea, label')) return;
                      openEditResource(res);
                    }}
                  >
                    <div className="res-card-top">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="obj-code-pill res">{res.code}</span>
                        <span className="res-cat-badge">{res.category}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <select
                          className="form-input obj-status-select"
                          value={res.status}
                          onChange={(e) => handleResourceStatusChange(res.id, e.target.value)}
                          disabled={saving}
                        >
                          {RESOURCE_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="slog-icon-btn"
                          onClick={() =>
                            dispatchNotification({
                              itemType: 'resource',
                              itemCode: res.code,
                              itemTitle: res.name,
                              details: [res.contactOrLocation, res.notes].filter(Boolean).join('\n'),
                              assignedTo: res.assignedTo,
                            })
                          }
                          title={`Notify ${resOwner} via Ticket Chat & Email`}
                        >
                          <Bell size={13} />
                        </button>
                        <button
                          type="button"
                          className="slog-icon-btn"
                          onClick={() => openEditResource(res)}
                          title="Edit resource"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="slog-icon-btn danger"
                          onClick={() => handleDeleteResource(res.id)}
                          title="Delete resource"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="res-name">{res.name}</div>
                    <div className="res-meta">
                      <span><User size={12} /> Assigned: <strong>{resOwner}</strong></span>
                    </div>

                    {res.contactOrLocation && (
                      <div className="res-contact">
                        {isUrl ? (
                          <a href={res.contactOrLocation} target="_blank" rel="noreferrer" className="res-link">
                            <ExternalLink size={12} /> {res.contactOrLocation}
                          </a>
                        ) : (
                          <span>Location / Contact: {res.contactOrLocation}</span>
                        )}
                      </div>
                    )}

                    {res.notes && <div className="res-notes">{res.notes}</div>}

                    {Array.isArray(res.attachments) && res.attachments.length > 0 && (
                      <div className="slog-attachment-chips" style={{ marginTop: '0.45rem' }}>
                        {res.attachments.map((att, aIdx) => (
                          <span key={`${att.id || att.fileName}-${aIdx}`} className="slog-attachment-chip">
                            <Paperclip size={11} />
                            {onPreviewFile ? (
                              <button
                                type="button"
                                onClick={() => onPreviewFile({ id: att.id, fileName: att.fileName, url: att.url })}
                                style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}
                                title={`Preview ${att.fileName}`}
                              >
                                {att.fileName}
                              </button>
                            ) : att.url ? (
                              <a href={att.url} target="_blank" rel="noreferrer">{att.fileName}</a>
                            ) : (
                              <span>{att.fileName}</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {linkedObjs.length > 0 && (
                      <div className="res-linked-objs">
                        {linkedObjs.map((o) => (
                          <span key={o.id} className="obj-parent-chip">
                            For {o.code}: {o.title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
