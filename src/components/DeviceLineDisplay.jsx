import { Smartphone, Tablet, Laptop, Monitor, Cpu, Copy, Check, User } from 'lucide-react';
import {
  isMobileDeviceType,
  isComputerDeviceType,
  calculateAgeFromDob,
} from '../lib/deviceSchema';
import './PortalComponents.css';

function pickIcon(type) {
  if (type === 'Tablet') return Tablet;
  if (type === 'Laptop') return Laptop;
  if (type === 'Desktop') return Monitor;
  if (type === 'Other') return Cpu;
  return Smartphone;
}

function CopyPill({ value, copyId, copiedFieldId, onCopy }) {
  if (!value) return <span>—</span>;
  return (
    <div className="identifier-pill">
      <span>{value}</span>
      {onCopy && (
        <button
          type="button"
          onClick={() => onCopy(value, copyId)}
          className="copy-mini-btn"
          title="Copy value"
        >
          {copiedFieldId === copyId ? <Check size={12} style={{ color: '#34D399' }} /> : <Copy size={12} />}
          {copiedFieldId === copyId ? 'Copied' : 'Copy'}
        </button>
      )}
    </div>
  );
}

export default function DeviceLineDisplay({
  lines = [],
  copiedFieldId = null,
  onCopy = null,
  emptyText = 'No device details recorded.',
}) {
  if (!Array.isArray(lines) || lines.length === 0) {
    return <p className="text-muted text-sm">{emptyText}</p>;
  }

  return (
    <div>
      {lines.map((line, idx) => {
        const Icon = pickIcon(line.type);
        const isMobile = isMobileDeviceType(line.type);
        const isComputer = isComputerDeviceType(line.type);
        const childAge = calculateAgeFromDob(line.childDob);
        const providerName = line.provider === 'Other' ? (line.otherProvider || 'Other') : line.provider;
        const deviceHeading = [line.brand, line.model].filter(Boolean).join(' ') || line.type || 'Device';

        return (
          <div key={line.id || idx} className="dev-card">
            <div className="dev-card-header">
              <span className="dev-card-title">
                <Icon size={16} />
                {lines.length > 1
                  ? `${idx === 0 ? 'Primary Device / Line' : `Device / Line #${idx + 1}`}: ${deviceHeading} (${line.type || 'Device'})`
                  : `${deviceHeading} (${line.type || 'Device'})`}
              </span>
              <div className="dev-card-badges">
                {isMobile && line.phoneNumber && (
                  <span className="dev-badge emerald">📞 {line.phoneNumber}</span>
                )}
                {isMobile && line.lockStatus && (
                  <span className="dev-badge blue">Lock: {line.lockStatus}</span>
                )}
                {isComputer && line.ram && (
                  <span className="dev-badge blue">RAM: {line.ram}</span>
                )}
                {line.managed && line.managed !== 'No' && (
                  <span className="dev-badge purple">
                    {line.managed === 'Parental' ? 'Parental Managed' : `${line.managed} Managed`}
                  </span>
                )}
              </div>
            </div>

            <div className="dev-table-wrap">
              <table className="dev-spec-table">
                <tbody>
                  {/* ── System / Device Overview ── */}
                  <tr>
                    <th colSpan={4}>Device Overview</th>
                  </tr>
                  <tr>
                    <td className="dev-lbl">Brand &amp; Model</td>
                    <td className="dev-val">{[line.brand, line.model].filter(Boolean).join(' ') || '—'}</td>
                    <td className="dev-lbl">Operating System</td>
                    <td className="dev-val">{line.os || '—'}</td>
                  </tr>
                  <tr>
                    <td className="dev-lbl">Serial / Service Tag</td>
                    <td className="dev-val monospace">{line.serialNumber || '—'}</td>
                    <td className="dev-lbl">Managed Status</td>
                    <td className="dev-val">
                      {line.managed === 'Parental'
                        ? 'Parental Managed (Child)'
                        : line.managed && line.managed !== 'No'
                          ? `${line.managed} Managed`
                          : 'Personal'}
                    </td>
                  </tr>

                  {/* ── Child Info Row (when Parental Managed) ── */}
                  {(line.managed === 'Parental' || line.childName || line.childDob || line.childEmail) && (
                    <>
                      <tr>
                        <th colSpan={4} style={{ color: '#C084FC', background: 'rgba(168, 85, 247, 0.08)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            <User size={12} /> Parental-Managed Child Information
                          </span>
                        </th>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Child Name</td>
                        <td className="dev-val">{line.childName || '—'}</td>
                        <td className="dev-lbl">Date of Birth / Age</td>
                        <td className="dev-val">
                          {line.childDob
                            ? `${line.childDob}${childAge !== null ? ` (${childAge} yrs)` : ''}`
                            : '—'}
                        </td>
                      </tr>
                      {line.childEmail && (
                        <tr>
                          <td className="dev-lbl">Child Email / ID</td>
                          <td className="dev-val" colSpan={3}>{line.childEmail}</td>
                        </tr>
                      )}
                    </>
                  )}

                  {/* ── Laptop / Desktop Specs ── */}
                  {isComputer && (
                    <>
                      <tr>
                        <th colSpan={4}>Compute, Memory &amp; Storage</th>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Processor (CPU)</td>
                        <td className="dev-val">{line.cpu || '—'}</td>
                        <td className="dev-lbl">Graphics (GPU)</td>
                        <td className="dev-val">{line.gpu || '—'}</td>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Memory (RAM)</td>
                        <td className="dev-val">{line.ram || '—'}</td>
                        <td className="dev-lbl">Disk Drives / Storage</td>
                        <td className="dev-val">{line.storage || '—'}</td>
                      </tr>
                      <tr>
                        <th colSpan={4}>Ports &amp; Networking</th>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Ports &amp; Expansion</td>
                        <td className="dev-val">{line.ports || '—'}</td>
                        <td className="dev-lbl">Networking &amp; Connectivity</td>
                        <td className="dev-val">{line.networking || '—'}</td>
                      </tr>
                    </>
                  )}

                  {/* ── Other Device Specs ── */}
                  {!isMobile && !isComputer && (
                    <>
                      <tr>
                        <th colSpan={4}>Connectivity &amp; Hardware</th>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Ports / Interfaces</td>
                        <td className="dev-val">{line.ports || '—'}</td>
                        <td className="dev-lbl">Networking &amp; Connectivity</td>
                        <td className="dev-val">{line.networking || '—'}</td>
                      </tr>
                      {line.hardwareNotes && (
                        <tr>
                          <td className="dev-lbl">Hardware Specs</td>
                          <td className="dev-val" colSpan={3}>{line.hardwareNotes}</td>
                        </tr>
                      )}
                    </>
                  )}

                  {/* ── Smartphone / Tablet Cellular Identifiers & Plan ── */}
                  {isMobile && (
                    <>
                      <tr>
                        <th colSpan={4}>Cellular Hardware Identifiers</th>
                      </tr>
                      <tr>
                        <td className="dev-lbl">IMEI 1 (Primary)</td>
                        <td className="dev-val monospace">
                          <CopyPill value={line.imei} copyId={`imei1-${idx}`} copiedFieldId={copiedFieldId} onCopy={onCopy} />
                        </td>
                        <td className="dev-lbl">IMEI 2 (eSIM)</td>
                        <td className="dev-val monospace">
                          <CopyPill value={line.imei2} copyId={`imei2-${idx}`} copiedFieldId={copiedFieldId} onCopy={onCopy} />
                        </td>
                      </tr>
                      <tr>
                        <td className="dev-lbl">ICCID 1 (SIM)</td>
                        <td className="dev-val monospace">
                          <CopyPill value={line.iccid} copyId={`iccid1-${idx}`} copiedFieldId={copiedFieldId} onCopy={onCopy} />
                        </td>
                        <td className="dev-lbl">ICCID 2 (SIM 2)</td>
                        <td className="dev-val monospace">
                          <CopyPill value={line.iccid2} copyId={`iccid2-${idx}`} copiedFieldId={copiedFieldId} onCopy={onCopy} />
                        </td>
                      </tr>
                      <tr>
                        <th colSpan={4}>Carrier, Lock &amp; Plan Details</th>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Carrier / Provider</td>
                        <td className="dev-val" style={{ color: '#34D399', fontWeight: 600 }}>{providerName || '—'}</td>
                        <td className="dev-lbl">Line Phone Number</td>
                        <td className="dev-val monospace">{line.phoneNumber || '—'}</td>
                      </tr>
                      <tr>
                        <td className="dev-lbl">SIM Format</td>
                        <td className="dev-val">{line.simType || '—'}</td>
                        <td className="dev-lbl">Lock Status</td>
                        <td className="dev-val">{line.lockStatus || '—'}</td>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Amount Owed / Upgrade</td>
                        <td className="dev-val">
                          {line.amountOwed || '$0'}
                          {line.upgradeEligible ? ` (Upgrade: ${line.upgradeEligible})` : ''}
                        </td>
                        <td className="dev-lbl">Service Status</td>
                        <td className="dev-val">{line.serviceStatus || '—'}</td>
                      </tr>
                      <tr>
                        <td className="dev-lbl">Plan Type &amp; Name</td>
                        <td className="dev-val">
                          {line.planType || '—'}{line.planName ? ` (${line.planName})` : ''}
                        </td>
                        <td className="dev-lbl">Data &amp; Cost</td>
                        <td className="dev-val">
                          {line.dataAllowance || '—'}{line.planPrice ? ` • ${line.planPrice}` : ''}
                        </td>
                      </tr>

                      {(line.hasServicePin || line.hasSimKit) && (
                        <>
                          <tr>
                            <th colSpan={4} style={{ color: 'var(--primary)', background: 'rgba(245, 158, 11, 0.08)' }}>
                              Redemption &amp; SIM Kit Information {line.hasSimKit ? '• [SIM Kit on Hand]' : ''}
                            </th>
                          </tr>
                          <tr>
                            <td className="dev-lbl">Service PIN</td>
                            <td className="dev-val monospace" style={{ color: '#fbbf24', fontWeight: 600 }}>
                              {line.servicePin || '—'}
                            </td>
                            <td className="dev-lbl">PIN Provider / Plan</td>
                            <td className="dev-val">
                              {line.servicePinProvider || providerName || '—'}
                              {line.servicePinPlan ? ` (${line.servicePinPlan})` : ''}
                              {line.servicePinPrice ? ` • ${line.servicePinPrice}` : ''}
                            </td>
                          </tr>
                        </>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
