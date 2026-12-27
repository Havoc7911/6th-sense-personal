import { useState } from 'react';
import { Plus, Trash2, Smartphone, Tablet, Laptop, Monitor, Cpu, User, ChevronDown, ChevronUp } from 'lucide-react';
import {
  DEVICE_TYPES,
  CARRIER_OPTIONS,
  MANAGED_OPTIONS,
  DEVICE_BRAND_SUGGESTIONS,
  DEVICE_OS_SUGGESTIONS,
  getModelSuggestions,
  RAM_OPTIONS,
  STORAGE_OPTIONS,
  CPU_SUGGESTIONS,
  GPU_SUGGESTIONS,
  PORTS_SUGGESTIONS,
  NETWORKING_SUGGESTIONS,
  AMOUNT_OWED_OPTIONS,
  DATA_ALLOWANCE_OPTIONS,
  PLAN_PRICE_OPTIONS,
  PLAN_NAME_SUGGESTIONS,
  SERVICE_CARD_DENOM_SUGGESTIONS,
  createInitialDeviceLine,
  isMobileDeviceType,
  isComputerDeviceType,
  calculateAgeFromDob,
} from '../lib/deviceSchema';
import './PortalComponents.css';

function pickDeviceIcon(type) {
  if (type === 'Tablet') return Tablet;
  if (type === 'Laptop') return Laptop;
  if (type === 'Desktop') return Monitor;
  if (type === 'Other') return Cpu;
  return Smartphone;
}

export default function DeviceLineEditor({
  lines = [],
  onChange,
  singleMode = false,
  compactMode = false,
  showCellularFields = null,
  title = 'Device & Line Inventory',
  subtitle = 'Please provide details for each device involved in this request.',
}) {
  const safeLines = Array.isArray(lines) && lines.length > 0 ? lines : [createInitialDeviceLine()];
  const [expandedAdvanced, setExpandedAdvanced] = useState({});
  const [expandedCellular, setExpandedCellular] = useState({});

  const addLine = () => {
    onChange([...safeLines, createInitialDeviceLine()]);
  };

  const updateLine = (id, field, value) => {
    onChange(safeLines.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const removeLine = (id) => {
    if (safeLines.length <= 1) return;
    onChange(safeLines.filter((l) => l.id !== id));
  };

  const toggleAdvanced = (key) => {
    setExpandedAdvanced((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleCellular = (key) => {
    setExpandedCellular((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="line-details-section">
      <div className="dev-section-header">
        <div>
          <h3 className="dev-section-title">{title}</h3>
          {subtitle && <p className="text-muted text-xs" style={{ margin: '0.2rem 0 0 0' }}>{subtitle}</p>}
        </div>
        {!singleMode && (
          <button type="button" onClick={addLine} className="button secondary small-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Plus size={15} /> Add Another Device/Line
          </button>
        )}
      </div>

      {safeLines.map((line, idx) => {
        const key = line.id || idx;
        const Icon = pickDeviceIcon(line.type);
        const isMobile = isMobileDeviceType(line.type);
        const isComputer = isComputerDeviceType(line.type);
        const childAge = calculateAgeFromDob(line.childDob);

        const hasHardwareData = Boolean(
          line.serialNumber || line.cpu || line.gpu || line.ram || line.storage || line.ports || line.networking || line.hardwareNotes
        );
        const showAdvancedHardware = !compactMode || expandedAdvanced[key] || hasHardwareData;

        const hasCellularData = Boolean(
          line.provider || line.otherProvider || line.simType || line.imei || line.imei2 ||
          line.iccid || line.iccid2 || line.lockStatus || line.amountOwed || line.upgradeEligible ||
          line.planName || line.dataAllowance || line.planPrice || line.phoneNumber ||
          line.hasServicePin || line.hasSimKit
        );
        const cellularVisible =
          !compactMode
            ? true
            : showCellularFields === true
              ? true
              : Boolean(expandedCellular[key] || hasCellularData);
        const showSecondaryDualSim =
          !compactMode ||
          line.simType === 'Dual (pSIM + eSIM)' ||
          Boolean(line.imei2 || line.iccid2);

        return (
          <div key={key} className="dev-card">
            <div className="dev-card-header">
              <span className="dev-card-title">
                <Icon size={16} />
                {singleMode
                  ? 'Device Specifications'
                  : idx === 0
                    ? 'Primary Device / Line'
                    : `Additional Device / Line #${idx + 1}`}
              </span>
              {!singleMode && safeLines.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeLine(line.id)}
                  className="slog-icon-btn danger"
                  title="Remove device/line"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            <div className="dev-card-body">
              {/* ─── Core Device Identity (All Device Types) ─── */}
              <div className="dev-spec-grid">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Device Type</label>
                  <select
                    className="form-input text-sm"
                    value={line.type || 'Smartphone'}
                    onChange={(e) => updateLine(line.id, 'type', e.target.value)}
                  >
                    {DEVICE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Brand</label>
                  <input
                    type="text"
                    className="form-input text-sm"
                    list={`dev-brand-${key}`}
                    placeholder={isComputer ? 'e.g. Dell, Apple, Lenovo, HP' : 'e.g. Apple, Samsung, Google'}
                    value={line.brand || ''}
                    onChange={(e) => updateLine(line.id, 'brand', e.target.value)}
                  />
                  <datalist id={`dev-brand-${key}`}>
                    {(line.type === 'Tablet'
                      ? DEVICE_BRAND_SUGGESTIONS.tablet
                      : isComputer
                        ? DEVICE_BRAND_SUGGESTIONS.computer
                        : DEVICE_BRAND_SUGGESTIONS.mobile
                    ).map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                  <div className="quick-pick-chips">
                    {(line.type === 'Tablet'
                      ? DEVICE_BRAND_SUGGESTIONS.tablet
                      : isComputer
                        ? DEVICE_BRAND_SUGGESTIONS.computer
                        : DEVICE_BRAND_SUGGESTIONS.mobile
                    ).slice(0, 5).map((b) => (
                      <button
                        key={b}
                        type="button"
                        className={`quick-pick-chip${line.brand === b ? ' active' : ''}`}
                        onClick={() => updateLine(line.id, 'brand', b === 'Other' || b === 'Custom / Other' ? '' : b)}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Model</label>
                  <input
                    type="text"
                    className="form-input text-sm"
                    list={`dev-model-${key}`}
                    placeholder={isComputer ? 'e.g. MacBook Pro 14, XPS 15' : 'e.g. iPhone 15 Pro, Galaxy S24'}
                    value={line.model || ''}
                    onChange={(e) => updateLine(line.id, 'model', e.target.value)}
                  />
                  <datalist id={`dev-model-${key}`}>
                    {getModelSuggestions(line.type, line.brand).map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                  <div className="quick-pick-chips">
                    {getModelSuggestions(line.type, line.brand).slice(0, 5).map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`quick-pick-chip${line.model === m ? ' active' : ''}`}
                        onClick={() => updateLine(line.id, 'model', m)}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {(!compactMode || isComputer || !isMobile || Boolean(line.os)) && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label text-xs">Operating System</label>
                    <input
                      type="text"
                      className="form-input text-sm"
                      list={`dev-os-${key}`}
                      placeholder={isComputer ? 'e.g. Windows 11, macOS' : 'e.g. iOS 18, Android 15'}
                      value={line.os || ''}
                      onChange={(e) => updateLine(line.id, 'os', e.target.value)}
                    />
                    <datalist id={`dev-os-${key}`}>
                      {(line.type === 'Tablet'
                        ? DEVICE_OS_SUGGESTIONS.tablet
                        : isComputer
                          ? DEVICE_OS_SUGGESTIONS.computer
                          : DEVICE_OS_SUGGESTIONS.mobile
                      ).map((osOpt) => (
                        <option key={osOpt} value={osOpt} />
                      ))}
                    </datalist>
                    <div className="quick-pick-chips">
                      {(line.type === 'Tablet'
                        ? DEVICE_OS_SUGGESTIONS.tablet
                        : isComputer
                          ? DEVICE_OS_SUGGESTIONS.computer
                          : DEVICE_OS_SUGGESTIONS.mobile
                      ).map((osOpt) => (
                        <button
                          key={osOpt}
                          type="button"
                          className={`quick-pick-chip${line.os === osOpt ? ' active' : ''}`}
                          onClick={() => updateLine(line.id, 'os', osOpt)}
                        >
                          {osOpt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!compactMode && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label text-xs">Serial Number / Service Tag</label>
                    <input
                      type="text"
                      className="form-input text-sm monospace"
                      placeholder="Optional serial / service tag"
                      value={line.serialNumber || ''}
                      onChange={(e) => updateLine(line.id, 'serialNumber', e.target.value)}
                    />
                  </div>
                )}

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label text-xs">Managed Device?</label>
                  <select
                    className="form-input text-sm"
                    value={line.managed || 'No'}
                    onChange={(e) => updateLine(line.id, 'managed', e.target.value)}
                  >
                    {MANAGED_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* ─── Parental Managed Child Information ─── */}
              {line.managed === 'Parental' && (
                <div className="dev-child-box animate-fade-in">
                  <div className="dev-child-title">
                    <User size={14} /> Child Information (Parental-Managed Device)
                  </div>
                  <div className="dev-spec-grid-3">
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Child&apos;s Full Name</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        placeholder="Child's name"
                        value={line.childName || ''}
                        onChange={(e) => updateLine(line.id, 'childName', e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">
                        Date of Birth {childAge !== null ? `(Age: ${childAge})` : ''}
                      </label>
                      <input
                        type="date"
                        className="form-input text-sm"
                        value={line.childDob || ''}
                        onChange={(e) => updateLine(line.id, 'childDob', e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Child&apos;s Email / Account ID</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        placeholder="e.g. child@icloud.com or family ID"
                        value={line.childEmail || ''}
                        onChange={(e) => updateLine(line.id, 'childEmail', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ─── Compact Toggle for Computer/Other Hardware Specs ─── */}
              {compactMode && !isMobile && (
                <div style={{ marginTop: '0.85rem' }}>
                  <button
                    type="button"
                    onClick={() => toggleAdvanced(key)}
                    className="conditional-inline-toggle"
                  >
                    {showAdvancedHardware ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    <span>
                      {showAdvancedHardware
                        ? 'Hide Hardware Specs & Serial'
                        : '+ Add Hardware Specs & Serial (Optional)'}
                    </span>
                  </button>
                </div>
              )}

              {/* ─── Laptop / Desktop Hardware & Connectivity ─── */}
              {isComputer && showAdvancedHardware && (
                <div className="dev-subsection animate-fade-in">
                  <h4 className="dev-subsection-title">
                    <Cpu size={13} /> Hardware, Storage, Ports &amp; Networking
                  </h4>
                  <div className="dev-spec-grid">
                    {compactMode && (
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Serial Number / Service Tag</label>
                        <input
                          type="text"
                          className="form-input text-sm monospace"
                          placeholder="Optional serial / service tag"
                          value={line.serialNumber || ''}
                          onChange={(e) => updateLine(line.id, 'serialNumber', e.target.value)}
                        />
                      </div>
                    )}
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Processor (CPU)</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        list={`dev-cpu-${key}`}
                        placeholder="e.g. Intel Core i7, Apple M3, Ryzen 7"
                        value={line.cpu || ''}
                        onChange={(e) => updateLine(line.id, 'cpu', e.target.value)}
                      />
                      <datalist id={`dev-cpu-${key}`}>
                        {CPU_SUGGESTIONS.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                      <div className="quick-pick-chips">
                        {CPU_SUGGESTIONS.slice(0, 4).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            className={`quick-pick-chip${line.cpu === opt ? ' active' : ''}`}
                            onClick={() => updateLine(line.id, 'cpu', opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Graphics (GPU)</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        list={`dev-gpu-${key}`}
                        placeholder="e.g. NVIDIA RTX 4060, Integrated"
                        value={line.gpu || ''}
                        onChange={(e) => updateLine(line.id, 'gpu', e.target.value)}
                      />
                      <datalist id={`dev-gpu-${key}`}>
                        {GPU_SUGGESTIONS.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                      <div className="quick-pick-chips">
                        {GPU_SUGGESTIONS.slice(0, 3).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            className={`quick-pick-chip${line.gpu === opt ? ' active' : ''}`}
                            onClick={() => updateLine(line.id, 'gpu', opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Memory (RAM)</label>
                      <select
                        className="form-input text-sm"
                        value={RAM_OPTIONS.includes(line.ram) ? line.ram : (line.ram ? 'Other' : '')}
                        onChange={(e) => updateLine(line.id, 'ram', e.target.value === 'Other' ? 'Other' : e.target.value)}
                      >
                        <option value="">Select RAM...</option>
                        {RAM_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                        <option value="Other">Other</option>
                      </select>
                      {(line.ram === 'Other' || (line.ram && !RAM_OPTIONS.includes(line.ram))) && (
                        <input
                          type="text"
                          className="form-input text-sm mt-2"
                          placeholder="Enter custom RAM (e.g. 20GB)"
                          value={line.ram === 'Other' ? '' : line.ram}
                          onChange={(e) => updateLine(line.id, 'ram', e.target.value)}
                        />
                      )}
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Disk Drives / Storage</label>
                      <select
                        className="form-input text-sm"
                        value={STORAGE_OPTIONS.includes(line.storage) ? line.storage : (line.storage ? 'Other' : '')}
                        onChange={(e) => updateLine(line.id, 'storage', e.target.value === 'Other' ? 'Other' : e.target.value)}
                      >
                        <option value="">Select Storage...</option>
                        {STORAGE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                        <option value="Other">Other</option>
                      </select>
                      {(line.storage === 'Other' || (line.storage && !STORAGE_OPTIONS.includes(line.storage))) && (
                        <input
                          type="text"
                          className="form-input text-sm mt-2"
                          placeholder="Enter custom storage"
                          value={line.storage === 'Other' ? '' : line.storage}
                          onChange={(e) => updateLine(line.id, 'storage', e.target.value)}
                        />
                      )}
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Ports &amp; Expansion</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        list={`dev-ports-${key}`}
                        placeholder="e.g. 2x USB-C, HDMI, SD slot"
                        value={line.ports || ''}
                        onChange={(e) => updateLine(line.id, 'ports', e.target.value)}
                      />
                      <datalist id={`dev-ports-${key}`}>
                        {PORTS_SUGGESTIONS.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                      <div className="quick-pick-chips">
                        {PORTS_SUGGESTIONS.slice(0, 4).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            className={`quick-pick-chip${(line.ports || '').includes(opt) ? ' active' : ''}`}
                            onClick={() => {
                              const cur = String(line.ports || '').trim();
                              if (cur.includes(opt)) return;
                              updateLine(line.id, 'ports', cur ? `${cur}, ${opt}` : opt);
                            }}
                          >
                            + {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Networking &amp; Connectivity</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        list={`dev-net-${key}`}
                        placeholder="e.g. Wi-Fi 6E, Ethernet"
                        value={line.networking || ''}
                        onChange={(e) => updateLine(line.id, 'networking', e.target.value)}
                      />
                      <datalist id={`dev-net-${key}`}>
                        {NETWORKING_SUGGESTIONS.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                      <div className="quick-pick-chips">
                        {NETWORKING_SUGGESTIONS.slice(0, 4).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            className={`quick-pick-chip${(line.networking || '').includes(opt) ? ' active' : ''}`}
                            onClick={() => {
                              const cur = String(line.networking || '').trim();
                              if (cur.includes(opt)) return;
                              updateLine(line.id, 'networking', cur ? `${cur}, ${opt}` : opt);
                            }}
                          >
                            + {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─── Other Device Specs ─── */}
              {!isMobile && !isComputer && showAdvancedHardware && (
                <div className="dev-subsection animate-fade-in">
                  <h4 className="dev-subsection-title">
                    <Cpu size={13} /> Connectivity &amp; Hardware Specifications
                  </h4>
                  <div className="dev-spec-grid-3">
                    {compactMode && (
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Serial Number / Service Tag</label>
                        <input
                          type="text"
                          className="form-input text-sm monospace"
                          placeholder="Optional serial"
                          value={line.serialNumber || ''}
                          onChange={(e) => updateLine(line.id, 'serialNumber', e.target.value)}
                        />
                      </div>
                    )}
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Ports / Interfaces</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        placeholder="e.g. Ethernet WAN/LAN, HDMI, USB-C"
                        value={line.ports || ''}
                        onChange={(e) => updateLine(line.id, 'ports', e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Networking &amp; Connectivity</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        placeholder="e.g. Wi-Fi 6, Zigbee, Bluetooth"
                        value={line.networking || ''}
                        onChange={(e) => updateLine(line.id, 'networking', e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">Additional Hardware Specs</label>
                      <input
                        type="text"
                        className="form-input text-sm"
                        placeholder="Firmware, capacity, accessories..."
                        value={line.hardwareNotes || ''}
                        onChange={(e) => updateLine(line.id, 'hardwareNotes', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ─── Compact Toggle for Mobile Cellular Details when not a carrier service ─── */}
              {compactMode && isMobile && showCellularFields !== true && (
                <div style={{ marginTop: '0.85rem' }}>
                  <button
                    type="button"
                    onClick={() => toggleCellular(key)}
                    className="conditional-inline-toggle"
                  >
                    {cellularVisible ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    <span>
                      {cellularVisible
                        ? 'Hide Carrier, SIM & IMEI Details'
                        : '+ Add Carrier, SIM & IMEI Details (Optional)'}
                    </span>
                  </button>
                </div>
              )}

              {/* ─── Smartphone / Tablet Cellular Identifiers & Plan Details ─── */}
              {isMobile && cellularVisible && (
                <>
                  <div className="dev-subsection animate-fade-in">
                    <h4 className="dev-subsection-title">
                      <Smartphone size={13} /> Cellular &amp; Carrier Identifiers
                    </h4>
                    <div className="dev-spec-grid">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Current Provider / Carrier</label>
                        <select
                          className="form-input text-sm"
                          value={CARRIER_OPTIONS.includes(line.provider) ? line.provider : (line.provider ? 'Other' : '')}
                          onChange={(e) => updateLine(line.id, 'provider', e.target.value)}
                        >
                          <option value="">Select Provider...</option>
                          {CARRIER_OPTIONS.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        {(line.provider === 'Other' || (line.provider && !CARRIER_OPTIONS.includes(line.provider))) && (
                          <input
                            type="text"
                            className="form-input text-sm"
                            style={{ marginTop: '0.4rem' }}
                            placeholder="Specify other provider..."
                            value={line.provider === 'Other' ? (line.otherProvider || '') : (line.otherProvider || line.provider || '')}
                            onChange={(e) => updateLine(line.id, 'otherProvider', e.target.value)}
                          />
                        )}
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">SIM Type</label>
                        <select
                          className="form-input text-sm"
                          value={line.simType || ''}
                          onChange={(e) => updateLine(line.id, 'simType', e.target.value)}
                        >
                          <option value="">Select SIM type...</option>
                          <option value="pSIM">Physical SIM (pSIM)</option>
                          <option value="eSIM">Digital eSIM</option>
                          <option value="Dual (pSIM + eSIM)">Dual (pSIM + eSIM)</option>
                          <option value="None">None (Wi-Fi Only)</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">IMEI 1 (Primary)</label>
                        <input
                          type="text"
                          className="form-input text-sm monospace"
                          placeholder="Primary 15-digit IMEI"
                          value={line.imei || ''}
                          onChange={(e) => updateLine(line.id, 'imei', e.target.value)}
                        />
                      </div>

                      {showSecondaryDualSim && (
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label text-xs">IMEI 2 (Secondary / eSIM)</label>
                          <input
                            type="text"
                            className="form-input text-sm monospace"
                            placeholder="Secondary IMEI 2 (optional)"
                            value={line.imei2 || ''}
                            onChange={(e) => updateLine(line.id, 'imei2', e.target.value)}
                          />
                        </div>
                      )}

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">ICCID 1 (Primary SIM Number)</label>
                        <input
                          type="text"
                          className="form-input text-sm monospace"
                          placeholder="Primary 19-20 digit ICCID"
                          value={line.iccid || ''}
                          onChange={(e) => updateLine(line.id, 'iccid', e.target.value)}
                        />
                      </div>

                      {showSecondaryDualSim && (
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label text-xs">ICCID 2 (Secondary SIM Number)</label>
                          <input
                            type="text"
                            className="form-input text-sm monospace"
                            placeholder="Secondary ICCID 2 (optional)"
                            value={line.iccid2 || ''}
                            onChange={(e) => updateLine(line.id, 'iccid2', e.target.value)}
                          />
                        </div>
                      )}

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Lock Status</label>
                        <select
                          className="form-input text-sm"
                          value={line.lockStatus || ''}
                          onChange={(e) => updateLine(line.id, 'lockStatus', e.target.value)}
                        >
                          <option value="">Unknown</option>
                          <option value="Locked">Locked to carrier</option>
                          <option value="Unlocked">Unlocked</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Still Owed on Device ($)</label>
                        <select
                          className="form-input text-sm"
                          value={AMOUNT_OWED_OPTIONS.includes(line.amountOwed) ? line.amountOwed : (line.amountOwed ? 'Other' : '')}
                          onChange={(e) => updateLine(line.id, 'amountOwed', e.target.value === 'Other' ? 'Other' : e.target.value)}
                        >
                          <option value="">Select amount owed...</option>
                          {AMOUNT_OWED_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                          <option value="Other">Other</option>
                        </select>
                        {(line.amountOwed === 'Other' || (line.amountOwed && !AMOUNT_OWED_OPTIONS.includes(line.amountOwed))) && (
                          <input
                            type="text"
                            className="form-input text-sm mt-2"
                            placeholder="Enter exact amount owed"
                            value={line.amountOwed === 'Other' ? '' : line.amountOwed}
                            onChange={(e) => updateLine(line.id, 'amountOwed', e.target.value)}
                          />
                        )}
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Upgrade Eligible?</label>
                        <select
                          className="form-input text-sm"
                          value={line.upgradeEligible || ''}
                          onChange={(e) => updateLine(line.id, 'upgradeEligible', e.target.value)}
                        >
                          <option value="">Unknown</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="dev-subsection animate-fade-in">
                    <h4 className="dev-subsection-title">Service Plan &amp; Line Details</h4>
                    <div className="dev-spec-grid-3">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Service Plan Type</label>
                        <select
                          className="form-input text-sm"
                          value={line.planType || 'Prepaid'}
                          onChange={(e) => updateLine(line.id, 'planType', e.target.value)}
                        >
                          <option value="Prepaid">Prepaid</option>
                          <option value="Postpaid">Postpaid</option>
                          <option value="Wi-Fi Only">Wi-Fi Only</option>
                          <option value="Unknown">Unknown</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Plan Name</label>
                        <input
                          type="text"
                          className="form-input text-sm"
                          list={`dev-plan-${key}`}
                          placeholder="e.g. Unlimited Plus"
                          value={line.planName || ''}
                          onChange={(e) => updateLine(line.id, 'planName', e.target.value)}
                        />
                        <datalist id={`dev-plan-${key}`}>
                          {PLAN_NAME_SUGGESTIONS.map((opt) => (
                            <option key={opt} value={opt} />
                          ))}
                        </datalist>
                        <div className="quick-pick-chips">
                          {PLAN_NAME_SUGGESTIONS.slice(0, 4).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              className={`quick-pick-chip${line.planName === opt ? ' active' : ''}`}
                              onClick={() => updateLine(line.id, 'planName', opt)}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Data Allowance</label>
                        <select
                          className="form-input text-sm"
                          value={DATA_ALLOWANCE_OPTIONS.includes(line.dataAllowance) ? line.dataAllowance : (line.dataAllowance ? 'Other' : '')}
                          onChange={(e) => updateLine(line.id, 'dataAllowance', e.target.value === 'Other' ? 'Other' : e.target.value)}
                        >
                          <option value="">Select data...</option>
                          {DATA_ALLOWANCE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                          <option value="Other">Other</option>
                        </select>
                        {(line.dataAllowance === 'Other' || (line.dataAllowance && !DATA_ALLOWANCE_OPTIONS.includes(line.dataAllowance))) && (
                          <input
                            type="text"
                            className="form-input text-sm mt-2"
                            placeholder="Enter custom data amount"
                            value={line.dataAllowance === 'Other' ? '' : line.dataAllowance}
                            onChange={(e) => updateLine(line.id, 'dataAllowance', e.target.value)}
                          />
                        )}
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Cost Per Month ($)</label>
                        <select
                          className="form-input text-sm"
                          value={PLAN_PRICE_OPTIONS.includes(line.planPrice) ? line.planPrice : (line.planPrice ? 'Other' : '')}
                          onChange={(e) => updateLine(line.id, 'planPrice', e.target.value === 'Other' ? 'Other' : e.target.value)}
                        >
                          <option value="">Select monthly cost...</option>
                          {PLAN_PRICE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                          <option value="Other">Other</option>
                        </select>
                        {(line.planPrice === 'Other' || (line.planPrice && !PLAN_PRICE_OPTIONS.includes(line.planPrice))) && (
                          <input
                            type="text"
                            className="form-input text-sm mt-2"
                            placeholder="Enter exact monthly price"
                            value={line.planPrice === 'Other' ? '' : line.planPrice}
                            onChange={(e) => updateLine(line.id, 'planPrice', e.target.value)}
                          />
                        )}
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Current Service Status</label>
                        <select
                          className="form-input text-sm"
                          value={line.serviceStatus || 'Active'}
                          onChange={(e) => updateLine(line.id, 'serviceStatus', e.target.value)}
                        >
                          <option value="Active">Active</option>
                          <option value="Inactive">Inactive</option>
                          <option value="Suspended">Suspended</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label text-xs">Line Phone Number</label>
                        <input
                          type="text"
                          className="form-input text-sm"
                          placeholder="e.g. (724) 555-0199"
                          value={line.phoneNumber || ''}
                          onChange={(e) => updateLine(line.id, 'phoneNumber', e.target.value)}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginTop: '0.85rem' }}>
                      <label className="checkbox-label" style={{ fontSize: '0.85rem' }}>
                        <input
                          type="checkbox"
                          checked={!!line.hasServicePin}
                          onChange={(e) => updateLine(line.id, 'hasServicePin', e.target.checked)}
                          style={{ width: '16px', height: '16px' }}
                        />
                        <span>Service card / PIN to redeem</span>
                      </label>
                      <label className="checkbox-label" style={{ fontSize: '0.85rem' }}>
                        <input
                          type="checkbox"
                          checked={!!line.hasSimKit}
                          onChange={(e) => updateLine(line.id, 'hasSimKit', e.target.checked)}
                          style={{ width: '16px', height: '16px' }}
                        />
                        <span>SIM card kit on hand</span>
                      </label>
                    </div>

                    {(line.hasServicePin || line.hasSimKit) && (
                      <div className="dev-redemption-box animate-fade-in">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--primary)' }}>Redemption &amp; SIM Kit Details</span>
                          {line.hasSimKit && (
                            <span className="dev-badge emerald">✓ SIM card kit on hand</span>
                          )}
                        </div>
                        <div className="dev-spec-grid">
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Provider</label>
                            <select
                              className="form-input text-sm"
                              value={line.servicePinProvider || line.provider || ''}
                              onChange={(e) => updateLine(line.id, 'servicePinProvider', e.target.value)}
                            >
                              <option value="">Select Provider...</option>
                              {CARRIER_OPTIONS.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Service Card PIN / Redemption Code</label>
                            <input
                              type="text"
                              className="form-input text-sm monospace"
                              placeholder="e.g. 1234-5678-9012"
                              value={line.servicePin || ''}
                              onChange={(e) => updateLine(line.id, 'servicePin', e.target.value)}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Plan / Denomination</label>
                            <input
                              type="text"
                              className="form-input text-sm"
                              list={`dev-card-denom-${key}`}
                              placeholder="e.g. $45 Unlimited 30-Day"
                              value={line.servicePinPlan || ''}
                              onChange={(e) => updateLine(line.id, 'servicePinPlan', e.target.value)}
                            />
                            <datalist id={`dev-card-denom-${key}`}>
                              {SERVICE_CARD_DENOM_SUGGESTIONS.map((opt) => (
                                <option key={opt} value={opt} />
                              ))}
                            </datalist>
                            <div className="quick-pick-chips">
                              {SERVICE_CARD_DENOM_SUGGESTIONS.slice(0, 4).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  className={`quick-pick-chip${line.servicePinPlan === opt ? ' active' : ''}`}
                                  onClick={() => updateLine(line.id, 'servicePinPlan', opt)}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label text-xs">Purchase Price ($)</label>
                            <input
                              type="text"
                              className="form-input text-sm"
                              list={`dev-card-price-${key}`}
                              placeholder="e.g. $45.00"
                              value={line.servicePinPrice || ''}
                              onChange={(e) => updateLine(line.id, 'servicePinPrice', e.target.value)}
                            />
                            <datalist id={`dev-card-price-${key}`}>
                              {['$25', '$30', '$35', '$40', '$45', '$50', '$55', '$60'].map((p) => (
                                <option key={p} value={p} />
                              ))}
                            </datalist>
                            <div className="quick-pick-chips">
                              {['$25', '$35', '$45', '$55'].map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  className={`quick-pick-chip${line.servicePinPrice === p ? ' active' : ''}`}
                                  onClick={() => updateLine(line.id, 'servicePinPrice', p)}
                                >
                                  {p}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
