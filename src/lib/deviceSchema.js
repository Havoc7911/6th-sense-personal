export const DEVICE_TYPES = ['Smartphone', 'Tablet', 'Laptop', 'Desktop', 'Other'];

export const CARRIER_OPTIONS = [
  'Verizon',
  'AT&T',
  'T-Mobile',
  'Xfinity Mobile',
  'Spectrum Mobile',
  'StraightTalk',
  'TracFone',
  'Total Wireless',
  'US Mobile',
  'Visible',
  'Mint Mobile',
  'Cricket',
  'Metro by T-Mobile',
  'Boost Mobile',
  'Other',
];

export const LANDLINE_PROVIDER_OPTIONS = [
  'Xfinity',
  'Frontier',
  'Armstrong',
  'Verizon',
  'Windstream',
  'AT&T',
  'Ooma',
  'MagicJack',
  'Other',
];

export const DEVICE_BRAND_SUGGESTIONS = {
  mobile: ['Apple', 'Samsung', 'Google', 'Motorola', 'OnePlus', 'TCL', 'Other'],
  computer: ['Apple', 'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'Microsoft Surface', 'Custom / Other'],
  tablet: ['Apple', 'Samsung', 'Amazon Fire', 'Lenovo', 'Microsoft Surface', 'Other'],
};

export const DEVICE_OS_SUGGESTIONS = {
  mobile: ['iOS', 'Android'],
  computer: ['Windows 11', 'Windows 10', 'macOS', 'ChromeOS', 'Linux'],
  tablet: ['iPadOS', 'Android', 'Fire OS', 'Windows 11'],
};

export const ACCOUNT_NAME_SUGGESTIONS = [
  'Apple ID',
  'Google / Gmail',
  'Xfinity Mobile',
  'Verizon',
  'AT&T',
  'T-Mobile',
  'Microsoft',
  'Amazon',
  'Wi-Fi Router',
  'Bank / Financial',
];

export const MANAGED_OPTIONS = [
  { value: 'No', label: 'No (Personal)' },
  { value: 'Work', label: 'Work Managed' },
  { value: 'School', label: 'School Managed' },
  { value: 'Parental', label: 'Parental Managed (Child)' },
];

export const DEVICE_MODEL_SUGGESTIONS = {
  apple_mobile: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'iPhone 15 Pro', 'iPhone 15', 'iPhone 14', 'iPhone 13', 'iPhone SE'],
  samsung_mobile: ['Galaxy S25 Ultra', 'Galaxy S24 Ultra', 'Galaxy S24', 'Galaxy S23', 'Galaxy A55 / A54', 'Galaxy A15', 'Galaxy Z Flip / Fold'],
  google_mobile: ['Pixel 9 Pro', 'Pixel 9', 'Pixel 8 Pro', 'Pixel 8a', 'Pixel 7 / 7a'],
  motorola_mobile: ['Moto G Power', 'Moto G Stylus', 'Moto G Play', 'Edge / Razr'],
  apple_tablet: ['iPad Pro', 'iPad Air', 'iPad (10th Gen)', 'iPad mini'],
  samsung_tablet: ['Galaxy Tab S9', 'Galaxy Tab S9 FE', 'Galaxy Tab A9+', 'Galaxy Tab A8'],
  amazon_tablet: ['Fire HD 10', 'Fire HD 8', 'Fire 7', 'Fire Kids'],
  apple_computer: ['MacBook Air M3/M2', 'MacBook Pro 14"', 'MacBook Pro 16"', 'iMac 24"', 'Mac mini'],
  windows_computer: ['Dell XPS / Inspiron', 'HP Pavilion / Envy', 'Lenovo ThinkPad / IdeaPad', 'ASUS Zenbook / VivoBook', 'Acer Aspire', 'Microsoft Surface Laptop'],
};

export function getModelSuggestions(type = 'Smartphone', brand = '') {
  const b = String(brand || '').toLowerCase();
  if (type === 'Tablet') {
    if (b.includes('apple')) return DEVICE_MODEL_SUGGESTIONS.apple_tablet;
    if (b.includes('samsung')) return DEVICE_MODEL_SUGGESTIONS.samsung_tablet;
    if (b.includes('amazon') || b.includes('fire')) return DEVICE_MODEL_SUGGESTIONS.amazon_tablet;
    return [...DEVICE_MODEL_SUGGESTIONS.apple_tablet.slice(0, 3), ...DEVICE_MODEL_SUGGESTIONS.samsung_tablet.slice(0, 2)];
  }
  if (type === 'Laptop' || type === 'Desktop') {
    if (b.includes('apple')) return DEVICE_MODEL_SUGGESTIONS.apple_computer;
    return DEVICE_MODEL_SUGGESTIONS.windows_computer;
  }
  if (b.includes('apple')) return DEVICE_MODEL_SUGGESTIONS.apple_mobile;
  if (b.includes('samsung')) return DEVICE_MODEL_SUGGESTIONS.samsung_mobile;
  if (b.includes('google')) return DEVICE_MODEL_SUGGESTIONS.google_mobile;
  if (b.includes('motorola')) return DEVICE_MODEL_SUGGESTIONS.motorola_mobile;
  return ['iPhone 15 / 16', 'Galaxy S24 / S25', 'Galaxy A15 / A54', 'Pixel 8 / 9', 'Moto G Power'];
}

export const RAM_OPTIONS = ['4 GB', '8 GB', '16 GB', '24 GB', '32 GB', '64 GB', '128 GB+', 'Unsure'];

export const STORAGE_OPTIONS = [
  '64 GB',
  '128 GB',
  '256 GB',
  '512 GB SSD',
  '1 TB SSD',
  '2 TB SSD',
  '4 TB+',
  'HDD + SSD',
  'Unsure',
];

export const CPU_SUGGESTIONS = [
  'Apple M1 / M2 / M3 / M4',
  'Intel Core i3 / i5',
  'Intel Core i7 / i9',
  'Intel Core Ultra 5 / 7',
  'AMD Ryzen 5',
  'AMD Ryzen 7 / 9',
  'Qualcomm Snapdragon X',
  'Unsure',
];

export const GPU_SUGGESTIONS = [
  'Integrated Graphics',
  'Apple Integrated GPU',
  'NVIDIA RTX 3060 / 4060',
  'NVIDIA RTX 4070+',
  'AMD Radeon',
  'Unsure',
];

export const PORTS_SUGGESTIONS = [
  'USB-C / Thunderbolt',
  'USB-A + USB-C',
  'HDMI + USB',
  'SD Card Slot',
  'Ethernet (RJ-45)',
  '3.5mm Audio Jack',
];

export const NETWORKING_SUGGESTIONS = [
  'Wi-Fi 6 / 6E',
  'Wi-Fi 5',
  'Ethernet',
  'Bluetooth 5.x',
  '5G / LTE',
  'Zigbee / Matter / Thread',
];

export const AMOUNT_OWED_OPTIONS = [
  '$0 (Paid Off)',
  'Under $100',
  '$100–$250',
  '$250–$500',
  '$500–$800',
  '$800+',
  'Unsure',
];

export const DATA_ALLOWANCE_OPTIONS = [
  'Unlimited',
  'Unlimited Plus / Premium',
  '1 GB',
  '5 GB',
  '10 GB',
  '15 GB',
  '20–30 GB',
  '50 GB+',
  'Talk & Text Only',
  'Unsure',
];

export const PLAN_PRICE_OPTIONS = [
  'Free / Lifeline',
  'Under $20/mo',
  '$20–$35/mo',
  '$35–$50/mo',
  '$50–$75/mo',
  '$75–$100/mo',
  '$100–$150/mo',
  '$150+/mo',
  'Unsure',
];

export const PLAN_NAME_SUGGESTIONS = [
  'Unlimited Starter / Welcome',
  'Unlimited Plus / Extra',
  'By the Gig (Xfinity / Spectrum)',
  'Prepaid Monthly',
  'Senior 55+ Plan',
  'Family / Shared Plan',
  'Lifeline / Essential',
];

export const SERVICE_CARD_DENOM_SUGGESTIONS = [
  '$25 Talk/Text/Data',
  '$35 Silver Unlimited',
  '$45 Gold Unlimited',
  '$55 Platinum Unlimited',
  '$30 Basic Prepaid',
  '$40 Prepaid',
  '$50 Prepaid',
];

export const LOCAL_TOWN_PRESETS = [
  'Confluence, PA 15424',
  'Somerset, PA 15501',
  'Ohiopyle, PA 15470',
  'Meyersdale, PA 15552',
  'Ursina, PA 15485',
  'Addison, PA 15411',
  'Remote / Virtual Only',
];

export const HARDSHIP_PRESET_CHIPS = [
  'Split into 2 payments',
  'Pay on next payday / 1st of month',
  'Fixed income (SSI / SSDI)',
  'SNAP / Medicaid discount request',
  'Temporary financial hardship',
];

export const US_STATE_OPTIONS = [
  'Pennsylvania (PA)',
  'West Virginia (WV)',
  'Maryland (MD)',
  'Ohio (OH)',
  'Virginia (VA)',
  'New York (NY)',
  'Other US State',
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

export function getTicketDevices(ticket) {
  if (!ticket) return [];
  const rawIntake = ticket?.intake?.rawIntake || ticket?.raw?.intake || ticket?.intake || {};
  const candidateLines =
    (Array.isArray(ticket?.intake?.rawIntake?.lines) && ticket.intake.rawIntake.lines.length > 0 && ticket.intake.rawIntake.lines) ||
    (Array.isArray(ticket?.raw?.intake?.lines) && ticket.raw.intake.lines.length > 0 && ticket.raw.intake.lines) ||
    (Array.isArray(ticket?.intake?.lines) && ticket.intake.lines.length > 0 && ticket.intake.lines) ||
    null;

  if (candidateLines) {
    return candidateLines.map((l, i) => normalizeDeviceLine(l, i));
  }

  const hasNoDevices =
    rawIntake.hasDevices === false ||
    ticket?.intake?.deviceType === 'None / Consulting' ||
    ticket?.raw?.device_type === 'None / Consulting' ||
    ticket?.device_type === 'None / Consulting';

  if (hasNoDevices) return [];

  const deviceType = ticket?.intake?.deviceType || ticket?.raw?.device_type || ticket?.device_type || '';
  const brand = ticket?.intake?.brand || ticket?.raw?.brand || ticket?.brand || '';
  const model = rawIntake.model || ticket?.intake?.model || '';
  const os = ticket?.intake?.os || ticket?.raw?.os || ticket?.os || '';
  const imei = ticket?.intake?.imei || ticket?.raw?.imei || ticket?.imei || '';
  const iccid = ticket?.intake?.iccid || ticket?.raw?.iccid || ticket?.iccid || '';
  const provider = ticket?.intake?.provider || ticket?.raw?.provider || ticket?.provider || '';

  const hasAny = [deviceType, brand, model, os, imei, iccid, provider].some(
    (v) => v && String(v).trim() && !['Unknown', 'N/A'].includes(String(v).trim())
  );
  if (!hasAny) return [];

  return [
    normalizeDeviceLine(
      {
        id: 'dev_1',
        type: deviceType && deviceType !== 'Unknown' ? deviceType : 'Smartphone',
        brand: brand === 'Unknown' ? '' : brand,
        model,
        os: os === 'Unknown' ? '' : os,
        provider,
        imei,
        imei2: ticket?.intake?.imei2 || ticket?.raw?.imei2 || rawIntake.imei2 || '',
        iccid,
        iccid2: ticket?.intake?.iccid2 || ticket?.raw?.iccid2 || rawIntake.iccid2 || '',
        phoneNumber: rawIntake.phoneNumber || '',
        serialNumber: rawIntake.serialNumber || '',
      },
      0
    ),
  ];
}

export function formatDeviceLabel(device = {}, idx = 0) {
  const type = device.type || device.deviceType || 'Device';
  const brandModel = [device.brand, device.model].filter((v) => v && String(v).trim() && v !== 'Unknown').join(' ');
  const phone = device.phoneNumber ? ` (${device.phoneNumber})` : '';
  if (brandModel) {
    return `${type} · ${brandModel}${phone}`;
  }
  return `${type} #${idx + 1}${phone}`;
}
