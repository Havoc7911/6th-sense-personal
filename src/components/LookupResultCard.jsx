import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText, ClipboardList, CheckCircle, AlertCircle, ShieldCheck,
  ReceiptText, Printer, ExternalLink, Target, Package, Circle,
  Paperclip, Download, MessageSquare, User, TrendingUp,
} from 'lucide-react';
import {
  fetchTicketEvents,
  fetchTicketFiles,
  subscribeTicketEvents,
  subscribeTicketFiles,
  generateInvoicePrint,
  generateServiceSummaryPrint,
  generateCostSavingAuditPrint,
} from '../api/data';
import { generateConsultingActionPlanPrint } from '../lib/consultingExport';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatTicketId } from '../lib/ticketId';
import { formatJobType } from '../lib/formatJobType';
import {
  ticketRequiresAuthorization,
  getTicketClientAuthorization,
  formatAuthorizationDateTime,
} from '../lib/authorization';
import {
  extractPaymentSchedule,
  calculateInvoiceTotals,
  computeRetainerAmount,
  computeMilestoneBreakdown,
} from '../lib/invoiceSchedule';
import { isScheduledEventType } from '../lib/serviceLogSchema';
import {
  normalizeDeviceLine,
  extractChildList,
  calculateAgeFromDob,
} from '../lib/deviceSchema';
import {
  getTicketObjectives,
  getTicketResources,
  CLIENT_TIER_DISPLAY,
  resolveAssigneeDisplay,
} from '../lib/consultingSchema';
import { formatDocumentTitle, classifyFile } from '../lib/filePreviewUtils';
import DeviceLineDisplay from './DeviceLineDisplay';
import ClientServiceLogView from './ClientServiceLogView';
import ClientMeetingsCard from './ClientMeetingsCard';
import ClientAuditReportView from './ClientAuditReportView';

function isCostSavingAuditRecord(rec) {
  if (!rec) return false;
  if (rec.service === 'cost-saving-audit' || rec.job_type === 'cost-saving-audit') return true;
  if (rec.request_type === 'audit_action_plan') return true;
  const intakeObj = rec.intake?.rawIntake || rec.raw?.intake || rec.intake || {};
  if (intakeObj.auditAnswers || intakeObj.breakdown || intakeObj.matchedProgramsSnapshot) return true;
  return /Cost-Saving Audit|Ongoing Monthly Savings/i.test(rec.description || '');
}

function getNormalizedDeviceLines(rec) {
  if (!rec) return [];
  const intakeObj = rec.intake?.rawIntake || rec.raw?.intake || rec.intake || {};
  const hasNoDevices =
    intakeObj.hasDevices === false || rec.device_type === 'None / Consulting';
  if (Array.isArray(intakeObj.lines) && intakeObj.lines.length > 0) {
    return intakeObj.lines.map((l, i) => normalizeDeviceLine(l, i));
  }
  if (hasNoDevices) return [];
  if (rec.device_type || rec.brand || rec.model || rec.os || rec.provider || rec.imei || rec.iccid) {
    return [normalizeDeviceLine({
      type: rec.device_type || 'Smartphone',
      brand: rec.brand || '',
      model: rec.model || intakeObj.model || '',
      os: rec.os || '',
      provider: rec.provider || '',
      imei: rec.imei || '',
      imei2: rec.imei2 || '',
      iccid: rec.iccid || '',
      iccid2: rec.iccid2 || '',
    }, 0)];
  }
  return [];
}

function stripEmbeddedBlocks(raw = '') {
  return String(raw || '')
    .replace(/--- Client Goals \/ Objectives ---[\s\S]*?(?=---|$)/gi, '')
    .replace(/--- Per-Line Device & Service Details ---[\s\S]*?(?=---|$)/gi, '')
    .replace(/--- Cost-Saving Audit[\s\S]*?(?=---|$)/gi, '')
    .replace(/--- Audit Questionnaire Details ---[\s\S]*?(?=---|$)/gi, '')
    .replace(/--- Landline Service Details ---[\s\S]*?(?=---|$)/gi, '')
    .trim();
}

export default function LookupResultCard({ lookupResult }) {
  const d = lookupResult?.data;
  const isTicket = lookupResult?.type === 'ticket';
  const [ticketEvents, setTicketEvents] = useState([]);
  const [ticketFiles, setTicketFiles] = useState([]);

  useEffect(() => {
    if (!isTicket || !d?.id || !isSupabaseConfigured()) {
      setTicketEvents([]);
      setTicketFiles([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const [evRows, fileRows] = await Promise.all([
          fetchTicketEvents(d.id).catch(() => []),
          fetchTicketFiles(d.id).catch(() => []),
        ]);
        if (!cancelled) {
          setTicketEvents(Array.isArray(evRows) ? evRows : []);
          setTicketFiles(Array.isArray(fileRows) ? fileRows : []);
        }
      } catch {
        if (!cancelled) {
          setTicketEvents([]);
          setTicketFiles([]);
        }
      }
    })();

    const unsubEvents = subscribeTicketEvents(d.id, () => {
      fetchTicketEvents(d.id)
        .then((rows) => { if (!cancelled) setTicketEvents(Array.isArray(rows) ? rows : []); })
        .catch(() => {});
    });
    const unsubFiles = subscribeTicketFiles(d.id, () => {
      fetchTicketFiles(d.id)
        .then((rows) => { if (!cancelled) setTicketFiles(Array.isArray(rows) ? rows : []); })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      unsubEvents();
      unsubFiles();
    };
  }, [isTicket, d?.id]);

  const isAudit = useMemo(() => isCostSavingAuditRecord(d), [d]);
  const deviceLines = useMemo(() => getNormalizedDeviceLines(d), [d]);
  const childList = useMemo(() => {
    if (!d) return [];
    const intakeObj = d.intake?.rawIntake || d.raw?.intake || d.intake || {};
    return extractChildList(deviceLines, intakeObj.childInfo || []);
  }, [d, deviceLines]);

  if (!d) return null;

  const codeDisplay = d.ticket_code || formatTicketId(d.id);
  const serviceTitle = formatJobType(d.job_type || d.service) || (isTicket ? 'Service Ticket' : 'General Request');
  const statusSlug = (d.status || 'pending').toLowerCase().replace(/ /g, '-');
  const prioritySlug = (d.priority || 'normal').toLowerCase();
  const visibleObjectives = getTicketObjectives(d).filter((o) => o.clientVisible !== false);
  const ticketResources = getTicketResources(d);
  const scheduledEvents = ticketEvents.filter((ev) => isScheduledEventType(ev.event_type));
  const totals = calculateInvoiceTotals(d.invoice_items || []);
  const paymentSchedule = extractPaymentSchedule(d);
  const retainerAmount = computeRetainerAmount(paymentSchedule, totals.subtotal);
  const milestoneBreakdown = computeMilestoneBreakdown(paymentSchedule, totals.subtotal);
  const clientAuth = isTicket ? getTicketClientAuthorization(d) : null;
  const needsAuth = isTicket ? ticketRequiresAuthorization(d) : false;
  const hasInvoiceOrEstimate = totals.billableItems.length > 0 || Boolean(d.estimate_amount);
  const cleanedDescription = stripEmbeddedBlocks(d.description);
  const cleanedNotes = stripEmbeddedBlocks(d.notes);
  const portalUrl = `/portal?email=${encodeURIComponent(d.email || '')}&code=${encodeURIComponent(codeDisplay || '')}`;

  return (
    <div className="lookup-report-shell animate-fade-in">
      {/* ── Header Panel ── */}
      <div className="lookup-report-header">
        <div className="lookup-report-header-left">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span className="lookup-code-pill">
              {isTicket ? <FileText size={14} /> : <ClipboardList size={14} />}
              {codeDisplay}
            </span>
            <span className="dev-badge blue" style={{ fontSize: '0.68rem' }}>
              {isTicket ? 'Service Ticket' : 'Information Request'}
            </span>
            <span className={`status-badge ${statusSlug}`}>{d.status || 'Pending'}</span>
            {d.priority && (
              <span className={`priority-badge ${prioritySlug}`}>{d.priority} Priority</span>
            )}
            {clientAuth && (
              <span className="dev-badge emerald" style={{ fontSize: '0.68rem' }}>
                <CheckCircle size={11} /> Digitally Authorized
              </span>
            )}
            {needsAuth && (
              <span className="dev-badge orange" style={{ fontSize: '0.68rem' }}>
                <AlertCircle size={11} /> Authorization Required
              </span>
            )}
          </div>
          <h3 className="lookup-report-title">{serviceTitle}</h3>
          <p className="text-xs text-muted m-0">
            Submitted {d.created_at ? new Date(d.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
            {clientAuth?.signedAt ? ` · Authorized ${formatAuthorizationDateTime(clientAuth.signedAt)}` : ''}
          </p>
        </div>

        <div className="lookup-report-actions">
          {isAudit && (
            <button
              type="button"
              className="button secondary small-btn"
              style={{ fontSize: '0.74rem', padding: '0.38rem 0.72rem' }}
              onClick={() => generateCostSavingAuditPrint(d)}
            >
              <TrendingUp size={13} /> Print Audit Report
            </button>
          )}
          {isTicket && hasInvoiceOrEstimate && (
            <button
              type="button"
              className="button secondary small-btn"
              style={{ fontSize: '0.74rem', padding: '0.38rem 0.72rem' }}
              onClick={() => generateInvoicePrint({ ...d, invoiceStatus: d.invoice_status, invoiceItems: d.invoice_items })}
            >
              <ReceiptText size={13} /> Print Invoice
            </button>
          )}
          {isTicket && (ticketEvents.length > 0 || d.summary) && (
            <button
              type="button"
              className="button secondary small-btn"
              style={{ fontSize: '0.74rem', padding: '0.38rem 0.72rem' }}
              onClick={() => generateServiceSummaryPrint(d, ticketEvents, ticketFiles)}
            >
              <Printer size={13} /> Print Summary
            </button>
          )}
          {(visibleObjectives.length > 0 || ticketResources.length > 0) && (
            <button
              type="button"
              className="button secondary small-btn"
              style={{ fontSize: '0.74rem', padding: '0.38rem 0.72rem' }}
              onClick={() => generateConsultingActionPlanPrint(d, visibleObjectives, ticketResources, { clientOnly: true })}
            >
              <Printer size={13} /> Print Action Plan
            </button>
          )}
          <Link
            to={portalUrl}
            className="button small-btn"
            style={{ fontSize: '0.74rem', padding: '0.38rem 0.78rem', textDecoration: 'none' }}
          >
            Open in Client Portal <ExternalLink size={12} />
          </Link>
        </div>
      </div>

      {/* ── Overview & Client Metadata Card ── */}
      <div className="dev-card">
        <div className="dev-card-header">
          <span className="dev-card-title">
            <User size={15} /> Overview &amp; Request Details
          </span>
          {d.invoice_status && (
            <span className="dev-badge orange" style={{ fontSize: '0.68rem' }}>
              {d.invoice_status}
            </span>
          )}
        </div>
        <div className="dev-card-body">
          <div className="dev-spec-grid-3">
            <div>
              <span className="text-muted block text-xs">Client Name</span>
              <strong>{d.name || '—'}</strong>
            </div>
            <div>
              <span className="text-muted block text-xs">Service Type</span>
              <strong>{serviceTitle}</strong>
            </div>
            <div>
              <span className="text-muted block text-xs">Submitted</span>
              <strong>{d.created_at ? new Date(d.created_at).toLocaleDateString() : '—'}</strong>
            </div>
            {d.preferred_contact && (
              <div>
                <span className="text-muted block text-xs">Preferred Contact</span>
                <strong>{d.preferred_contact}</strong>
              </div>
            )}
            <div>
              <span className="text-muted block text-xs">Authorization</span>
              <strong style={{ color: clientAuth || d.accepted_at ? '#34D399' : needsAuth ? '#FB923C' : '#E2E8F0' }}>
                {clientAuth
                  ? `Signed by ${clientAuth.signedBy}`
                  : d.accepted_at
                    ? `Authorized ${new Date(d.accepted_at).toLocaleDateString()}`
                    : needsAuth
                      ? 'Awaiting Signature'
                      : 'Not Required / Pending'}
              </strong>
            </div>
            {hasInvoiceOrEstimate && (
              <div>
                <span className="text-muted block text-xs">Estimate / Invoice Total</span>
                <strong className="monospace" style={{ color: '#FB923C' }}>
                  {totals.subtotal > 0
                    ? `$${totals.subtotal.toFixed(2)}`
                    : d.estimate_amount
                      ? `$${Number(d.estimate_amount).toFixed(2)}`
                      : (totals.hasHourly ? 'Hourly / TBD' : 'TBD')}
                </strong>
              </div>
            )}
          </div>

          {(d.snap_medicaid || d.hardship_financing || d.eligible_for_unlock != null) && (
            <div className="meta-badges-row" style={{ marginTop: '0.85rem' }}>
              {d.snap_medicaid && (
                <span className={`dev-badge ${String(d.snap_medicaid).toLowerCase() === 'yes' ? 'emerald' : ''}`}>
                  SNAP / Medicaid: {String(d.snap_medicaid).toLowerCase() === 'yes' ? 'Yes' : String(d.snap_medicaid).toLowerCase() === 'no' ? 'No' : d.snap_medicaid}
                </span>
              )}
              {d.hardship_financing && (
                <span className="dev-badge orange">Hardship Consideration Requested</span>
              )}
              {d.eligible_for_unlock != null && (
                <span className={`dev-badge ${d.eligible_for_unlock ? 'emerald' : ''}`}>
                  Unlock Eligible: {d.eligible_for_unlock ? 'Yes' : 'No'}
                </span>
              )}
            </div>
          )}

          {d.hardship_details && (
            <div className="client-hardship-box" style={{ marginTop: '0.75rem' }}>
              <strong style={{ display: 'block', fontSize: '0.68rem', textTransform: 'uppercase', marginBottom: '0.2rem' }}>
                Hardship Note
              </strong>
              {d.hardship_details}
            </div>
          )}

          {childList.length > 0 && (
            <div className="client-child-card" style={{ marginTop: '0.75rem' }}>
              <div className="client-child-card-title">Parental-Managed Child Information</div>
              {childList.map((c, ci) => {
                const age = calculateAgeFromDob(c.dob);
                return (
                  <div key={ci} style={{ marginBottom: ci < childList.length - 1 ? '0.35rem' : 0 }}>
                    <strong>{c.name || 'Child'}</strong> — {c.dob ? `DOB: ${c.dob}${age !== null ? ` (Age ${age})` : ''}` : 'DOB: —'}
                    {c.email ? ` • ${c.email}` : ''}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Cost Saving Audit Report View (when applicable) ── */}
      {isAudit && (
        <div className="lookup-section-panel">
          <ClientAuditReportView record={d} isQuote={!isTicket} />
        </div>
      )}

      {/* ── Job Estimate, Invoice & Payment Schedule ── */}
      {hasInvoiceOrEstimate && (
        <div className="dev-card">
          <div className="dev-card-header">
            <span className="dev-card-title">
              <ReceiptText size={15} style={{ color: '#FB923C' }} /> Job Estimate, Invoice &amp; Payment Schedule
            </span>
            <span className="dev-badge orange" style={{ fontSize: '0.68rem' }}>
              {d.invoice_status || 'Estimate'}
            </span>
          </div>
          <div className="dev-card-body">
            {totals.billableItems.length > 0 ? (
              <div className="dev-table-wrap">
                <table className="dev-spec-table">
                  <thead>
                    <tr>
                      <th>Item / Service</th>
                      <th style={{ textAlign: 'center', width: '70px' }}>Qty</th>
                      <th style={{ textAlign: 'right', width: '115px' }}>Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.billableItems.map((item, idx) => (
                      <tr key={idx}>
                        <td>{item.description}</td>
                        <td style={{ textAlign: 'center' }}>{item.qty || 1}</td>
                        <td className="monospace" style={{ textAlign: 'right', color: '#FB923C', fontWeight: 700 }}>
                          {item.price || 'TBD'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'rgba(249, 115, 22, 0.08)' }}>
                      <td colSpan={2} style={{ fontWeight: 700, color: '#F8FAFC' }}>Invoice Total</td>
                      <td className="monospace" style={{ textAlign: 'right', fontWeight: 800, color: '#FB923C' }}>
                        {totals.hasHourly && totals.subtotal <= 0 ? 'TBD' : `$${totals.subtotal.toFixed(2)}`}
                      </td>
                    </tr>
                    {totals.totalPaid > 0 && (
                      <tr>
                        <td colSpan={2} style={{ color: '#34D399' }}>Payments Applied</td>
                        <td className="monospace" style={{ textAlign: 'right', color: '#34D399', fontWeight: 700 }}>
                          -${totals.totalPaid.toFixed(2)}
                        </td>
                      </tr>
                    )}
                    {totals.totalPaid > 0 && (
                      <tr>
                        <td colSpan={2} style={{ fontWeight: 700, color: '#CBD5E1' }}>Remaining Balance</td>
                        <td className="monospace" style={{ textAlign: 'right', color: totals.balanceDue > 0 ? '#FB923C' : '#34D399', fontWeight: 800 }}>
                          ${totals.balanceDue.toFixed(2)}
                        </td>
                      </tr>
                    )}
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="flex justify-between items-center flex-wrap gap-2">
                <span className="text-muted text-sm">Quoted Estimate Amount</span>
                <strong className="monospace" style={{ fontSize: '1.25rem', color: '#FB923C' }}>
                  ${Number(d.estimate_amount).toFixed(2)}
                </strong>
              </div>
            )}

            {paymentSchedule.retainer.enabled && (
              <div className="client-schedule-box retainer" style={{ marginTop: '0.85rem' }}>
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <div>
                    <div className="text-xs font-bold" style={{ color: '#FB923C', textTransform: 'uppercase' }}>
                      Retainer · {paymentSchedule.retainer.dueTiming || 'Due Immediately'}
                    </div>
                    <div className="text-sm font-semibold" style={{ color: '#F8FAFC' }}>
                      {paymentSchedule.retainer.label || 'Retainer due upon authorization'} (
                      {paymentSchedule.retainer.mode === 'percent' ? `${paymentSchedule.retainer.value}%` : `$${paymentSchedule.retainer.value}`})
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="monospace" style={{ fontSize: '1.05rem', fontWeight: 800, color: '#F97316' }}>
                      ${retainerAmount.toFixed(2)}
                    </div>
                    <span className={`dev-badge ${paymentSchedule.retainer.paid ? 'emerald' : 'orange'}`} style={{ fontSize: '0.66rem' }}>
                      {paymentSchedule.retainer.paid ? 'PAID' : 'DUE IMMEDIATELY'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {milestoneBreakdown.rows.length > 0 && (
              <div className="client-schedule-box" style={{ marginTop: '0.85rem' }}>
                <div className="flex justify-between items-center mb-2">
                  <strong className="text-xs" style={{ color: '#60A5FA', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Milestone Payment Schedule
                  </strong>
                  <span className="text-xs text-muted">
                    {milestoneBreakdown.totalPercent.toFixed(1)}% (${milestoneBreakdown.totalAmount.toFixed(2)})
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {milestoneBreakdown.rows.map((m) => (
                    <div key={m.id} className="flex justify-between items-center flex-wrap gap-2 text-xs" style={{ padding: '0.45rem 0.65rem', background: 'rgba(8,11,18,0.45)', borderRadius: '8px', border: '1px solid rgba(191,219,254,0.14)' }}>
                      <div>
                        <strong style={{ color: '#F8FAFC' }}>{m.title}</strong>
                        <span className="text-muted"> ({m.mode === 'percent' ? `${m.value}%` : `$${m.value}`})</span>
                        {m.condition && <div className="text-muted">{m.condition}{m.dueDate ? ` · Target: ${m.dueDate}` : ''}</div>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`dev-badge ${m.status === 'Paid' ? 'emerald' : m.status === 'Due Now' ? 'orange' : 'blue'}`} style={{ fontSize: '0.66rem' }}>
                          {m.status}
                        </span>
                        <strong className="monospace" style={{ color: '#34D399' }}>${m.computedAmount.toFixed(2)}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {paymentSchedule.paymentPlan.enabled && paymentSchedule.paymentPlan.schedule.length > 0 && (
              <div className="client-schedule-box" style={{ marginTop: '0.85rem' }}>
                <div className="flex justify-between items-center mb-2">
                  <strong className="text-xs" style={{ color: '#60A5FA', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Payment Plan ({paymentSchedule.paymentPlan.frequency})
                  </strong>
                  {paymentSchedule.paymentPlan.downPayment && (
                    <span className="text-xs text-muted">
                      Down Payment: ${Number(paymentSchedule.paymentPlan.downPayment).toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  {paymentSchedule.paymentPlan.schedule.map((row, idx) => (
                    <div key={row.id || idx} className="flex justify-between items-center text-xs" style={{ padding: '0.45rem 0.65rem', background: 'rgba(8,11,18,0.45)', borderRadius: '8px', border: '1px solid rgba(191,219,254,0.14)' }}>
                      <span style={{ color: '#F8FAFC', fontWeight: 600 }}>
                        Installment #{row.number || idx + 1} · Due {row.dueDate || 'TBD'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`dev-badge ${row.status === 'Paid' ? 'emerald' : row.status === 'Due Now' ? 'orange' : 'blue'}`} style={{ fontSize: '0.66rem' }}>
                          {row.status || 'Pending'}
                        </span>
                        <strong className="monospace" style={{ color: '#34D399' }}>
                          ${(parseFloat(row.amount) || 0).toFixed(2)}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {needsAuth && (
              <div className="mt-3 flex justify-end">
                <Link to={portalUrl} className="button accept-btn small-btn" style={{ textDecoration: 'none', padding: '0.5rem 1rem', fontSize: '0.8rem' }}>
                  <ShieldCheck size={14} /> Review &amp; Authorize in Client Portal
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Scheduled Meetings & Consultations ── */}
      {scheduledEvents.length > 0 && (
        <ClientMeetingsCard
          meetings={scheduledEvents}
          title="Scheduled Meetings & Consultations"
        />
      )}

      {/* ── Service Log & Progress Summary (Structured Cards & Table) ── */}
      {isTicket && (ticketEvents.length > 0 || d.summary) && (
        <ClientServiceLogView
          ticket={d}
          events={ticketEvents}
          onPrintSummary={() => generateServiceSummaryPrint(d, ticketEvents, ticketFiles)}
        />
      )}

      {/* ── Device & Line Specifications ── */}
      {deviceLines.length > 0 && (
        <DeviceLineDisplay lines={deviceLines} />
      )}

      {/* ── Goals, Action Plan & Required Resources ── */}
      {(visibleObjectives.length > 0 || ticketResources.length > 0) && (
        <div className="dev-card">
          <div className="dev-card-header">
            <span className="dev-card-title">
              <Target size={15} style={{ color: 'var(--primary)' }} /> Goals, Action Plan &amp; Needed Items
            </span>
          </div>
          <div className="dev-card-body flex flex-col gap-3">
            {visibleObjectives.map((obj) => (
              <div key={obj.id} className="client-portal-obj-card">
                <div className="flex justify-between items-center flex-wrap gap-2 mb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="obj-code-pill">{obj.code}</span>
                    <span className={`obj-tier-badge obj-tier-${(obj.tier || 'Primary').toLowerCase()}`}>
                      {CLIENT_TIER_DISPLAY[obj.tier] || obj.tier}
                    </span>
                  </div>
                  <span className="status-badge" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>{obj.status}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#F8FAFC' }}>{obj.title}</div>
                {obj.description && (
                  <div className="text-xs text-muted mt-1" style={{ whiteSpace: 'pre-wrap' }}>{obj.description}</div>
                )}
                {(obj.steps || []).length > 0 && (
                  <div className="obj-steps-box" style={{ marginTop: '0.6rem' }}>
                    {obj.steps.map((s) => (
                      <div key={s.id} className={`obj-step-row ${s.completed ? 'completed' : ''}`}>
                        <span className="obj-step-check" style={{ cursor: 'default' }}>
                          {s.completed ? <CheckCircle size={14} /> : <Circle size={14} />}
                        </span>
                        <div className="obj-step-content">
                          <div className="obj-step-title-line">
                            <span className="obj-step-num">Step {s.order}:</span>
                            <span className="obj-step-title">{s.title}</span>
                            <span className="obj-step-owner">{resolveAssigneeDisplay(s.assignedTo, d.name)}</span>
                          </div>
                          {s.instructions && <div className="obj-step-inst">{s.instructions}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {ticketResources.length > 0 && (
              <div>
                <h4 className="flex items-center gap-2 text-xs font-bold mb-2" style={{ color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Package size={14} /> Required Resources &amp; Checklist
                </h4>
                <div className="flex flex-col gap-2">
                  {ticketResources.map((r) => (
                    <div key={r.id} className="res-card" style={{ padding: '0.65rem 0.85rem' }}>
                      <div className="flex justify-between items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="obj-code-pill res">{r.code}</span>
                          <strong style={{ fontSize: '0.88rem', color: '#F8FAFC' }}>{r.name}</strong>
                        </div>
                        <span className="res-cat-badge">{r.status}</span>
                      </div>
                      <div className="text-xs text-muted mt-1">
                        {r.category} • Responsible: <strong style={{ color: '#F8FAFC' }}>{resolveAssigneeDisplay(r.assignedTo, d.name)}</strong>
                      </div>
                      {r.notes && <div className="text-xs text-muted mt-1">{r.notes}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Tech Response ── */}
      {d.tech_response && (
        <div className="dev-card" style={{ borderColor: 'rgba(249, 115, 22, 0.38)', background: 'rgba(249, 115, 22, 0.08)' }}>
          <div className="dev-card-header" style={{ background: 'rgba(249, 115, 22, 0.12)' }}>
            <span className="dev-card-title" style={{ color: '#FB923C' }}>
              <MessageSquare size={15} /> Tech Response
            </span>
          </div>
          <div className="dev-card-body">
            <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.88rem', lineHeight: 1.6, color: '#F8FAFC' }}>
              {d.tech_response}
            </p>
          </div>
        </div>
      )}

      {/* ── Clean Notes / Description ── */}
      {(cleanedDescription || cleanedNotes) && (
        <div className="dev-card">
          <div className="dev-card-header">
            <span className="dev-card-title">
              <FileText size={15} /> {cleanedDescription ? 'Request Description' : 'Additional Notes'}
            </span>
          </div>
          <div className="dev-card-body">
            <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.86rem', lineHeight: 1.6, color: '#E2E8F0' }}>
              {cleanedDescription || cleanedNotes}
            </p>
          </div>
        </div>
      )}

      {/* ── Attached Documents & Photos ── */}
      {ticketFiles.length > 0 && (
        <div className="dev-card">
          <div className="dev-card-header">
            <span className="dev-card-title">
              <Paperclip size={15} style={{ color: '#C084FC' }} /> Attached Documents &amp; Photos ({ticketFiles.length})
            </span>
          </div>
          <div className="dev-card-body">
            <div className="client-files-grid" style={{ marginTop: 0 }}>
              {ticketFiles.map((f) => {
                const docTitle = formatDocumentTitle(f.file_name);
                const isImg = classifyFile(f.file_name, f.storage_path).kind === 'image';
                return (
                  <div key={f.id} className="client-file-card">
                    {isImg ? (
                      <a href={f.storage_path} target="_blank" rel="noreferrer">
                        <img src={f.storage_path} alt={docTitle} className="client-file-thumb" />
                      </a>
                    ) : (
                      <div className="client-file-icon-box">
                        <FileText size={24} />
                      </div>
                    )}
                    <div className="client-file-card-meta">
                      <span className="client-file-card-name" title={docTitle}>{docTitle}</span>
                      <div className="flex items-center justify-between gap-2">
                        <a href={f.storage_path} target="_blank" rel="noreferrer" className="text-xs" style={{ color: '#60A5FA', fontWeight: 600 }}>
                          View ↗
                        </a>
                        <a href={f.storage_path} download={f.file_name} target="_blank" rel="noreferrer" className="text-xs" style={{ color: '#FB923C', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Download size={11} /> Save
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
