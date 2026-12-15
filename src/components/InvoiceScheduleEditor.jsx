import { Plus, Trash2, Calendar, ShieldCheck, Layers, Sparkles } from 'lucide-react';
import {
  MILESTONE_PRESETS,
  PAYMENT_PLAN_FREQUENCIES,
  MILESTONE_STATUSES,
  createDefaultPaymentSchedule,
  computeRetainerAmount,
  computeMilestoneBreakdown,
  generateInstallmentRows,
} from '../lib/invoiceSchedule';

export default function InvoiceScheduleEditor({
  schedule,
  subtotal = 0,
  onChange,
}) {
  const current = schedule || createDefaultPaymentSchedule();
  const retainer = current.retainer || createDefaultPaymentSchedule().retainer;
  const plan = current.paymentPlan || createDefaultPaymentSchedule().paymentPlan;
  const milestones = Array.isArray(current.milestones) ? current.milestones : [];

  const retainerAmount = computeRetainerAmount(current, subtotal);
  const milestoneBreakdown = computeMilestoneBreakdown(current, subtotal);

  const patchSchedule = (patch) => {
    onChange({
      ...current,
      ...patch,
    });
  };

  const patchRetainer = (patch) => {
    patchSchedule({
      retainer: {
        ...retainer,
        ...patch,
      },
    });
  };

  const patchPlan = (patch) => {
    patchSchedule({
      paymentPlan: {
        ...plan,
        ...patch,
      },
    });
  };

  const applyMilestonePreset = (presetKey) => {
    const preset = MILESTONE_PRESETS[presetKey];
    if (!preset) return;
    patchSchedule({
      milestones: preset.rows.map((r, idx) => ({
        ...r,
        id: `ms-${Date.now()}-${idx + 1}`,
      })),
    });
  };

  const addCustomMilestone = () => {
    const remainingPct = Math.max(0, Number((100 - milestoneBreakdown.totalPercent).toFixed(1)));
    patchSchedule({
      milestones: [
        ...milestones,
        {
          id: `ms-${Date.now()}`,
          title: `Milestone ${milestones.length + 1}`,
          mode: 'percent',
          value: remainingPct > 0 ? remainingPct : 25,
          condition: 'Due upon milestone sign-off',
          dueDate: '',
          status: milestones.length === 0 ? 'Due Now' : 'Pending',
        },
      ],
    });
  };

  const updateMilestone = (idx, patch) => {
    patchSchedule({
      milestones: milestones.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    });
  };

  const deleteMilestone = (idx) => {
    patchSchedule({
      milestones: milestones.filter((_, i) => i !== idx),
    });
  };

  const handleGenerateInstallments = () => {
    const rows = generateInstallmentRows(plan, subtotal, retainerAmount);
    patchPlan({
      enabled: true,
      schedule: rows,
    });
  };

  const updateInstallment = (idx, patch) => {
    const rows = Array.isArray(plan.schedule) ? plan.schedule : [];
    patchPlan({
      schedule: rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    });
  };

  const removeInstallment = (idx) => {
    const rows = (Array.isArray(plan.schedule) ? plan.schedule : []).filter((_, i) => i !== idx);
    patchPlan({
      schedule: rows.map((r, i) => ({ ...r, number: i + 1 })),
    });
  };

  const addInstallment = () => {
    const rows = Array.isArray(plan.schedule) ? plan.schedule : [];
    patchPlan({
      enabled: true,
      schedule: [
        ...rows,
        {
          id: `inst-${Date.now()}`,
          number: rows.length + 1,
          dueDate: '',
          amount: 0,
          status: 'Pending',
        },
      ],
    });
  };

  const isFullyAllocated = Math.abs(milestoneBreakdown.totalPercent - 100) <= 0.5;

  return (
    <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* 1. Immediate Retainer */}
      <div
        style={{
          background: 'rgba(249, 115, 22, 0.06)',
          border: '1px solid rgba(255, 140, 43, 0.28)',
          borderRadius: '10px',
          padding: '0.9rem 1rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label className="checkbox-label" style={{ gap: '0.5rem', fontWeight: 700, color: '#FB923C', fontSize: '0.84rem' }}>
            <input
              type="checkbox"
              checked={Boolean(retainer.enabled)}
              onChange={(e) => patchRetainer({ enabled: e.target.checked })}
              style={{ width: '16px', height: '16px' }}
            />
            <ShieldCheck size={15} /> Immediate Retainer (Due Immediately Upon Authorization)
          </label>
          {retainer.enabled && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span className="dev-badge orange" style={{ fontWeight: 700 }}>
                Due Immediately: ${retainerAmount.toFixed(2)}
              </span>
              <label className="checkbox-label text-xs" style={{ gap: '0.35rem', color: retainer.paid ? '#34D399' : '#94A3B8' }}>
                <input
                  type="checkbox"
                  checked={Boolean(retainer.paid)}
                  onChange={(e) => patchRetainer({ paid: e.target.checked })}
                  style={{ width: '14px', height: '14px' }}
                />
                Retainer Paid
              </label>
            </div>
          )}
        </div>

        {retainer.enabled && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', marginTop: '0.75rem' }}>
            <div>
              <label className="form-label text-xs">Calculation Mode</label>
              <select
                className="form-input text-xs"
                value={retainer.mode || 'percent'}
                onChange={(e) => patchRetainer({ mode: e.target.value })}
              >
                <option value="percent">% of Total Invoice</option>
                <option value="fixed">Fixed Dollar ($)</option>
              </select>
            </div>
            <div>
              <label className="form-label text-xs">
                {retainer.mode === 'fixed' ? 'Retainer Amount ($)' : 'Retainer Percentage (%)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input text-xs"
                value={retainer.value ?? 25}
                onChange={(e) => patchRetainer({ value: e.target.value })}
              />
            </div>
            <div style={{ gridColumn: 'span 2' }}>
              <label className="form-label text-xs">Retainer Terms / Description</label>
              <input
                type="text"
                className="form-input text-xs"
                value={retainer.label || ''}
                placeholder="Retainer due immediately upon authorization"
                onChange={(e) => patchRetainer({ label: e.target.value })}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. Milestone Payment Schedule */}
      <div
        style={{
          background: 'rgba(13, 19, 32, 0.72)',
          border: '1px solid rgba(191, 219, 254, 0.16)',
          borderRadius: '10px',
          padding: '0.9rem 1rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, color: '#60A5FA', fontSize: '0.84rem' }}>
              <Layers size={15} /> Milestone Payments
            </span>
            {milestones.length > 0 && (
              <span
                className={`dev-badge ${isFullyAllocated ? 'emerald' : 'orange'}`}
                style={{ fontSize: '0.7rem' }}
              >
                Allocated: {milestoneBreakdown.totalPercent.toFixed(1)}% (${milestoneBreakdown.totalAmount.toFixed(2)})
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="button secondary small-btn text-xs"
              onClick={() => applyMilestonePreset('standard_25_50_25')}
            >
              25% / 50% / 25% Preset
            </button>
            <button
              type="button"
              className="button secondary small-btn text-xs"
              onClick={() => applyMilestonePreset('split_50_50')}
            >
              50% / 50% Split
            </button>
            <button
              type="button"
              className="button small-btn text-xs"
              onClick={addCustomMilestone}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
            >
              <Plus size={12} /> Add Milestone
            </button>
            {milestones.length > 0 && (
              <button
                type="button"
                className="button secondary small-btn text-xs"
                onClick={() => patchSchedule({ milestones: [] })}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {milestones.length === 0 ? (
          <p className="text-muted text-xs" style={{ margin: 0 }}>
            No payment milestones added. Click a preset (e.g., 25% retainer / 50% deliverables / 25% testing &amp; review) or Add Milestone.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {milestoneBreakdown.rows.map((m, idx) => (
              <div
                key={m.id || idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 80px 80px 1.8fr 125px 100px 92px 32px',
                  gap: '0.4rem',
                  alignItems: 'center',
                  background: 'rgba(8, 11, 18, 0.7)',
                  border: '1px solid rgba(191, 219, 254, 0.12)',
                  borderRadius: '8px',
                  padding: '0.45rem 0.55rem',
                }}
              >
                <input
                  type="text"
                  className="form-input text-xs"
                  placeholder="Milestone title"
                  value={m.title || ''}
                  onChange={(e) => updateMilestone(idx, { title: e.target.value })}
                />
                <select
                  className="form-input text-xs"
                  value={m.mode || 'percent'}
                  onChange={(e) => updateMilestone(idx, { mode: e.target.value })}
                >
                  <option value="percent">%</option>
                  <option value="fixed">$</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input text-xs"
                  value={m.value ?? ''}
                  onChange={(e) => updateMilestone(idx, { value: e.target.value })}
                />
                <input
                  type="text"
                  className="form-input text-xs"
                  placeholder="Trigger condition"
                  value={m.condition || ''}
                  onChange={(e) => updateMilestone(idx, { condition: e.target.value })}
                />
                <input
                  type="date"
                  className="form-input text-xs"
                  value={m.dueDate || ''}
                  onChange={(e) => updateMilestone(idx, { dueDate: e.target.value })}
                />
                <select
                  className="form-input text-xs"
                  value={m.status || 'Pending'}
                  onChange={(e) => updateMilestone(idx, { status: e.target.value })}
                >
                  {MILESTONE_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <div className="text-xs monospace" style={{ textAlign: 'right', fontWeight: 700, color: '#34D399' }}>
                  ${m.computedAmount.toFixed(2)}
                </div>
                <button
                  type="button"
                  className="delete-icon-btn"
                  onClick={() => deleteMilestone(idx)}
                  title="Remove milestone"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Payment Plan Generator */}
      <div
        style={{
          background: 'rgba(37, 99, 235, 0.06)',
          border: '1px solid rgba(147, 197, 253, 0.22)',
          borderRadius: '10px',
          padding: '0.9rem 1rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label className="checkbox-label" style={{ gap: '0.5rem', fontWeight: 700, color: '#60A5FA', fontSize: '0.84rem' }}>
            <input
              type="checkbox"
              checked={Boolean(plan.enabled)}
              onChange={(e) => patchPlan({ enabled: e.target.checked })}
              style={{ width: '16px', height: '16px' }}
            />
            <Calendar size={15} /> Custom Payment Plan (Scheduled Installments)
          </label>
          {plan.enabled && (
            <button
              type="button"
              className="button small-btn text-xs"
              onClick={handleGenerateInstallments}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Sparkles size={13} /> Generate Installment Schedule
            </button>
          )}
        </div>

        {plan.enabled && (
          <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.55rem' }}>
              <div>
                <label className="form-label text-xs">Installments</label>
                <input
                  type="number"
                  min="1"
                  max="36"
                  className="form-input text-xs"
                  value={plan.installments ?? 3}
                  onChange={(e) => patchPlan({ installments: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label text-xs">Frequency</label>
                <select
                  className="form-input text-xs"
                  value={plan.frequency || 'Bi-Weekly'}
                  onChange={(e) => patchPlan({ frequency: e.target.value })}
                >
                  {PAYMENT_PLAN_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label text-xs">First Due Date</label>
                <input
                  type="date"
                  className="form-input text-xs"
                  value={plan.startDate || ''}
                  onChange={(e) => patchPlan({ startDate: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label text-xs">Down Payment ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input text-xs"
                  placeholder="0.00"
                  value={plan.downPayment ?? ''}
                  onChange={(e) => patchPlan({ downPayment: e.target.value })}
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="form-label text-xs">Payment Plan Notes / Terms</label>
                <input
                  type="text"
                  className="form-input text-xs"
                  placeholder="e.g. Auto-reminder 3 days before each scheduled payment date"
                  value={plan.notes || ''}
                  onChange={(e) => patchPlan({ notes: e.target.value })}
                />
              </div>
            </div>

            {Array.isArray(plan.schedule) && plan.schedule.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="text-xs font-bold" style={{ color: '#94A3B8' }}>
                    Scheduled Installments ({plan.schedule.length})
                  </span>
                  <button type="button" className="slog-mini-btn" onClick={addInstallment}>
                    + Add Row
                  </button>
                </div>
                {plan.schedule.map((row, idx) => (
                  <div
                    key={row.id || idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '90px 1fr 120px 110px 32px',
                      gap: '0.4rem',
                      alignItems: 'center',
                      background: 'rgba(8, 11, 18, 0.72)',
                      border: '1px solid rgba(191, 219, 254, 0.12)',
                      borderRadius: '8px',
                      padding: '0.4rem 0.55rem',
                    }}
                  >
                    <span className="text-xs monospace" style={{ color: '#60A5FA', fontWeight: 700 }}>
                      #{row.number || idx + 1}
                    </span>
                    <input
                      type="date"
                      className="form-input text-xs"
                      value={row.dueDate || ''}
                      onChange={(e) => updateInstallment(idx, { dueDate: e.target.value })}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="form-input text-xs monospace"
                      value={row.amount ?? 0}
                      onChange={(e) => updateInstallment(idx, { amount: e.target.value })}
                    />
                    <select
                      className="form-input text-xs"
                      value={row.status || 'Pending'}
                      onChange={(e) => updateInstallment(idx, { status: e.target.value })}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Due Now">Due Now</option>
                      <option value="Paid">Paid</option>
                    </select>
                    <button
                      type="button"
                      className="delete-icon-btn"
                      onClick={() => removeInstallment(idx)}
                      title="Remove installment"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
