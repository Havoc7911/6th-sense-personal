export const STANDARD_CREDENTIAL_TYPES = [
  'Device screen lock PIN',
  'Windows Login',
  'Mac OS login',
  'Account security PIN',
  'Device Account',
  'Google',
  'Outlook',
  'iCloud',
  'Yahoo',
  'Other',
];

export const CREDENTIAL_STATUS_OPTIONS = [
  'New',
  'Updated',
  'Recovered',
  'Verified',
  'Closed',
];

export const FINANCIAL_CREDENTIAL_OPTION = 'Financial Account (Bank / Card / Pay App)';

export const FINANCIAL_SUBTYPES = [
  'Bank Account',
  'Debit Card',
  'Credit Card',
  'Pay App / BNPL',
];

export const BANK_ACCOUNT_TYPES = [
  'Checking',
  'Savings',
  'Money Market',
  'CD / Other',
];

export const PAY_APP_PROVIDERS = [
  'Venmo',
  'Cash App',
  'PayPal',
  'Afterpay',
  'Klarna',
  'Zelle',
  'Apple Cash',
  'Google Pay',
  'Affirm',
  'Sezzle',
  'Chime',
  'Other',
];

export const FINANCIAL_FIELD_KEYS = [
  'category',
  'financialSubType',
  'institution',
  'accountType',
  'accountHolder',
  'routingNumber',
  'accountNumber',
  'cardNumber',
  'expiration',
  'cvv',
  'cardPin',
  'billingZip',
  'payAppProvider',
  'customPayApp',
  'linkedSource',
];

export function createEmptyFinancialCredential(subType = 'Bank Account') {
  const normalizedSubType = FINANCIAL_SUBTYPES.includes(subType) ? subType : 'Bank Account';
  return {
    category: 'Financial',
    type: normalizedSubType,
    financialSubType: normalizedSubType,
    accountStatus: 'New',
    institution: '',
    accountType: 'Checking',
    accountHolder: '',
    routingNumber: '',
    accountNumber: '',
    cardNumber: '',
    expiration: '',
    cvv: '',
    cardPin: '',
    billingZip: '',
    payAppProvider: 'Venmo',
    customPayApp: '',
    linkedSource: '',
    accountName: '',
    username: '',
    password: '',
    notes: '',
    requires2FA: false,
    targetDevice: 'all',
  };
}

export function isFinancialCredential(cred) {
  if (!cred || typeof cred !== 'object') return false;
  return (
    cred.category === 'Financial' ||
    cred.accountCategory === 'Financial Account' ||
    FINANCIAL_SUBTYPES.includes(cred.type) ||
    cred.type === FINANCIAL_CREDENTIAL_OPTION ||
    Boolean(cred.financialSubType)
  );
}

export function getFinancialProviderLabel(cred = {}) {
  const subType = cred.financialSubType || (FINANCIAL_SUBTYPES.includes(cred.type) ? cred.type : '');
  if (subType === 'Pay App / BNPL') {
    if (cred.payAppProvider === 'Other') {
      return String(cred.customPayApp || cred.institution || cred.accountName || 'Pay App').trim();
    }
    return String(cred.payAppProvider || cred.institution || cred.accountName || 'Pay App').trim();
  }
  return String(cred.institution || cred.accountName || '').trim();
}

export function getFinancialDisplayTitle(cred = {}) {
  const subType =
    cred.financialSubType ||
    (FINANCIAL_SUBTYPES.includes(cred.type) ? cred.type : 'Financial Account');
  const provider = getFinancialProviderLabel(cred);

  if (subType === 'Bank Account') {
    if (provider) {
      return `${provider} (${cred.accountType || 'Bank Account'})`;
    }
    return cred.accountType ? `Bank Account (${cred.accountType})` : 'Bank Account';
  }
  if (subType === 'Pay App / BNPL') {
    return provider ? `${provider} (Pay App)` : 'Pay App / BNPL';
  }
  if (subType === 'Debit Card' || subType === 'Credit Card') {
    return provider ? `${provider} — ${subType}` : subType;
  }
  return provider ? `${provider} — ${subType}` : subType;
}

export function getFinancialDetailLines(cred = {}) {
  const subType =
    cred.financialSubType ||
    (FINANCIAL_SUBTYPES.includes(cred.type) ? cred.type : 'Bank Account');
  const lines = [];
  const push = (label, val, monospace = false) => {
    const str = val === undefined || val === null ? '' : String(val).trim();
    if (str) lines.push({ label, value: str, monospace });
  };
  const loginId = cred.username || cred.userId || '';

  if (subType === 'Bank Account') {
    push('Institution', cred.institution);
    push('Account Type', cred.accountType);
    push('Account Holder', cred.accountHolder);
    push('Routing #', cred.routingNumber, true);
    push('Account #', cred.accountNumber, true);
    push('Online Login', loginId);
    push('Password / PIN', cred.password, true);
  } else if (subType === 'Debit Card') {
    push('Card / Bank', cred.institution);
    push('Cardholder', cred.accountHolder);
    push('Card #', cred.cardNumber, true);
    push('Exp', cred.expiration, true);
    push('CVV', cred.cvv, true);
    push('Card PIN', cred.cardPin, true);
    push('Billing ZIP', cred.billingZip);
  } else if (subType === 'Credit Card') {
    push('Card / Issuer', cred.institution);
    push('Cardholder', cred.accountHolder);
    push('Card #', cred.cardNumber, true);
    push('Exp', cred.expiration, true);
    push('CVV', cred.cvv, true);
    push('Billing ZIP', cred.billingZip);
    push('Online Login', loginId);
    push('Password', cred.password, true);
  } else if (subType === 'Pay App / BNPL') {
    push('Provider', getFinancialProviderLabel(cred));
    push('Handle / Email / Phone', loginId, true);
    push('Password / PIN', cred.password, true);
    push('Linked Bank / Card', cred.linkedSource);
  } else {
    push('Institution', cred.institution);
    push('Account Holder', cred.accountHolder);
    push('Account #', cred.accountNumber, true);
    push('Card #', cred.cardNumber, true);
    push('Login', loginId);
    push('Password / PIN', cred.password, true);
  }

  return lines;
}

export function pickFinancialFields(obj = {}) {
  const out = {};
  FINANCIAL_FIELD_KEYS.forEach((key) => {
    if (obj && obj[key] !== undefined) {
      out[key] = obj[key];
    }
  });
  return out;
}

export function hasFinancialContent(cred = {}) {
  if (!cred || typeof cred !== 'object') return false;
  if (isFinancialCredential(cred)) {
    const checkKeys = [
      'institution',
      'accountHolder',
      'routingNumber',
      'accountNumber',
      'cardNumber',
      'payAppProvider',
      'customPayApp',
      'linkedSource',
      'username',
      'userId',
      'password',
      'cardPin',
      'accountName',
    ];
    return checkKeys.some((k) => String(cred[k] || '').trim().length > 0);
  }
  return Boolean(
    String(cred.appSite || cred.accountName || cred.type || '').trim() ||
    String(cred.userId || cred.username || '').trim() ||
    String(cred.password || '').trim()
  );
}

export function buildCredentialDedupKey(entry = {}) {
  if (isFinancialCredential(entry)) {
    const subType = String(
      entry.financialSubType ||
      (FINANCIAL_SUBTYPES.includes(entry.type) ? entry.type : 'financial')
    ).trim().toLowerCase();
    const provider = getFinancialProviderLabel(entry).toLowerCase();
    const identifier = String(
      entry.accountNumber ||
      entry.cardNumber ||
      entry.userId ||
      entry.username ||
      ''
    ).trim();
    const tail = identifier.slice(-4).toLowerCase();
    return `financial|${subType}|${provider}|${tail}`;
  }

  const appSite = String(entry.appSite || entry.accountName || entry.type || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim()
    .toLowerCase();
  const userId = String(entry.userId || entry.username || '').trim().toLowerCase();
  return `${appSite}|${userId}`;
}
