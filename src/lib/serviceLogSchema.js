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

export const EVENT_TYPE_CONFIG = {
  Account: {
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.08)',
    border: 'rgba(56, 189, 248, 0.35)',
    icon: 'user',
    description: 'Create, update, recover, or verify a client online account and sync credentials.',
    fields: [
      { key: 'accountStatus', label: 'Account Status', type: 'select', options: ['New', 'Updated', 'Recovered', 'Verified', 'Closed'], defaultValue: 'New' },
      { key: 'appSite', label: 'App / Site / Service', type: 'text', placeholder: 'e.g. Gmail, Verizon, Apple ID', required: true },
      { key: 'userId', label: 'User ID / Email / Username', type: 'text', placeholder: 'Login ID or email', required: true },
      { key: 'password', label: 'Password / PIN', type: 'text', placeholder: 'Password or PIN', monospace: true },
      { key: 'recoveryInfo', label: 'Recovery Email / Phone / Backup', type: 'text', placeholder: 'Optional recovery method' },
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
      { key: 'partiesPresent', label: 'Parties Present / Representative', type: 'text', placeholder: 'e.g. Client, Caseworker Jane D.' },
      { key: 'dateTime', label: 'Date & Time', type: 'datetime-local' },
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
      { key: 'otherParties', label: 'Other Parties Involved', type: 'text', placeholder: 'e.g. Client on speaker, supervisor, spouse' },
      {
        key: 'communicationSuccessful',
        label: 'Communication Successful?',
        type: 'select',
        options: ['Yes', 'Partial', 'No'],
        defaultValue: 'Yes',
      },
      { key: 'dateTime', label: 'Date & Time', type: 'datetime-local' },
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
    description: 'Consultation session, scope discovery, and client advisory notes.',
    fields: [
      { key: 'topic', label: 'Consultation Topic', type: 'text', placeholder: 'e.g. Plan optimization & laptop upgrade options', required: true },
      { key: 'duration', label: 'Duration', type: 'text', placeholder: 'e.g. 45 mins' },
      { key: 'notes', label: 'Discussion & Findings', type: 'textarea', spanFull: true, required: true, placeholder: '- Reviewed goals and current setup\n  - Agreed on next steps' },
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
    description: 'Record or update passwords, PINs, and login details (auto-syncs to Credentials).',
    fields: [
      { key: 'action', label: 'Credential Action', type: 'select', options: ['Updated', 'New', 'Password Reset', 'PIN Changed', '2FA Updated', 'Verified'], defaultValue: 'Updated' },
      { key: 'accountName', label: 'Account / Service Name', type: 'text', placeholder: 'e.g. Google, Windows Login, Verizon PIN' },
      { key: 'userId', label: 'User ID / Login', type: 'text', placeholder: 'Username or email', required: true },
      { key: 'password', label: 'Password / PIN', type: 'text', placeholder: 'Password or PIN', monospace: true, required: true },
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
    description: 'In-person or virtual appointment, handoff, or working session.',
    fields: [
      { key: 'location', label: 'Location / Format', type: 'text', placeholder: 'e.g. Client home, Confluence office, Zoom' },
      { key: 'attendees', label: 'Attendees', type: 'text', placeholder: 'e.g. Client, Tech' },
      { key: 'dateTime', label: 'Date & Time', type: 'datetime-local' },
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
      { key: 'carrier', label: 'Carrier / Provider', type: 'text', placeholder: 'e.g. Visible, US Mobile, Verizon', required: true },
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
      { key: 'osName', label: 'Operating System & Version', type: 'text', placeholder: 'e.g. Windows 11 24H2, macOS 15.1, iOS 18', required: true },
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
      { key: 'carrier', label: 'Carrier', type: 'text', placeholder: 'e.g. US Mobile, Visible' },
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

  if (eventType === 'Account') {
    if (metadata.appSite) parts.push(`App/Site: ${metadata.appSite}`);
    if (metadata.accountStatus) parts.push(`Account Status: ${metadata.accountStatus}`);
    if (metadata.userId) parts.push(`User ID: ${metadata.userId}`);
    if (metadata.password) parts.push(`Password: ${metadata.password}`);
    if (metadata.recoveryInfo) parts.push(`Recovery: ${metadata.recoveryInfo}`);
    if (metadata.requires2FA) parts.push('2FA: Enabled/Required');
  } else if (eventType === 'Credentials') {
    if (metadata.accountName) parts.push(`Account: ${metadata.accountName}`);
    if (metadata.action) parts.push(`Action: ${metadata.action}`);
    if (metadata.userId) parts.push(`User ID: ${metadata.userId}`);
    if (metadata.password) parts.push(`Password: ${metadata.password}`);
    if (metadata.requires2FA) parts.push('2FA: Required');
  } else if (eventType === 'Communication') {
    if (metadata.contactMethod) parts.push(`Method: ${metadata.contactMethod}`);
    if (metadata.contactTarget) parts.push(`${getContactTargetLabel(metadata)}: ${metadata.contactTarget}`);
    if (metadata.agentType || metadata.agentRef) {
      parts.push(`Agent: ${[metadata.agentType, metadata.agentRef].filter(Boolean).join(' — ')}`);
    }
    if (metadata.otherParties) parts.push(`Other Parties: ${metadata.otherParties}`);
    if (metadata.communicationSuccessful) parts.push(`Successful: ${metadata.communicationSuccessful}`);
    if (metadata.dateTime) parts.push(`Date/Time: ${metadata.dateTime.replace('T', ' ')}`);
    if (metadata.transcriptFile?.fileName) parts.push(`Transcript File: ${metadata.transcriptFile.fileName}`);
    if (metadata.transcriptText) parts.push(`Transcript Summary: ${metadata.transcriptText}`);
  } else if (eventType === 'Advocacy') {
    if (metadata.actionType) parts.push(`Action: ${metadata.actionType}`);
    if (metadata.organization) parts.push(`Organization: ${metadata.organization}`);
    if (metadata.authorizationBasis) parts.push(`Authorization: ${metadata.authorizationBasis}`);
    if (metadata.referenceNumber) parts.push(`Reference #: ${metadata.referenceNumber}`);
    if (metadata.partiesPresent) parts.push(`Parties: ${metadata.partiesPresent}`);
    if (metadata.dateTime) parts.push(`Date/Time: ${metadata.dateTime.replace('T', ' ')}`);
  } else {
    cfg.fields.forEach((f) => {
      if (f.type === 'textarea' || f.type === 'file') return;
      const val = metadata[f.key];
      if (val !== undefined && val !== null && val !== '' && val !== false) {
        parts.push(`${f.label}: ${val === true ? 'Yes' : val}`);
      }
    });
  }

  const notesText = String(metadata.notes || '').trim();
  if (notesText) {
    parts.push(notesText);
  }
  return parts.join('\n').trim();
}

export function collectKnownAccounts(ticket, events = [], clientProfile = null) {
  const map = new Map();

  const register = (entry) => {
    const appSite = String(entry.appSite || entry.accountName || entry.type || '').trim();
    const userId = String(entry.userId || entry.username || '').trim();
    if (!appSite && !userId) return;
    const normKey = `${appSite.toLowerCase()}|${userId.toLowerCase()}`;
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
      });
    } else {
      map.set(normKey, {
        ...existing,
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

  return Array.from(map.values()).map((item) => ({
    ...item,
    label: `${item.appSite}${item.userId ? ` — ${item.userId}` : ''}${item.status ? ` [${item.status}]` : ''} (${item.source})`,
  }));
}

export function extractAccountChangesForSummary(ticket, events = []) {
  const map = new Map();

  const upsert = (acc) => {
    const app = String(acc.appSite || acc.accountName || '').trim();
    const userId = String(acc.userId || '').trim();
    if (!app && !userId) return;
    const key = `${app.toLowerCase()}|${userId.toLowerCase()}`;
    map.set(key, {
      status: acc.status || 'Updated',
      appSite: app || 'Account',
      userId,
      password: acc.password || '',
      requires2FA: Boolean(acc.requires2FA),
      notes: acc.notes || '',
    });
  };

  // From events (Account & Credentials)
  (Array.isArray(events) ? events : []).forEach((ev) => {
    const m = ev.metadata || {};
    if (ev.event_type === 'Account') {
      const statusMatch = ev.note?.match(/\[(New|Updated|Recovered|Verified)\]/i)?.[1] ||
        ev.note?.match(/Account Status:\s*([^\n|]+)/i)?.[1];
      const acctStatus = m.accountStatus || statusMatch || 'New';
      if (['New', 'Updated', 'Recovered'].includes(acctStatus)) {
        upsert({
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
      if (['New', 'Updated', 'Password Reset', 'PIN Changed', '2FA Updated'].includes(action)) {
        upsert({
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

  // Also include ticket credentials explicitly marked New or Updated
  (Array.isArray(ticket?.intake?.credentials) ? ticket.intake.credentials : []).forEach((cred) => {
    const st = cred.accountStatus || cred.status || '';
    const typeHasTag = /\((New|Updated|Recovered)\)/i.test(cred.type || '');
    if (['New', 'Updated', 'Recovered'].includes(st) || typeHasTag) {
      const cleanedType = String(cred.type || '').replace(/\s*\((New|Updated|Recovered)\)\s*/i, '').trim();
      const extractedStatus = st || (cred.type?.match(/\((New|Updated|Recovered)\)/i)?.[1]) || 'Updated';
      upsert({
        status: extractedStatus,
        appSite: cred.accountName || cleanedType || 'Account',
        userId: cred.username,
        password: cred.password,
        requires2FA: cred.requires2FA,
        notes: cred.notes,
      });
    }
  });

  return Array.from(map.values());
}
