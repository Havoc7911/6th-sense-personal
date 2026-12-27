import {
  CREDENTIAL_STATUS_OPTIONS,
  FINANCIAL_SUBTYPES,
  BANK_ACCOUNT_TYPES,
  PAY_APP_PROVIDERS,
} from '../lib/credentialSchema';
import './PortalComponents.css';

const BANK_INSTITUTION_SUGGESTIONS = [
  'Chase',
  'PNC',
  'First National Bank',
  'Somerset Trust',
  'Bank of America',
  'Wells Fargo',
  'Chime',
  'SoFi',
  'Capital One',
  'Discover',
];

const CARD_ISSUER_SUGGESTIONS = [
  'Chase',
  'Capital One',
  'Discover',
  'Amex',
  'PNC',
  'Chime',
  'Visa',
  'Mastercard',
];

export default function FinancialCredentialFields({
  value = {},
  onChange,
  compact = false,
  showLoginFields = true,
  showStatusField = false,
  loginFieldKey = 'username',
}) {
  const subType = FINANCIAL_SUBTYPES.includes(value.financialSubType)
    ? value.financialSubType
    : FINANCIAL_SUBTYPES.includes(value.type)
      ? value.type
      : 'Bank Account';

  const loginVal = value[loginFieldKey] ?? value.username ?? value.userId ?? '';

  const update = (patch) => {
    if (!onChange) return;
    onChange({
      ...value,
      category: 'Financial',
      financialSubType: subType,
      ...patch,
    });
  };

  const handleSubTypeChange = (nextSubType) => {
    const patch = {
      financialSubType: nextSubType,
      type: nextSubType,
    };
    if (nextSubType === 'Bank Account' && !value.accountType) {
      patch.accountType = 'Checking';
    }
    if (nextSubType === 'Pay App / BNPL' && !value.payAppProvider) {
      patch.payAppProvider = 'Venmo';
    }
    update(patch);
  };

  const gridClass = compact ? 'dev-spec-grid-3' : 'dev-spec-grid';
  const inputClass = compact ? 'form-input text-xs' : 'form-input text-sm';
  const monoClass = `${inputClass} monospace`;

  return (
    <div>
      <div className={gridClass}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label text-xs">Financial Account Type</label>
          <select
            className={inputClass}
            value={subType}
            onChange={(e) => handleSubTypeChange(e.target.value)}
          >
            {FINANCIAL_SUBTYPES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        {showStatusField && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label text-xs">Account Status</label>
            <select
              className={inputClass}
              value={value.accountStatus || value.status || 'New'}
              onChange={(e) => update({ accountStatus: e.target.value })}
            >
              {CREDENTIAL_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        )}

        {subType === 'Bank Account' && (
          <>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Bank / Institution Name</label>
              <input
                type="text"
                className={inputClass}
                list="fin-bank-suggestions"
                placeholder="e.g. Chase, PNC, Bank of America"
                value={value.institution || ''}
                onChange={(e) => update({ institution: e.target.value })}
              />
              <datalist id="fin-bank-suggestions">
                {BANK_INSTITUTION_SUGGESTIONS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
              <div className="quick-pick-chips">
                {BANK_INSTITUTION_SUGGESTIONS.slice(0, 6).map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={`quick-pick-chip${value.institution === b ? ' active' : ''}`}
                    onClick={() => update({ institution: b })}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Account Type</label>
              <select
                className={inputClass}
                value={value.accountType || 'Checking'}
                onChange={(e) => update({ accountType: e.target.value })}
              >
                {BANK_ACCOUNT_TYPES.map((at) => (
                  <option key={at} value={at}>{at}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Account Holder Name</label>
              <input
                type="text"
                className={inputClass}
                placeholder="Name on account"
                value={value.accountHolder || ''}
                onChange={(e) => update({ accountHolder: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Routing Number</label>
              <input
                type="text"
                className={monoClass}
                placeholder="9-digit routing #"
                value={value.routingNumber || ''}
                onChange={(e) => update({ routingNumber: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Account Number</label>
              <input
                type="text"
                className={monoClass}
                placeholder="Account number"
                value={value.accountNumber || ''}
                onChange={(e) => update({ accountNumber: e.target.value })}
              />
            </div>
            {showLoginFields && (
              <>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Online Banking Login ID</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Optional online username"
                    value={loginVal}
                    onChange={(e) => update({ [loginFieldKey]: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Online Password / PIN</label>
                  <input
                    type="text"
                    className={monoClass}
                    placeholder="Optional online password or PIN"
                    value={value.password || ''}
                    onChange={(e) => update({ password: e.target.value })}
                  />
                </div>
              </>
            )}
          </>
        )}

        {(subType === 'Debit Card' || subType === 'Credit Card') && (
          <>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">
                {subType === 'Debit Card' ? 'Bank / Card Name' : 'Issuer / Card Name'}
              </label>
              <input
                type="text"
                className={inputClass}
                list="fin-card-suggestions"
                placeholder={subType === 'Debit Card' ? 'e.g. Chase Debit, Chime Visa' : 'e.g. Chase Sapphire, Capital One'}
                value={value.institution || ''}
                onChange={(e) => update({ institution: e.target.value })}
              />
              <datalist id="fin-card-suggestions">
                {CARD_ISSUER_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <div className="quick-pick-chips">
                {CARD_ISSUER_SUGGESTIONS.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`quick-pick-chip${value.institution === c ? ' active' : ''}`}
                    onClick={() => update({ institution: c })}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Cardholder Name</label>
              <input
                type="text"
                className={inputClass}
                placeholder="Name printed on card"
                value={value.accountHolder || ''}
                onChange={(e) => update({ accountHolder: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Card Number</label>
              <input
                type="text"
                className={monoClass}
                placeholder="Card number or last 4"
                value={value.cardNumber || ''}
                onChange={(e) => update({ cardNumber: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Expiration (MM/YY)</label>
              <input
                type="text"
                className={monoClass}
                placeholder="MM/YY"
                value={value.expiration || ''}
                onChange={(e) => update({ expiration: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">CVV / Security Code</label>
              <input
                type="text"
                className={monoClass}
                placeholder="3 or 4 digits"
                value={value.cvv || ''}
                onChange={(e) => update({ cvv: e.target.value })}
              />
            </div>
            {subType === 'Debit Card' && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label text-xs">Card PIN</label>
                <input
                  type="text"
                  className={monoClass}
                  placeholder="4-digit ATM / debit PIN"
                  value={value.cardPin || ''}
                  onChange={(e) => update({ cardPin: e.target.value })}
                />
              </div>
            )}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Billing ZIP Code</label>
              <input
                type="text"
                className={inputClass}
                placeholder="e.g. 15424"
                value={value.billingZip || ''}
                onChange={(e) => update({ billingZip: e.target.value })}
              />
            </div>
            {subType === 'Credit Card' && showLoginFields && (
              <>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Online Account Login ID</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Optional card portal login"
                    value={loginVal}
                    onChange={(e) => update({ [loginFieldKey]: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Online Password</label>
                  <input
                    type="text"
                    className={monoClass}
                    placeholder="Optional portal password"
                    value={value.password || ''}
                    onChange={(e) => update({ password: e.target.value })}
                  />
                </div>
              </>
            )}
          </>
        )}

        {subType === 'Pay App / BNPL' && (
          <>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Pay App / Platform</label>
              <select
                className={inputClass}
                value={value.payAppProvider || 'Venmo'}
                onChange={(e) => update({ payAppProvider: e.target.value })}
              >
                {PAY_APP_PROVIDERS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            {value.payAppProvider === 'Other' && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label text-xs">Custom Pay App Name</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="Enter app or BNPL name"
                  value={value.customPayApp || ''}
                  onChange={(e) => update({ customPayApp: e.target.value })}
                />
              </div>
            )}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Handle / $Cashtag / Email / Phone</label>
              <input
                type="text"
                className={inputClass}
                placeholder="e.g. @username, $cashtag, or email"
                value={loginVal}
                onChange={(e) => update({ [loginFieldKey]: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Password / App PIN</label>
              <input
                type="text"
                className={monoClass}
                placeholder="Password or PIN"
                value={value.password || ''}
                onChange={(e) => update({ password: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label text-xs">Linked Bank / Card</label>
              <input
                type="text"
                className={inputClass}
                placeholder="e.g. Chase Checking / Visa *1234"
                value={value.linkedSource || ''}
                onChange={(e) => update({ linkedSource: e.target.value })}
              />
            </div>
          </>
        )}

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label text-xs">Notes (optional)</label>
          <input
            type="text"
            className={inputClass}
            placeholder="Autopay rules, limits, security notes..."
            value={value.notes || ''}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </div>
      </div>

      <div style={{ marginTop: '0.6rem' }}>
        <label className="checkbox-label text-xs" style={{ gap: '0.45rem' }}>
          <input
            type="checkbox"
            checked={!!value.requires2FA}
            onChange={(e) => update({ requires2FA: e.target.checked })}
            style={{ width: '15px', height: '15px' }}
          />
          <span>Requires Two-Factor Authentication (2FA)</span>
        </label>
      </div>
    </div>
  );
}
