import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import {
  insertTicket,
  fetchClientProfileByEmail,
  syncDevicesToClientProfile,
  BACKEND_NOT_CONFIGURED,
} from '../api/data';
import { isSupabaseConfigured, getSupabase } from '../lib/supabase';
import { getServicePricing, serviceCategories } from '../lib/services';
import { formatPhone } from '../lib/formatPhone';
import { normalizePhoneE164, SMS_CONSENT_DISCLOSURE_PORTAL } from '../lib/smsUtils';
import { generateTicketCode } from '../lib/ticketCode';
import { useAuth } from '../context/AuthContext.jsx';
import DeviceLineEditor from '../components/DeviceLineEditor';
import FinancialCredentialFields from '../components/FinancialCredentialFields';
import ClientObjectivesIntake from '../components/ClientObjectivesIntake';
import {
  isConsultingService,
  createClientObjectiveDraft,
  convertClientDraftsToObjectives,
  formatObjectivesSummaryText,
} from '../lib/consultingSchema';
import {
  STANDARD_CREDENTIAL_TYPES,
  FINANCIAL_CREDENTIAL_OPTION,
  createEmptyFinancialCredential,
  isFinancialCredential,
  getFinancialDisplayTitle,
  pickFinancialFields,
} from '../lib/credentialSchema';
import {
  CARRIER_OPTIONS,
  LANDLINE_PROVIDER_OPTIONS,
  ACCOUNT_NAME_SUGGESTIONS,
  LOCAL_TOWN_PRESETS,
  HARDSHIP_PRESET_CHIPS,
  PLAN_PRICE_OPTIONS,
  US_STATE_OPTIONS,
  createInitialDeviceLine,
  normalizeDeviceLine,
  extractChildList,
  formatDeviceLineSummaryText,
  isMobileDeviceType,
} from '../lib/deviceSchema';
import AuditWizard from '../components/CostSavingAudit/AuditWizard';
import AuditComingSoon from '../components/CostSavingAudit/AuditComingSoon';
import './IntakeForm.css';

// Flip to false when ready to launch the guided Cost-Saving Audit publicly.
const AUDIT_WIZARD_COMING_SOON = true;

const CREDENTIAL_TYPES = [
  ...STANDARD_CREDENTIAL_TYPES,
  FINANCIAL_CREDENTIAL_OPTION,
];

const EMAIL_DOMAINS = {
  Google: '@gmail.com',
  Outlook: '@outlook.com',
  iCloud: '@icloud.com',
  Yahoo: '@yahoo.com',
};

const createInitialLine = () => createInitialDeviceLine('Smartphone');

const createInitialCredential = (type = 'Device screen lock PIN') => ({
  id: Date.now() + Math.random(),
  type,
  accountName: '',
  username: EMAIL_DOMAINS[type] || '',
  password: '',
  requires2FA: false,
  targetDevice: 'all',
});

const USAGE_OPTIONS = [
  'Calling/Texting', 'Video Calls', 'Generative AI', 'Documents', 
  'Spreadsheets', 'Notes', 'Collaboration', 'Email', 
  'Messaging', 'Internet Browsing', 'Shopping', 'Social Media', 'Gaming', 'Other (please describe)'
];

const SUBSIDY_OPTIONS = ['SNAP', 'Medicaid', 'WIC', 'SSDI', 'Other Assistance'];
const SUBSCRIPTION_OPTIONS = ['iCloud Storage', 'Google One', 'Microsoft 365', 'Netflix', 'Hulu/Disney+', 'Spotify/Apple Music', 'Amazon Prime', 'Other'];


export default function IntakeForm() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [formData, setFormData] = useState({
    name: '', email: '', phone: '', address: '', serviceType: '',
    snapMedicaid: '',
    hardshipFinancing: false,
    hardshipDetails: '',
    emailNotificationsAuthorized: false,
    smsNotificationsAuthorized: false,
    notes: '',
    eligibleForUnlock: '',
    servicePin: '',
    portingNumber: '',
    portingProvider: '',
    portingType: 'Mobile',
    portingActive: 'Yes',
  });

  const [auditData, setAuditData] = useState({
    subsidies: [],
    currentProvider: '',
    prePostPaid: '',
    numLines: 1,
    contractLength: '',
    planPrice: '',
    isActive: '',
    usagePatterns: [],
    preferredBrand: '',
    useComputer: '',
    subscriptions: [],
    isStudent: '',
    state: '',
    householdSize: '',
    veteranStatus: '',
    lines: [createInitialLine()],
    otherUsage: '',
    otherSubscription: '',
    otherBrand: ''
  });

  const [credentials, setCredentials] = useState([]);
  const [clientObjectives, setClientObjectives] = useState([createClientObjectiveDraft()]);
  const [includeDevices, setIncludeDevices] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [showCredentialsSection, setShowCredentialsSection] = useState(false);
  const [showAssistance, setShowAssistance] = useState(false);

  const isConsulting = isConsultingService(formData.serviceType);
  const CREDENTIAL_SERVICES = ['screen-lock-bypass', 'factory-reset', 'account-email-sso', 'password-manager', 'cloud-storage-setup'];

  // Pre-select service from URL params
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const updates = {};
    if (params.get('service')) updates.serviceType = params.get('service');
    if (params.get('name'))    updates.name = params.get('name');
    if (params.get('email'))   updates.email = params.get('email');
    if (params.get('phone'))   updates.phone = params.get('phone');
    if (params.get('promo') === 'landline') updates.serviceType = 'number-porting';
    if (params.get('promo') === 'porting')  updates.serviceType = 'number-porting';
    if (params.get('promo') === 'audit')    updates.serviceType = 'cost-saving-audit';
    if (Object.keys(updates).length) setFormData(prev => ({ ...prev, ...updates }));
    
    // Set first line data from params if provided
    if (params.get('device') || params.get('brand') || params.get('os')) {
      setAuditData(prev => ({
        ...prev,
        lines: prev.lines.map((l, idx) => idx === 0 ? {
          ...l,
          type: params.get('device') || l.type,
          brand: params.get('brand') || l.brand,
          os: params.get('os') || l.os
        } : l)
      }));
      setIncludeDevices(true);
    }
  }, [location]);

  // When switching to Consulting/Custom, keep device & credential entry optional
  useEffect(() => {
    if (!isConsulting) return;
    setCredentials((prev) => {
      if (
        prev.length === 1 &&
        prev[0].type === 'Device screen lock PIN' &&
        !prev[0].username &&
        !prev[0].password &&
        !prev[0].accountName
      ) {
        return [];
      }
      return prev;
    });
  }, [isConsulting]);

  // Pre-fill from client profile when signed in
  useEffect(() => {
    if (!user?.email || !isSupabaseConfigured()) return;
    let cancelled = false;
    fetchClientProfileByEmail(user.email)
      .then((profile) => {
        if (cancelled || !profile) return;
        setFormData((prev) => ({
          ...prev,
          name: prev.name || profile.name || '',
          email: prev.email || profile.email || user.email,
          phone: prev.phone || profile.phone || '',
          address: prev.address || profile.address || '',
          snapMedicaid: prev.snapMedicaid || profile.snap_medicaid || '',
          hardshipFinancing: prev.hardshipFinancing || Boolean(profile.hardship_financing),
          hardshipDetails: prev.hardshipDetails || profile.hardship_details || '',
        }));
        if (profile.address) setShowAddress(true);
        if (profile.snap_medicaid === 'yes' || profile.hardship_financing) setShowAssistance(true);
        if (Array.isArray(profile.devices) && profile.devices.length > 0) {
          setAuditData((prev) => {
            const firstEmpty =
              prev.lines.length === 1 &&
              !prev.lines[0].brand &&
              !prev.lines[0].model &&
              !prev.lines[0].imei &&
              !prev.lines[0].cpu;
            if (!firstEmpty) return prev;
            return {
              ...prev,
              lines: profile.devices.map((d, i) => normalizeDeviceLine(d, i)),
            };
          });
          setIncludeDevices(true);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.email]);

  const set = (field, value) => setFormData(prev => ({ ...prev, [field]: value }));

  const addCredential = (type = 'Device screen lock PIN') => {
    if (type === FINANCIAL_CREDENTIAL_OPTION) {
      setCredentials([
        ...credentials,
        {
          id: Date.now() + Math.random(),
          ...createEmptyFinancialCredential('Bank Account'),
        },
      ]);
      return;
    }
    setCredentials([...credentials, createInitialCredential(type)]);
  };

  const getSuggestedCredentials = () => {
    const suggestions = new Set();
    const { serviceType } = formData;
    const primaryLine = auditData.lines[0] || {};
    const osLower = (primaryLine.os || '').toLowerCase();
    const brandLower = (primaryLine.brand || '').toLowerCase();
    const deviceType = primaryLine.type;

    // Service-based suggestions
    if (serviceType === 'account-email-sso') suggestions.add('Google');
    if (serviceType === 'password-manager') suggestions.add('Other');
    if (serviceType === 'cloud-storage-setup') suggestions.add('iCloud');
    if (['switch-carriers', 'psim-esim-install', 'activate-mobile', 'carrier-unlocking', 'number-porting'].includes(serviceType)) {
      suggestions.add('Account security PIN');
      suggestions.add('Device Account');
    }
    if (serviceType === 'screen-lock-bypass' || serviceType === 'factory-reset') {
      suggestions.add('Google');
      suggestions.add('iCloud');
    }

    // Device/OS based suggestions
    if (deviceType === 'Smartphone' || deviceType === 'Tablet') {
      suggestions.add('Device screen lock PIN');
      if (osLower.includes('ios') || brandLower.includes('apple') || brandLower.includes('ipad') || brandLower.includes('iphone')) {
        suggestions.add('iCloud');
      } else if (osLower.includes('android') || brandLower.includes('samsung') || brandLower.includes('google') || brandLower.includes('motorola')) {
        suggestions.add('Google');
      }
    } else if (deviceType === 'Laptop' || deviceType === 'Desktop') {
      if (osLower.includes('windows')) {
        suggestions.add('Windows Login');
        suggestions.add('Outlook');
      } else if (osLower.includes('mac') || brandLower.includes('apple')) {
        suggestions.add('Mac OS login');
        suggestions.add('iCloud');
      } else {
        suggestions.add('Device Account');
      }
    }

    return Array.from(suggestions);
  };

  const removeCredential = (id) => {
    setCredentials(credentials.filter(c => c.id !== id));
  };

  const updateCredential = (id, field, value) => {
    setCredentials(credentials.map(c => {
      if (c.id !== id) return c;
      if (field === 'type') {
        if (value === FINANCIAL_CREDENTIAL_OPTION) {
          return {
            ...createEmptyFinancialCredential('Bank Account'),
            id: c.id,
            targetDevice: c.targetDevice || 'all',
          };
        }
        const updated = { ...c, category: '', financialSubType: '', type: value };
        const domain = EMAIL_DOMAINS[value];
        if (domain) {
          const cur = c.username || '';
          if (!cur || cur.startsWith('@') || Object.values(EMAIL_DOMAINS).some(d => cur.endsWith(d))) {
            const prefix = cur ? cur.split('@')[0] : '';
            updated.username = prefix ? `${prefix}${domain}` : domain;
          }
        }
        return updated;
      }
      return { ...c, [field]: value };
    }));
  };

  const updateAudit = (field, value) => setAuditData(prev => ({ ...prev, [field]: value }));
  
  const toggleAuditList = (field, item) => {
    setAuditData(prev => {
      const current = prev[field] || [];
      const next = current.includes(item) ? current.filter(i => i !== item) : [...current, item];
      return { ...prev, [field]: next };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!isSupabaseConfigured()) {
      setSubmitError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }
    setSubmitting(true);
    try {
      const hasDevices = !isConsulting || includeDevices;
      const effectiveLines = hasDevices ? auditData.lines : [];
      const primaryLine = effectiveLines[0] || {};
      const primaryIsMobile = hasDevices && isMobileDeviceType(primaryLine.type);
      const primaryProvider = primaryIsMobile
        ? ((primaryLine.provider === 'Other' ? primaryLine.otherProvider : primaryLine.provider) || null)
        : null;
      const ticketCode = generateTicketCode();
      const childInfo = extractChildList(effectiveLines);
      const normalizedObjectives = isConsulting
        ? convertClientDraftsToObjectives(clientObjectives)
        : [];
      const filteredCreds = credentials.filter((c) => {
        if (!isConsulting) return true;
        if (isFinancialCredential(c)) return true;
        return Boolean(
          String(c.username || '').trim() ||
          String(c.password || '').trim() ||
          String(c.accountName || '').trim()
        );
      });
      const credPayload = filteredCreds.map((c) => {
        if (isFinancialCredential(c)) {
          const title = getFinancialDisplayTitle(c);
          return {
            ...pickFinancialFields(c),
            category: 'Financial',
            type: title,
            accountName: title,
            username: c.username || '',
            password: c.password || '',
            notes: c.notes || '',
            requires2FA: c.requires2FA || false,
            targetDevice: c.targetDevice || 'all',
          };
        }
        return {
          type: c.type,
          accountName: c.accountName || null,
          username: c.username,
          password: c.password,
          requires2FA: c.requires2FA || false,
          targetDevice: c.targetDevice || 'all',
        };
      });
      const isMobileSvc = ['switch-carriers', 'psim-esim-install', 'activate-mobile', 'carrier-unlocking', 'number-porting'].includes(formData.serviceType);
      let finalNotes = formData.notes || '';
      if (normalizedObjectives.length > 0) {
        finalNotes +=
          (finalNotes ? '\n\n' : '') +
          '--- Client Goals / Objectives ---\n' +
          formatObjectivesSummaryText(normalizedObjectives, []);
      }
      if (isMobileSvc) {
        const mobileDetails = [];
        if (formData.servicePin) mobileDetails.push(`Service PIN/Passcode: ${formData.servicePin}`);
        if (formData.serviceType === 'number-porting') {
          mobileDetails.push(`--- Porting Details ---`);
          mobileDetails.push(`Number to Port: ${formData.portingNumber}`);
          mobileDetails.push(`Previous Provider: ${formData.portingProvider}`);
          mobileDetails.push(`Line Type: ${formData.portingType}`);
          mobileDetails.push(`Active: ${formData.portingActive}`);
        }
        
        if (mobileDetails.length > 0) {
          finalNotes += (finalNotes ? '\n\n' : '') + '--- Mobile Service Details ---\n' + mobileDetails.join('\n');
        }
      }

      if (formData.serviceType === 'cost-saving-audit') {
        const auditDetails = [
          `Subsidies: ${auditData.subsidies.join(', ') || 'None'}`,
          `Provider: ${auditData.currentProvider}`,
          `Pre/Post Paid: ${auditData.prePostPaid}`,
          `Lines: ${auditData.numLines}`,
          `Contract: ${auditData.contractLength}`,
          `Current Plan: ${auditData.planPrice}`,
          `Active Service: ${auditData.isActive}`,
          `Preferred Brand: ${auditData.preferredBrand} ${auditData.preferredBrand === 'Other' ? `(${auditData.otherBrand})` : ''}`,
          `Use Computer: ${auditData.useComputer}`,
          `Subscriptions: ${auditData.subscriptions.join(', ')} ${auditData.subscriptions.includes('Other') ? `(${auditData.otherSubscription})` : ''}`,
          `Is Student: ${auditData.isStudent}`,
          `State: ${auditData.state}`,
          `Household Size: ${auditData.householdSize}`,
          `Veteran Status: ${auditData.veteranStatus}`,
          `Usage: ${auditData.usagePatterns.join(', ')} ${auditData.usagePatterns.includes('Other (please describe)') ? `(${auditData.otherUsage})` : ''}`,
        ];
        
        auditData.lines.forEach((l, idx) => {
          auditDetails.push(`\n${formatDeviceLineSummaryText(l, idx)}`);
        });

        finalNotes += (finalNotes ? '\n\n' : '') + '--- Audit Questionnaire Details ---\n' + auditDetails.join('\n');
      }

      // Add line details for all forms if present
      if (
        hasDevices &&
        effectiveLines.length > 0 &&
        (primaryLine.brand || primaryLine.model || primaryLine.imei || primaryLine.provider || primaryLine.cpu || primaryLine.ram || primaryLine.storage)
      ) {
        const lineDetails = effectiveLines.map((l, idx) => formatDeviceLineSummaryText(l, idx));
        finalNotes += (finalNotes ? '\n\n' : '') + '--- Per-Line Device & Service Details ---\n' + lineDetails.join('\n');
      }

      const isAudit = formData.serviceType === 'cost-saving-audit';

      await insertTicket({
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        address: formData.address ? formData.address.trim() : null,
        job_type: formData.serviceType,
        service: formData.serviceType,
        device_type: hasDevices ? (primaryLine.type || 'Unknown') : 'None / Consulting',
        brand: hasDevices ? (primaryLine.brand || 'Unknown') : 'N/A',
        os: hasDevices ? (primaryLine.os || 'Unknown') : 'N/A',
        imei: primaryIsMobile ? (primaryLine.imei || null) : null,
        imei2: primaryIsMobile ? (primaryLine.imei2 || null) : null,
        iccid: primaryIsMobile ? (primaryLine.iccid || null) : null,
        iccid2: primaryIsMobile ? (primaryLine.iccid2 || null) : null,
        provider: primaryProvider,
        snap_medicaid: formData.snapMedicaid,
        hardship_financing: formData.hardshipFinancing,
        hardship_details: formData.hardshipDetails || null,
        notes: finalNotes || null,
        credentials: credPayload,
        status: isAudit ? 'Needs Authorization' : 'Pending',
        invoice_status: isAudit ? 'Pending Authorization' : null,
        priority: 'Normal',
        eligible_for_unlock: primaryIsMobile && formData.eligibleForUnlock === 'yes',
        ticket_code: ticketCode,
        intake: {
          ...formData,
          ...auditData,
          hasDevices,
          deviceType: hasDevices ? primaryLine.type : 'None / Consulting',
          brand: hasDevices ? primaryLine.brand : '',
          model: hasDevices ? primaryLine.model : '',
          os: hasDevices ? primaryLine.os : '',
          provider: primaryProvider,
          imei: primaryIsMobile ? primaryLine.imei : null,
          imei2: primaryIsMobile ? primaryLine.imei2 : null,
          iccid: primaryIsMobile ? primaryLine.iccid : null,
          iccid2: primaryIsMobile ? primaryLine.iccid2 : null,
          credentials: credPayload,
          lines: effectiveLines,
          childInfo,
          objectives: normalizedObjectives,
          resources: [],
          notificationPrefs: {
            inTicketChat: true,
            emailClientAuthorized: Boolean(formData.emailNotificationsAuthorized),
            emailTech: true,
            smsClientAuthorized: Boolean(formData.smsNotificationsAuthorized && normalizePhoneE164(formData.phone)),
            smsPhone: formData.phone.trim(),
            smsPhoneE164: normalizePhoneE164(formData.phone),
            smsConsentMethod: formData.smsNotificationsAuthorized ? 'intake_form' : '',
            smsConsentAt: formData.smsNotificationsAuthorized ? new Date().toISOString() : null,
            smsOptedOut: false,
          },
          authorizationStatus: isAudit ? 'Pending Authorization' : 'Not Required',
        }
      });

      const smsE164 = normalizePhoneE164(formData.phone);
      if (formData.smsNotificationsAuthorized && smsE164) {
        try {
          const sb = getSupabase();
          if (sb) {
            await sb.from('sms_consents').insert({
              client_email: formData.email.trim().toLowerCase(),
              client_name: formData.name.trim(),
              phone_raw: formData.phone.trim(),
              phone_e164: smsE164,
              status: 'opted_in',
              consent_method: 'intake_form',
              consent_disclosure: SMS_CONSENT_DISCLOSURE_PORTAL,
              recorded_by: formData.email.trim().toLowerCase(),
            });
          }
        } catch {
          // non-fatal if sms_consents table not yet migrated
        }
      }

      // Sync devices & contact info to client_profiles if registered/signed in
      await syncDevicesToClientProfile(
        user?.email || formData.email,
        effectiveLines,
        {
          name: formData.name.trim(),
          phone: formData.phone.trim(),
          address: formData.address ? formData.address.trim() : null,
          snap_medicaid: formData.snapMedicaid || null,
          hardship_financing: formData.hardshipFinancing,
          hardship_details: formData.hardshipDetails || null,
          child_info: childInfo,
        },
        { createIfMissing: Boolean(user?.email), userId: user?.id || null }
      );

      navigate('/success', { state: { ticketCode, type: 'intake' } });
    } catch (err) {
      const msg =
        err?.code === BACKEND_NOT_CONFIGURED
          ? 'Supabase is not configured.'
          : err?.message || 'Could not save intake.';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const showUnlockQuestion =
    (formData.serviceType === 'carrier-unlocking' || formData.serviceType === 'switch-carriers') &&
    (!isConsulting || includeDevices) &&
    auditData.lines.some((l) => isMobileDeviceType(l.type));
  const isMobileSvc = ['switch-carriers', 'psim-esim-install', 'activate-mobile', 'carrier-unlocking', 'number-porting'].includes(formData.serviceType);
  const needsCredentialsExpanded =
    showCredentialsSection ||
    credentials.length > 0 ||
    CREDENTIAL_SERVICES.includes(formData.serviceType);
  const assistanceExpanded =
    showAssistance ||
    formData.snapMedicaid === 'yes' ||
    Boolean(formData.hardshipFinancing);
  
  const selectedServiceInfo = formData.serviceType && !formData.serviceType.startsWith('promo-')
    ? getServicePricing(formData.serviceType)
    : null;

  if (formData.serviceType === 'cost-saving-audit') {
    const urlParams = new URLSearchParams(location.search);
    const allowAuditPreview =
      urlParams.get('preview') === '1' || urlParams.get('audit_paid') === '1';

    if (AUDIT_WIZARD_COMING_SOON && !allowAuditPreview) {
      return (
        <div className="intake-page page-container animate-fade-in">
          <AuditComingSoon
            onSwitchToStandardIntake={() => {
              setFormData(prev => ({ ...prev, serviceType: 'consulting' }));
            }}
          />
        </div>
      );
    }

    return (
      <div className="intake-page page-container animate-fade-in">
        <div className="section-header">
          <h1 className="section-title">Cost-Saving Technology Audit</h1>
          <p className="subtitle">
            A frictionless, rapid-fire assessment screening for hidden mobile discounts, AI seat redundancies, cloud bundles, and payment cashback yields.
          </p>
        </div>

        <AuditWizard
          onComplete={(ticketCode) => {
            // Handled in-place by SavingsReport with portal links & scheduling
          }}
          onSwitchToStandardIntake={() => {
            setFormData(prev => ({ ...prev, serviceType: 'consulting' }));
          }}
        />
      </div>
    );
  }

  return (
    <div className="intake-page page-container animate-fade-in">
      <div className="section-header">
        <span className="page-eyebrow">01 // Service Intake</span>
        <h1 className="section-title">
          {isConsulting ? 'Consulting & Custom Service Intake' : 'Device Intake Form'}
        </h1>
        
        {selectedServiceInfo && selectedServiceInfo.detail && (
          <div className="animate-fade-in" style={{
            background: 'rgba(249, 115, 22, 0.08)',
            border: '1px solid rgba(249, 115, 22, 0.35)',
            borderRadius: '12px',
            padding: '1.25rem',
            textAlign: 'left',
            maxWidth: '700px',
            margin: '1.5rem auto 2rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem', gap: '1rem' }}>
              <strong style={{ color: 'var(--warm-amber-ink)', fontSize: '1.1rem', lineHeight: '1.3' }}>
                {selectedServiceInfo.title}
              </strong>
              {selectedServiceInfo.price && (
                <span style={{ background: 'rgba(249, 115, 22, 0.14)', color: 'var(--warm-amber-ink)', padding: '3px 8px', borderRadius: '4px', fontWeight: 'bold', fontSize: '0.9rem', whiteSpace: 'nowrap' }}>
                  Base: {selectedServiceInfo.price}
                </span>
              )}
            </div>
            <span style={{ fontSize: '0.95rem', color: 'var(--text-main)', lineHeight: '1.5', display: 'block', marginBottom: '0.75rem' }}>
              {selectedServiceInfo.detail}
            </span>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', borderTop: '1px solid rgba(226, 232, 240, 0.2)', paddingTop: '0.5rem', lineHeight: '1.4' }}>
              <em>Note: The base price shown may change depending on the complexity of the request or if a preliminary consultation is needed. Any updated pricing will be presented for your explicit authorization before work begins.</em>
            </div>
          </div>
        )}

        <p className="subtitle" style={{ marginTop: selectedServiceInfo ? '0' : '1rem' }}>
          {isConsulting
            ? 'Tell us what you would like help with in your own words, plus any devices involved if applicable.'
            : 'Please provide comprehensive details about the device for our technicians.'}
        </p>
      </div>

      <div className="intake-container glass-panel">
        {submitError && (
          <p className="form-error" style={{ marginBottom: '1rem', color: 'var(--status-danger-ink)', background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.25)', padding: '0.75rem 1rem', borderRadius: '8px' }}>
            {submitError}
          </p>
        )}
        <form onSubmit={handleSubmit} className="intake-form">

          <h2 className="form-section-title">Service Selection</h2>
          <div className="form-group">
            <label className="form-label">What service can we help you with? *</label>
            <select
              className="form-input"
              required
              value={formData.serviceType}
              onChange={e => set('serviceType', e.target.value)}
            >
              <option value="" disabled>Select Service Type...</option>
              {formData.serviceType?.startsWith('promo-') && (
                <option value={formData.serviceType}>Special Promotion</option>
              )}
              {serviceCategories.map((cat) => (
                <optgroup key={cat.name} label={cat.name}>
                  {cat.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}{item.price ? ` — ${item.price}` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value="other">Other / Custom</option>
            </select>
          </div>

          {!formData.serviceType && (
            <div className="intake-service-prompt animate-fade-in">
              Select a service above to tailor the rest of this form to only the details required for your request.
            </div>
          )}

          <h2 className="form-section-title" style={{ marginTop: '0.5rem' }}>Contact Details</h2>
          <div className="form-grid-3">
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input type="text" className="form-input" required value={formData.name} onChange={e => set('name', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number *</label>
              <input type="tel" className="form-input" required value={formData.phone} onChange={e => set('phone', formatPhone(e.target.value))} placeholder="(555) 555-5555" />
            </div>
            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input type="email" className="form-input" required value={formData.email} onChange={e => set('email', e.target.value)} />
            </div>
          </div>

          <div className="form-group" style={{ marginTop: '-0.25rem' }}>
            <button
              type="button"
              className="conditional-inline-toggle"
              onClick={() => setShowAddress(prev => !prev)}
            >
              {showAddress || formData.address
                ? '− Hide service address'
                : '+ Add service address (for in-home or on-site visits)'}
            </button>
            {(showAddress || Boolean(formData.address)) && (
              <div className="animate-fade-in" style={{ marginTop: '0.65rem' }}>
                <label className="form-label">Service Address / Location</label>
                <div className="quick-pick-chips" style={{ marginBottom: '0.45rem' }}>
                  {LOCAL_TOWN_PRESETS.map((town) => (
                    <button
                      key={town}
                      type="button"
                      className={`quick-pick-chip${(formData.address || '').includes(town) ? ' active' : ''}`}
                      onClick={() => {
                        if (town === 'Remote / Virtual Only') {
                          set('address', town);
                        } else {
                          const cur = String(formData.address || '').trim();
                          set('address', cur && cur !== 'Remote / Virtual Only' && !cur.includes(town) ? `${cur}, ${town}` : town);
                        }
                      }}
                    >
                      {town}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="form-input"
                  value={formData.address || ''}
                  onChange={e => set('address', e.target.value)}
                  placeholder="Street number + pick town above (e.g. 123 Main St, Confluence, PA 15424)"
                />
              </div>
            )}
          </div>

          {/* ─── Client Email & SMS Notification Authorization ─── */}
          <div className="form-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={Boolean(formData.emailNotificationsAuthorized)}
                onChange={e => set('emailNotificationsAuthorized', e.target.checked)}
              />
              <span>
                Email notifications for ticket updates &amp; tasks{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                  (otherwise updates stay in your ticket chat)
                </span>
              </span>
            </label>
            <label className="checkbox-label" style={{ marginTop: '0.6rem' }}>
              <input
                type="checkbox"
                checked={Boolean(formData.smsNotificationsAuthorized)}
                onChange={e => set('smsNotificationsAuthorized', e.target.checked)}
              />
              <span>SMS/MMS text updates, calendar invites (.ics), &amp; file sharing</span>
            </label>
            {formData.smsNotificationsAuthorized && (
              <div className="sms-disclosure-box animate-fade-in">
                {SMS_CONSENT_DISCLOSURE_PORTAL}
              </div>
            )}
          </div>

          {formData.serviceType && (
            <>
              {isMobileSvc && (
                <div className="form-group animate-fade-in" style={{ maxWidth: '420px' }}>
                  <label className="form-label">Carrier Account PIN / Passcode</label>
                  <input type="text" className="form-input" placeholder="Required for porting/activation" value={formData.servicePin} onChange={e => set('servicePin', e.target.value)} />
                  <p className="helper-text">This is your carrier account PIN, not your phone screen lock code.</p>
                </div>
              )}

              {formData.serviceType === 'number-porting' && (() => {
                const portProviders = formData.portingType === 'Landline' ? LANDLINE_PROVIDER_OPTIONS : CARRIER_OPTIONS;
                const isCustomPortProvider = Boolean(formData.portingProvider) && !portProviders.includes(formData.portingProvider);
                return (
                <div className="animate-fade-in" style={{ background: 'rgba(15, 23, 42, 0.42)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', padding: '1.35rem', borderRadius: '14px', border: '1px solid rgba(226, 232, 240, 0.24)', boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.12)', marginBottom: '1.75rem' }}>
                  <h3 className="text-primary mb-4" style={{ fontSize: '1rem', fontWeight: 600 }}>Porting Information</h3>
                  <div className="form-grid" style={{ marginBottom: 0 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Number to Port</label>
                      <input type="tel" className="form-input" placeholder="(555) 555-5555" value={formData.portingNumber} onChange={e => set('portingNumber', formatPhone(e.target.value))} />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Type of Line</label>
                      <select className="form-input" value={formData.portingType} onChange={e => set('portingType', e.target.value)}>
                        <option value="Mobile">Mobile</option>
                        <option value="Landline">Landline / VOIP</option>
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Current Provider</label>
                      <select
                        className="form-input"
                        value={isCustomPortProvider ? 'Other' : (formData.portingProvider || '')}
                        onChange={e => set('portingProvider', e.target.value)}
                      >
                        <option value="">Select Provider...</option>
                        {portProviders.map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      {(formData.portingProvider === 'Other' || isCustomPortProvider) && (
                        <input
                          type="text"
                          className="form-input mt-2"
                          placeholder="Enter carrier / provider name"
                          value={formData.portingProvider === 'Other' ? '' : formData.portingProvider}
                          onChange={e => set('portingProvider', e.target.value)}
                        />
                      )}
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Is the service currently active?</label>
                      <div className="pill-radio-group">
                        {['Yes', 'No'].map(v => (
                          <button
                            key={v}
                            type="button"
                            className={`pill-radio-btn${formData.portingActive === v ? ' active' : ''}`}
                            onClick={() => set('portingActive', v)}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                );
              })()}

              {isConsulting && (
                <ClientObjectivesIntake
                  objectives={clientObjectives}
                  onChange={setClientObjectives}
                  required={true}
                />
              )}

              {isConsulting ? (
                <div className="consulting-devices-toggle-box animate-fade-in">
                  <label className="checkbox-label" style={{ marginBottom: includeDevices ? '1rem' : 0 }}>
                    <input
                      type="checkbox"
                      checked={includeDevices}
                      onChange={(e) => setIncludeDevices(e.target.checked)}
                    />
                    <span>
                      Are any devices (phone, tablet, computer) involved right now?{' '}
                      <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                        (Optional — check only if this involves specific hardware)
                      </span>
                    </span>
                  </label>
                  {includeDevices && (
                    <DeviceLineEditor
                      lines={auditData.lines}
                      onChange={(nextLines) => updateAudit('lines', nextLines)}
                      title="Devices Involved (Optional)"
                      subtitle="Core details shown by default; expand specs only if relevant."
                      compactMode={true}
                      showCellularFields={false}
                    />
                  )}
                </div>
              ) : (
                <DeviceLineEditor
                  lines={auditData.lines}
                  onChange={(nextLines) => updateAudit('lines', nextLines)}
                  title="Device Details"
                  subtitle="Only fields needed for your device type are shown — optional hardware specs are tucked away unless needed."
                  compactMode={true}
                  showCellularFields={isMobileSvc}
                />
              )}

              {/* ─── Unlock Eligibility ─── */}
              {showUnlockQuestion && (
                <div className="form-group animate-fade-in">
                  <label className="form-label">Is your device eligible for carrier unlock?</label>
                  <div className="pill-radio-group" role="radiogroup" aria-label="Unlock eligibility">
                    {['yes', 'no', 'unsure'].map(v => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={formData.eligibleForUnlock === v}
                        className={`pill-radio-btn${formData.eligibleForUnlock === v ? ' active' : ''}`}
                        onClick={() => set('eligibleForUnlock', v)}
                      >
                        {v === 'unsure' ? "I'm not sure" : v.charAt(0).toUpperCase() + v.slice(1)}
                      </button>
                    ))}
                  </div>
                  <p className="helper-text mt-2" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.5', marginTop: '0.5rem' }}>
                    💡 Phones are generally eligible for unlocking after 60 consecutive days of active service. Search for &quot;lock status&quot; in Settings to check.
                  </p>
                </div>
              )}

              {/* ─── Credentials (progressive disclosure) ─── */}
              {!needsCredentialsExpanded ? (
                <div className="conditional-toggle-card animate-fade-in">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <strong style={{ color: 'var(--text-main)', fontSize: '0.96rem', display: 'block' }}>
                        Device PINs or Account Logins (Optional)
                      </strong>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                        Only add if we will need a screen lock PIN, Apple/Google ID, or app login during service.
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="button secondary small-btn"
                        onClick={() => {
                          setShowCredentialsSection(true);
                          addCredential('Device screen lock PIN');
                        }}
                      >
                        <Plus size={15} /> Add Login / PIN
                      </button>
                      <button
                        type="button"
                        className="button secondary small-btn"
                        onClick={() => {
                          setShowCredentialsSection(true);
                          addCredential(FINANCIAL_CREDENTIAL_OPTION);
                        }}
                      >
                        <Plus size={15} /> Add Financial Account
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="credentials-section animate-fade-in">
                  <div className="credentials-header" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h2 className="form-section-title" style={{marginBottom: 0}}>Login &amp; Account Credentials</h2>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => addCredential('Device screen lock PIN')} className="button secondary small-btn">
                        <Plus size={16} /> Add Credential
                      </button>
                      <button type="button" onClick={() => addCredential(FINANCIAL_CREDENTIAL_OPTION)} className="button secondary small-btn">
                        <Plus size={16} /> Add Financial Account
                      </button>
                    </div>
                  </div>
                  <p className="helper-text">
                    Add only the screen lock PINs or account logins needed to complete this service.
                  </p>

                  {credentials.length === 0 && (
                    <div className="consulting-empty-creds">
                      No logins added yet — pick a suggestion below or click Add Credential.
                    </div>
                  )}
            
            {/* Suggested Credentials */}
            {(() => {
              const suggestions = getSuggestedCredentials();
              if (suggestions.length === 0) return null;
              return (
                <div style={{ marginBottom: '1.5rem' }}>
                  <p className="text-muted" style={{ fontSize: '0.85rem', marginBottom: '0.5rem', fontWeight: 600 }}>Suggested for this request:</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {suggestions.map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addCredential(s)}
                        style={{
                          background: 'rgba(249, 115, 22, 0.1)',
                          border: '1px solid rgba(249, 115, 22, 0.35)',
                          color: 'var(--warm-amber-ink)',
                          padding: '0.3rem 0.75rem',
                          borderRadius: '9999px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          transition: 'all 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.background = 'rgba(249, 115, 22, 0.18)';
                          e.target.style.transform = 'translateY(-1px)';
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.background = 'rgba(249, 115, 22, 0.1)';
                          e.target.style.transform = 'none';
                        }}
                      >
                        <Plus size={12} /> Add {s}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
            
            {credentials.map((cred, credIdx) => {
              const isFin = isFinancialCredential(cred);
              const isDomainEmail = !isFin && ['Google', 'Outlook', 'iCloud', 'Yahoo'].includes(cred.type);
              const isOther = !isFin && cred.type === 'Other';
              const isSecurityPin = !isFin && cred.type === 'Account security PIN';
              const hasMultipleDevices = auditData.lines.length > 1;

              return (
                <div key={cred.id} className="credential-row glass-panel" style={{
                  marginBottom: '1.25rem',
                  padding: '1.25rem',
                  borderRadius: '12px',
                  background: isFin ? 'rgba(5, 150, 105, 0.08)' : 'rgba(15, 23, 42, 0.36)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  border: isFin ? '1px solid rgba(16, 185, 129, 0.38)' : '1px solid rgba(226, 232, 240, 0.22)'
                }}>
                  <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-primary uppercase tracking-wider">Credential #{credIdx + 1}</span>
                      {isFin && (
                        <span className="cred-financial-badge">
                          Financial — {cred.financialSubType || 'Account'}
                        </span>
                      )}
                      {isDomainEmail && (
                        <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.1)', color: 'var(--command-blue-hover)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          {EMAIL_DOMAINS[cred.type]}
                        </span>
                      )}
                    </div>
                    {(isConsulting || credentials.length > 1) && (
                      <button type="button" onClick={() => removeCredential(cred.id)} className="text-red-400 hover:text-red-300 icon-button" title="Remove Credential">
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>

                  {isFin ? (
                    <div>
                      <div className="form-grid grid-cols-3" style={{ marginBottom: '0.85rem' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label text-xs">Credential Category</label>
                          <select
                            className="form-input text-sm"
                            value={FINANCIAL_CREDENTIAL_OPTION}
                            onChange={(e) => updateCredential(cred.id, 'type', e.target.value)}
                          >
                            {CREDENTIAL_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                        {hasMultipleDevices && (
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Applies to Device</label>
                            <select
                              className="form-input text-sm"
                              value={cred.targetDevice || 'all'}
                              onChange={(e) => updateCredential(cred.id, 'targetDevice', e.target.value)}
                            >
                              <option value="all">All Devices</option>
                              {auditData.lines.map((l, i) => (
                                <option key={l.id} value={`device-${i + 1}`}>
                                  Device #{i + 1}: {l.brand ? `${l.brand} ${l.model || ''}`.trim() : l.type || `Device ${i + 1}`}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                      <FinancialCredentialFields
                        value={cred}
                        onChange={(updated) => setCredentials((prev) => prev.map((x) => (x.id === cred.id ? { ...x, ...updated } : x)))}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="form-grid grid-cols-3">
                        {/* Dropdown in place of login text input */}
                        <div className="form-group">
                          <label className="form-label text-xs">Credential Type</label>
                          <select
                            className="form-input text-sm"
                            value={cred.type}
                            onChange={(e) => updateCredential(cred.id, 'type', e.target.value)}
                          >
                            {CREDENTIAL_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>

                        {/* If Account security PIN is selected: Account Name input */}
                        {isSecurityPin && (
                          <div className="form-group">
                            <label className="form-label text-xs">Account Name</label>
                            <input
                              type="text"
                              className="form-input text-sm"
                              list={`acct-suggest-${cred.id}`}
                              placeholder="e.g. Xfinity Mobile, Verizon, Bank"
                              value={cred.accountName || ''}
                              onChange={(e) => updateCredential(cred.id, 'accountName', e.target.value)}
                              required
                            />
                            <datalist id={`acct-suggest-${cred.id}`}>
                              {ACCOUNT_NAME_SUGGESTIONS.map((name) => (
                                <option key={name} value={name} />
                              ))}
                            </datalist>
                            <div className="quick-pick-chips">
                              {ACCOUNT_NAME_SUGGESTIONS.slice(0, 6).map((name) => (
                                <button
                                  key={name}
                                  type="button"
                                  className={`quick-pick-chip${cred.accountName === name ? ' active' : ''}`}
                                  onClick={() => updateCredential(cred.id, 'accountName', name)}
                                >
                                  {name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* If Other is selected: App / Service / Account Name */}
                        {isOther && (
                          <div className="form-group">
                            <label className="form-label text-xs">App / Service / Account</label>
                            <input
                              type="text"
                              className="form-input text-sm"
                              list={`other-acct-suggest-${cred.id}`}
                              placeholder="e.g. Xfinity Mobile, Apple ID, Wi-Fi"
                              value={cred.accountName || ''}
                              onChange={(e) => updateCredential(cred.id, 'accountName', e.target.value)}
                              required
                            />
                            <datalist id={`other-acct-suggest-${cred.id}`}>
                              {ACCOUNT_NAME_SUGGESTIONS.map((name) => (
                                <option key={name} value={name} />
                              ))}
                            </datalist>
                            <div className="quick-pick-chips">
                              {ACCOUNT_NAME_SUGGESTIONS.slice(0, 6).map((name) => (
                                <button
                                  key={name}
                                  type="button"
                                  className={`quick-pick-chip${cred.accountName === name ? ' active' : ''}`}
                                  onClick={() => updateCredential(cred.id, 'accountName', name)}
                                >
                                  {name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Username / Email field */}
                        {!isSecurityPin && (
                          <div className="form-group">
                            <label className="form-label text-xs">
                              {isDomainEmail ? `${cred.type} Email / Username` : 'Username / Login ID'}
                            </label>
                            <input
                              type="text"
                              className="form-input text-sm"
                              placeholder={isDomainEmail ? `username${EMAIL_DOMAINS[cred.type]}` : 'Username or Email'}
                              value={cred.username}
                              onChange={(e) => updateCredential(cred.id, 'username', e.target.value)}
                              required={!['Device screen lock PIN'].includes(cred.type)}
                            />
                          </div>
                        )}

                        {/* Password / PIN field */}
                        <div className="form-group">
                          <label className="form-label text-xs">
                            {cred.type.includes('PIN') ? 'PIN / Passcode' : 'Password / PIN'}
                          </label>
                          <input
                            type="text"
                            className="form-input text-sm monospace"
                            placeholder={cred.type.includes('PIN') ? 'Enter PIN/Passcode' : 'Password'}
                            value={cred.password}
                            onChange={(e) => updateCredential(cred.id, 'password', e.target.value)}
                            required
                          />
                        </div>

                        {/* Multi-device selector if more than 1 device exists */}
                        {hasMultipleDevices && (
                          <div className="form-group">
                            <label className="form-label text-xs">Applies to Device</label>
                            <select
                              className="form-input text-sm"
                              value={cred.targetDevice || 'all'}
                              onChange={(e) => updateCredential(cred.id, 'targetDevice', e.target.value)}
                            >
                              <option value="all">All Devices</option>
                              {auditData.lines.map((l, i) => (
                                <option key={l.id} value={`device-${i + 1}`}>
                                  Device #{i + 1}: {l.brand ? `${l.brand} ${l.model || ''}`.trim() : l.type || `Device ${i + 1}`}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Keep 2FA Checkbox */}
                      <div className="mt-2 pt-2" style={{ borderTop: '1px dashed rgba(200, 194, 184, 0.14)' }}>
                        <label className="checkbox-label" style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          <input 
                            type="checkbox" 
                            checked={cred.requires2FA || false} 
                            onChange={(e) => updateCredential(cred.id, 'requires2FA', e.target.checked)} 
                            style={{ width: '16px', height: '16px' }}
                          />
                          <span>This account requires Two-Factor Authentication (2FA)</span>
                        </label>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
              )}

              {/* ─── Combined Financial Assistance & Hardship Toggle ─── */}
              <div className="conditional-toggle-card animate-fade-in">
                <label className="checkbox-label" style={{ marginBottom: assistanceExpanded ? '1rem' : 0 }}>
                  <input
                    type="checkbox"
                    checked={assistanceExpanded}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setShowAssistance(next);
                      if (!next) {
                        setFormData(prev => ({
                          ...prev,
                          snapMedicaid: '',
                          hardshipFinancing: false,
                          hardshipDetails: '',
                        }));
                      }
                    }}
                  />
                  <span>
                    Do you receive public assistance (SNAP/Medicaid/WIC) or need hardship payment flexibility?{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                      (Optional discount &amp; payment plan screening)
                    </span>
                  </span>
                </label>

                {assistanceExpanded && (
                  <div className="animate-fade-in" style={{ borderTop: '1px solid rgba(226, 232, 240, 0.12)', paddingTop: '1rem' }}>
                    <div className="form-group">
                      <label className="form-label">Public assistance program (e.g. Medicaid, SNAP, WIC)?</label>
                      <div className="pill-radio-group" role="radiogroup" aria-label="Public assistance">
                        {[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }].map(opt => (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={formData.snapMedicaid === opt.value}
                            className={`pill-radio-btn${formData.snapMedicaid === opt.value ? ' active' : ''}`}
                            onClick={() => set('snapMedicaid', opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="form-group hardship-group" style={{ marginBottom: 0 }}>
                      <label className="checkbox-label">
                        <input type="checkbox" checked={formData.hardshipFinancing} onChange={e => set('hardshipFinancing', e.target.checked)} />
                        <span>I would like to request hardship financing for this service</span>
                      </label>
                      {formData.hardshipFinancing && (
                        <div className="hardship-details animate-fade-in">
                          <label className="form-label">Please briefly describe your situation (optional)</label>
                          <div className="quick-pick-chips" style={{ marginBottom: '0.45rem' }}>
                            {HARDSHIP_PRESET_CHIPS.map((chip) => {
                              const isIncluded = (formData.hardshipDetails || '').includes(chip);
                              return (
                                <button
                                  key={chip}
                                  type="button"
                                  className={`quick-pick-chip${isIncluded ? ' active' : ''}`}
                                  onClick={() => {
                                    if (isIncluded) return;
                                    const cur = String(formData.hardshipDetails || '').trim();
                                    set('hardshipDetails', cur ? `${cur}\n• ${chip}` : `• ${chip}`);
                                  }}
                                >
                                  {isIncluded ? '✓ ' : '+ '}{chip}
                                </button>
                              );
                            })}
                          </div>
                          <textarea className="form-input form-textarea" rows="3" placeholder="Any details that may help us accommodate your request..." value={formData.hardshipDetails} onChange={e => set('hardshipDetails', e.target.value)}></textarea>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ─── Audit Special Form ─── */}
          {formData.serviceType === 'cost-saving-audit' && (
            <div className="audit-section animate-fade-in">
              <h2 className="form-section-title">Cost-Saving Audit Questionnaire</h2>
              <div className="form-grid">
                <div className="form-group full-width">
                  <label className="form-label">Eligible for Subsidies? (Select all that apply)</label>
                  <div className="checkbox-grid">
                    {SUBSIDY_OPTIONS.map(opt => (
                      <label key={opt} className="checkbox-label">
                        <input type="checkbox" checked={auditData.subsidies.includes(opt)} onChange={() => toggleAuditList('subsidies', opt)} />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Current Mobile Provider</label>
                  <select
                    className="form-input"
                    value={auditData.currentProvider && !CARRIER_OPTIONS.includes(auditData.currentProvider) ? 'Other' : (auditData.currentProvider || '')}
                    onChange={e => updateAudit('currentProvider', e.target.value)}
                  >
                    <option value="">Select Provider...</option>
                    {CARRIER_OPTIONS.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  {(auditData.currentProvider === 'Other' || (auditData.currentProvider && !CARRIER_OPTIONS.includes(auditData.currentProvider))) && (
                    <input
                      type="text"
                      className="form-input mt-2"
                      placeholder="Specify mobile carrier"
                      value={auditData.currentProvider === 'Other' ? '' : auditData.currentProvider}
                      onChange={e => updateAudit('currentProvider', e.target.value)}
                    />
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Plan Type</label>
                  <div className="radio-group">
                    <label className="radio-option">
                      <input type="radio" checked={auditData.prePostPaid === 'Prepaid'} onChange={() => updateAudit('prePostPaid', 'Prepaid')} />
                      <span>Prepaid</span>
                    </label>
                    <label className="radio-option">
                      <input type="radio" checked={auditData.prePostPaid === 'Postpaid'} onChange={() => updateAudit('prePostPaid', 'Postpaid')} />
                      <span>Postpaid</span>
                    </label>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Number of Lines</label>
                  <select className="form-input" value={auditData.numLines || '1'} onChange={e => updateAudit('numLines', e.target.value)}>
                    {['1', '2', '3', '4', '5', '6+'].map(n => (
                      <option key={n} value={n}>{n} {n === '1' ? 'line' : 'lines'}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Contract Length / End Date</label>
                  <select className="form-input" value={auditData.contractLength || ''} onChange={e => updateAudit('contractLength', e.target.value)}>
                    <option value="">Select contract status...</option>
                    <option value="Month-to-Month / No Contract">Month-to-Month / No Contract</option>
                    <option value="Under 6 Months Left">Under 6 Months Left</option>
                    <option value="6–12 Months Left">6–12 Months Left</option>
                    <option value="12–24 Months Left">12–24 Months Left</option>
                    <option value="24–36 Months (Device Financing)">24–36 Months (Device Financing)</option>
                    <option value="Unsure">Unsure</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Current Service Plan/Price</label>
                  <select className="form-input" value={PLAN_PRICE_OPTIONS.includes(auditData.planPrice) ? auditData.planPrice : (auditData.planPrice ? 'Other' : '')} onChange={e => updateAudit('planPrice', e.target.value)}>
                    <option value="">Select monthly cost...</option>
                    {PLAN_PRICE_OPTIONS.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                  {(auditData.planPrice === 'Other' || (auditData.planPrice && !PLAN_PRICE_OPTIONS.includes(auditData.planPrice))) && (
                    <input
                      type="text"
                      className="form-input mt-2"
                      placeholder="Enter plan name / monthly price"
                      value={auditData.planPrice === 'Other' ? '' : auditData.planPrice}
                      onChange={e => updateAudit('planPrice', e.target.value)}
                    />
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Is Service Currently Active?</label>
                  <div className="radio-group">
                    <label className="radio-option">
                      <input type="radio" checked={auditData.isActive === 'Yes'} onChange={() => updateAudit('isActive', 'Yes')} />
                      <span>Yes</span>
                    </label>
                    <label className="radio-option">
                      <input type="radio" checked={auditData.isActive === 'No'} onChange={() => updateAudit('isActive', 'No')} />
                      <span>No</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group full-width">
                  <label className="form-label">What do you typically use your device for?</label>
                  <div className="checkbox-grid">
                    {USAGE_OPTIONS.map(opt => (
                      <label key={opt} className="checkbox-label">
                        <input type="checkbox" checked={auditData.usagePatterns.includes(opt)} onChange={() => toggleAuditList('usagePatterns', opt)} />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                  {auditData.usagePatterns.includes('Other (please describe)') && (
                    <input 
                      type="text" 
                      className="form-input mt-2 animate-fade-in" 
                      placeholder="Please describe..." 
                      value={auditData.otherUsage} 
                      onChange={e => updateAudit('otherUsage', e.target.value)} 
                    />
                  )}
                </div>

                 <div className="form-group">
                  <label className="form-label">Preferred Device Brand</label>
                  <select className="form-input" value={auditData.preferredBrand} onChange={e => updateAudit('preferredBrand', e.target.value)}>
                    <option value="">Select...</option>
                    <option value="Apple">Apple</option>
                    <option value="Samsung">Samsung</option>
                    <option value="Google">Google</option>
                    <option value="Other">Other</option>
                  </select>
                  {auditData.preferredBrand === 'Other' && (
                    <input 
                      type="text" 
                      className="form-input mt-2 animate-fade-in" 
                      placeholder="Specify brand..." 
                      value={auditData.otherBrand} 
                      onChange={e => updateAudit('otherBrand', e.target.value)} 
                    />
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Do you use a desktop/laptop?</label>
                  <select className="form-input" value={auditData.useComputer} onChange={e => updateAudit('useComputer', e.target.value)}>
                    <option value="">Select...</option>
                    <option value="Both">Both Desktop & Laptop</option>
                    <option value="Laptop">Laptop Only</option>
                    <option value="Desktop">Desktop Only</option>
                    <option value="No">Neither</option>
                  </select>
                </div>

                <div className="form-group full-width">
                  <label className="form-label">Subscriptions (Storage, Cloud, Premium Apps)</label>
                  <div className="checkbox-grid">
                    {SUBSCRIPTION_OPTIONS.map(opt => (
                      <label key={opt} className="checkbox-label">
                        <input type="checkbox" checked={auditData.subscriptions.includes(opt)} onChange={() => toggleAuditList('subscriptions', opt)} />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                  {auditData.subscriptions.includes('Other') && (
                    <input 
                      type="text" 
                      className="form-input mt-2 animate-fade-in" 
                      placeholder="Specify other subscriptions..." 
                      value={auditData.otherSubscription} 
                      onChange={e => updateAudit('otherSubscription', e.target.value)} 
                    />
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Are you a student?</label>
                  <div className="radio-group">
                    <label className="radio-option">
                      <input type="radio" checked={auditData.isStudent === 'Yes'} onChange={() => updateAudit('isStudent', 'Yes')} />
                      <span>Yes</span>
                    </label>
                    <label className="radio-option">
                      <input type="radio" checked={auditData.isStudent === 'No'} onChange={() => updateAudit('isStudent', 'No')} />
                      <span>No</span>
                    </label>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">State of Residence</label>
                  <select className="form-input" value={US_STATE_OPTIONS.includes(auditData.state) ? auditData.state : (auditData.state ? 'Other US State' : '')} onChange={e => updateAudit('state', e.target.value)}>
                    <option value="">Select state...</option>
                    {US_STATE_OPTIONS.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Household Size</label>
                  <select className="form-input" value={auditData.householdSize || '1'} onChange={e => updateAudit('householdSize', e.target.value)}>
                    {['1', '2', '3', '4', '5', '6', '7+'].map(n => (
                      <option key={n} value={n}>{n} {n === '1' ? 'person' : 'people'}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Veteran / Military Status?</label>
                  <select className="form-input" value={auditData.veteranStatus} onChange={e => updateAudit('veteranStatus', e.target.value)}>
                    <option value="No">No</option>
                    <option value="Veteran">Veteran</option>
                    <option value="Active Duty">Active Duty</option>
                    <option value="Dependent">Military Dependent</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="form-group" style={{marginTop: '1.75rem'}}>
            <label className="form-label">Additional Notes</label>
            <div className="quick-pick-chips" style={{ marginBottom: '0.55rem' }}>
              {[
                'Slow performance / cleanup',
                'Wi-Fi or internet issue',
                'Transfer data to new device',
                'Switch phone carrier / lower bill',
                'Account or password help',
                'Email / app setup',
              ].map((chip) => {
                const isIncluded = (formData.notes || '').includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    className={`quick-pick-chip${isIncluded ? ' active' : ''}`}
                    onClick={() => {
                      if (isIncluded) return;
                      const current = (formData.notes || '').trim();
                      set('notes', current ? `${current}\n• ${chip}` : `• ${chip}`);
                    }}
                  >
                    {isIncluded ? '✓ ' : '+ '}{chip}
                  </button>
                );
              })}
            </div>
            <textarea className="form-input form-textarea" rows="3" placeholder="Any specific issues, damages, or context..." value={formData.notes} onChange={e => set('notes', e.target.value)}></textarea>
          </div>

          <div className="form-actions">
            <button type="submit" className="button submit-button w-full" disabled={submitting}>
              {submitting ? 'Saving…' : 'Submit Intake Form'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
