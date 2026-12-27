import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  insertQuote,
  lookupByCode,
  fetchClientProfileByEmail,
  syncDevicesToClientProfile,
  BACKEND_NOT_CONFIGURED,
} from '../api/data';
import { LookupResultCard } from './SuccessPage';
import { isSupabaseConfigured, getSupabase } from '../lib/supabase';
import { formatPhone } from '../lib/formatPhone';
import { normalizePhoneE164, SMS_CONSENT_DISCLOSURE_PORTAL } from '../lib/smsUtils';
import { generateTicketCode } from '../lib/ticketCode';
import { serviceCategories } from '../lib/services';
import { useAuth } from '../context/AuthContext.jsx';
import DeviceLineEditor from '../components/DeviceLineEditor';
import ClientObjectivesIntake from '../components/ClientObjectivesIntake';
import {
  isConsultingService,
  createClientObjectiveDraft,
  convertClientDraftsToObjectives,
  formatObjectivesSummaryText,
} from '../lib/consultingSchema';
import {
  LANDLINE_PROVIDER_OPTIONS,
  LOCAL_TOWN_PRESETS,
  HARDSHIP_PRESET_CHIPS,
  createInitialDeviceLine,
  normalizeDeviceLine,
  extractChildList,
  formatDeviceLineSummaryText,
  isMobileDeviceType,
} from '../lib/deviceSchema';
import './QuoteRequest.css';

export default function QuoteRequest() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [deviceLines, setDeviceLines] = useState([createInitialDeviceLine('Smartphone')]);
  const [clientObjectives, setClientObjectives] = useState([createClientObjectiveDraft()]);
  const [includeDevices, setIncludeDevices] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [showAssistance, setShowAssistance] = useState(false);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    service: '',
    requestType: 'price_quote',
    priority: 'Normal',
    preferredContact: 'Email',
    snapMedicaid: '',
    hardshipFinancing: false,
    hardshipDetails: '',
    emailNotificationsAuthorized: false,
    smsNotificationsAuthorized: false,
    description: '',
    landlineProvider: '',
    eligibleForUnlock: '',
    address: '',
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const serviceParam = params.get('service');
    if (serviceParam) {
      setFormData(prev => ({ ...prev, service: serviceParam }));
    }
  }, [location]);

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
          setDeviceLines((prev) => {
            const firstEmpty =
              prev.length === 1 &&
              !prev[0].brand &&
              !prev[0].model &&
              !prev[0].imei &&
              !prev[0].cpu;
            return firstEmpty ? profile.devices.map((d, i) => normalizeDeviceLine(d, i)) : prev;
          });
          setIncludeDevices(true);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.email]);

  const set = (field, value) => setFormData(prev => ({ ...prev, [field]: value }));

  const isConsulting = isConsultingService(formData.service);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!isSupabaseConfigured()) {
      setSubmitError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }
    setSubmitting(true);
    try {
      const ticketCode = generateTicketCode();
      const hasDevices = includeDevices;
      const effectiveLines = hasDevices ? deviceLines : [];
      const primaryLine = effectiveLines[0] || {};
      const childInfo = extractChildList(effectiveLines);
      const hasAnyDeviceDetail = hasDevices && effectiveLines.some(
        (l) => l.brand || l.model || l.cpu || l.ram || l.storage || l.imei || l.provider || l.managed === 'Parental'
      );
      const normalizedObjectives = isConsulting
        ? convertClientDraftsToObjectives(clientObjectives)
        : [];

      let finalDescription = formData.description || '';
      if (normalizedObjectives.length > 0) {
        finalDescription +=
          (finalDescription ? '\n\n' : '') +
          '--- Client Goals / Objectives ---\n' +
          formatObjectivesSummaryText(normalizedObjectives, []);
      }
      if (formData.landlineProvider) {
        finalDescription += `${finalDescription ? '\n\n' : ''}--- Landline Service Details ---\nLandline Provider: ${formData.landlineProvider}`;
      }
      if (hasAnyDeviceDetail) {
        finalDescription += `${finalDescription ? '\n\n' : ''}--- Per-Line Device & Service Details ---\n${effectiveLines.map((l, idx) => formatDeviceLineSummaryText(l, idx)).join('\n')}`;
      }
      if (!finalDescription.trim()) {
        finalDescription = `Request for ${formData.service || 'General Information'}`;
      }

      await insertQuote({
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        address: formData.address ? formData.address.trim() : null,
        service: formData.service,
        request_type: formData.requestType,
        device_type: hasDevices ? (primaryLine.type || null) : 'None / Consulting',
        brand: hasDevices ? (primaryLine.brand || null) : null,
        model: hasDevices ? (primaryLine.model || null) : null,
        os: hasDevices ? (primaryLine.os || null) : null,
        priority: formData.priority,
        preferred_contact: formData.preferredContact,
        snap_medicaid: formData.snapMedicaid,
        hardship_financing: formData.hardshipFinancing,
        hardship_details: formData.hardshipDetails || null,
        description: finalDescription,
        eligible_for_unlock: hasDevices && effectiveLines.some((l) => isMobileDeviceType(l.type)) && formData.eligibleForUnlock === 'yes',
        ticket_code: ticketCode,
        intake: {
          hasDevices,
          lines: effectiveLines,
          childInfo,
          landlineProvider: formData.landlineProvider || null,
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
        },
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
          // non-fatal
        }
      }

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

      navigate('/success', { state: { ticketCode, type: 'info_request' } });
    } catch (err) {
      const msg =
        err?.code === BACKEND_NOT_CONFIGURED
          ? 'Supabase is not configured.'
          : err?.message || 'Could not submit request.';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isMobileSvc = ['switch-carriers', 'psim-esim-install', 'activate-mobile', 'carrier-unlocking', 'number-porting', 'landline-to-mobile'].includes(formData.service);
  const showUnlockQuestion =
    formData.requestType === 'price_quote' &&
    includeDevices &&
    (formData.service === 'carrier-unlocking' || formData.service === 'switch-carriers') &&
    deviceLines.some((l) => isMobileDeviceType(l.type));
  const assistanceExpanded =
    showAssistance ||
    formData.snapMedicaid === 'yes' ||
    Boolean(formData.hardshipFinancing);

  const handleServiceChange = (nextService) => {
    set('service', nextService);
    if (
      formData.requestType === 'price_quote' &&
      nextService &&
      !isConsultingService(nextService) &&
      nextService !== 'other'
    ) {
      setIncludeDevices(true);
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    if (!isSupabaseConfigured()) {
      setLookupError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }
    setLookupError('');
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const result = await lookupByCode(lookupCode);
      if (!result) {
        setLookupError('No request found with that ticket code. Please verify and try again.');
      } else {
        setLookupResult(result);
      }
    } catch (err) {
      setLookupError(err.message || 'Ticket lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="quote-page page-container animate-fade-in">
      <div className="quote-header">
        <span className="page-eyebrow">01 // Information &amp; Estimates</span>
        <h2 className="form-title">Request Information</h2>
        <p className="form-subtitle">
          Choose what you need below and we&apos;ll show only the relevant fields.
        </p>
      </div>

      <div
        className="quote-form-container glass-panel"
        style={{
          maxWidth: formData.requestType === 'status_update' && lookupResult ? '960px' : undefined,
          transition: 'max-width 0.28s ease',
        }}
      >
        <div className="segmented-tabs" role="tablist" aria-label="Request mode">
          {[
            { id: 'price_quote', label: 'Custom Quote' },
            { id: 'general_info', label: 'General Question' },
            { id: 'status_update', label: 'Check Ticket Status' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={formData.requestType === tab.id}
              className={`segmented-tab-btn${formData.requestType === tab.id ? ' active' : ''}`}
              onClick={() => {
                set('requestType', tab.id);
                setSubmitError('');
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {formData.requestType === 'status_update' ? (
          <div className="animate-fade-in">
            <h3 className="form-section-title" style={{ marginTop: 0 }}>Track Your Ticket Status</h3>
            <p className="helper-text" style={{ marginBottom: '1.25rem' }}>
              Enter your 8-character ticket code (e.g. <span style={{ fontFamily: 'var(--font-mono)' }}>AB12-CD34</span>) to view live progress immediately without filling out a form.
            </p>
            <form onSubmit={handleLookup} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: '1 1 240px', fontFamily: 'var(--font-mono)', textTransform: 'uppercase' }}
                placeholder="Enter Ticket Code (e.g. 6SP-XXXX)"
                value={lookupCode}
                onChange={e => setLookupCode(e.target.value)}
                required
              />
              <button type="submit" className="button" disabled={lookupLoading}>
                {lookupLoading ? 'Checking...' : 'Check Status'}
              </button>
            </form>

            {lookupError && (
              <p className="form-error" style={{ marginTop: '1rem', color: '#FCA5A5' }}>
                {lookupError}
              </p>
            )}

            {lookupResult && (
              <div style={{ marginTop: '1.5rem' }}>
                <LookupResultCard lookupResult={lookupResult} />
              </div>
            )}

            <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid rgba(226, 232, 240, 0.12)' }}>
              <button
                type="button"
                className="conditional-inline-toggle"
                onClick={() => set('requestType', 'general_info')}
              >
                Don&apos;t have your ticket code? Send us a message instead →
              </button>
            </div>
          </div>
        ) : (
        <>
        {submitError && (
          <p className="form-error" style={{ marginBottom: '1rem', color: '#FCA5A5' }}>
            {submitError}
          </p>
        )}
        <form onSubmit={handleSubmit} className="quote-form">
          {/* ─── Compact Contact Row ─── */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input
                type="text"
                className="form-input"
                required
                value={formData.name}
                onChange={e => set('name', e.target.value)}
                placeholder="John Doe"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number *</label>
              <input
                type="tel"
                className="form-input"
                required
                value={formData.phone}
                onChange={e => set('phone', formatPhone(e.target.value))}
                placeholder="(555) 555-5555"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input
                type="email"
                className="form-input"
                required
                value={formData.email}
                onChange={e => set('email', e.target.value)}
                placeholder="john@example.com"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Preferred Contact Method</label>
              <select className="form-input" value={formData.preferredContact} onChange={e => set('preferredContact', e.target.value)}>
                <option value="Email">Email</option>
                <option value="Phone">Phone Call</option>
                <option value="Text">Text Message</option>
              </select>
            </div>
          </div>

          {/* ─── Conditional Service Address ─── */}
          <div className="form-group" style={{ marginTop: '-0.25rem' }}>
            <button
              type="button"
              className="conditional-inline-toggle"
              onClick={() => setShowAddress(prev => !prev)}
            >
              {showAddress || formData.address
                ? '− Hide service address'
                : '+ Add service address (only needed for in-home visits)'}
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
                  value={formData.address}
                  onChange={e => set('address', e.target.value)}
                  placeholder="Street number + pick town above (e.g. 123 Main St, Confluence, PA 15424)"
                />
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={Boolean(formData.emailNotificationsAuthorized)}
                onChange={e => set('emailNotificationsAuthorized', e.target.checked)}
              />
              <span>
                Email updates for this request{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                  (default is in-ticket chat)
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

          {/* ─── Service Selection ─── */}
          <div className="form-group">
            <label className="form-label">
              {formData.requestType === 'price_quote' ? 'Service Needed' : 'Related Service (Optional)'}
            </label>
            <select
              className="form-input"
              value={formData.service}
              onChange={e => handleServiceChange(e.target.value)}
            >
              <option value="">Choose a service (optional)...</option>
              {serviceCategories.map((cat) => (
                <optgroup key={cat.name} label={cat.name}>
                  {cat.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}{item.price ? ` — ${item.price}` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value="landline-to-mobile">Landline to Mobile Porting — $30</option>
              <option value="other">Other / Custom</option>
            </select>
          </div>

          {formData.service === 'landline-to-mobile' && (
            <div className="form-group animate-fade-in">
              <label className="form-label">Current Landline Provider</label>
              <input
                type="text"
                className="form-input"
                list="landline-provider-options"
                placeholder="e.g. Xfinity, Frontier, Armstrong"
                value={formData.landlineProvider}
                onChange={e => set('landlineProvider', e.target.value)}
              />
              <datalist id="landline-provider-options">
                {LANDLINE_PROVIDER_OPTIONS.map(p => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <div className="quick-pick-chips">
                {LANDLINE_PROVIDER_OPTIONS.slice(0, 6).map(p => (
                  <button
                    key={p}
                    type="button"
                    className={`quick-pick-chip${formData.landlineProvider === p ? ' active' : ''}`}
                    onClick={() => set('landlineProvider', p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {formData.requestType === 'price_quote' && isConsulting && (
            <ClientObjectivesIntake
              objectives={clientObjectives}
              onChange={setClientObjectives}
              required={false}
            />
          )}

          {/* ─── Progressive Device Details ─── */}
          <div className="conditional-toggle-card animate-fade-in">
            <label className="checkbox-label" style={{ marginBottom: includeDevices ? '1rem' : 0 }}>
              <input
                type="checkbox"
                checked={includeDevices}
                onChange={(e) => setIncludeDevices(e.target.checked)}
              />
              <span>
                Include specific device details?{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                  (Optional — add phone, computer, or network gear if it helps us estimate)
                </span>
              </span>
            </label>
            {includeDevices && (
              <DeviceLineEditor
                lines={deviceLines}
                onChange={setDeviceLines}
                title="Device & Line Details"
                subtitle="Only core fields are shown by default — optional specs open on demand."
                compactMode={true}
                showCellularFields={isMobileSvc}
              />
            )}
          </div>

          {/* ─── Unlock Eligibility (Carrier Unlock / Switch mobile only) ─── */}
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
              <p className="helper-text mt-2" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                💡 Phones are generally eligible for unlocking after 60 consecutive days of active service. Search for &quot;lock status&quot; in Settings to check.
              </p>
            </div>
          )}

          {formData.requestType === 'price_quote' && (
            <>
              {/* ─── Priority ─── */}
              <div className="form-group">
                <label className="form-label">Priority Level</label>
                <div className="pill-radio-group" role="radiogroup" aria-label="Priority level">
                  {[
                    { value: 'Low', label: 'Low / No Rush' },
                    { value: 'Normal', label: 'Normal' },
                    { value: 'High', label: 'High / Urgent' },
                  ].map(p => (
                    <button
                      key={p.value}
                      type="button"
                      role="radio"
                      aria-checked={formData.priority === p.value || (p.value === 'High' && formData.priority === 'Urgent')}
                      className={`pill-radio-btn${formData.priority === p.value || (p.value === 'High' && formData.priority === 'Urgent') ? ' active' : ''}`}
                      onClick={() => set('priority', p.value)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* ─── Combined Assistance & Hardship Toggle ─── */}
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
                    Public assistance (SNAP / Medicaid) or hardship payment flexibility?{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                      (Optional discount &amp; payment plan screening)
                    </span>
                  </span>
                </label>

                {assistanceExpanded && (
                  <div className="animate-fade-in" style={{ borderTop: '1px solid rgba(226, 232, 240, 0.12)', paddingTop: '1rem' }}>
                    <div className="form-group">
                      <label className="form-label">Do you currently receive SNAP or Medicaid benefits?</label>
                      <div className="pill-radio-group" role="radiogroup" aria-label="SNAP or Medicaid benefits">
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
                          <textarea className="form-input quote-textarea" rows="3" placeholder="Any details that may help us accommodate your request..." value={formData.hardshipDetails} onChange={e => set('hardshipDetails', e.target.value)}></textarea>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ─── Description ─── */}
          <div className="form-group">
            <label className="form-label">
              {formData.requestType === 'general_info' ? 'Your Question *' : 'Detailed Request / Issue Description'}
            </label>
            <div className="quick-pick-chips" style={{ marginBottom: '0.55rem' }}>
              {(formData.requestType === 'general_info'
                ? [
                    'Cost & turnaround estimate',
                    'Is my phone eligible to switch carriers?',
                    'Lower my monthly mobile/internet bill',
                    'Recommend a new phone or laptop',
                    'Do you offer in-home visits?',
                  ]
                : [
                    'Need a quote for device setup',
                    'Help switching phone carriers',
                    'Slow computer / Wi-Fi issue',
                    'Lower my monthly bills',
                    'Transfer data to a new device',
                  ]
              ).map((chip) => {
                const isIncluded = (formData.description || '').includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    className={`quick-pick-chip${isIncluded ? ' active' : ''}`}
                    onClick={() => {
                      if (isIncluded) return;
                      const current = (formData.description || '').trim();
                      set('description', current ? `${current}\n• ${chip}` : `• ${chip}`);
                    }}
                  >
                    {isIncluded ? '✓ ' : '+ '}{chip}
                  </button>
                );
              })}
            </div>
            <textarea
              className="form-input quote-textarea"
              rows="4"
              required={formData.requestType === 'general_info'}
              placeholder={
                formData.requestType === 'general_info'
                  ? 'Ask us anything about repairs, plans, hardware recommendations, or compatibility...'
                  : "Please describe what you're looking for or what issue you're having..."
              }
              value={formData.description}
              onChange={e => set('description', e.target.value)}
            ></textarea>
          </div>

          <button type="submit" className="button submit-button w-full mt-4" disabled={submitting}>
            {submitting
              ? 'Sending Request...'
              : formData.requestType === 'general_info'
                ? 'Send Question'
                : 'Request Custom Quote'}
          </button>
        </form>
        </>
        )}
      </div>
    </div>
  );
}
