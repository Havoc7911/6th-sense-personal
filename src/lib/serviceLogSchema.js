import {
  FINANCIAL_SUBTYPES,
  BANK_ACCOUNT_TYPES,
  PAY_APP_PROVIDERS,
  isFinancialCredential,
  getFinancialDisplayTitle,
  getFinancialDetailLines,
  pickFinancialFields,
  buildCredentialDedupKey,
} from './credentialSchema.js';
import {
  TECHNICIAN_NAME,
  getTicketObjectives,
  getTicketResources,
} from './consultingSchema.js';
import {
  CARRIER_OPTIONS,
  ACCOUNT_NAME_SUGGESTIONS,
  getTicketDevices,
  extractChildList,
} from './deviceSchema.js';

export const EVENT_TYPES = [
  'Account',
  'Advocacy',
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
  'Other',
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
];

export const MEETING_STATUS_OPTIONS = [
  'Confirmed',
  'Moved',
  'Tentative',
  'Canceled',
];

export function isScheduledEventType(eventType) {
  return eventType === 'Meeting' || eventType === 'Consult';
}

export const EVENT_STATUSES = [
  'Successful',
  'Unsuccessful',
  'Incomplete',
  'Pending',
  'Delayed',
  'Completed',
  'None',
];

function getContactTargetLabel(meta = {}) {
  const m = (meta.contactMethod || '').toLowerCase();
  if (m.includes('phone') || m.includes('sms') || m.includes('text')) return 'Phone Number';
  if (m.includes('email')) return 'Email Address';
  if (m.includes('chat') || m.includes('portal') || m.includes('messaging')) return 'Username / Handle / Portal ID';
  if (m.includes('video')) return 'Meeting Link / Handle';
  if (m.includes('in-person')) return 'Location / Contact';
  return 'Phone / Email / Username';
}

function getContactTargetPlaceholder(meta = {}) {
  const m = (meta.contactMethod || '').toLowerCase();
  if (m.includes('phone') || m.includes('sms') || m.includes('text')) return 'e.g. (800) 555-0199';
  if (m.includes('email')) return 'e.g. support@carrier.com';
  if (m.includes('chat') || m.includes('portal') || m.includes('messaging')) return 'e.g. @handle or portal username';
  return 'Contact identifier...';
}

export const ADVOCACY_FORM_ACTION_TYPES = [
  'Online Form Submission',
  'Application Submission',
  'Official Document Submission',
];

export function requiresAdvocacyFormId(meta = {}) {
  return ADVOCACY_FORM_ACTION_TYPES.includes(meta?.actionType);
}

export function getCurrentLocalDate(dateObj = new Date()) {
  const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentLocalTime(dateObj = new Date()) {
  const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseLegacyDateTime(dateTimeStr = '') {
  const raw = String(dateTimeStr || '').trim();
  if (!raw) return { entryDate: '', entryTime: '' };
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/);
  if (match) {
    return { entryDate: match[1] || '', entryTime: match[2] || '' };
  }
  return { entryDate: '', entryTime: '' };
}

export function formatEntryDateTime(entryDate = '', entryTime = '', legacyDateTime = '', fallbackIso = '') {
  let dateStr = String(entryDate || '').trim();
  let timeStr = String(entryTime || '').trim();

  if (!dateStr && legacyDateTime) {
    const parsed = parseLegacyDateTime(legacyDateTime);
    dateStr = parsed.entryDate;
    if (!timeStr) timeStr = parsed.entryTime;
  }

  if (!dateStr && fallbackIso) {
    const dt = new Date(fallbackIso);
    if (!Number.isNaN(dt.getTime())) {
      dateStr = getCurrentLocalDate(dt);
      if (!timeStr) timeStr = getCurrentLocalTime(dt);
    }
  }

  if (!dateStr) return '';

  let formattedDate = dateStr;
  const dateParts = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateParts) {
    const localDate = new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]));
    if (!Number.isNaN(localDate.getTime())) {
      formattedDate = localDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }

  let formattedTime = '';
  const timeParts = timeStr.match(/^(\d{1,2}):(\d{2})/);
  if (timeParts) {
    const hour24 = Number(timeParts[1]);
    const minute = Number(timeParts[2]);
    if (hour24 >= 0 && hour24 <= 23 && minute >= 0 && minute <= 59) {
      const period = hour24 >= 12 ? 'PM' : 'AM';
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      formattedTime = `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
    }
  }

  return formattedTime ? `${formattedDate} • ${formattedTime}` : formattedDate;
}

const isFinancialMeta = (m = {}) => m.accountCategory === 'Financial Account' || isFinancialCredential(m);
const isStandardMeta = (m = {}) => !isFinancialMeta(m);
const isPayAppMeta = (m = {}) => isFinancialMeta(m) && m.financialSubType === 'Pay App / BNPL';
const isBankMeta = (m = {}) => isFinancialMeta(m) && (!m.financialSubType || m.financialSubType === 'Bank Account');
const isCardMeta = (m = {}) => isFinancialMeta(m) && (m.financialSubType === 'Debit Card' || m.financialSubType === 'Credit Card');
const isDebitCardMeta = (m = {}) => isFinancialMeta(m) && m.financialSubType === 'Debit Card';

function buildFinancialLogFields() {
  return [
    {
      key: 'financialSubType',
      label: 'Financial Account Type',
      type: 'select',
      options: FINANCIAL_SUBTYPES,
      defaultValue: 'Bank Account',
      when: isFinancialMeta,
    },
    {
      key: 'payAppProvider',
      label: 'Pay App / Platform',
      type: 'select',
      options: PAY_APP_PROVIDERS,
      defaultValue: 'Venmo',
      when: isPayAppMeta,
    },
    {
      key: 'customPayApp',
      label: 'Custom Pay App Name',
      type: 'text',
      placeholder: 'Enter pay app or BNPL name',
      when: (m) => isPayAppMeta(m) && m.payAppProvider === 'Other',
    },
    {
      key: 'institution',
      label: 'Bank / Institution Name',
      getLabel: (m) => {
        if (m.financialSubType === 'Debit Card') return 'Bank / Card Name';
        if (m.financialSubType === 'Credit Card') return 'Issuer / Card Name';
        return 'Bank / Institution Name';
      },
      getPlaceholder: (m) => {
        if (m.financialSubType === 'Debit Card') return 'e.g. Chase Debit, Chime Visa';
        if (m.financialSubType === 'Credit Card') return 'e.g. Chase Sapphire, Capital One';
        return 'e.g. Chase, PNC, Bank of America';
      },
      type: 'text',
      when: (m) => isFinancialMeta(m) && !isPayAppMeta(m),
    },
    {
      key: 'accountType',
      label: 'Bank Account Type',
      type: 'select',
      options: BANK_ACCOUNT_TYPES,
      defaultValue: 'Checking',
      when: isBankMeta,
    },
    {
      key: 'accountHolder',
      label: 'Account / Cardholder Name',
      type: 'text',
      placeholder: 'Full name on account or card',
      when: (m) => isFinancialMeta(m) && !isPayAppMeta(m),
    },
    {
      key: 'routingNumber',
      label: 'Routing Number',
      type: 'text',
      placeholder: '9-digit routing #',
      monospace: true,
      when: isBankMeta,
    },
    {
      key: 'accountNumber',
      label: 'Account Number',
      type: 'text',
      placeholder: 'Account number',
      monospace: true,
      when: isBankMeta,
    },
    {
      key: 'cardNumber',
      label: 'Card Number',
      type: 'text',
      placeholder: 'Card number or last 4',
      monospace: true,
      when: isCardMeta,
    },
    {
      key: 'expiration',
      label: 'Expiration (MM/YY)',
      type: 'text',
      placeholder: 'MM/YY',
      monospace: true,
      when: isCardMeta,
    },
    {
      key: 'cvv',
      label: 'CVV / Security Code',
      type: 'text',
      placeholder: '3 or 4 digits',
      monospace: true,
      when: isCardMeta,
    },
    {
      key: 'cardPin',
      label: 'Card PIN',
      type: 'text',
      placeholder: '4-digit ATM / debit PIN',
      monospace: true,
      when: isDebitCardMeta,
    },
    {
      key: 'billingZip',
      label: 'Billing ZIP Code',
      type: 'text',
      placeholder: 'e.g. 15424',
      when: isCardMeta,
    },
    {
      key: 'linkedSource',
      label: 'Linked Bank / Card',
      type: 'text',
      placeholder: 'e.g. Chase Checking / Visa *1234',
      when: isPayAppMeta,
    },
  ];
}

export const EVENT_TYPE_CONFIG = {
  Account: {
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.08)',
    border: 'rgba(56, 189, 248, 0.35)',
    icon: 'user',
    description: 'Create, update, recover, or verify a client online or financial account and sync credentials.',
    fields: [
      { key: 'accountStatus', label: 'Account Status', type: 'select', options: ['New', 'Updated', 'Recovered', 'Verified', 'Closed'], defaultValue: 'New' },
      { key: 'accountCategory', label: 'Account Category', type: 'select', options: ['Standard Account', 'Financial Account'], defaultValue: 'Standard Account' },
      { key: 'appSite', label: 'App / Site / Service', type: 'text', placeholder: 'e.g. Xfinity Mobile, Gmail, Apple ID', suggestions: ACCOUNT_NAME_SUGGESTIONS, isRequired: isStandardMeta, when: isStandardMeta },
      { key: 'serviceUrl', label: 'Site / Login URL', type: 'text', placeholder: 'https://...', when: isStandardMeta },
      ...buildFinancialLogFields(),
      {
        key: 'userId',
        label: 'User ID / Email / Username',
        getLabel: (m) => {
          if (isPayAppMeta(m)) return 'Handle / $Cashtag / Email / Phone';
          if (isFinancialMeta(m)) return 'Online Login ID (optional)';
          return 'User ID / Email / Username';
        },
        getPlaceholder: (m) => {
          if (isPayAppMeta(m)) return 'e.g. @username, $cashtag, or email';
          if (isFinancialMeta(m)) return 'Optional online banking/card login';
          return 'Login ID or email';
        },
        type: 'text',
        isRequired: isStandardMeta,
        when: (m) => !isDebitCardMeta(m),
      },
      {
        key: 'password',
        label: 'Password / PIN',
        getLabel: (m) => (isFinancialMeta(m) ? 'Online Password / App PIN (optional)' : 'Password / PIN'),
        getPlaceholder: (m) => (isFinancialMeta(m) ? 'Optional password or PIN' : 'Password or PIN'),
        type: 'text',
        monospace: true,
        when: (m) => !isDebitCardMeta(m),
      },
      { key: 'securityPin', label: 'Security PIN / Support Code', type: 'text', monospace: true, placeholder: 'Account PIN or security code' },
      { key: 'recoveryInfo', label: 'Recovery Email / Phone / Backup', type: 'text', placeholder: 'Optional recovery method', when: isStandardMeta },
      { key: 'twoFaMethod', label: '2FA Method', type: 'select', options: ['None / Off', 'SMS Text', 'Authenticator App', 'Email', 'Security Key', 'Backup Codes'], defaultValue: 'None / Off' },
      { key: 'requires2FA', label: 'Requires Two-Factor Authentication (2FA)', type: 'checkbox' },
      { key: 'notes', label: 'Account Notes (supports - bullets & indented sub-bullets)', type: 'textarea', spanFull: true, placeholder: '- Account created with client present\n  - Enabled 2FA via SMS' },
    ],
  },
  Advocacy: {
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.09)',
    border: 'rgba(168, 85, 247, 0.38)',
    icon: 'shield',
    description: 'Log authorized actions taken on the client’s behalf (forms, applications, service authorizations, supported calls).',
    fields: [
      {
        key: 'actionType',
        label: 'Authorized Action Type',
        type: 'select',
        options: [
          'Online Form Submission',
          'Application Submission',
          'Official Document Submission',
          'Service Authorization',
          'Assisted Phone Call / Meeting',
          'Billing / Account Dispute',
          'Other Authorized Action',
        ],
        defaultValue: 'Online Form Submission',
      },
      {
        key: 'formId',
        label: 'Form / Document ID',
        type: 'text',
        placeholder: 'e.g. PA-600, SSA-3288, Online Form ID or Name',
        when: requiresAdvocacyFormId,
      },
      { key: 'organization', label: 'Organization / Agency / Provider', type: 'text', placeholder: 'e.g. Carrier, Medicaid, Benefit Portal, Utility', required: true },
      {
        key: 'authorizationBasis',
        label: 'Client Authorization Basis',
        type: 'select',
        options: [
          'Client Present (Verbal)',
          'Signed Authorization on File',
          'Portal Authorization',
          'Written / Email Authorization',
        ],
        defaultValue: 'Client Present (Verbal)',
      },
      { key: 'referenceNumber', label: 'Reference / Confirmation / Case #', type: 'text', placeholder: 'Confirmation or case number' },
      { key: 'partiesPresent', label: 'Parties Present / Representative', type: 'text', placeholder: 'e.g. Client, Caseworker Jane D.', peoplePicker: true, spanFull: true },
      { key: 'notes', label: 'Action Details & Outcomes', type: 'textarea', spanFull: true, required: true, placeholder: '- Submitted application with client review\n  - Uploaded supporting ID documents' },
    ],
  },
  App: {
    color: '#818cf8',
    bg: 'rgba(129, 140, 248, 0.08)',
    border: 'rgba(129, 140, 248, 0.35)',
    icon: 'sparkles',
    description: 'Application installation, updates, permissions, or configuration.',
    fields: [
      { key: 'appName', label: 'Application Name', type: 'text', placeholder: 'e.g. Bitwarden, WhatsApp, Office 365', required: true },
      { key: 'action', label: 'Action', type: 'select', options: ['Installed', 'Configured', 'Updated', 'Uninstalled', 'Troubleshot'], defaultValue: 'Installed' },
      { key: 'version', label: 'Version / Platform', type: 'text', placeholder: 'e.g. v2.4 / Windows 11' },
      { key: 'notes', label: 'Details & Notes', type: 'textarea', spanFull: true, placeholder: '- Installed app and signed into client account' },
    ],
  },
  'Backup/Restore': {
    color: '#0ea5e9',
    bg: 'rgba(14, 165, 233, 0.08)',
    border: 'rgba(14, 165, 233, 0.35)',
    icon: 'harddrive',
    description: 'Device backups, data transfers, or cloud/local restores.',
    fields: [
      { key: 'operation', label: 'Operation', type: 'select', options: ['Backup Created', 'Data Restored', 'Device-to-Device Transfer', 'Cloud Sync Verified'], defaultValue: 'Backup Created' },
      { key: 'sourceTarget', label: 'Source → Destination', type: 'text', placeholder: 'e.g. Old iPhone → iCloud / New iPhone' },
      { key: 'dataSize', label: 'Data Scope / Size', type: 'text', placeholder: 'e.g. Photos, Contacts, 42 GB' },
      { key: 'notes', label: 'Notes & Verification', type: 'textarea', spanFull: true, placeholder: '- Verified all contacts and photos transferred' },
    ],
  },
  'Client Authorization': {
    color: '#60a5fa',
    bg: 'rgba(59, 130, 246, 0.08)',
    border: 'rgba(96, 165, 250, 0.35)',
    icon: 'check',
    description: 'Record client consent, estimate approval, or scope authorization.',
    fields: [
      { key: 'authScope', label: 'Authorized Scope / Item', type: 'text', placeholder: 'e.g. Carrier switch & $30 service fee', required: true },
      { key: 'authMethod', label: 'Authorization Method', type: 'select', options: ['Portal Approval', 'Verbal / Phone', 'In-Person Signature', 'SMS / Email Confirmation'], defaultValue: 'Portal Approval' },
      { key: 'authorizedAmount', label: 'Approved Amount ($)', type: 'text', placeholder: 'e.g. $50.00' },
      { key: 'partiesPresent', label: 'Authorized By / Parties Present', type: 'text', placeholder: 'e.g. Client, Jonathan McCulley', peoplePicker: true, spanFull: true },
      { key: 'notes', label: 'Notes', type: 'textarea', spanFull: true, placeholder: '- Client reviewed and approved scope' },
    ],
  },
  Communication: {
    color: '#e879f9',
    bg: 'rgba(217, 70, 239, 0.08)',
    border: 'rgba(232, 121, 249, 0.35)',
    icon: 'phone',
    description: 'Log calls, emails, chats, transcripts, and third-party communications.',
    fields: [
      {
        key: 'contactMethod',
        label: 'Method of Contact',
        type: 'select',
        options: ['Phone Call', 'Email', 'SMS / Text', 'Live Chat', 'Web Portal', 'Video Call', 'In-Person', 'Messaging App'],
        defaultValue: 'Phone Call',
      },
      {
        key: 'contactTarget',
        label: 'Phone / Email / Username',
        getLabel: getContactTargetLabel,
        getPlaceholder: getContactTargetPlaceholder,
        type: 'text',
        required: true,
      },
      {
        key: 'agentType',
        label: 'Agent Type',
        type: 'select',
        options: ['Human Agent', 'Automated / IVR', 'AI Agent / Chatbot', 'Client / Direct'],
        defaultValue: 'Human Agent',
      },
      { key: 'agentRef', label: 'Agent Name / Reference # / AI Agent', type: 'text', placeholder: 'e.g. Sarah M. (Ref #88412) or Verizon AI' },
      { key: 'otherParties', label: 'Other Parties Involved', type: 'text', placeholder: 'e.g. Client on speaker, supervisor, spouse', peoplePicker: true, spanFull: true },
      {
        key: 'communicationSuccessful',
        label: 'Communication Successful?',
        type: 'select',
        options: ['Yes', 'Partial', 'No'],
        defaultValue: 'Yes',
      },
      { key: 'transcriptFile', label: 'Transcript File Attachment', type: 'file' },
      { key: 'transcriptText', label: 'Pasted Transcript / Transcript Summary', type: 'textarea', spanFull: true, placeholder: 'Paste call/chat transcript or summarize key points...' },
      { key: 'notes', label: 'Additional Communication Notes', type: 'textarea', spanFull: true, placeholder: '- Next steps agreed upon\n  - Follow-up reference details' },
    ],
  },
  Configuration: {
    color: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.08)',
    border: 'rgba(56, 189, 248, 0.35)',
    icon: 'settings',
    description: 'System, network, privacy, parental control, or hardware settings.',
    fields: [
      { key: 'area', label: 'System / Area Configured', type: 'text', placeholder: 'e.g. Wi-Fi Mesh, Parental Controls, Email Client', required: true },
      { key: 'settingsChanged', label: 'Key Settings Applied', type: 'text', placeholder: 'e.g. DNS filtering, IMAP sync, screen time limits' },
      { key: 'notes', label: 'Configuration Notes', type: 'textarea', spanFull: true, placeholder: '- Applied and verified settings' },
    ],
  },
  Consult: {
    color: '#f472b6',
    bg: 'rgba(236, 72, 153, 0.08)',
    border: 'rgba(244, 114, 182, 0.35)',
    icon: 'message',
    description: 'Scheduled consultation session, discovery, advisory notes, and automatic client calendar invite.',
    fields: [
      { key: 'topic', label: 'Consultation Title / Topic', type: 'text', placeholder: 'e.g. Plan optimization & laptop upgrade options', required: true },
      { key: 'scheduledDateTime', label: 'Consult Date & Time', type: 'datetime-local', required: true },
      { key: 'meetingStatus', label: 'Consult Status', type: 'select', options: MEETING_STATUS_OPTIONS, defaultValue: 'Confirmed' },
      { key: 'durationMinutes', label: 'Duration (mins)', type: 'select', options: ['15', '30', '45', '60', '90', '120', '180'], defaultValue: '60' },
      { key: 'location', label: 'Location / Meeting Link', type: 'text', placeholder: 'e.g. Client home, Confluence office, Zoom/Meet URL', suggestions: ['Client Home', 'Confluence Office', 'Phone Call', 'Google Meet / Video'] },
      { key: 'attendees', label: 'Attendees', type: 'text', placeholder: 'e.g. Client, Jonathan McCulley', peoplePicker: true, spanFull: true },
      { key: 'autoCreateCalendar', label: 'Auto-create calendar event (.ics / Google Calendar)', type: 'checkbox', defaultValue: true },
      { key: 'sendToClientEmail', label: 'Send calendar invite to client email', type: 'checkbox', defaultValue: true },
      { key: 'sendToClientPortal', label: 'Post calendar event to Client Portal', type: 'checkbox', defaultValue: true },
      { key: 'sendToClientSms', label: 'Send calendar invite (.ics) via SMS', type: 'checkbox', defaultValue: false },
      { key: 'notes', label: 'Discussion, Findings & Next Steps', type: 'textarea', spanFull: true, required: true, placeholder: '- Reviewed goals and current setup\n  - Agreed on next steps' },
    ],
  },
  Content: {
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.08)',
    border: 'rgba(251, 146, 60, 0.35)',
    icon: 'file',
    description: 'Content creation, documents, forms, or digital asset deliverables.',
    fields: [
      { key: 'deliverable', label: 'Asset / Deliverable', type: 'text', placeholder: 'e.g. Resume PDF, Web Form, Social Graphic', required: true },
      { key: 'format', label: 'Format / Location', type: 'text', placeholder: 'e.g. PDF / Google Drive' },
      { key: 'notes', label: 'Notes', type: 'textarea', spanFull: true, placeholder: '- Created and reviewed with client' },
    ],
  },
  'Cost Savings': {
    color: '#4ade80',
    bg: 'rgba(34, 197, 94, 0.08)',
    border: 'rgba(74, 222, 128, 0.35)',
    icon: 'dollar',
    description: 'Identified discounts, plan migrations, or monthly/annual savings.',
    fields: [
      { key: 'programOrPlan', label: 'Program / Discount / Plan', type: 'text', placeholder: 'e.g. US Mobile Light Plan, Lifeline, Autopay Credit', required: true },
      { key: 'monthlySavings', label: 'Est. Monthly Savings ($)', type: 'text', placeholder: 'e.g. $35/mo' },
      { key: 'annualSavings', label: 'Est. Annual Savings ($)', type: 'text', placeholder: 'e.g. $420/yr' },
      { key: 'notes', label: 'Details & Action Taken', type: 'textarea', spanFull: true, placeholder: '- Verified eligibility and enrolled line' },
    ],
  },
  Credentials: {
    color: '#ff8c33',
    bg: 'rgba(255, 107, 0, 0.09)',
    border: 'rgba(255, 140, 51, 0.38)',
    icon: 'key',
    description: 'Record or update passwords, PINs, login details, or financial accounts (auto-syncs to Credentials).',
    fields: [
      { key: 'action', label: 'Credential Status / Action', type: 'select', options: ['Updated', 'New', 'Recovered', 'Password Reset', 'PIN Changed', '2FA Updated', 'Verified', 'Revoked / Closed'], defaultValue: 'Updated' },
      { key: 'accountCategory', label: 'Account Category', type: 'select', options: ['Standard Account', 'Financial Account'], defaultValue: 'Standard Account' },
      { key: 'accountName', label: 'Site / App / Service Name', type: 'text', placeholder: 'e.g. Xfinity Mobile, Google, Windows Login', suggestions: ACCOUNT_NAME_SUGGESTIONS, when: isStandardMeta },
      { key: 'serviceUrl', label: 'Site / Login URL', type: 'text', placeholder: 'https://...', when: isStandardMeta },
      ...buildFinancialLogFields(),
      {
        key: 'userId',
        label: 'User ID / Login',
        getLabel: (m) => {
          if (isPayAppMeta(m)) return 'Handle / $Cashtag / Email / Phone';
          if (isFinancialMeta(m)) return 'Online Login ID (optional)';
          return 'User ID / Username / Email';
        },
        getPlaceholder: (m) => {
          if (isPayAppMeta(m)) return 'e.g. @username, $cashtag, or email';
          if (isFinancialMeta(m)) return 'Optional online banking/card login';
          return 'Username or email';
        },
        type: 'text',
        isRequired: isStandardMeta,
        when: (m) => !isDebitCardMeta(m),
      },
      {
        key: 'password',
        label: 'Password / PIN',
        getLabel: (m) => (isFinancialMeta(m) ? 'Online Password / App PIN (optional)' : 'Password / PIN'),
        getPlaceholder: (m) => (isFinancialMeta(m) ? 'Optional password or PIN' : 'Password or PIN'),
        type: 'text',
        monospace: true,
        isRequired: isStandardMeta,
        when: (m) => !isDebitCardMeta(m),
      },
      { key: 'securityPin', label: 'Security PIN / Support Code', type: 'text', monospace: true, placeholder: 'Optional PIN or support code' },
      { key: 'recoveryInfo', label: 'Recovery Email / Phone / Backup', type: 'text', placeholder: 'Optional recovery contact', when: isStandardMeta },
      { key: 'twoFaMethod', label: '2FA Method', type: 'select', options: ['None / Off', 'SMS Text', 'Authenticator App', 'Email', 'Security Key', 'Backup Codes'], defaultValue: 'None / Off' },
      { key: 'requires2FA', label: 'Requires Two-Factor Authentication (2FA)', type: 'checkbox' },
      { key: 'notes', label: 'Notes / Details', type: 'textarea', spanFull: true, placeholder: '- Updated login and verified access' },
    ],
  },
  Editing: {
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.08)',
    border: 'rgba(251, 146, 60, 0.35)',
    icon: 'pencil',
    description: 'Photo, video, document, or media editing tasks.',
    fields: [
      { key: 'targetAsset', label: 'File / Media Edited', type: 'text', placeholder: 'e.g. Event flyer, Family photos', required: true },
      { key: 'changesSummary', label: 'Edits Applied', type: 'text', placeholder: 'e.g. Color correction, cropping, formatting' },
      { key: 'notes', label: 'Notes', type: 'textarea', spanFull: true, placeholder: '- Exported final version' },
    ],
  },
  'Issue Found': {
    color: '#f87171',
    bg: 'rgba(239, 68, 68, 0.09)',
    border: 'rgba(248, 113, 113, 0.38)',
    icon: 'alert',
    description: 'Hardware, software, account, or carrier defect discovered during service.',
    fields: [
      { key: 'issueTitle', label: 'Issue Summary', type: 'text', placeholder: 'e.g. Carrier lock active / Failing SSD SMART status', required: true },
      { key: 'severity', label: 'Severity', type: 'select', options: ['Low', 'Moderate', 'High', 'Critical'], defaultValue: 'Moderate' },
      { key: 'component', label: 'Affected Component / Account', type: 'text', placeholder: 'e.g. eSIM slot, Boot drive, Apple ID' },
      { key: 'notes', label: 'Technical Details & Impact', type: 'textarea', spanFull: true, required: true, placeholder: '- Observed symptoms and diagnostic evidence' },
    ],
  },
  Meeting: {
    color: '#e879f9',
    bg: 'rgba(217, 70, 239, 0.08)',
    border: 'rgba(232, 121, 249, 0.35)',
    icon: 'clock',
    description: 'Scheduled in-person or virtual appointment, handoff, or working session with calendar invite automation.',
    fields: [
      { key: 'meetingTitle', label: 'Meeting Title / Subject', type: 'text', placeholder: 'e.g. Digital Navigator Intake at Somerset Library', required: true },
      { key: 'scheduledDateTime', label: 'Meeting Date & Time', type: 'datetime-local', required: true },
      { key: 'meetingStatus', label: 'Meeting Status', type: 'select', options: MEETING_STATUS_OPTIONS, defaultValue: 'Confirmed' },
      { key: 'durationMinutes', label: 'Duration (mins)', type: 'select', options: ['15', '30', '45', '60', '90', '120', '180'], defaultValue: '60' },
      { key: 'location', label: 'Location / Meeting Link', type: 'text', placeholder: 'e.g. Client home, Confluence office, Zoom/Meet URL', suggestions: ['Client Home', 'Confluence Office', 'Phone Call', 'Google Meet / Video'] },
      { key: 'attendees', label: 'Attendees', type: 'text', placeholder: 'e.g. Client, Jonathan McCulley', peoplePicker: true, spanFull: true },
      { key: 'autoCreateCalendar', label: 'Auto-create calendar event (.ics / Google Calendar)', type: 'checkbox', defaultValue: true },
      { key: 'sendToClientEmail', label: 'Send calendar invite to client email', type: 'checkbox', defaultValue: true },
      { key: 'sendToClientPortal', label: 'Post calendar event to Client Portal', type: 'checkbox', defaultValue: true },
      { key: 'sendToClientSms', label: 'Send calendar invite (.ics) via SMS', type: 'checkbox', defaultValue: false },
      { key: 'notes', label: 'Meeting Notes & Decisions', type: 'textarea', spanFull: true, required: true, placeholder: '- Reviewed devices and signed intake' },
    ],
  },
  'Mobile Service': {
    color: '#a78bfa',
    bg: 'rgba(139, 92, 246, 0.08)',
    border: 'rgba(167, 139, 250, 0.35)',
    icon: 'smartphone',
    description: 'Activation, number porting, carrier switching, or carrier unlocking.',
    fields: [
      { key: 'carrier', label: 'Carrier / Provider', type: 'text', placeholder: 'e.g. Xfinity Mobile, Visible, US Mobile, Verizon', suggestions: CARRIER_OPTIONS, required: true },
      { key: 'action', label: 'Action', type: 'select', options: ['Activation', 'Number Port', 'Carrier Switch', 'Carrier Unlock', 'Plan Change', 'Suspension / Reactivation'], defaultValue: 'Activation' },
      { key: 'phoneNumber', label: 'Phone Number', type: 'text', placeholder: 'e.g. (724) 555-0199' },
      { key: 'portPinOrRef', label: 'Transfer PIN / Order Ref #', type: 'text', placeholder: 'Porting / order reference' },
      { key: 'notes', label: 'Notes', type: 'textarea', spanFull: true, placeholder: '- Port request submitted and verified active' },
    ],
  },
  Note: {
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.07)',
    border: 'rgba(148, 163, 184, 0.3)',
    icon: 'file',
    description: 'General structured technician note.',
    fields: [
      { key: 'subject', label: 'Subject / Topic (optional)', type: 'text', placeholder: 'Short heading for this note' },
      { key: 'notes', label: 'Note Details (supports - bullets & indented sub-bullets)', type: 'textarea', spanFull: true, required: true, placeholder: '- Main observation or update\n  - Supporting detail' },
    ],
  },
  OS: {
    color: '#f472b6',
    bg: 'rgba(236, 72, 153, 0.08)',
    border: 'rgba(244, 114, 182, 0.35)',
    icon: 'monitor',
    description: 'Operating system installation, upgrade, patch, or driver work.',
    fields: [
      { key: 'osName', label: 'Operating System & Version', type: 'text', placeholder: 'e.g. Windows 11 24H2, macOS 15.1, iOS 18', suggestions: ['Windows 11', 'Windows 10', 'macOS Sequoia', 'iOS 18', 'Android 15', 'ChromeOS'], required: true },
      { key: 'action', label: 'Action', type: 'select', options: ['Fresh Install', 'Major Upgrade', 'Security Update', 'Driver / Firmware Update', 'Reset / Repair'], defaultValue: 'Major Upgrade' },
      { key: 'notes', label: 'Details & Verification', type: 'textarea', spanFull: true, placeholder: '- Updated OS and verified drivers' },
    ],
  },
  Outcome: {
    color: '#34d399',
    bg: 'rgba(16, 185, 129, 0.09)',
    border: 'rgba(52, 211, 153, 0.38)',
    icon: 'check',
    description: 'Final service outcome included directly in the Service Summary.',
    fields: [
      { key: 'headline', label: 'Outcome Headline', type: 'text', placeholder: 'e.g. Device unlocked, activated on new plan, and backed up', required: true },
      { key: 'notes', label: 'Outcome Details', type: 'textarea', spanFull: true, placeholder: '- Verified calls, SMS, and data\n- Confirmed client access to all accounts' },
    ],
  },
  'Part Used': {
    color: '#facc15',
    bg: 'rgba(234, 179, 8, 0.08)',
    border: 'rgba(250, 204, 21, 0.35)',
    icon: 'cpu',
    description: 'Hardware component, SIM kit, cable, or accessory used.',
    fields: [
      { key: 'partName', label: 'Part / Material Name', type: 'text', placeholder: 'e.g. US Mobile Starter SIM Kit, 1TB NVMe SSD', required: true },
      { key: 'quantity', label: 'Quantity', type: 'text', placeholder: '1' },
      { key: 'cost', label: 'Cost ($)', type: 'text', placeholder: 'e.g. $10.00' },
      { key: 'serialOrSku', label: 'Serial / SKU / ICCID', type: 'text', placeholder: 'Optional part identifier' },
      { key: 'notes', label: 'Notes', type: 'textarea', spanFull: true, placeholder: '- Installed and tested' },
    ],
  },
  Photography: {
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.08)',
    border: 'rgba(251, 146, 60, 0.35)',
    icon: 'camera',
    description: 'Photography session, device documentation, or photo deliverables.',
    fields: [
      { key: 'subject', label: 'Subject / Shoot', type: 'text', placeholder: 'e.g. Product photos / Intake condition photos', required: true },
      { key: 'deliverableCount', label: 'Photos / Deliverables', type: 'text', placeholder: 'e.g. 24 edited JPGs' },
      { key: 'notes', label: 'Notes', type: 'textarea', spanFull: true, placeholder: '- Delivered via shared album' },
    ],
  },
  Recommendations: {
    color: '#c084fc',
    bg: 'rgba(168, 85, 247, 0.08)',
    border: 'rgba(192, 132, 252, 0.35)',
    icon: 'sparkles',
    description: 'Follow-up advice included in the Service Summary.',
    fields: [
      { key: 'priority', label: 'Priority', type: 'select', options: ['Recommended', 'Important', 'Optional / Future'], defaultValue: 'Recommended' },
      { key: 'recommendation', label: 'Recommendation Summary', type: 'text', placeholder: 'e.g. Enable cloud backup & change router password', required: true },
      { key: 'notes', label: 'Actionable Steps for Client', type: 'textarea', spanFull: true, placeholder: '- Step-by-step advice for client' },
    ],
  },
  'Research/Planning': {
    color: '#60a5fa',
    bg: 'rgba(59, 130, 246, 0.08)',
    border: 'rgba(96, 165, 250, 0.35)',
    icon: 'search',
    description: 'Compatibility checks, plan comparisons, and technical planning.',
    fields: [
      { key: 'topic', label: 'Research Topic', type: 'text', placeholder: 'e.g. Carrier band compatibility & MVNO plan comparison', required: true },
      { key: 'findings', label: 'Key Findings / Options', type: 'text', placeholder: 'e.g. Device supports eSIM on Verizon & T-Mobile towers' },
      { key: 'notes', label: 'Detailed Notes & Sources', type: 'textarea', spanFull: true, placeholder: '- Compared pricing and coverage' },
    ],
  },
  Resolution: {
    color: '#22d3ee',
    bg: 'rgba(6, 182, 212, 0.09)',
    border: 'rgba(34, 211, 238, 0.38)',
    icon: 'check',
    description: 'Root cause fix and verification included in Service Summary.',
    fields: [
      { key: 'issueResolved', label: 'Issue Resolved', type: 'text', placeholder: 'e.g. Restored cellular data & MMS provisioning', required: true },
      { key: 'verification', label: 'Verification Performed', type: 'text', placeholder: 'e.g. Rebooted, tested LTE data and test SMS' },
      { key: 'notes', label: 'Resolution Details', type: 'textarea', spanFull: true, placeholder: '- Root cause and permanent fix applied' },
    ],
  },
  'SIM/eSIM': {
    color: '#a78bfa',
    bg: 'rgba(139, 92, 246, 0.08)',
    border: 'rgba(167, 139, 250, 0.35)',
    icon: 'smartphone',
    description: 'pSIM swap, eSIM download/provisioning, or ICCID updates.',
    fields: [
      { key: 'simFormat', label: 'SIM Format', type: 'select', options: ['eSIM', 'Physical SIM (pSIM)', 'Dual SIM'], defaultValue: 'eSIM' },
      { key: 'carrier', label: 'Carrier', type: 'text', placeholder: 'e.g. Xfinity Mobile, US Mobile, Visible', suggestions: CARRIER_OPTIONS },
      { key: 'iccid', label: 'ICCID', type: 'text', placeholder: '19-20 digit ICCID', monospace: true },
      { key: 'notes', label: 'Provisioning Notes', type: 'textarea', spanFull: true, placeholder: '- Scanned QR code and verified signal' },
    ],
  },
  'Status Change': {
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.08)',
    border: 'rgba(148, 163, 184, 0.32)',
    icon: 'refresh',
    description: 'Ticket workflow milestone or status transition.',
    fields: [
      { key: 'previousStatus', label: 'Previous Status', type: 'text', placeholder: 'e.g. Pending' },
      { key: 'newStatus', label: 'New Status', type: 'text', placeholder: 'e.g. In Progress', required: true },
      { key: 'notes', label: 'Reason / Context', type: 'textarea', spanFull: true, placeholder: '- Began diagnostics after authorization' },
    ],
  },
  Troubleshooting: {
    color: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.08)',
    border: 'rgba(251, 191, 36, 0.35)',
    icon: 'wrench',
    description: 'Diagnostic tests, hypotheses, and troubleshooting steps.',
    fields: [
      { key: 'symptom', label: 'Symptom / Problem', type: 'text', placeholder: 'e.g. No cellular data after carrier switch', required: true },
      { key: 'stepsTaken', label: 'Steps Tested', type: 'text', placeholder: 'e.g. Reset network settings, updated APN' },
      { key: 'result', label: 'Result / Observation', type: 'text', placeholder: 'e.g. APN reset restored 5G data' },
      { key: 'notes', label: 'Detailed Log', type: 'textarea', spanFull: true, placeholder: '- Diagnostic details' },
    ],
  },
  Update: {
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.08)',
    border: 'rgba(56, 189, 248, 0.35)',
    icon: 'refresh',
    description: 'Software, firmware, or general progress update.',
    fields: [
      { key: 'target', label: 'Item / System Updated', type: 'text', placeholder: 'e.g. BIOS, Firmware, Carrier Settings', required: true },
      { key: 'version', label: 'New Version / State', type: 'text', placeholder: 'e.g. v1.14.0' },
      { key: 'notes', label: 'Update Notes', type: 'textarea', spanFull: true, placeholder: '- Installed update and rebooted cleanly' },
    ],
  },
  Other: {
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.07)',
    border: 'rgba(148, 163, 184, 0.3)',
    icon: 'tag',
    description: 'Custom activity not covered by another category.',
    fields: [
      { key: 'label', label: 'Activity Label', type: 'text', placeholder: 'Short title for this entry', required: true },
      { key: 'notes', label: 'Details & Notes', type: 'textarea', spanFull: true, required: true, placeholder: '- Describe what was done' },
    ],
  },
};

export function getEventTypeConfig(eventType) {
  return EVENT_TYPE_CONFIG[eventType] || EVENT_TYPE_CONFIG.Note;
}

export function stripLegacyPrefixes(text) {
  let out = String(text || '').trim();
  // Strip any leading [Summary] or [Status] tokens in any order (multiple passes)
  for (let i = 0; i < 4; i += 1) {
    out = out
      .replace(/^\[Summary\]\s*/i, '')
      .replace(/^\[(Successful|Unsuccessful|Incomplete|Pending|Delayed|Completed|None)\]\s*/i, '')
      .trim();
  }
  return out;
}

export function isEventIncludedInSummary(ev) {
  if (!ev) return false;
  if (typeof ev.include_in_summary === 'boolean') return ev.include_in_summary;
  if (typeof ev.metadata?.includeInSummary === 'boolean') return ev.metadata.includeInSummary;
  if (typeof ev.note === 'string' && ev.note.includes('[Summary]')) return true;
  return false;
}

export function getEventStatus(ev) {
  if (!ev) return null;
  if (ev.status && ev.status !== 'None') return ev.status;
  const m = String(ev.note || '').match(/\[(Successful|Unsuccessful|Incomplete|Pending|Delayed|Completed)\]/i);
  return m ? m[1] : null;
}

export function buildReadableNote(eventType, metadata = {}) {
  const cfg = getEventTypeConfig(eventType);
  const parts = [];

  const formattedDate = formatEntryDateTime(metadata.entryDate, metadata.entryTime, metadata.dateTime);
  if (formattedDate) {
    parts.push(`Date: ${formattedDate}`);
  }

  if (eventType === 'Account') {
    if (isFinancialCredential(metadata)) {
      parts.push(`Category: Financial — ${getFinancialDisplayTitle(metadata)}`);
      if (metadata.accountStatus) parts.push(`Account Status: ${metadata.accountStatus}`);
      getFinancialDetailLines(metadata).forEach((line) => {
        parts.push(`${line.label}: ${line.value}`);
      });
      if (metadata.requires2FA) parts.push('2FA: Enabled/Required');
    } else {
      if (metadata.appSite) parts.push(`App/Site: ${metadata.appSite}`);
      if (metadata.serviceUrl) parts.push(`Site URL: ${metadata.serviceUrl}`);
      if (metadata.accountStatus) parts.push(`Account Status: ${metadata.accountStatus}`);
      if (metadata.userId) parts.push(`User ID: ${metadata.userId}`);
      if (metadata.password) parts.push(`Password: ${metadata.password}`);
      if (metadata.securityPin) parts.push(`Security PIN: ${metadata.securityPin}`);
      if (metadata.recoveryInfo) parts.push(`Recovery: ${metadata.recoveryInfo}`);
      if (metadata.twoFaMethod && metadata.twoFaMethod !== 'None / Off') parts.push(`2FA Method: ${metadata.twoFaMethod}`);
      if (metadata.requires2FA) parts.push('2FA: Enabled/Required');
    }
  } else if (eventType === 'Credentials') {
    if (isFinancialCredential(metadata)) {
      parts.push(`Category: Financial — ${getFinancialDisplayTitle(metadata)}`);
      if (metadata.action) parts.push(`Action: ${metadata.action}`);
      getFinancialDetailLines(metadata).forEach((line) => {
        parts.push(`${line.label}: ${line.value}`);
      });
      if (metadata.requires2FA) parts.push('2FA: Required');
    } else {
      if (metadata.accountName) parts.push(`Account: ${metadata.accountName}`);
      if (metadata.serviceUrl) parts.push(`Site URL: ${metadata.serviceUrl}`);
      if (metadata.action) parts.push(`Action: ${metadata.action}`);
      if (metadata.userId) parts.push(`User ID: ${metadata.userId}`);
      if (metadata.password) parts.push(`Password: ${metadata.password}`);
      if (metadata.securityPin) parts.push(`Security PIN: ${metadata.securityPin}`);
      if (metadata.recoveryInfo) parts.push(`Recovery: ${metadata.recoveryInfo}`);
      if (metadata.twoFaMethod && metadata.twoFaMethod !== 'None / Off') parts.push(`2FA Method: ${metadata.twoFaMethod}`);
      if (metadata.requires2FA) parts.push('2FA: Required');
    }
  } else if (eventType === 'Communication') {
    if (metadata.contactMethod) parts.push(`Method: ${metadata.contactMethod}`);
    if (metadata.contactTarget) parts.push(`${getContactTargetLabel(metadata)}: ${metadata.contactTarget}`);
    if (metadata.agentType || metadata.agentRef) {
      parts.push(`Agent: ${[metadata.agentType, metadata.agentRef].filter(Boolean).join(' — ')}`);
    }
    if (metadata.otherParties) parts.push(`Other Parties: ${metadata.otherParties}`);
    if (metadata.communicationSuccessful) parts.push(`Successful: ${metadata.communicationSuccessful}`);
    if (metadata.transcriptFile?.fileName) parts.push(`Transcript File: ${metadata.transcriptFile.fileName}`);
    if (metadata.transcriptText) parts.push(`Transcript Summary: ${metadata.transcriptText}`);
  } else if (eventType === 'Advocacy') {
    if (metadata.actionType) parts.push(`Action: ${metadata.actionType}`);
    if (metadata.formId && requiresAdvocacyFormId(metadata)) parts.push(`Form ID: ${metadata.formId}`);
    if (metadata.organization) parts.push(`Organization: ${metadata.organization}`);
    if (metadata.authorizationBasis) parts.push(`Authorization: ${metadata.authorizationBasis}`);
    if (metadata.referenceNumber) parts.push(`Reference #: ${metadata.referenceNumber}`);
    if (metadata.partiesPresent) parts.push(`Parties: ${metadata.partiesPresent}`);
  } else {
    cfg.fields.forEach((f) => {
      if (f.type === 'textarea' || f.type === 'file') return;
      if (['autoCreateCalendar', 'sendToClientEmail', 'sendToClientPortal', 'sendToClientSms'].includes(f.key)) return;
      if (f.when && !f.when(metadata)) return;
      const val = metadata[f.key];
      if (val !== undefined && val !== null && val !== '' && val !== false) {
        if (f.key === 'scheduledDateTime') {
          parts.push(`${f.label}: ${String(val).replace('T', ' ')}`);
        } else {
          parts.push(`${f.label}: ${val === true ? 'Yes' : val}`);
        }
      }
    });
  }

  const notesText = String(metadata.notes || '').trim();
  if (notesText) {
    parts.push(notesText);
  }

  if (Array.isArray(metadata.attachments) && metadata.attachments.length > 0) {
    const names = metadata.attachments.map((a) => a?.fileName).filter(Boolean);
    if (names.length > 0) {
      parts.push(`Attachments: ${names.join(', ')}`);
    }
  }

  return parts.join('\n').trim();
}

export function collectKnownAccounts(ticket, events = [], clientProfile = null) {
  const map = new Map();

  const register = (entry) => {
    const financial = isFinancialCredential(entry);
    const appSite = financial
      ? getFinancialDisplayTitle(entry)
      : String(entry.appSite || entry.accountName || entry.type || '').trim();
    const userId = String(entry.userId || entry.username || '').trim();
    if (!appSite && !userId) return;
    const normKey = buildCredentialDedupKey({ ...entry, appSite, userId });
    const finFields = financial ? pickFinancialFields(entry) : {};
    const existing = map.get(normKey);
    if (!existing) {
      map.set(normKey, {
        key: normKey,
        appSite: appSite || 'Account',
        userId,
        password: entry.password || '',
        requires2FA: Boolean(entry.requires2FA),
        notes: entry.notes || '',
        status: entry.status || '',
        source: entry.source || 'Ticket',
        ...finFields,
      });
    } else {
      map.set(normKey, {
        ...existing,
        ...finFields,
        password: entry.password || existing.password,
        requires2FA: Boolean(entry.requires2FA || existing.requires2FA),
        notes: entry.notes || existing.notes,
        status: entry.status || existing.status,
      });
    }
  };

  // 1. From client profile saved accounts
  (Array.isArray(clientProfile?.accounts) ? clientProfile.accounts : []).forEach((acc) => {
    register({
      ...acc,
      appSite: acc.appSite || acc.type || acc.accountName,
      userId: acc.userId || acc.username,
      password: acc.password,
      requires2FA: acc.requires2FA,
      notes: acc.notes,
      status: acc.status,
      source: 'Client Profile',
    });
  });

  // 2. From ticket credentials
  (Array.isArray(ticket?.intake?.credentials) ? ticket.intake.credentials : []).forEach((cred) => {
    register({
      ...cred,
      appSite: cred.accountName || cred.type,
      userId: cred.username,
      password: cred.password,
      requires2FA: cred.requires2FA,
      notes: cred.notes,
      status: cred.accountStatus || cred.status,
      source: 'Ticket Credentials',
    });
  });

  // 3. From prior Account & Credentials log events
  (Array.isArray(events) ? events : []).forEach((ev) => {
    const m = ev.metadata || {};
    if (ev.event_type === 'Account') {
      register({
        ...m,
        appSite: m.appSite || ev.note?.match(/App\/Site:\s*([^|\n]+)/i)?.[1],
        userId: m.userId || ev.note?.match(/User ID:\s*([^|\n]+)/i)?.[1],
        password: m.password || ev.note?.match(/Password:\s*([^|\n]+)/i)?.[1],
        requires2FA: m.requires2FA,
        notes: m.notes,
        status: m.accountStatus,
        source: 'Service Log',
      });
    } else if (ev.event_type === 'Credentials') {
      register({
        ...m,
        appSite: m.accountName || ev.note?.match(/Account:\s*([^|\n]+)/i)?.[1] || 'Credentials',
        userId: m.userId || ev.note?.match(/User ID:\s*([^|\n]+)/i)?.[1],
        password: m.password || ev.note?.match(/Password:\s*([^|\n]+)/i)?.[1],
        requires2FA: m.requires2FA,
        notes: m.notes,
        status: m.action,
        source: 'Service Log',
      });
    }
  });

  return Array.from(map.values()).map((item) => {
    const finTag = isFinancialCredential(item) ? '[Financial] ' : '';
    const identifier = item.userId || item.accountNumber || item.cardNumber || '';
    return {
      ...item,
      label: `${finTag}${item.appSite}${identifier ? ` — ${identifier}` : ''}${item.status ? ` [${item.status}]` : ''} (${item.source})`,
    };
  });
}

export function extractAccountChangesForSummary(ticket, events = []) {
  const map = new Map();

  const upsert = (acc) => {
    const financial = isFinancialCredential(acc);
    const app = financial
      ? getFinancialDisplayTitle(acc)
      : String(acc.appSite || acc.accountName || '').trim();
    let userId = String(acc.userId || acc.username || '').trim();
    let password = String(acc.password || '').trim();
    let notes = String(acc.notes || '').trim();

    if (financial) {
      const detailParts = getFinancialDetailLines(acc)
        .filter((d) => !['Institution', 'Card / Bank', 'Card / Issuer', 'Provider', 'Online Login', 'Handle / Email / Phone', 'Password / PIN', 'Password'].includes(d.label))
        .map((d) => `${d.label}: ${d.value}`);
      if (!userId) {
        userId = acc.accountNumber || acc.cardNumber || '';
      }
      if (!password && acc.cardPin) {
        password = `PIN: ${acc.cardPin}`;
      }
      if (detailParts.length > 0) {
        const joined = detailParts.join(' • ');
        notes = notes ? `${joined} | ${notes}` : joined;
      }
    }

    if (!app && !userId) return;
    const key = buildCredentialDedupKey({ ...acc, appSite: app, userId });
    const prev = map.get(key);
    map.set(key, {
      status: acc.status || prev?.status || 'On File',
      appSite: app || prev?.appSite || 'Account',
      userId: userId || prev?.userId || '',
      password: password || prev?.password || '',
      requires2FA: Boolean(acc.requires2FA ?? prev?.requires2FA),
      notes: notes || prev?.notes || '',
      isFinancial: Boolean(financial || prev?.isFinancial),
      financialSubType: acc.financialSubType || prev?.financialSubType || '',
    });
  };

  // 1. Include ALL credentials & accounts listed on the ticket (regardless of service log activity)
  const ticketCreds = Array.isArray(ticket?.intake?.credentials) && ticket.intake.credentials.length > 0
    ? ticket.intake.credentials
    : (Array.isArray(ticket?.raw?.credentials) ? ticket.raw.credentials : []);

  ticketCreds.forEach((cred) => {
    const st = cred.accountStatus || cred.status || '';
    const cleanedType = String(cred.type || '').replace(/\s*\((New|Updated|Recovered)\)\s*/i, '').trim();
    const extractedStatus = st || (cred.type?.match(/\((New|Updated|Recovered)\)/i)?.[1]) || 'On File';
    upsert({
      ...cred,
      status: extractedStatus,
      appSite: cred.accountName || cleanedType || 'Account',
      userId: cred.username || cred.userId || '',
      password: cred.password || '',
      requires2FA: cred.requires2FA,
      notes: cred.notes || '',
    });
  });

  // 2. Apply & enrich from Service Log events (Account & Credentials)
  (Array.isArray(events) ? events : []).forEach((ev) => {
    const m = ev.metadata || {};
    if (ev.event_type === 'Account') {
      const statusMatch = ev.note?.match(/\[(New|Updated|Recovered|Verified)\]/i)?.[1] ||
        ev.note?.match(/Account Status:\s*([^\n|]+)/i)?.[1];
      const acctStatus = m.accountStatus || statusMatch || 'New';
      if (['New', 'Updated', 'Recovered', 'Verified'].includes(acctStatus)) {
        upsert({
          ...m,
          status: acctStatus,
          appSite: m.appSite || ev.note?.match(/App\/Site:\s*([^|\n]+)/i)?.[1],
          userId: m.userId || ev.note?.match(/User ID:\s*([^|\n]+)/i)?.[1],
          password: m.password || ev.note?.match(/Password:\s*([^|\n]+)/i)?.[1],
          requires2FA: m.requires2FA,
          notes: m.notes || ev.note?.match(/Notes:\s*([^\n]+)/i)?.[1],
        });
      }
    } else if (ev.event_type === 'Credentials') {
      const action = m.action || 'Updated';
      if (['New', 'Updated', 'Password Reset', 'PIN Changed', '2FA Updated', 'Verified'].includes(action)) {
        upsert({
          ...m,
          status: action,
          accountName: m.accountName || ev.note?.match(/Account:\s*([^|\n]+)/i)?.[1] || 'Account Credentials',
          userId: m.userId || ev.note?.match(/User ID:\s*([^|\n]+)/i)?.[1],
          password: m.password || ev.note?.match(/Password:\s*([^|\n]+)/i)?.[1],
          requires2FA: m.requires2FA,
          notes: m.notes || ev.note?.match(/Notes:\s*([^\n]+)/i)?.[1],
        });
      }
    }
  });

  return Array.from(map.values());
}

/**
 * Parse lines of text into a nested 3-level bullet tree for structured display.
 */
export function parseMultiLevelBullets(text) {
  const raw = stripLegacyPrefixes(text);
  if (!raw) return [];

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

export function deriveCardHeadline(ev) {
  const m = ev?.metadata || {};
  switch (ev?.event_type) {
    case 'Account':
      if (isFinancialCredential(m)) {
        return `${getFinancialDisplayTitle(m)}${m.accountStatus ? ` (${m.accountStatus})` : ''}`;
      }
      return m.appSite ? `${m.appSite}${m.accountStatus ? ` (${m.accountStatus})` : ''}` : null;
    case 'Credentials':
      if (isFinancialCredential(m)) {
        return `${getFinancialDisplayTitle(m)}${m.action ? ` (${m.action})` : ''}`;
      }
      return m.accountName || (m.userId ? `Credentials for ${m.userId}` : null);
    case 'Communication':
      return [m.contactMethod, m.contactTarget].filter(Boolean).join(' — ') || null;
    case 'Advocacy':
      return [m.actionType, m.organization].filter(Boolean).join(' — ') || null;
    case 'Consult':
      return m.topic || m.meetingTitle || m.location || null;
    case 'Meeting':
      return m.meetingTitle || m.location || null;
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

export function getMetadataChips(ev) {
  const m = ev?.metadata || {};
  const chips = [];
  const push = (label, val) => {
    if (val !== undefined && val !== null && val !== '' && val !== false) {
      chips.push({ label, value: val === true ? 'Yes' : String(val) });
    }
  };

  if (ev?.event_type === 'Account') {
    if (isFinancialCredential(m)) {
      push('Category', `Financial (${m.financialSubType || 'Account'})`);
      push('Status', m.accountStatus);
      getFinancialDetailLines(m).forEach((line) => push(line.label, line.value));
      if (m.twoFaMethod && m.twoFaMethod !== 'None / Off') push('2FA Method', m.twoFaMethod);
      if (m.requires2FA) push('2FA', 'Required');
    } else {
      push('Status', m.accountStatus);
      push('URL', m.serviceUrl);
      push('User ID', m.userId);
      push('Password/PIN', m.password);
      push('Security PIN', m.securityPin);
      push('Recovery', m.recoveryInfo);
      if (m.twoFaMethod && m.twoFaMethod !== 'None / Off') push('2FA Method', m.twoFaMethod);
      if (m.requires2FA) push('2FA', 'Required');
    }
  } else if (ev?.event_type === 'Credentials') {
    if (isFinancialCredential(m)) {
      push('Category', `Financial (${m.financialSubType || 'Account'})`);
      push('Action', m.action);
      getFinancialDetailLines(m).forEach((line) => push(line.label, line.value));
      if (m.twoFaMethod && m.twoFaMethod !== 'None / Off') push('2FA Method', m.twoFaMethod);
      if (m.requires2FA) push('2FA', 'Required');
    } else {
      push('Action', m.action);
      push('URL', m.serviceUrl);
      push('User ID', m.userId);
      push('Password/PIN', m.password);
      push('Security PIN', m.securityPin);
      push('Recovery', m.recoveryInfo);
      if (m.twoFaMethod && m.twoFaMethod !== 'None / Off') push('2FA Method', m.twoFaMethod);
      if (m.requires2FA) push('2FA', 'Required');
    }
  } else if (ev?.event_type === 'Communication') {
    push('Agent', [m.agentType, m.agentRef].filter(Boolean).join(' • '));
    push('Other Parties', m.otherParties);
    push('Outcome', m.communicationSuccessful ? `Successful: ${m.communicationSuccessful}` : '');
    if (m.direction) push('Direction', m.direction);
    if (m.smsDeliveryStatus) push('SMS Status', m.smsDeliveryStatus);
    if (m.linkedResourceCode) push('Linked Resource', m.linkedResourceCode);
  } else if (ev?.event_type === 'Advocacy') {
    if (m.formId) push('Form ID', m.formId);
    push('Auth Basis', m.authorizationBasis);
    push('Ref / Case #', m.referenceNumber);
    push('Parties', m.partiesPresent);
  } else if (ev?.event_type === 'Client Authorization') {
    push('Method', m.authMethod);
    push('Amount', m.authorizedAmount);
    push('Parties', m.partiesPresent);
    push('Signature Ref', m.digitalSignatureId);
  } else {
    const cfg = getEventTypeConfig(ev?.event_type);
    cfg.fields.forEach((f) => {
      if (f.type === 'textarea' || f.type === 'file') return;
      if (['autoCreateCalendar', 'sendToClientEmail', 'sendToClientPortal', 'sendToClientSms'].includes(f.key)) return;
      if (f.when && !f.when(m)) return;
      if (['subject', 'topic', 'area', 'target', 'label', 'headline', 'issueResolved', 'recommendation', 'issueTitle', 'appName', 'partName', 'programOrPlan', 'authScope', 'meetingTitle'].includes(f.key)) {
        return;
      }
      if (f.key === 'durationMinutes' && m[f.key]) {
        push('Duration', `${m[f.key]} mins`);
        return;
      }
      if (f.key === 'scheduledDateTime' && m[f.key]) {
        const dt = new Date(m[f.key]);
        push('Scheduled', Number.isNaN(dt.getTime()) ? String(m[f.key]).replace('T', ' ') : dt.toLocaleString());
        return;
      }
      push(f.label, m[f.key]);
    });
  }

  return chips;
}

const GENERIC_PERSON_TOKENS = new Set([
  'client',
  'technician',
  'n/a',
  'na',
  'none',
  'unknown',
  'both',
  'self',
  'you',
  'external / partner',
  'client on speaker',
]);

export function parsePeopleList(value = '') {
  return String(value || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function togglePersonInList(currentValue = '', personName = '') {
  const target = String(personName || '').trim();
  if (!target) return String(currentValue || '');
  const list = parsePeopleList(currentValue);
  const lowerTarget = target.toLowerCase();
  const existsIdx = list.findIndex((p) => p.toLowerCase() === lowerTarget);
  if (existsIdx >= 0) {
    list.splice(existsIdx, 1);
  } else {
    list.push(target);
  }
  return list.join(', ');
}

export function addMultiplePeopleToList(currentValue = '', names = []) {
  const list = parsePeopleList(currentValue);
  const seen = new Set(list.map((p) => p.toLowerCase()));
  (Array.isArray(names) ? names : []).forEach((n) => {
    const clean = String(n || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push(clean);
    }
  });
  return list.join(', ');
}

export function collectKnownIndividuals(ticket = null, events = [], clientProfile = null) {
  const map = new Map();

  const registerPerson = (rawName, role = 'Individual') => {
    const cleaned = String(rawName || '').replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.length < 2) return;
    const lower = cleaned.toLowerCase();
    if (GENERIC_PERSON_TOKENS.has(lower)) return;
    if (lower.startsWith('joint (') || lower === 'joint') return;
    if (!map.has(lower)) {
      map.set(lower, { name: cleaned, role });
    }
  };

  const registerDelimited = (rawStr, role) => {
    String(rawStr || '')
      .split(/[,;]|\s+&\s+/)
      .forEach((part) => registerPerson(part, role));
  };

  // 1. Client
  const clientName = ticket?.client || ticket?.name || ticket?.raw?.name || clientProfile?.name || '';
  registerPerson(clientName, 'Client');

  // 2. Technician
  registerPerson(TECHNICIAN_NAME, 'Technician');

  // 3. Family / Children from devices, ticket intake, and client profile
  const ticketDevices = getTicketDevices(ticket);
  const explicitChildInfo = [
    ...(Array.isArray(ticket?.intake?.rawIntake?.childInfo) ? ticket.intake.rawIntake.childInfo : []),
    ...(Array.isArray(ticket?.raw?.intake?.childInfo) ? ticket.raw.intake.childInfo : []),
    ...(Array.isArray(ticket?.intake?.childInfo) ? ticket.intake.childInfo : []),
    ...(Array.isArray(clientProfile?.child_info) ? clientProfile.child_info : []),
  ];
  extractChildList(ticketDevices, explicitChildInfo).forEach((ch) => {
    registerPerson(ch.name, 'Family');
  });

  // 4. Contact / Person resources & custom assignees on objectives/resources
  const resources = getTicketResources(ticket);
  resources.forEach((r) => {
    if (r.category === 'Contact / Person') {
      registerPerson(r.name, 'Contact');
    }
    registerPerson(r.assignedTo, 'Assigned');
  });

  const objectives = getTicketObjectives(ticket);
  objectives.forEach((o) => {
    registerPerson(o.assignedTo, 'Assigned');
    (o.steps || []).forEach((s) => {
      registerPerson(s.assignedTo, 'Assigned');
    });
  });

  // 5. Financial account holders & invoice payers
  const ticketCreds =
    (Array.isArray(ticket?.intake?.credentials) && ticket.intake.credentials) ||
    (Array.isArray(ticket?.raw?.credentials) && ticket.raw.credentials) ||
    (Array.isArray(ticket?.credentials) && ticket.credentials) ||
    [];
  ticketCreds.forEach((c) => registerPerson(c?.accountHolder, 'Account / Payer'));
  (Array.isArray(clientProfile?.accounts) ? clientProfile.accounts : []).forEach((a) => {
    registerPerson(a?.accountHolder, 'Account / Payer');
  });

  const invoiceItems =
    (Array.isArray(ticket?.invoiceItems) && ticket.invoiceItems) ||
    (Array.isArray(ticket?.raw?.invoice_items) && ticket.raw.invoice_items) ||
    (Array.isArray(ticket?.invoice_items) && ticket.invoice_items) ||
    [];
  invoiceItems.forEach((it) => {
    if (it && (it.__isPayment || it.isPayment)) {
      registerPerson(it.name || it.payerName, 'Account / Payer');
    }
  });

  // 6. Digital Authorization Signer
  const signerName =
    ticket?.intake?.rawIntake?.clientAuthorization?.signedBy ||
    ticket?.raw?.intake?.clientAuthorization?.signedBy ||
    ticket?.intake?.clientAuthorization?.signedBy ||
    '';
  registerPerson(signerName, 'Signer');

  // 7. Previously mentioned individuals from prior log events
  (Array.isArray(events) ? events : []).forEach((ev) => {
    const m = ev?.metadata || {};
    registerDelimited(m.attendees, 'Prior Event');
    registerDelimited(m.partiesPresent, 'Prior Event');
    registerDelimited(m.otherParties, 'Prior Event');
    registerPerson(m.signedBy, 'Prior Event');
    if (m.agentRef && m.agentType !== 'Automated / IVR' && m.agentType !== 'AI Agent / Chatbot') {
      const cleanedAgent = String(m.agentRef)
        .replace(/\(ref[^)]*\)/gi, '')
        .replace(/\bref\s*#?\s*[a-z0-9-]+/gi, '')
        .trim();
      registerPerson(cleanedAgent, 'Prior Event');
    }
  });

  return Array.from(map.values());
}
