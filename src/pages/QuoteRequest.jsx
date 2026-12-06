import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  insertQuote,
  fetchClientProfileByEmail,
  syncDevicesToClientProfile,
  BACKEND_NOT_CONFIGURED,
} from '../api/data';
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
      const hasDevices = !isConsulting || includeDevices;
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

  const showUnlockQuestion =
    (!isConsulting || includeDevices) &&
    deviceLines.some((l) => isMobileDeviceType(l.type));

  return (
    <div className="quote-page page-container animate-fade-in">
      <div className="quote-header">
        <h2 className="form-title">Request Information</h2>
        <p className="form-subtitle">
          Tell us what you need and we'll get back to you with the right info or a custom quote.
        </p>
      </div>

      <div className="quote-form-container glass-panel">
        {submitError && (
          <p className="form-error" style={{ marginBottom: '1rem', color: '#fca5a5' }}>
            {submitError}
          </p>
        )}
        <form onSubmit={handleSubmit} className="quote-form">
          {/* ─── Row 1: Name + Request Type ─── */}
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
              <label className="form-label">Request Type</label>
              <select
                className="form-input"
                value={formData.requestType}
                onChange={e => set('requestType', e.target.value)}
              >
                <option value="price_quote">Custom Quote</option>
                <option value="general_info">General Repair Question</option>
                <option value="status_update">Check Ticket Status</option>
              </select>
            </div>
          </div>

          {/* ─── Row 2: Email + Phone ─── */}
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

          {/* ─── Address Row ─── */}
          <div className="form-row">
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">Address / Location <span style={{fontWeight:400,color:'var(--text-muted)',fontSize:'0.85em'}}>(optional)</span></label>
              <input
                type="text"
                className="form-input"
                value={formData.address}
                onChange={e => set('address', e.target.value)}
                placeholder="e.g. 123 Main St, Confluence, PA 15424"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={Boolean(formData.emailNotificationsAuthorized)}
                onChange={e => set('emailNotificationsAuthorized', e.target.checked)}
              />
              <span>
                Authorize email notifications for updates, assigned tasks, and required resources{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                  (default is in-ticket chat)
                </span>
              </span>
            </label>
            <label className="checkbox-label" style={{ marginTop: '0.65rem' }}>
              <input
                type="checkbox"
                checked={Boolean(formData.smsNotificationsAuthorized)}
                onChange={e => set('smsNotificationsAuthorized', e.target.checked)}
              />
              <span>
                Authorize SMS/MMS text updates, calendar invites (.ics), and file sharing to my phone number{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.82em', display: 'block', marginTop: '0.2rem' }}>
                  {SMS_CONSENT_DISCLOSURE_PORTAL}
                </span>
              </span>
            </label>
          </div>

          {/* ─── Row 3: Service Type + Preferred Contact ─── */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Service Type</label>
              <select
                className="form-input"
                value={formData.service}
                onChange={e => set('service', e.target.value)}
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
            <div className="form-group">
              <label className="form-label">Preferred Contact Method</label>
              <select className="form-input" value={formData.preferredContact} onChange={e => set('preferredContact', e.target.value)}>
                <option value="Email">Email</option>
                <option value="Phone">Phone Call</option>
                <option value="Text">Text Message</option>
              </select>
            </div>
          </div>

          {formData.service === 'landline-to-mobile' && (
            <div className="form-row mt-2">
              <div className="form-group">
                <label className="form-label">Current Landline Provider</label>
                <input type="text" className="form-input" placeholder="e.g. Frontier, Xfinity" value={formData.landlineProvider} onChange={e => set('landlineProvider', e.target.value)} />
              </div>
            </div>
          )}

          {isConsulting && (
            <ClientObjectivesIntake
              objectives={clientObjectives}
              onChange={setClientObjectives}
              required={false}
            />
          )}

          {/* ─── Device Details (Dynamic by Device Type) ─── */}
          {isConsulting ? (
            <div className="consulting-devices-toggle-box mt-4 mb-4 animate-fade-in">
              <label className="checkbox-label" style={{ marginBottom: includeDevices ? '1rem' : 0 }}>
                <input
                  type="checkbox"
                  checked={includeDevices}
                  onChange={(e) => setIncludeDevices(e.target.checked)}
                />
                <span>
                  Are any devices (phone, tablet, computer) involved right now?{' '}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85em' }}>
                    (Optional — leave unchecked if not applicable)
                  </span>
                </span>
              </label>
              {includeDevices && (
                <DeviceLineEditor
                  lines={deviceLines}
                  onChange={setDeviceLines}
                  title="Device & Line Details (Optional)"
                  subtitle="Fields adapt automatically based on device type (mobile IMEI/ICCID vs. computer CPU/GPU/RAM/drives/ports/networking)."
                />
              )}
            </div>
          ) : (
            <div className="device-info-section mt-4 mb-4">
              <DeviceLineEditor
                lines={deviceLines}
                onChange={setDeviceLines}
                title="Device & Line Details (Optional)"
                subtitle="Fields adapt automatically based on device type (mobile IMEI/ICCID vs. computer CPU/GPU/RAM/drives/ports/networking)."
              />
            </div>
          )}

          {/* ─── Unlock Eligibility (Smartphones/Tablets only) ─── */}
          {showUnlockQuestion && (
            <div className="form-group animate-fade-in">
              <label className="form-label">Is your device eligible for carrier unlock?</label>
              <div className="radio-group">
                {['yes', 'no', 'unsure'].map(v => (
                  <label key={v} className="radio-option">
                    <input
                      type="radio"
                      name="eligibleForUnlock"
                      value={v}
                      checked={formData.eligibleForUnlock === v}
                      onChange={e => set('eligibleForUnlock', e.target.value)}
                    />
                    <span className="capitalize">{v === 'unsure' ? "I'm not sure" : v.charAt(0).toUpperCase() + v.slice(1)}</span>
                  </label>
                ))}
              </div>
              <p className="helper-text mt-2" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                💡 Phones are generally eligible for unlocking after 60 consecutive days of service. The phone must currently have an active service plan. Search for "lock status" in your phone's Settings app to check.
              </p>
            </div>
          )}

          {/* ─── Priority ─── */}
          <div className="form-group">
            <label className="form-label">Priority Level</label>
            <div className="radio-group">
              {['Low', 'Normal', 'High', 'Urgent'].map(p => (
                <label key={p} className="radio-option">
                  <input type="radio" name="priority" value={p} checked={formData.priority === p} onChange={e => set('priority', e.target.value)} />
                  <span>{p}</span>
                </label>
              ))}
            </div>
          </div>

          {/* ─── SNAP / Medicaid ─── */}
          <div className="form-group">
            <label className="form-label">Do you currently receive SNAP or Medicaid benefits?</label>
            <div className="radio-group">
              <label className="radio-option">
                <input type="radio" name="snapMedicaid" value="yes" checked={formData.snapMedicaid === 'yes'} onChange={e => set('snapMedicaid', e.target.value)} />
                <span>Yes</span>
              </label>
              <label className="radio-option">
                <input type="radio" name="snapMedicaid" value="no" checked={formData.snapMedicaid === 'no'} onChange={e => set('snapMedicaid', e.target.value)} />
                <span>No</span>
              </label>
            </div>
          </div>

          {/* ─── Hardship Financing ─── */}
          <div className="form-group hardship-group">
            <label className="checkbox-label">
              <input type="checkbox" checked={formData.hardshipFinancing} onChange={e => set('hardshipFinancing', e.target.checked)} />
              <span>I would like to request hardship financing for this service</span>
            </label>
            {formData.hardshipFinancing && (
              <div className="hardship-details animate-fade-in">
                <label className="form-label">Please briefly describe your situation (optional)</label>
                <textarea className="form-input quote-textarea" rows="3" placeholder="Any details that may help us accommodate your request..." value={formData.hardshipDetails} onChange={e => set('hardshipDetails', e.target.value)}></textarea>
              </div>
            )}
          </div>

          {/* ─── Description ─── */}
          <div className="form-group">
            <label className="form-label">Detailed Request / Issue Description</label>
            <textarea
              className="form-input quote-textarea"
              rows="5"
              placeholder="Please describe what you're looking for or what issue you're having..."
              value={formData.description}
              onChange={e => set('description', e.target.value)}
            ></textarea>
          </div>

          <button type="submit" className="button submit-button w-full mt-4" disabled={submitting}>
            {submitting ? 'Sending Request...' : 'Send Information Request'}
          </button>
        </form>
      </div>
    </div>
  );
}
