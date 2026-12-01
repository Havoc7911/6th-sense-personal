import { useState, useMemo, useEffect } from 'react';
import {
  Target, Plus, Pencil, Trash2, CheckCircle, Circle, ChevronUp, ChevronDown,
  FileSpreadsheet, FileText, Download, Printer, Package, ExternalLink, Eye, EyeOff,
  User, Calendar, CornerDownRight,
} from 'lucide-react';
import {
  OBJECTIVE_TIERS,
  OBJECTIVE_ORIGINS,
  OBJECTIVE_STATUSES,
  RESOURCE_CATEGORIES,
  RESOURCE_STATUSES,
  ASSIGNEE_PRESETS,
  isConsultingService,
  createObjective,
  createObjectiveStep,
  createResource,
  getTicketObjectives,
  getTicketResources,
} from '../lib/consultingSchema';
import {
  exportConsultingCSV,
  exportConsultingExcel,
  exportConsultingJSON,
  generateConsultingActionPlanPrint,
} from '../lib/consultingExport';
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

export default function ConsultingObjectivesPanel({ ticket, onSave }) {
  const objectives = useMemo(() => getTicketObjectives(ticket), [ticket]);
  const resources = useMemo(() => getTicketResources(ticket), [ticket]);
  const isConsulting = isConsultingService(ticket?.rawService || ticket?.raw?.service || ticket?.raw?.job_type);
  const hasAnyPlanData = objectives.length > 0 || resources.length > 0;

  const [expanded, setExpanded] = useState(isConsulting || hasAnyPlanData);
  const [activeView, setActiveView] = useState('all'); // 'all' | 'objectives' | 'resources'
  const [filterMode, setFilterMode] = useState('All');
  const [saving, setSaving] = useState(false);

  // Objective Add/Edit state
  const [showObjForm, setShowObjForm] = useState(false);
  const [editingObjId, setEditingObjId] = useState(null);
  const [objForm, setObjForm] = useState(() => createObjective());

  // Step Add/Edit state (scoped to an objectiveId)
  const [stepTargetObjId, setStepTargetObjId] = useState(null);
  const [editingStepId, setEditingStepId] = useState(null);
  const [stepForm, setStepForm] = useState(() => createObjectiveStep());

  // Resource Add/Edit state
  const [showResForm, setShowResForm] = useState(false);
  const [editingResId, setEditingResId] = useState(null);
  const [resForm, setResForm] = useState(() => createResource());

  useEffect(() => {
    setExpanded(isConsulting || objectives.length > 0 || resources.length > 0);
    setShowObjForm(false);
    setEditingObjId(null);
    setStepTargetObjId(null);
    setEditingStepId(null);
    setShowResForm(false);
    setEditingResId(null);
  }, [ticket?.id]);

  const persist = async (nextObjectives, nextResources) => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(nextObjectives, nextResources);
    } finally {
      setSaving(false);
    }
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
          ...overrides,
        },
        objectives
      )
    );
    setShowObjForm(true);
    setActiveView((prev) => (prev === 'resources' ? 'all' : prev));
  };

  const openEditObjective = (obj) => {
    setEditingObjId(obj.id);
    setObjForm({ ...obj });
    setShowObjForm(true);
  };

  const handleSaveObjective = async (e) => {
    e.preventDefault();
    if (!String(objForm.title || '').trim()) return;
    const cleaned = {
      ...objForm,
      title: String(objForm.title || '').trim(),
      description: String(objForm.description || '').trim(),
      assignedTo: String(objForm.assignedTo || 'Technician').trim() || 'Technician',
    };
    const nextObjectives = editingObjId
      ? objectives.map((o) => (o.id === editingObjId ? { ...o, ...cleaned } : o))
      : [...objectives, cleaned];
    await persist(nextObjectives, resources);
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

  // ── Step CRUD ────────────────────────────────────────────────────────────
  const openAddStep = (obj) => {
    setStepTargetObjId(obj.id);
    setEditingStepId(null);
    setStepForm(createObjectiveStep({}, obj.steps || []));
  };

  const openEditStep = (obj, step) => {
    setStepTargetObjId(obj.id);
    setEditingStepId(step.id);
    setStepForm({ ...step });
  };

  const handleSaveStep = async (e) => {
    e.preventDefault();
    if (!stepTargetObjId || !String(stepForm.title || '').trim()) return;
    const nextObjectives = objectives.map((o) => {
      if (o.id !== stepTargetObjId) return o;
      const existingSteps = Array.isArray(o.steps) ? o.steps : [];
      const cleanedStep = {
        ...stepForm,
        title: String(stepForm.title || '').trim(),
        instructions: String(stepForm.instructions || '').trim(),
        assignedTo: String(stepForm.assignedTo || 'Technician').trim() || 'Technician',
      };
      const updatedSteps = editingStepId
        ? existingSteps.map((s) => (s.id === editingStepId ? cleanedStep : s))
        : [...existingSteps, { ...cleanedStep, order: existingSteps.length + 1 }];
      return {
        ...o,
        steps: updatedSteps.map((s, idx) => ({ ...s, order: idx + 1 })),
      };
    });
    await persist(nextObjectives, resources);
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
          linkedObjectiveIds: prelinkedObjId ? [prelinkedObjId] : [],
        },
        resources
      )
    );
    setShowResForm(true);
    setActiveView((prev) => (prev === 'objectives' ? 'all' : prev));
  };

  const openEditResource = (res) => {
    setEditingResId(res.id);
    setResForm({ ...res });
    setShowResForm(true);
  };

  const handleSaveResource = async (e) => {
    e.preventDefault();
    if (!String(resForm.name || '').trim()) return;
    const cleaned = {
      ...resForm,
      name: String(resForm.name || '').trim(),
      assignedTo: String(resForm.assignedTo || 'Client').trim() || 'Client',
      contactOrLocation: String(resForm.contactOrLocation || '').trim(),
      notes: String(resForm.notes || '').trim(),
    };
    const nextResources = editingResId
      ? resources.map((r) => (r.id === editingResId ? cleaned : r))
      : [...resources, cleaned];
    await persist(objectives, nextResources);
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

  const toggleStepResourceLink = (resId) => {
    const cur = stepForm.linkedResourceIds || [];
    const next = cur.includes(resId) ? cur.filter((x) => x !== resId) : [...cur, resId];
    setStepForm({ ...stepForm, linkedResourceIds: next });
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

    return (
      <div key={obj.id} className={`obj-tree-node ${isChild ? 'obj-tree-child' : ''}`}>
        {showThis && (
          <div className="obj-card">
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
              <span><User size={12} /> Assigned: <strong>{obj.assignedTo || 'Technician'}</strong></span>
              {obj.dueDate && <span><Calendar size={12} /> Target: <strong>{obj.dueDate}</strong></span>}
              {totalSteps > 0 && (
                <span>
                  <CheckCircle size={12} /> Steps: <strong>{completedSteps}/{totalSteps}</strong>
                </span>
              )}
            </div>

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
                  return (
                    <div key={step.id} className={`obj-step-row ${step.completed ? 'completed' : ''}`}>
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
                          <span className="obj-step-owner">{step.assignedTo || 'Technician'}</span>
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

            {/* Inline Step Editor for this Objective */}
            {stepTargetObjId === obj.id && (
              <form onSubmit={handleSaveStep} className="obj-inline-form animate-fade-in">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-primary">
                    {editingStepId ? 'Edit Action Step' : `Add Step to ${obj.code}`}
                  </span>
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
                    <input
                      type="text"
                      className="form-input text-xs"
                      list="consulting-assignee-presets"
                      placeholder="e.g., Client, Technician, Ride Coordinator"
                      value={stepForm.assignedTo}
                      onChange={(e) => setStepForm({ ...stepForm, assignedTo: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group mt-2" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Step-by-Step Instructions (optional)</label>
                  <textarea
                    className="form-input text-xs"
                    rows={2}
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
                <div className="flex gap-2 mt-2 justify-end">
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
              </form>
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
      <datalist id="consulting-assignee-presets">
        {ASSIGNEE_PRESETS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* Header & Export Toolbar */}
      <div className="consulting-planner-header">
        <div>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--primary)' }}>
            <Target size={19} /> Consulting Objectives &amp; Required Resources
          </h3>
          <p className="text-xs text-muted" style={{ margin: '0.25rem 0 0 0' }}>
            Identify Primary, Secondary, and Tertiary objectives (Client-Specified or Technician-Identified), track required resources, build step-by-step guides, and export to spreadsheets or databases.
          </p>
        </div>

        <div className="consulting-export-toolbar">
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
            className="button small-btn"
            onClick={() => generateConsultingActionPlanPrint(ticket, objectives, resources)}
            disabled={objectives.length === 0 && resources.length === 0}
            title="Open printable / save-as-PDF Step-by-Step Guide"
          >
            <Printer size={14} /> Step-by-Step Guide
          </button>
        </div>
      </div>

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

      {/* Add / Edit Objective Form */}
      {showObjForm && (
        <form onSubmit={handleSaveObjective} className="obj-editor-panel animate-fade-in">
          <div className="flex justify-between items-center mb-3">
            <h4 style={{ margin: 0, color: 'var(--primary)', fontSize: '0.95rem' }}>
              {editingObjId ? `Edit Objective (${objForm.code})` : `New Objective (${objForm.code})`}
            </h4>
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
              <input
                type="text"
                className="form-input text-sm"
                list="consulting-assignee-presets"
                placeholder="Technician, Client, or person's name"
                value={objForm.assignedTo}
                onChange={(e) => setObjForm({ ...objForm, assignedTo: e.target.value })}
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
            <label className="checkbox-label text-xs" style={{ marginBottom: 0 }}>
              <input
                type="checkbox"
                checked={objForm.clientVisible !== false}
                onChange={(e) => setObjForm({ ...objForm, clientVisible: e.target.checked })}
                style={{ width: '16px', height: '16px' }}
              />
              <span>Visible to client in Client Portal &amp; Client Action Plan</span>
            </label>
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

      {/* Add / Edit Resource Form */}
      {showResForm && (
        <form onSubmit={handleSaveResource} className="obj-editor-panel animate-fade-in">
          <div className="flex justify-between items-center mb-3">
            <h4 style={{ margin: 0, color: '#38bdf8', fontSize: '0.95rem' }}>
              {editingResId ? `Edit Resource (${resForm.code})` : `Add Required Resource (${resForm.code})`}
            </h4>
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
              <input
                type="text"
                className="form-input text-sm"
                list="consulting-assignee-presets"
                placeholder="e.g., Client, Technician, Ride Service"
                value={resForm.assignedTo}
                onChange={(e) => setResForm({ ...resForm, assignedTo: e.target.value })}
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

          <div className="flex gap-2 mt-3 justify-end">
            <button type="submit" className="button small-btn" disabled={saving}>
              {saving ? 'Saving...' : editingResId ? 'Update Resource' : 'Save Resource'}
            </button>
            <button
              type="button"
              className="button secondary small-btn"
              onClick={() => { setShowResForm(false); setEditingResId(null); }}
            >
              Cancel
            </button>
          </div>
        </form>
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
                return (
                  <div key={res.id} className="res-card">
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
                      <span><User size={12} /> Owner: <strong>{res.assignedTo || 'Client'}</strong></span>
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
