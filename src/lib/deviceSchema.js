export const DEVICE_TYPES = ['Smartphone', 'Tablet', 'Laptop', 'Desktop', 'Other'];

export const CARRIER_OPTIONS = [
  'StraightTalk',
  'TracFone',
  'Total Wireless',
  'Verizon',
  'AT&T',
  'US Mobile',
  'Cricket',
  'Visible',
  'T-Mobile',
  'Other',
];

export const MANAGED_OPTIONS = [
  { value: 'No', label: 'No (Personal)' },
  { value: 'Work', label: 'Work Managed' },
  { value: 'School', label: 'School Managed' },
  { value: 'Parental', label: 'Parental Managed (Child)' },
];

export function isMobileDeviceType(type) {
  return type === 'Smartphone' || type === 'Tablet';
}

export function isComputerDeviceType(type) {
  return type === 'Laptop' || type === 'Desktop';
}

export function createInitialDeviceLine(type = 'Smartphone') {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    brand: '',
    model: '',
    os: '',
    serialNumber: '',
    managed: 'No',
    childName: '',
    childDob: '',
    childEmail: '',
    // Mobile / cellular fields
    provider: '',
    otherProvider: '',
    lockStatus: '',
    onPaymentPlan: '',
    amountOwed: '',
    upgradeEligible: '',
    imei: '',
    imei2: '',
    iccid: '',
    iccid2: '',
    simType: '',
    planType: 'Prepaid',
    planName: '',
    dataAllowance: '',
    planPrice: '',
    serviceStatus: 'Active',
    phoneNumber: '',
    hasServicePin: false,
    hasSimKit: false,
    servicePin: '',
    servicePinPlan: '',
    servicePinPrice: '',
    servicePinProvider: '',
    // Computer / hardware fields
    cpu: '',
    gpu: '',
    ram: '',
    storage: '',
    ports: '',
    networking: '',
    hardwareNotes: '',
  };
}

export function normalizeDeviceLine(raw = {}, idx = 0) {
  const base = createInitialDeviceLine(raw.type || 'Smartphone');
  const resolvedProvider =
    raw.provider === 'Other' ? (raw.otherProvider || 'Other') : (raw.provider || '');
  return {
    ...base,
    ...raw,
    id: raw.id || `dev_${idx + 1}_${Date.now()}`,
    type: raw.type || base.type,
    provider: resolvedProvider,
  };
}

export function calculateAgeFromDob(dob) {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const m = today.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 && age < 130 ? age : null;
}

export function extractChildList(lines = [], explicitChildInfo = []) {
  const map = new Map();

  const addEntry = (entry) => {
    if (!entry) return;
    const name = String(entry.name || entry.childName || '').trim();
    const dob = String(entry.dob || entry.childDob || '').trim();
    const email = String(entry.email || entry.childEmail || '').trim();
    const deviceLabel = String(entry.deviceLabel || '').trim();
    if (!name && !dob && !email) return;
    const key = `${name.toLowerCase()}|${dob}|${email.toLowerCase()}`;
    if (!map.has(key)) {
      map.set(key, { name, dob, email, deviceLabel });
    } else {
      const existing = map.get(key);
      map.set(key, {
        name: existing.name || name,
        dob: existing.dob || dob,
        email: existing.email || email,
        deviceLabel: existing.deviceLabel || deviceLabel,
      });
    }
  };

  (Array.isArray(explicitChildInfo) ? explicitChildInfo : []).forEach(addEntry);

  (Array.isArray(lines) ? lines : []).forEach((line, idx) => {
    if (line.managed === 'Parental' || line.childName || line.childDob || line.childEmail) {
      const devLabel = [line.brand, line.model].filter(Boolean).join(' ') || line.type || `Device #${idx + 1}`;
      addEntry({
        name: line.childName,
        dob: line.childDob,
        email: line.childEmail,
        deviceLabel: devLabel,
      });
    }
  });

  return Array.from(map.values());
}

export function mergeDeviceLists(existing = [], incoming = []) {
  const result = (Array.isArray(existing) ? existing : []).map((d, i) => normalizeDeviceLine(d, i));

  (Array.isArray(incoming) ? incoming : []).forEach((incRaw, i) => {
    const inc = normalizeDeviceLine(incRaw, i);
    const hasContent =
      inc.brand || inc.model || inc.imei || inc.iccid || inc.serialNumber ||
      inc.phoneNumber || inc.cpu || inc.ram || inc.storage || inc.os;
    if (!hasContent) return;

    const idx = result.findIndex((ex) => {
      if (ex.id && inc.id && String(ex.id) === String(inc.id)) return true;
      if (ex.imei && inc.imei && ex.imei.trim() === inc.imei.trim()) return true;
      if (ex.serialNumber && inc.serialNumber && ex.serialNumber.trim().toLowerCase() === inc.serialNumber.trim().toLowerCase()) return true;
      const sameSig =
        (ex.type || '').toLowerCase() === (inc.type || '').toLowerCase() &&
        (ex.brand || '').trim().toLowerCase() === (inc.brand || '').trim().toLowerCase() &&
        (ex.model || '').trim().toLowerCase() === (inc.model || '').trim().toLowerCase() &&
        ((ex.phoneNumber || '').trim() === (inc.phoneNumber || '').trim());
      return Boolean((inc.brand || inc.model) && sameSig);
    });

    if (idx === -1) {
      result.push(inc);
    } else {
      const merged = { ...result[idx] };
      Object.keys(inc).forEach((k) => {
        if (k === 'id') return;
        const val = inc[k];
        if (val !== undefined && val !== null && val !== '') {
          merged[k] = val;
        }
      });
      result[idx] = merged;
    }
  });

  return result;
}

export function formatDeviceLineSummaryText(line, idx = 0) {
  const providerDisp =
    line.provider === 'Other' ? (line.otherProvider || 'Other') : (line.provider || 'N/A');
  const title = `Line ${idx + 1}: ${line.brand || ''} ${line.model || ''} (${line.os || line.type})`.trim();

  if (isComputerDeviceType(line.type)) {
    const specs = [
      line.cpu ? `CPU: ${line.cpu}` : null,
      line.gpu ? `GPU: ${line.gpu}` : null,
      line.ram ? `RAM: ${line.ram}` : null,
      line.storage ? `Drives: ${line.storage}` : null,
      line.ports ? `Ports: ${line.ports}` : null,
      line.networking ? `Networking: ${line.networking}` : null,
      line.serialNumber ? `Serial: ${line.serialNumber}` : null,
      line.managed && line.managed !== 'No' ? `Managed: ${line.managed}` : null,
    ].filter(Boolean).join(' | ');
    const childStr = line.managed === 'Parental' && (line.childName || line.childDob || line.childEmail)
      ? `\n   Child: ${[line.childName, line.childDob ? `DOB ${line.childDob}` : null, line.childEmail].filter(Boolean).join(' • ')}`
      : '';
    return `${title}${specs ? ` | ${specs}` : ''}${childStr}`;
  }

  if (!isMobileDeviceType(line.type)) {
    const otherSpecs = [
      line.serialNumber ? `Serial: ${line.serialNumber}` : null,
      line.ports ? `Ports: ${line.ports}` : null,
      line.networking ? `Networking: ${line.networking}` : null,
      line.hardwareNotes ? `Specs: ${line.hardwareNotes}` : null,
      line.managed && line.managed !== 'No' ? `Managed: ${line.managed}` : null,
    ].filter(Boolean).join(' | ');
    return `${title}${otherSpecs ? ` | ${otherSpecs}` : ''}`;
  }

  const planInfo = [
    line.phoneNumber ? `Phone: ${line.phoneNumber}` : null,
    line.planType ? `Plan Type: ${line.planType}` : null,
    line.planName ? `Plan: ${line.planName}` : null,
    line.dataAllowance ? `Data: ${line.dataAllowance}` : null,
    line.planPrice ? `Cost: ${line.planPrice}` : null,
    line.serviceStatus ? `Status: ${line.serviceStatus}` : null,
  ].filter(Boolean).join(' | ');

  const redemptionInfo = (line.hasServicePin || line.hasSimKit) ? [
    line.hasSimKit ? '[SIM Kit: Yes]' : null,
    line.hasServicePin
      ? `[Service Card PIN: ${line.servicePin || 'Provided'} (Plan: ${line.servicePinPlan || 'N/A'}, Price: ${line.servicePinPrice || 'N/A'}, Provider: ${line.servicePinProvider || providerDisp})]`
      : null,
  ].filter(Boolean).join(' ') : '';

  const childStr = line.managed === 'Parental' && (line.childName || line.childDob || line.childEmail)
    ? `\n   Child: ${[line.childName, line.childDob ? `DOB ${line.childDob}` : null, line.childEmail].filter(Boolean).join(' • ')}`
    : '';

  return `${title} | Provider: ${providerDisp} | IMEI 1: ${line.imei || 'N/A'}${line.imei2 ? ` | IMEI 2: ${line.imei2}` : ''} | ICCID 1: ${line.iccid || 'N/A'}${line.iccid2 ? ` | ICCID 2: ${line.iccid2}` : ''} | SIM: ${line.simType || 'N/A'} | Lock: ${line.lockStatus || 'N/A'} | Owed: ${line.amountOwed || '$0'} | Managed: ${line.managed || 'No'}${planInfo ? `\n   Plan Details: ${planInfo}` : ''}${redemptionInfo ? `\n   Card/Kit: ${redemptionInfo}` : ''}${childStr}`;
}
