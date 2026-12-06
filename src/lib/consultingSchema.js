export const OBJECTIVE_TIERS = ['Primary', 'Secondary', 'Tertiary'];

export const OBJECTIVE_ORIGINS = ['Client-Specified', 'Technician-Identified'];

export const OBJECTIVE_STATUSES = [
  'Not Started',
  'In Progress',
  'Waiting on Client',
  'Blocked',
  'Completed',
  'Deferred',
];

export const CLIENT_PRIORITY_OPTIONS = [
  {
    value: 'Primary',
    label: 'Most important — start here',
    hint: 'Main thing you want to accomplish',
  },
  {
    value: 'Secondary',
    label: 'Important, too',
    hint: 'Also needed or closely related',
  },
  {
    value: 'Tertiary',
    label: 'Nice to have / if time allows',
    hint: 'Helpful bonus or later follow-up',
  },
];

export const CLIENT_TIER_DISPLAY = {
  Primary: 'Main Goal',
  Secondary: 'Supporting Goal',
  Tertiary: 'Additional Goal',
};

export const RESOURCE_CATEGORIES = [
  'Document / ID',
  'Account / Card',
  'Transportation / Logistics',
  'Program / Agency',
  'Device / Hardware',
  'Contact / Person',
  'Website / Link',
  'Fee / Funding',
  'Other',
];

export const RESOURCE_STATUSES = ['Needed', 'In Progress', 'Obtained', 'N/A'];

export const TECHNICIAN_NAME = 'Jonathan McCulley';
export const TECHNICIAN_EMAIL = 'jmcc5271@gmail.com';

export const ASSIGNEE_PRESETS = [
  TECHNICIAN_NAME,
  'Client',
  `Joint (${TECHNICIAN_NAME} & Client)`,
  'External / Partner',
];

export function resolveAssigneeDisplay(assignee, clientName = '') {
  const val = String(assignee || '').trim();
  const safeClient = String(clientName || '').trim() || 'Client';
  if (!val || val === 'Technician') return TECHNICIAN_NAME;
  if (val === 'Client') return safeClient;
  if (val.toLowerCase().startsWith('joint')) {
    return `Joint (${TECHNICIAN_NAME} & ${safeClient})`;
  }
  return val;
}

export function inferAssigneeRole(assignee, clientName = '') {
  const val = String(assignee || '').trim().toLowerCase();
  const cName = String(clientName || '').trim().toLowerCase();
  if (!val || val === 'technician' || val === TECHNICIAN_NAME.toLowerCase()) return 'technician';
  if (val.startsWith('joint') || val.includes('both')) return 'joint';
  if (val === 'client' || (cName && val === cName)) return 'client';
  return 'technician';
}

export function buildAssigneeOptions(clientName = '') {
  const safeClient = String(clientName || '').trim() || 'Client';
  return [
    { value: TECHNICIAN_NAME, label: `${TECHNICIAN_NAME} (Technician)`, role: 'technician' },
    { value: safeClient, label: `${safeClient} (Client)`, role: 'client' },
    {
      value: `Joint (${TECHNICIAN_NAME} & ${safeClient})`,
      label: `Both (${TECHNICIAN_NAME} & ${safeClient})`,
      role: 'joint',
    },
  ];
}

export function getTicketNotificationPrefs(ticket) {
  const rawPrefs =
    ticket?.raw?.intake?.notificationPrefs ||
    ticket?.intake?.rawIntake?.notificationPrefs ||
    ticket?.intake?.notificationPrefs ||
    {};
  return {
    inTicketChat: rawPrefs.inTicketChat !== false,
    emailClientAuthorized: Boolean(rawPrefs.emailClientAuthorized),
    emailTech: rawPrefs.emailTech !== false,
    smsClientAuthorized: Boolean(rawPrefs.smsClientAuthorized),
    smsPhone: rawPrefs.smsPhone || '',
    smsPhoneE164: rawPrefs.smsPhoneE164 || '',
    smsConsentMethod: rawPrefs.smsConsentMethod || '',
    smsConsentAt: rawPrefs.smsConsentAt || '',
    smsConsentBy: rawPrefs.smsConsentBy || '',
    smsOptedOut: Boolean(rawPrefs.smsOptedOut),
    smsOptedOutAt: rawPrefs.smsOptedOutAt || '',
    smsConsentNotes: rawPrefs.smsConsentNotes || '',
  };
}

export const CLIENT_GOAL_EXAMPLES = [
  {
    label: 'Free or low-cost laptop / internet program',
    title: 'Get help applying for a free or low-cost laptop or internet program',
    details: 'Help checking eligibility, gathering what is needed, and completing the application.',
    obstaclesOrNeeds: 'May need help with forms, account setup, or getting to an appointment',
  },
  {
    label: 'Set up email, accounts, or online forms',
    title: 'Help creating or logging into an email or important online account',
    details: 'Need help setting up a login, recovering a password, or filling out an online form.',
    obstaclesOrNeeds: '',
  },
  {
    label: 'Get help using a phone, tablet, or computer',
    title: 'Learn how to use my phone, tablet, or computer more comfortably',
    details: 'Step-by-step guidance on everyday tasks like messaging, video calls, or settings.',
    obstaclesOrNeeds: '',
  },
  {
    label: 'Compare plans or lower monthly bills',
    title: 'Review my phone, internet, or subscription bills to save money',
    details: 'Look at current plans and see if there are cheaper or simpler options.',
    obstaclesOrNeeds: '',
  },
  {
    label: 'Organize photos, files, or passwords',
    title: 'Organize my photos, important documents, or passwords safely',
    details: 'Make sure important files and logins are backed up and easy to find.',
    obstaclesOrNeeds: '',
  },
];

export function isConsultingService(serviceType) {
  if (!serviceType) return false;
  const val = String(serviceType).trim().toLowerCase();
  return val === 'consulting' || val === 'other' || val === 'consulting/custom';
}

function makeUid(prefix = 'item') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function nextSequentialCode(items = [], prefix = 'OBJ') {
  const used = new Set(
    (Array.isArray(items) ? items : [])
      .map((it) => String(it?.code || '').trim().toUpperCase())
      .filter(Boolean)
  );
  let num = 1;
  while (used.has(`${prefix}-${num}`)) {
    num += 1;
  }
  return `${prefix}-${num}`;
}

export function createClientObjectiveDraft(overrides = {}) {
  return {
    id: makeUid('draft'),
    title: '',
    details: '',
    tier: 'Primary',
    obstaclesOrNeeds: '',
    ...overrides,
  };
}

export function createObjectiveStep(overrides = {}, existingSteps = []) {
  const list = Array.isArray(existingSteps) ? existingSteps : [];
  const nextOrder = list.length + 1;
  return {
    id: makeUid('step'),
    order: nextOrder,
    title: '',
    instructions: '',
    assignedTo: TECHNICIAN_NAME,
    completed: false,
    linkedResourceIds: [],
    ...overrides,
  };
}

export function createObjective(overrides = {}, existing = []) {
  const code = overrides.code || nextSequentialCode(existing, 'OBJ');
  return {
    id: overrides.id || makeUid('obj'),
    code,
    title: '',
    description: '',
    clientOriginalText: '',
    clientNotes: '',
    tier: 'Primary',
    origin: 'Technician-Identified',
    parentObjectiveId: '',
    status: 'Not Started',
    assignedTo: TECHNICIAN_NAME,
    dueDate: '',
    clientVisible: true,
    steps: [],
    ...overrides,
  };
}

export function createResource(overrides = {}, existing = []) {
  const code = overrides.code || nextSequentialCode(existing, 'RES');
  return {
    id: overrides.id || makeUid('res'),
    code,
    name: '',
    category: 'Document / ID',
    linkedObjectiveIds: [],
    attachments: [],
    status: 'Needed',
    assignedTo: 'Client',
    contactOrLocation: '',
    notes: '',
    ...overrides,
  };
}

export function convertClientDraftsToObjectives(drafts = []) {
  const validDrafts = (Array.isArray(drafts) ? drafts : []).filter(
    (d) => String(d?.title || '').trim().length > 0
  );
  const created = [];
  validDrafts.forEach((d) => {
    const title = String(d.title || '').trim();
    const details = String(d.details || '').trim();
    const obstaclesOrNeeds = String(d.obstaclesOrNeeds || '').trim();
    const tier = OBJECTIVE_TIERS.includes(d.tier) ? d.tier : 'Primary';
    const descParts = [];
    if (details) descParts.push(details);
    if (obstaclesOrNeeds) descParts.push(`Client noted may need/have: ${obstaclesOrNeeds}`);

    const obj = createObjective(
      {
        title,
        description: descParts.join('\n\n'),
        clientOriginalText: title,
        clientNotes: obstaclesOrNeeds,
        tier,
        origin: 'Client-Specified',
        parentObjectiveId: '',
        status: 'Not Started',
        assignedTo: TECHNICIAN_NAME,
        dueDate: '',
        clientVisible: true,
        steps: [],
      },
      created
    );
    created.push(obj);
  });
  return created;
}

export function normalizeObjectives(rawList = []) {
  const list = Array.isArray(rawList) ? rawList : [];
  const normalized = [];
  list.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const code = String(raw.code || '').trim() || nextSequentialCode(normalized, 'OBJ');
    const tier = OBJECTIVE_TIERS.includes(raw.tier) ? raw.tier : 'Primary';
    const origin = OBJECTIVE_ORIGINS.includes(raw.origin) ? raw.origin : 'Client-Specified';
    const status = OBJECTIVE_STATUSES.includes(raw.status) ? raw.status : 'Not Started';
    const stepsRaw = Array.isArray(raw.steps) ? raw.steps : [];
    const steps = stepsRaw
      .filter((s) => s && typeof s === 'object')
      .map((s, sIdx) => ({
        id: s.id || makeUid(`step_${idx}_${sIdx}`),
        order: Number.isFinite(Number(s.order)) ? Number(s.order) : sIdx + 1,
        title: String(s.title || ''),
        instructions: String(s.instructions || ''),
        assignedTo: String(s.assignedTo || 'Technician'),
        completed: Boolean(s.completed),
        linkedResourceIds: Array.isArray(s.linkedResourceIds) ? s.linkedResourceIds.filter(Boolean) : [],
      }))
      .sort((a, b) => a.order - b.order)
      .map((s, sIdx) => ({ ...s, order: sIdx + 1 }));

    normalized.push({
      id: raw.id || `obj_${idx + 1}`,
      code,
      title: String(raw.title || ''),
      description: String(raw.description || ''),
      clientOriginalText: String(raw.clientOriginalText || ''),
      clientNotes: String(raw.clientNotes || ''),
      tier,
      origin,
      parentObjectiveId: raw.parentObjectiveId ? String(raw.parentObjectiveId) : '',
      status,
      assignedTo: String(raw.assignedTo || 'Technician'),
      dueDate: String(raw.dueDate || ''),
      clientVisible: raw.clientVisible !== false,
      steps,
    });
  });
  return normalized;
}

export function normalizeResources(rawList = []) {
  const list = Array.isArray(rawList) ? rawList : [];
  const normalized = [];
  list.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const code = String(raw.code || '').trim() || nextSequentialCode(normalized, 'RES');
    const category = RESOURCE_CATEGORIES.includes(raw.category) ? raw.category : 'Other';
    const status = RESOURCE_STATUSES.includes(raw.status) ? raw.status : 'Needed';
    const attachments = Array.isArray(raw.attachments)
      ? raw.attachments
          .filter((a) => a && typeof a === 'object' && (a.fileName || a.file_name || a.name || a.url || a.storage_path))
          .map((a, aIdx) => ({
            id: a.id || `res_att_${idx}_${aIdx}`,
            fileName: String(a.fileName || a.file_name || a.name || 'Attachment').trim(),
            url: String(a.url || a.storage_path || '').trim(),
          }))
      : [];
    normalized.push({
      id: raw.id || `res_${idx + 1}`,
      code,
      name: String(raw.name || ''),
      category,
      linkedObjectiveIds: Array.isArray(raw.linkedObjectiveIds)
        ? raw.linkedObjectiveIds.filter(Boolean).map(String)
        : [],
      attachments,
      status,
      assignedTo: String(raw.assignedTo || 'Client'),
      contactOrLocation: String(raw.contactOrLocation || ''),
      notes: String(raw.notes || ''),
    });
  });
  return normalized;
}

export function getTicketObjectives(record) {
  if (!record) return [];
  const raw =
    record?.intake?.rawIntake?.objectives ??
    record?.raw?.intake?.objectives ??
    record?.intake?.objectives ??
    [];
  return normalizeObjectives(raw);
}

export function getTicketResources(record) {
  if (!record) return [];
  const raw =
    record?.intake?.rawIntake?.resources ??
    record?.raw?.intake?.resources ??
    record?.intake?.resources ??
    [];
  return normalizeResources(raw);
}

export function formatObjectivesSummaryText(objectives = [], resources = []) {
  const objs = normalizeObjectives(objectives);
  const res = normalizeResources(resources);
  if (objs.length === 0 && res.length === 0) return '';

  const lines = [];
  objs.forEach((o, i) => {
    const label = `${o.code || `OBJ-${i + 1}`} [${o.tier} • ${o.origin}]`;
    lines.push(`${label}: ${o.title}`);
    if (o.description) {
      lines.push(`   Details: ${o.description.replace(/\n+/g, ' | ')}`);
    }
    if (o.steps.length > 0) {
      o.steps.forEach((s) => {
        lines.push(`   - Step ${s.order} (${s.completed ? 'Done' : 'Open'}, ${s.assignedTo}): ${s.title}`);
      });
    }
  });

  if (res.length > 0) {
    lines.push('');
    lines.push('Required Resources:');
    res.forEach((r) => {
      lines.push(`- ${r.code} [${r.category} • ${r.status}]: ${r.name}${r.assignedTo ? ` (Owner: ${r.assignedTo})` : ''}`);
    });
  }

  return lines.join('\n');
}
