import { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp, Printer, LayoutGrid, Table as TableIcon,
  ExternalLink, Copy, Check, FileCheck, Gift, Sparkles, ListChecks, Smartphone, Wifi,
} from 'lucide-react';
import { calculateAuditSavings } from '../lib/auditSchema';
import { fetchAuditPrograms, DEFAULT_PROGRAMS, AUDIT_PILLARS } from '../lib/auditPrograms';
import { buildBenefitStepByStepGuides } from '../lib/auditStepGuide';
import { loadWirelessDealsCatalog, isTmobileDeal } from '../lib/wirelessDealsCatalog';
import { SITE_SETTINGS_SYNC_EVENT } from '../lib/siteSettingsSync';
import { generateCostSavingAuditPrint } from '../api/data';
import { formatTicketId } from '../lib/ticketId';
import './PortalComponents.css';

function parseLegacyAuditNumbers(text = '') {
  const s = String(text || '');
  const monthlyMatch = s.match(/(?:Monthly(?:\s+Recurring)?\s+Savings|Est\.\s*Monthly)[:\s]*~?\$([\d,]+(?:\.\d+)?)/i)
    || s.match(/\$([\d,]+(?:\.\d+)?)\s*\/\s*mo/i);
  const annualMatch = s.match(/(?:Annual(?:\s+Recurring)?\s+Savings|Yearly\s+Savings|Year-1\s+(?:Value|Total))[:\s]*~?\$([\d,]+(?:\.\d+)?)/i)
    || s.match(/\$([\d,]+(?:\.\d+)?)\s*\/\s*(?:yr|year)/i);
  const upfrontMatch = s.match(/(?:Immediate|Upfront|Bonuses)[^\n$]*\$([\d,]+(?:\.\d+)?)/i);

  const monthly = monthlyMatch ? Number(monthlyMatch[1].replace(/,/g, '')) : 0;
  const annual = annualMatch ? Number(annualMatch[1].replace(/,/g, '')) : Math.round(monthly * 12);
  const upfront = upfrontMatch ? Number(upfrontMatch[1].replace(/,/g, '')) : 0;
  return { monthly, annual, upfront };
}

export function extractAuditSummaryStats(record) {
  if (!record) return { totalMonthly: 0, totalAnnualRecurring: 0, totalUpfront: 0, totalYearOne: 0 };
  const intakeObj = record.intake?.rawIntake || record.raw?.intake || record.intake || {};
  const hasStructured =
    intakeObj.totalMonthly !== undefined ||
    intakeObj.totalAnnualRecurring !== undefined ||
    intakeObj.totalAnnual !== undefined ||
    Array.isArray(intakeObj.breakdown);

  if (hasStructured) {
    const totalMonthly = Number(intakeObj.totalMonthly || 0);
    const totalAnnualRecurring = Number(intakeObj.totalAnnualRecurring ?? Math.round(totalMonthly * 12));
    const totalUpfront = Number(intakeObj.totalUpfrontAndHardware || 0);
    const totalYearOne = Number(intakeObj.totalAnnual ?? totalAnnualRecurring + totalUpfront);
    return { totalMonthly, totalAnnualRecurring, totalUpfront, totalYearOne };
  }

  const parsed = parseLegacyAuditNumbers(record.description || record.notes || '');
  return {
    totalMonthly: parsed.monthly,
    totalAnnualRecurring: parsed.annual,
    totalUpfront: parsed.upfront,
    totalYearOne: parsed.annual + parsed.upfront,
  };
}

export default function ClientAuditReportView({ record, isQuote = false, forceUnlocked = false }) {
  const [programs, setPrograms] = useState(DEFAULT_PROGRAMS);
  const [wirelessDeals, setWirelessDeals] = useState(() => loadWirelessDealsCatalog());
  const [breakdownView, setBreakdownView] = useState('table'); // 'table' | 'cards'
  const [programView, setProgramView] = useState('table'); // 'table' | 'cards'
  const [dealsView, setDealsView] = useState('table'); // 'table' | 'cards'
  const [guideView, setGuideView] = useState('table'); // 'table' | 'cards'
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    const onSynced = () => setWirelessDeals(loadWirelessDealsCatalog());
    window.addEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(SITE_SETTINGS_SYNC_EVENT, onSynced);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAuditPrograms()
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) setPrograms(list);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const reportData = useMemo(() => {
    if (!record) return null;
    const intakeObj = record.intake?.rawIntake || record.raw?.intake || record.intake || {};
    const answers = intakeObj.auditAnswers || {};
    const hasAnswers = Object.keys(answers).length > 0;
    const screened = hasAnswers ? calculateAuditSavings(answers, programs) : null;

    const matchedPrograms =
      Array.isArray(intakeObj.matchedProgramsSnapshot) && intakeObj.matchedProgramsSnapshot.length > 0
        ? intakeObj.matchedProgramsSnapshot
        : screened?.matchedPrograms || [];

    const breakdown =
      Array.isArray(intakeObj.breakdown) && intakeObj.breakdown.length > 0
        ? intakeObj.breakdown
        : screened?.breakdown || [];

    const legacy = parseLegacyAuditNumbers(record.description || record.notes || '');

    const totalMonthly = Number(
      intakeObj.totalMonthly ?? screened?.totalMonthlyRecurring ?? legacy.monthly ?? 0
    );
    const totalAnnualRecurring = Number(
      intakeObj.totalAnnualRecurring ?? screened?.totalAnnualRecurring ?? (legacy.annual || Math.round(totalMonthly * 12))
    );
    const totalUpfront = Number(
      intakeObj.totalUpfrontAndHardware ?? screened?.totalUpfrontAndHardware ?? legacy.upfront ?? 0
    );
    const totalYearOne = Number(
      intakeObj.totalAnnual ?? totalAnnualRecurring + totalUpfront
    );
    const threeYearProjected = totalAnnualRecurring * 3 + totalUpfront;

    const isUnlocked = Boolean(
      forceUnlocked ||
      intakeObj.reportUnlocked ||
      record.status === 'Authorized' ||
      record.status === 'Completed' ||
      record.status === 'Converted' ||
      record.accepted_at
    );

    return {
      answers,
      hasAnswers,
      matchedPrograms,
      breakdown,
      totalMonthly,
      totalAnnualRecurring,
      totalUpfront,
      totalYearOne,
      threeYearProjected,
      isUnlocked,
      wantsNewPhone:
        answers.needs_new_phone === 'free_phone' ||
        answers.needs_new_phone === 'reduced_phone' ||
        answers.device_status === 'want_upgrade' ||
        matchedPrograms.some((p) => ['DEV-TOTAL-WIRELESS', 'DEV-NON-TMO-MVNO'].includes(p.program_code)),
      isComcastXfinitySubscriber:
        answers.home_internet_provider === 'comcast_xfinity' ||
        matchedPrograms.some((p) => p.program_code === 'XFIN-SUBSCRIBER-EXCL'),
      needsLaptopComputer:
        answers.needs_laptop_computer === 'yes_work_edu_health' ||
        answers.needs_laptop_computer === true ||
        matchedPrograms.some((p) => p.program_code === 'GOV-SOMERSET-LAPTOP'),
      wantsFreeMonthTrial:
        answers.wants_free_month_trial === 'yes_free_month' ||
        answers.wants_free_month_trial === true ||
        matchedPrograms.some((p) => p.program_code === 'OPT-USMOBILE-FREE-MONTH'),
      isConfluenceArea:
        (answers.state || 'PA') === 'PA' &&
        (answers.pa_local_area
          ? answers.pa_local_area === 'confluence_somerset'
          : answers.in_somerset_county !== false),
      auditRef: `AUD-${record.ticket_code || formatTicketId(record.id) || 'REPORT'}`,
    };
  }, [record, programs, forceUnlocked]);

  if (!reportData) return null;

  const {
    answers,
    hasAnswers,
    matchedPrograms,
    breakdown,
    totalMonthly,
    totalAnnualRecurring,
    totalUpfront,
    totalYearOne,
    threeYearProjected,
    auditRef,
  } = reportData;

  const stepGuides = useMemo(
    () => buildBenefitStepByStepGuides(matchedPrograms, answers),
    [matchedPrograms, answers]
  );

  const handleCopy = (key, text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  return (
    <div className="client-audit-report-wrap">
      {/* Header */}
      <div className="client-panel-header-row" style={{ marginBottom: '1rem' }}>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="dev-badge orange" style={{ fontSize: '0.68rem' }}>
              <Sparkles size={11} /> Cost Saving Audit Report
            </span>
            <span className="monospace text-xs text-muted">{auditRef}</span>
          </div>
          <h3 className="text-lg font-semibold m-0 mt-1 flex items-center gap-2">
            <TrendingUp size={19} style={{ color: '#34D399' }} />
            Potential Savings &amp; Benefits Breakdown
          </h3>
        </div>
        <button
          type="button"
          className="button secondary small-btn"
          style={{ fontSize: '0.75rem' }}
          onClick={() => generateCostSavingAuditPrint(record, null, programs)}
        >
          <Printer size={14} /> Print / Save PDF Report
        </button>
      </div>

      {/* Executive Savings KPI Cards */}
      <div className="client-audit-kpi-grid">
        <div className="client-audit-kpi-card emerald">
          <span className="client-audit-kpi-label">Potential Monthly Savings</span>
          <strong className="client-audit-kpi-value emerald">
            ~${Math.round(totalMonthly).toLocaleString()}
            <small>/mo</small>
          </strong>
          <span className="client-audit-kpi-sub">Estimated recurring bill reduction</span>
        </div>

        <div className="client-audit-kpi-card cyan">
          <span className="client-audit-kpi-label">Potential Yearly Savings</span>
          <strong className="client-audit-kpi-value cyan">
            ${Math.round(totalAnnualRecurring).toLocaleString()}
            <small>/yr</small>
          </strong>
          <span className="client-audit-kpi-sub">12-month recurring savings</span>
        </div>

        {totalUpfront > 0 && (
          <div className="client-audit-kpi-card orange">
            <span className="client-audit-kpi-label">Immediate Bonuses &amp; Credits</span>
            <strong className="client-audit-kpi-value orange">
              +${Math.round(totalUpfront).toLocaleString()}
            </strong>
            <span className="client-audit-kpi-sub">One-time promos, grants &amp; buyouts</span>
          </div>
        )}

        <div className="client-audit-kpi-card silver">
          <span className="client-audit-kpi-label">Year-1 Total Impact</span>
          <strong className="client-audit-kpi-value">
            ${Math.round(totalYearOne).toLocaleString()}
          </strong>
          <span className="client-audit-kpi-sub">
            3-Yr Projected: ${Math.round(threeYearProjected).toLocaleString()}
          </span>
        </div>
      </div>

      {/* Audit Scope Snapshot (Table) */}
      {hasAnswers && (
        <div className="dev-card" style={{ marginTop: '1rem' }}>
          <div className="dev-card-header">
            <span className="dev-card-title">
              <FileCheck size={15} /> Audit Scope &amp; Screening Profile
            </span>
            <span className="dev-badge blue" style={{ fontSize: '0.68rem' }}>
              {isQuote ? 'Information Request' : 'Service Ticket'}
            </span>
          </div>
          <div className="dev-table-wrap">
            <table className="dev-spec-table">
              <tbody>
                <tr>
                  <td className="dev-lbl">State</td>
                  <td className="dev-val"><strong>{answers.state || 'PA'}</strong></td>
                  <td className="dev-lbl">Active Mobile Lines</td>
                  <td className="dev-val"><strong>{answers.lines_count || 1}</strong></td>
                </tr>
                <tr>
                  <td className="dev-lbl">Current Carrier</td>
                  <td className="dev-val" style={{ textTransform: 'capitalize' }}>
                    <strong>{(answers.current_carrier || 'Unspecified').replace(/_/g, ' ')}</strong>
                  </td>
                  <td className="dev-lbl">Device Status</td>
                  <td className="dev-val" style={{ textTransform: 'capitalize' }}>
                    <strong>{(answers.device_status || answers.financing_status || 'Evaluated').replace(/_/g, ' ')}</strong>
                  </td>
                </tr>
                <tr>
                  <td className="dev-lbl">Wireless Spend</td>
                  <td className="dev-val" style={{ textTransform: 'capitalize' }}>
                    <strong>{(answers.wireless_spend_bracket || 'Evaluated').replace(/_/g, ' ')}</strong>
                  </td>
                  <td className="dev-lbl">Qualified Programs</td>
                  <td className="dev-val">
                    <strong style={{ color: '#34D399' }}>{matchedPrograms.length} matched</strong>
                  </td>
                </tr>
                <tr>
                  <td className="dev-lbl">New Phone Need</td>
                  <td className="dev-val">
                    <strong>
                      {answers.needs_new_phone === 'free_phone'
                        ? 'Free Phone ($0 / On Us)'
                        : answers.needs_new_phone === 'reduced_phone'
                          ? 'Reduced-Cost Upgrade'
                          : reportData.wantsNewPhone
                            ? 'Upgrade / Deal Screening'
                            : 'Keeping Current Phone'}
                    </strong>
                  </td>
                  <td className="dev-lbl">Home Internet / ISP</td>
                  <td className="dev-val">
                    <strong>
                      {answers.home_internet_provider === 'comcast_xfinity'
                        ? 'Comcast / Xfinity (Exclusives Unlocked)'
                        : answers.home_internet_provider === 'verizon_fios_5g'
                          ? 'Verizon Home / Fios / 5G'
                          : answers.home_internet_provider === 'other_isp'
                            ? 'Other Cable / ISP'
                            : answers.home_internet_provider === 'none'
                              ? 'None / Subsidized'
                              : answers.has_home_internet
                                ? 'Active Home Internet'
                                : 'Evaluated'}
                    </strong>
                  </td>
                </tr>
                <tr>
                  <td className="dev-lbl">Laptop / Computer Need</td>
                  <td className="dev-val">
                    <strong>
                      {reportData.needsLaptopComputer
                        ? `Yes — Work, Education, or Healthcare${answers.in_somerset_county !== false && (answers.state || 'PA') === 'PA' ? ' (Somerset County, PA Library Loan & PA Grant)' : ''}`
                        : 'No / Already Have Reliable Computer Access'}
                    </strong>
                  </td>
                  <td className="dev-lbl">Free Month Trial</td>
                  <td className="dev-val">
                    <strong style={{ color: reportData.wantsFreeMonthTrial ? '#34D399' : undefined }}>
                      {reportData.wantsFreeMonthTrial
                        ? 'Yes — US Mobile 30-Day Free Trial (30GB Data)'
                        : 'Not Requested'}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Categorized Savings Breakdown (Table default / Cards Toggle) */}
      {breakdown.length > 0 && (
        <div className="dev-card" style={{ marginTop: '1rem' }}>
          <div className="dev-card-header">
            <span className="dev-card-title">
              <TrendingUp size={15} /> Categorized Savings Breakdown
            </span>
            <div className="client-view-toggle" role="group" aria-label="Savings breakdown view mode">
              <button
                type="button"
                className={`client-view-toggle-btn ${breakdownView === 'table' ? 'active' : ''}`}
                onClick={() => setBreakdownView('table')}
              >
                <TableIcon size={12} /> Table
              </button>
              <button
                type="button"
                className={`client-view-toggle-btn ${breakdownView === 'cards' ? 'active' : ''}`}
                onClick={() => setBreakdownView('cards')}
              >
                <LayoutGrid size={12} /> Cards
              </button>
            </div>
          </div>
          {breakdownView === 'cards' ? (
            <div className="dev-card-body">
              <div className="client-audit-breakdown-grid">
                {breakdown.map((item, idx) => (
                  <div key={idx} className="client-audit-breakdown-card">
                    <div className="flex justify-between items-start gap-2 flex-wrap">
                      <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.9rem' }}>
                        {item.category}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="dev-badge emerald monospace" style={{ fontSize: '0.72rem' }}>
                          +${Math.round(Number(item.monthly || 0)).toLocaleString()}/mo
                        </span>
                        <span className="dev-badge orange monospace" style={{ fontSize: '0.72rem' }}>
                          +${Math.round(Number(item.annual || 0)).toLocaleString()}/yr
                        </span>
                      </div>
                    </div>
                    {item.insight && (
                      <div className="text-xs" style={{ color: '#CBD5E1', lineHeight: 1.45 }}>
                        {item.insight}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="client-audit-breakdown-total">
                <div>
                  <strong style={{ color: '#F8FAFC', fontSize: '0.88rem' }}>Total Potential Savings</strong>
                  {totalUpfront > 0 && (
                    <div className="text-xs text-muted">
                      Plus +${Math.round(totalUpfront).toLocaleString()} upfront bonuses/credits
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="dev-badge emerald monospace" style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                    +${Math.round(totalMonthly).toLocaleString()}/mo
                  </span>
                  <span className="dev-badge orange monospace" style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                    +${Math.round(totalAnnualRecurring).toLocaleString()}/yr
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="dev-table-wrap">
              <table className="dev-spec-table">
                <thead>
                  <tr>
                    <th>Service Category</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Est. Monthly</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Est. Yearly</th>
                    <th>Optimization &amp; Action Plan</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdown.map((item, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: 700, color: '#F8FAFC' }}>{item.category}</td>
                      <td className="monospace" style={{ textAlign: 'right', color: '#34D399', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        +${Math.round(Number(item.monthly || 0)).toLocaleString()}/mo
                      </td>
                      <td className="monospace" style={{ textAlign: 'right', color: '#FB923C', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        +${Math.round(Number(item.annual || 0)).toLocaleString()}/yr
                      </td>
                      <td style={{ fontSize: '0.78rem', color: '#CBD5E1' }}>{item.insight}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'rgba(52, 211, 153, 0.08)' }}>
                    <td style={{ fontWeight: 800, color: '#F8FAFC' }}>Total Potential Savings</td>
                    <td className="monospace" style={{ textAlign: 'right', color: '#34D399', fontWeight: 800, whiteSpace: 'nowrap' }}>
                      +${Math.round(totalMonthly).toLocaleString()}/mo
                    </td>
                    <td className="monospace" style={{ textAlign: 'right', color: '#FB923C', fontWeight: 800, whiteSpace: 'nowrap' }}>
                      +${Math.round(totalAnnualRecurring).toLocaleString()}/yr
                    </td>
                    <td className="text-xs text-muted">
                      {totalUpfront > 0 ? `Plus +$${Math.round(totalUpfront).toLocaleString()} upfront bonuses/credits` : 'Recurring annual projection'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Qualified Programs & Credits (Cards / Table Toggle) */}
      {matchedPrograms.length > 0 && (
        <div className="dev-card" style={{ marginTop: '1rem' }}>
          <div className="dev-card-header">
            <span className="dev-card-title">
              <Gift size={15} style={{ color: '#FB923C' }} /> Qualified Programs &amp; Credits ({matchedPrograms.length})
            </span>
            <div className="client-view-toggle" role="group" aria-label="Programs view mode">
              <button
                type="button"
                className={`client-view-toggle-btn ${programView === 'table' ? 'active' : ''}`}
                onClick={() => setProgramView('table')}
              >
                <TableIcon size={12} /> Table
              </button>
              <button
                type="button"
                className={`client-view-toggle-btn ${programView === 'cards' ? 'active' : ''}`}
                onClick={() => setProgramView('cards')}
              >
                <LayoutGrid size={12} /> Cards
              </button>
            </div>
          </div>

          {programView === 'cards' ? (
            <div className="dev-card-body">
              <div className="client-audit-programs-grid">
                {matchedPrograms.map((prog, idx) => {
                  const key = prog.id || prog.program_code || `prog-${idx}`;
                  const canShowLink = reportData.isUnlocked || prog.unlock_immediately;
                  return (
                    <div key={key} className="client-audit-program-card">
                      <div className="flex justify-between items-start gap-2 flex-wrap mb-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="dev-badge blue" style={{ fontSize: '0.65rem' }}>
                            {AUDIT_PILLARS[prog.pillar] || prog.category || 'Benefit'}
                          </span>
                          {prog.program_code && (
                            <span className="monospace text-muted" style={{ fontSize: '0.66rem' }}>
                              {prog.program_code}
                            </span>
                          )}
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="monospace" style={{ fontWeight: 800, color: '#34D399', fontSize: '0.88rem' }}>
                            {prog.benefit_amount}
                          </div>
                          {prog.timeframe && (
                            <div className="text-muted" style={{ fontSize: '0.65rem' }}>{prog.timeframe}</div>
                          )}
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.9rem', marginBottom: '0.25rem' }}>
                        {prog.name}
                      </div>
                      {(prog.matchReason || prog.inclusion_criteria) && (
                        <div className="text-xs" style={{ color: '#CBD5E1', lineHeight: 1.45 }}>
                          {prog.matchReason || prog.inclusion_criteria}
                        </div>
                      )}
                      {prog.verification_channel && (
                        <div className="text-xs mt-1.5" style={{ color: '#7DD3FC' }}>
                          Verify via: <strong>{prog.verification_channel}</strong>
                        </div>
                      )}
                      {Array.isArray(prog.required_client_docs) && prog.required_client_docs.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {prog.required_client_docs.map((doc, di) => (
                            <span key={di} className="dev-badge" style={{ fontSize: '0.65rem' }}>
                              {doc}
                            </span>
                          ))}
                        </div>
                      )}
                      {canShowLink && (prog.referral_url || prog.promo_code) && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {prog.referral_url && (
                            <a
                              href={prog.referral_url}
                              target="_blank"
                              rel="noreferrer"
                              className="button secondary small-btn"
                              style={{ fontSize: '0.7rem', padding: '0.28rem 0.6rem', textDecoration: 'none' }}
                            >
                              Claim Link <ExternalLink size={11} />
                            </a>
                          )}
                          {prog.promo_code && (
                            <button
                              type="button"
                              className="slog-mini-btn"
                              onClick={() => handleCopy(key, prog.promo_code)}
                            >
                              {copiedKey === key ? <Check size={10} /> : <Copy size={10} />} Code: {prog.promo_code}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="dev-table-wrap">
              <table className="dev-spec-table">
                <thead>
                  <tr>
                    <th>Program / Credit</th>
                    <th>Category</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Benefit Value</th>
                    <th>Qualification &amp; Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {matchedPrograms.map((prog, idx) => {
                    const key = prog.id || prog.program_code || `prog-row-${idx}`;
                    const canShowLink = reportData.isUnlocked || prog.unlock_immediately;
                    return (
                      <tr key={key}>
                        <td>
                          <div style={{ fontWeight: 700, color: '#F8FAFC' }}>{prog.name}</div>
                          {prog.program_code && (
                            <div className="monospace text-muted" style={{ fontSize: '0.68rem' }}>{prog.program_code}</div>
                          )}
                        </td>
                        <td>
                          <span className="dev-badge blue" style={{ fontSize: '0.66rem' }}>
                            {AUDIT_PILLARS[prog.pillar] || prog.category || 'Benefit'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div className="monospace" style={{ fontWeight: 700, color: '#34D399' }}>{prog.benefit_amount}</div>
                          {prog.timeframe && <div className="text-muted" style={{ fontSize: '0.66rem' }}>{prog.timeframe}</div>}
                        </td>
                        <td style={{ fontSize: '0.78rem', color: '#CBD5E1' }}>
                          <div>{prog.matchReason || prog.inclusion_criteria || '—'}</div>
                          {prog.verification_channel && (
                            <div className="text-xs mt-0.5" style={{ color: '#7DD3FC' }}>
                              Verify: {prog.verification_channel}
                            </div>
                          )}
                          {canShowLink && prog.referral_url && (
                            <a
                              href={prog.referral_url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#34D399', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '3px' }}
                            >
                              Open Claim Link <ExternalLink size={10} />
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Live Free & Discounted Phone & MVNO Deals */}
      {reportData.isUnlocked && (reportData.wantsNewPhone || reportData.isComcastXfinitySubscriber) && (
        <div className="dev-card" style={{ marginTop: '1rem' }}>
          <div className="dev-card-header">
            <span className="dev-card-title">
              <Smartphone size={15} style={{ color: '#FB923C' }} /> Current Free &amp; Discounted Phone &amp; MVNO Deals
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="dev-badge blue monospace" style={{ fontSize: '0.64rem' }}>
                Updated {wirelessDeals.lastUpdated}
              </span>
              <div className="client-view-toggle" role="group" aria-label="Phone deals view mode">
                <button
                  type="button"
                  className={`client-view-toggle-btn ${dealsView === 'table' ? 'active' : ''}`}
                  onClick={() => setDealsView('table')}
                >
                  <TableIcon size={12} /> Table
                </button>
                <button
                  type="button"
                  className={`client-view-toggle-btn ${dealsView === 'cards' ? 'active' : ''}`}
                  onClick={() => setDealsView('cards')}
                >
                  <LayoutGrid size={12} /> Cards
                </button>
              </div>
            </div>
          </div>

          <div className="dev-card-body" style={{ paddingTop: '0.6rem', paddingBottom: '0.4rem' }}>
            {reportData.isConfluenceArea && (
              <div
                style={{
                  margin: '0 0 0.85rem',
                  padding: '0.6rem 0.85rem',
                  borderRadius: '8px',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(251, 191, 36, 0.45)',
                  color: '#FDE68A',
                  fontSize: '0.76rem',
                  lineHeight: 1.45,
                }}
              >
                <strong>⚠ Confluence Area Coverage Note:</strong> T-Mobile does not have reliable service in the Confluence, PA area. Verizon and AT&amp;T network deals (Total Wireless, Straight Talk, Visible, Xfinity Mobile, Cricket, US Mobile Warp/Dark Star) are strongly recommended locally.
              </div>
            )}

            {/* 1. Total Wireless Free & Discounted Phones */}
            {reportData.wantsNewPhone && (
              <div style={{ marginBottom: '1rem' }}>
                <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                  <strong style={{ color: '#F8FAFC', fontSize: '0.88rem' }}>
                    Total Wireless — Available Free &amp; Reduced Phones &amp; Requirements (Verizon Network)
                  </strong>
                  <a
                    href={wirelessDeals.spreadsheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: '0.7rem', color: '#7DD3FC', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                  >
                    Live Deals Sheet <ExternalLink size={10} />
                  </a>
                </div>
                {dealsView === 'table' ? (
                  <div className="dev-table-wrap">
                    <table className="dev-spec-table">
                      <thead>
                        <tr>
                          <th>Phone / Offer</th>
                          <th style={{ whiteSpace: 'nowrap' }}>Promo / Reg</th>
                          <th>Requirements (Plan, Port-In, ID, Code)</th>
                          <th>Upfront Plan Cost</th>
                          <th style={{ whiteSpace: 'nowrap' }}>Channel</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wirelessDeals.totalWireless.map((d) => (
                          <tr key={d.id}>
                            <td style={{ borderLeft: `3px solid ${d.isFreePhone ? '#34D399' : d.isPhoneDeal ? '#FB923C' : '#38BDF8'}` }}>
                              <div style={{ fontWeight: 700, color: '#F8FAFC' }}>{d.offerName}</div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                <span className={`dev-badge ${d.isFreePhone ? 'emerald' : d.isPhoneDeal ? 'orange' : 'blue'}`} style={{ fontSize: '0.6rem', padding: '1px 5px' }}>
                                  {d.isFreePhone ? 'FREE PHONE' : d.category}
                                </span>
                              </div>
                              {d.specs && <div className="text-muted" style={{ fontSize: '0.68rem', marginTop: '2px' }}>{d.specs}</div>}
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <div className="monospace" style={{ fontWeight: 800, color: d.isFreePhone ? '#34D399' : '#FB923C' }}>{d.promoPrice}</div>
                              <div className="text-muted" style={{ fontSize: '0.66rem', textDecoration: 'line-through' }}>{d.regularPrice}</div>
                            </td>
                            <td style={{ fontSize: '0.74rem', color: '#CBD5E1' }}>{d.requirements}</td>
                            <td style={{ fontSize: '0.73rem', color: '#E2E8F0' }}>{d.upfrontPlanCost}</td>
                            <td style={{ fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                              <div>{d.channel}</div>
                              {d.sourceUrl && (
                                <a href={d.sourceUrl} target="_blank" rel="noreferrer" style={{ color: '#34D399', fontSize: '0.66rem', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                  View <ExternalLink size={9} />
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="client-audit-programs-grid">
                    {wirelessDeals.totalWireless.map((d) => (
                      <div key={d.id} className="client-audit-program-card">
                        <div className="flex justify-between items-start gap-2 flex-wrap mb-1">
                          <span className={`dev-badge ${d.isFreePhone ? 'emerald' : d.isPhoneDeal ? 'orange' : 'blue'}`} style={{ fontSize: '0.62rem' }}>
                            {d.isFreePhone ? 'FREE PHONE' : d.category}
                          </span>
                          <span className="monospace" style={{ fontWeight: 800, color: d.isFreePhone ? '#34D399' : '#FB923C', fontSize: '0.84rem' }}>
                            {d.promoPrice}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.86rem' }}>{d.offerName}</div>
                        <div className="text-xs text-muted mt-1">{d.requirements}</div>
                        <div className="text-xs mt-1" style={{ color: '#7DD3FC' }}>Upfront: {d.upfrontPlanCost}</div>
                        <div className="flex justify-between items-center mt-2 text-xs text-muted">
                          <span>{d.channel}</span>
                          {d.sourceUrl && (
                            <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="monospace" style={{ color: '#34D399', display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem', wordBreak: 'break-all' }}>
                              {d.sourceUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 2. Other Recommended MVNO Deals (Verizon, AT&T & T-Mobile Networks) */}
            {reportData.wantsNewPhone && (
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.88rem', marginBottom: '0.45rem' }}>
                  Other Recommended MVNO Deals (Verizon, AT&amp;T &amp; T-Mobile Networks)
                </div>
                {dealsView === 'table' ? (
                  <div className="dev-table-wrap">
                    <table className="dev-spec-table">
                      <thead>
                        <tr>
                          <th>Carrier / Network</th>
                          <th>Offer</th>
                          <th style={{ whiteSpace: 'nowrap' }}>Promo Price</th>
                          <th>Requirements &amp; Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wirelessDeals.otherMvnos.map((d) => {
                          const tmoWarn = reportData.isConfluenceArea && isTmobileDeal(d);
                          return (
                            <tr key={d.id}>
                              <td style={{ whiteSpace: 'nowrap', borderLeft: tmoWarn ? '3px solid #F59E0B' : undefined }}>
                                <strong style={{ color: '#F8FAFC', display: 'block' }}>{d.carrier}</strong>
                                <div className="flex items-center gap-1 flex-wrap mt-0.5">
                                  <span className="dev-badge blue" style={{ fontSize: '0.6rem', padding: '1px 5px' }}>{d.network}</span>
                                  {tmoWarn && (
                                    <span className="dev-badge amber" style={{ fontSize: '0.58rem', padding: '1px 5px' }}>
                                      ⚠ Unreliable in Confluence
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td style={{ fontWeight: 600, color: '#E2E8F0', fontSize: '0.78rem' }}>{d.offerName}</td>
                              <td className="monospace" style={{ fontWeight: 700, color: '#34D399', whiteSpace: 'nowrap', fontSize: '0.76rem' }}>{d.promoPrice}</td>
                              <td style={{ fontSize: '0.74rem', color: '#CBD5E1' }}>
                                <div>{d.requirements}</div>
                                {d.sourceUrl && (
                                  <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="monospace" style={{ color: '#34D399', fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '2px', marginTop: '2px', wordBreak: 'break-all' }}>
                                    {d.sourceUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={9} />
                                  </a>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="client-audit-programs-grid">
                    {wirelessDeals.otherMvnos.map((d) => {
                      const tmoWarn = reportData.isConfluenceArea && isTmobileDeal(d);
                      return (
                        <div key={d.id} className="client-audit-program-card" style={tmoWarn ? { borderColor: 'rgba(251, 191, 36, 0.45)' } : undefined}>
                          <div className="flex justify-between items-start gap-2 mb-1 flex-wrap">
                            <span className="dev-badge blue" style={{ fontSize: '0.62rem' }}>{d.network}</span>
                            <span className="monospace" style={{ fontWeight: 700, color: '#34D399', fontSize: '0.8rem' }}>{d.promoPrice}</span>
                          </div>
                          {tmoWarn && (
                            <span className="dev-badge amber" style={{ fontSize: '0.58rem', padding: '1px 5px', marginBottom: '4px' }}>
                              ⚠ Unreliable in Confluence
                            </span>
                          )}
                          <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.86rem' }}>{d.carrier}</div>
                          <div className="text-xs mt-0.5" style={{ color: '#E2E8F0' }}>{d.offerName}</div>
                          <div className="text-xs text-muted mt-1">{d.requirements}</div>
                          {d.sourceUrl && (
                            <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="monospace" style={{ color: '#34D399', fontSize: '0.66rem', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '4px', wordBreak: 'break-all' }}>
                              {d.sourceUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={9} />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3. Comcast / Xfinity Internet Subscriber Exclusives */}
            {reportData.isComcastXfinitySubscriber && (
              <div style={{ marginBottom: '0.35rem' }}>
                <div className="flex items-center gap-2 mb-2">
                  <Wifi size={15} style={{ color: '#38BDF8' }} />
                  <strong style={{ color: '#F8FAFC', fontSize: '0.88rem' }}>
                    Comcast / Xfinity Internet Subscriber Exclusives (Verizon Network)
                  </strong>
                </div>
                {dealsView === 'table' ? (
                  <div className="dev-table-wrap">
                    <table className="dev-spec-table">
                      <thead>
                        <tr>
                          <th>Exclusive Offer</th>
                          <th style={{ whiteSpace: 'nowrap' }}>Promo Price</th>
                          <th>Discount Value</th>
                          <th>Requirements</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wirelessDeals.comcastXfinity.map((d) => (
                          <tr key={d.id}>
                            <td style={{ borderLeft: '3px solid #38BDF8' }}>
                              <strong style={{ color: '#F8FAFC', display: 'block' }}>{d.offerName}</strong>
                              <span className="dev-badge blue" style={{ fontSize: '0.6rem', padding: '1px 5px' }}>{d.category}</span>
                            </td>
                            <td className="monospace" style={{ fontWeight: 700, color: '#34D399', whiteSpace: 'nowrap', fontSize: '0.76rem' }}>{d.promoPrice}</td>
                            <td style={{ fontSize: '0.74rem', color: '#E2E8F0' }}>{d.discountValue}</td>
                            <td style={{ fontSize: '0.74rem', color: '#CBD5E1' }}>
                              <div>{d.requirements}</div>
                              {d.sourceUrl && (
                                <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="monospace" style={{ color: '#34D399', fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '2px', marginTop: '2px', wordBreak: 'break-all' }}>
                                  {d.sourceUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={9} />
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="client-audit-programs-grid">
                    {wirelessDeals.comcastXfinity.map((d) => (
                      <div key={d.id} className="client-audit-program-card">
                        <div className="flex justify-between items-start gap-2 mb-1">
                          <span className="dev-badge blue" style={{ fontSize: '0.62rem' }}>XFINITY EXCLUSIVE</span>
                          <span className="monospace" style={{ fontWeight: 700, color: '#34D399', fontSize: '0.8rem' }}>{d.promoPrice}</span>
                        </div>
                        <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.86rem' }}>{d.offerName}</div>
                        <div className="text-xs text-muted mt-1">{d.requirements}</div>
                        {d.sourceUrl && (
                          <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="monospace" style={{ color: '#34D399', fontSize: '0.66rem', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '4px', wordBreak: 'break-all' }}>
                            {d.sourceUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={9} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Auto-Generated Step-by-Step Guide for Confirmed Benefits (Table default / Cards Toggle) */}
      {stepGuides.length > 0 && (
        <div className="dev-card" style={{ marginTop: '1rem' }}>
          <div className="dev-card-header">
            <span className="dev-card-title">
              <ListChecks size={15} style={{ color: '#34D399' }} /> How to Claim Your Confirmed Benefits — Instructions, Websites &amp; Requirements ({stepGuides.length})
            </span>
            <div className="client-view-toggle" role="group" aria-label="Step-by-step guide view mode">
              <button
                type="button"
                className={`client-view-toggle-btn ${guideView === 'table' ? 'active' : ''}`}
                onClick={() => setGuideView('table')}
              >
                <TableIcon size={12} /> Table
              </button>
              <button
                type="button"
                className={`client-view-toggle-btn ${guideView === 'cards' ? 'active' : ''}`}
                onClick={() => setGuideView('cards')}
              >
                <LayoutGrid size={12} /> Cards
              </button>
            </div>
          </div>

          {guideView === 'table' ? (
            <div className="dev-table-wrap">
              <table className="dev-spec-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: '180px' }}># / Confirmed Benefit</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Benefit &amp; Value</th>
                    <th style={{ minWidth: '210px' }}>Website &amp; Requirements</th>
                    <th style={{ minWidth: '300px' }}>Brief Claim Instructions</th>
                  </tr>
                </thead>
                <tbody>
                  {stepGuides.map((g) => {
                    const canShowLink = reportData.isUnlocked || g.unlockImmediately;
                    return (
                      <tr key={g.id}>
                        <td style={{ verticalAlign: 'top', borderLeft: '3px solid #34D399' }}>
                          <div className="monospace text-muted" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                            #{g.index} • {g.programCode}
                          </div>
                          <div style={{ fontWeight: 700, color: '#F8FAFC', marginTop: '2px' }}>{g.name}</div>
                          <span className="dev-badge blue" style={{ fontSize: '0.62rem', marginTop: '4px' }}>
                            {g.pillarLabel}
                          </span>
                        </td>
                        <td style={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                          <div className="monospace" style={{ fontWeight: 800, color: '#34D399' }}>{g.benefitAmount}</div>
                          <div className="text-muted" style={{ fontSize: '0.68rem' }}>{g.timeframe}</div>
                        </td>
                        <td style={{ verticalAlign: 'top', fontSize: '0.75rem' }}>
                          {canShowLink && g.referralUrl && (
                            <div style={{ marginBottom: '0.35rem', wordBreak: 'break-all' }}>
                              <a
                                href={g.referralUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="monospace"
                                style={{ color: '#34D399', fontSize: '0.68rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                              >
                                {g.referralUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={10} />
                              </a>
                            </div>
                          )}
                          <div style={{ color: '#7DD3FC', fontWeight: 600, marginBottom: '0.35rem' }}>
                            Verify: {g.verificationChannel}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {g.requiredDocs.map((doc, di) => (
                              <span key={di} className="dev-badge" style={{ fontSize: '0.64rem', whiteSpace: 'normal', textAlign: 'left' }}>
                                {doc}
                              </span>
                            ))}
                          </div>
                          {canShowLink && g.promoCode && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              <button
                                type="button"
                                className="slog-mini-btn"
                                onClick={() => handleCopy(`guide-${g.id}`, g.promoCode)}
                              >
                                {copiedKey === `guide-${g.id}` ? <Check size={10} /> : <Copy size={10} />} Code: {g.promoCode}
                              </button>
                            </div>
                          )}
                        </td>
                        <td style={{ verticalAlign: 'top' }}>
                          <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {g.steps.map((s) => (
                              <li key={s.number} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', fontSize: '0.78rem', lineHeight: 1.45, color: '#CBD5E1' }}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '18px',
                                    height: '18px',
                                    borderRadius: '9999px',
                                    background: 'rgba(52, 211, 153, 0.2)',
                                    border: '1px solid rgba(52, 211, 153, 0.45)',
                                    color: '#34D399',
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    flexShrink: 0,
                                    marginTop: '1px',
                                  }}
                                >
                                  {s.number}
                                </span>
                                <span>
                                  <strong style={{ color: '#F8FAFC' }}>{s.title}:</strong> {s.detail}
                                </span>
                              </li>
                            ))}
                          </ol>
                          {g.tcNotes && (
                            <div
                              style={{
                                marginTop: '0.45rem',
                                padding: '0.32rem 0.55rem',
                                borderRadius: '6px',
                                background: 'rgba(245, 158, 11, 0.12)',
                                border: '1px solid rgba(251, 191, 36, 0.38)',
                                color: '#FDE68A',
                                fontSize: '0.69rem',
                                lineHeight: 1.4,
                              }}
                            >
                              <strong>Important:</strong> {g.tcNotes}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="dev-card-body">
              <div className="client-audit-programs-grid">
                {stepGuides.map((g) => {
                  const canShowLink = reportData.isUnlocked || g.unlockImmediately;
                  return (
                    <div key={g.id} className="client-audit-program-card">
                      <div className="flex justify-between items-start gap-2 flex-wrap mb-1.5">
                        <div>
                          <span className="monospace text-muted" style={{ fontSize: '0.66rem', fontWeight: 700 }}>
                            #{g.index} • {g.programCode}
                          </span>
                          <div style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.92rem' }}>{g.name}</div>
                        </div>
                        <span className="dev-badge emerald monospace" style={{ fontSize: '0.72rem' }}>
                          {g.benefitAmount}
                        </span>
                      </div>
                      <div className="text-xs mb-2" style={{ color: '#7DD3FC' }}>
                        Verify via: <strong>{g.verificationChannel}</strong>
                      </div>
                      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {g.steps.map((s) => (
                          <li key={s.number} style={{ display: 'flex', gap: '0.45rem', alignItems: 'flex-start', fontSize: '0.76rem', lineHeight: 1.4, color: '#CBD5E1' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '17px',
                                height: '17px',
                                borderRadius: '9999px',
                                background: 'rgba(52, 211, 153, 0.2)',
                                border: '1px solid rgba(52, 211, 153, 0.45)',
                                color: '#34D399',
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                flexShrink: 0,
                                marginTop: '1px',
                              }}
                            >
                              {s.number}
                            </span>
                            <span>
                              <strong style={{ color: '#F8FAFC' }}>{s.title}:</strong> {s.detail}
                            </span>
                          </li>
                        ))}
                      </ol>
                      {g.tcNotes && (
                        <div
                          style={{
                            marginTop: '0.45rem',
                            padding: '0.32rem 0.5rem',
                            borderRadius: '6px',
                            background: 'rgba(245, 158, 11, 0.12)',
                            border: '1px solid rgba(251, 191, 36, 0.38)',
                            color: '#FDE68A',
                            fontSize: '0.68rem',
                            lineHeight: 1.38,
                          }}
                        >
                          <strong>Important:</strong> {g.tcNotes}
                        </div>
                      )}
                      {canShowLink && (g.referralUrl || g.promoCode) && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                          {g.referralUrl && (
                            <a
                              href={g.referralUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="button secondary small-btn monospace"
                              style={{ fontSize: '0.66rem', padding: '0.24rem 0.55rem', textDecoration: 'none', wordBreak: 'break-all' }}
                            >
                              {g.referralUrl.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={10} />
                            </a>
                          )}
                          {g.promoCode && (
                            <button
                              type="button"
                              className="slog-mini-btn"
                              onClick={() => handleCopy(`guide-card-${g.id}`, g.promoCode)}
                            >
                              {copiedKey === `guide-card-${g.id}` ? <Check size={10} /> : <Copy size={10} />} Code: {g.promoCode}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
