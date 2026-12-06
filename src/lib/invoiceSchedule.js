/**
 * Shared Invoice Totals, Immediate Retainer, Milestone Schedule & Payment Plan Engine
 * Used by TechDashboard, InvoiceScheduleEditor, ClientDashboard, and generateInvoicePrint.
 */

export const MILESTONE_PRESETS = {
  standard_25_50_25: {
    label: '25% / 50% / 25% Standard',
    rows: [
      {
        title: 'Retainer due upon authorization',
        mode: 'percent',
        value: 25,
        condition: 'Due upon service authorization',
        dueDate: '',
        status: 'Due Now',
      },
      {
        title: 'Deliverables handoff milestone',
        mode: 'percent',
        value: 50,
        condition: 'Due when client receives deliverables',
        dueDate: '',
        status: 'Pending',
      },
      {
        title: 'Final testing & review completion',
        mode: 'percent',
        value: 25,
        condition: 'Due upon completion of testing and review',
        dueDate: '',
        status: 'Pending',
      },
    ],
  },
  split_50_50: {
    label: '50% / 50% Split',
    rows: [
      {
        title: 'Retainer due upon authorization',
        mode: 'percent',
        value: 50,
        condition: 'Due upon service authorization',
        dueDate: '',
        status: 'Due Now',
      },
      {
        title: 'Final completion milestone',
        mode: 'percent',
        value: 50,
        condition: 'Due upon completion of service',
        dueDate: '',
        status: 'Pending',
      },
    ],
  },
};

export const PAYMENT_PLAN_FREQUENCIES = ['Weekly', 'Bi-Weekly', 'Monthly'];
export const MILESTONE_STATUSES = ['Due Now', 'Pending', 'Paid'];

export function createDefaultPaymentSchedule() {
  return {
    retainer: {
      enabled: false,
      mode: 'percent',
      value: 25,
      label: 'Retainer due immediately upon authorization',
      dueTiming: 'Due Immediately',
      paid: false,
    },
    paymentPlan: {
      enabled: false,
      installments: 3,
      frequency: 'Bi-Weekly',
      startDate: '',
      downPayment: '',
      notes: '',
      schedule: [],
    },
    milestones: [],
  };
}

export function extractPaymentSchedule(ticket) {
  const defaults = createDefaultPaymentSchedule();
  const raw =
    ticket?.intake?.paymentSchedule ||
    ticket?.raw?.intake?.paymentSchedule ||
    ticket?.paymentSchedule ||
    null;

  if (!raw || typeof raw !== 'object') return defaults;

  return {
    retainer: {
      ...defaults.retainer,
      ...(raw.retainer || {}),
    },
    paymentPlan: {
      ...defaults.paymentPlan,
      ...(raw.paymentPlan || {}),
      schedule: Array.isArray(raw.paymentPlan?.schedule) ? raw.paymentPlan.schedule : [],
    },
    milestones: Array.isArray(raw.milestones)
      ? raw.milestones.map((m, idx) => ({
          id: m.id || `ms-${idx + 1}`,
          title: m.title || '',
          mode: m.mode === 'fixed' ? 'fixed' : 'percent',
          value: m.value ?? '',
          condition: m.condition || '',
          dueDate: m.dueDate || '',
          status: MILESTONE_STATUSES.includes(m.status) ? m.status : 'Pending',
        }))
      : [],
  };
}

export function parseInvoiceLineAmount(item, positiveBase = 0) {
  if (!item) return { amount: 0, isHourly: false, isCustom: false, isDiscount: false };
  const rawPrice = String(item.price ?? '').trim();
  const qty = parseFloat(item.qty) || 1;
  const descLower = String(item.description || '').toLowerCase();

  if (!rawPrice || /consult|custom|tbd/i.test(rawPrice)) {
    return { amount: 0, isHourly: false, isCustom: true, isDiscount: false };
  }
  if (/\/hr/i.test(rawPrice)) {
    return { amount: 0, isHourly: true, isCustom: false, isDiscount: false };
  }

  const pctMatch = rawPrice.match(/^([+-]?\d+(?:\.\d+)?)\s*%$/);
  if (pctMatch) {
    const pct = parseFloat(pctMatch[1]);
    const amount = Number(((positiveBase * pct) / 100).toFixed(2));
    return { amount, isHourly: false, isCustom: false, isDiscount: amount < 0 };
  }

  const isNegative = rawPrice.includes('-') || descLower.includes('discount');
  const cleanNum = parseFloat(rawPrice.replace(/[^0-9.]/g, ''));
  if (Number.isNaN(cleanNum)) {
    return { amount: 0, isHourly: false, isCustom: true, isDiscount: false };
  }
  let unit = cleanNum;
  if (isNegative && unit > 0) unit = -unit;
  const amount = Number((unit * qty).toFixed(2));
  return { amount, isHourly: false, isCustom: false, isDiscount: amount < 0 };
}

export function calculateInvoiceTotals(rawInvoiceItems = [], explicitPayments = null) {
  const safeRaw = Array.isArray(rawInvoiceItems) ? rawInvoiceItems : [];
  const billableItems = safeRaw.filter((it) => !it?.__isPayment && !it?.isPayment);
  const paymentItems = Array.isArray(explicitPayments)
    ? explicitPayments
    : safeRaw.filter((it) => it?.__isPayment || it?.isPayment);

  let positiveBase = 0;
  let hasHourly = false;

  billableItems.forEach((item) => {
    const rawPrice = String(item.price ?? '').trim();
    if (/\/hr/i.test(rawPrice)) {
      hasHourly = true;
      return;
    }
    if (/%/.test(rawPrice) || rawPrice.startsWith('-') || String(item.description || '').toLowerCase().includes('discount')) {
      return;
    }
    const res = parseInvoiceLineAmount(item, 0);
    if (!res.isHourly && !res.isCustom && res.amount > 0) {
      positiveBase += res.amount;
    }
  });

  let subtotal = 0;
  billableItems.forEach((item) => {
    const res = parseInvoiceLineAmount(item, positiveBase);
    if (res.isHourly) hasHourly = true;
    subtotal += res.amount;
  });
  subtotal = Number(subtotal.toFixed(2));

  let totalPaid = 0;
  paymentItems.forEach((p) => {
    const clean = parseFloat(String(p?.amount ?? '').replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(clean)) totalPaid += clean;
  });
  totalPaid = Number(totalPaid.toFixed(2));

  const balanceDue = Number(Math.max(0, subtotal - totalPaid).toFixed(2));

  return {
    billableItems,
    paymentItems,
    positiveBase: Number(positiveBase.toFixed(2)),
    subtotal,
    hasHourly,
    totalPaid,
    balanceDue,
  };
}

export function computeRetainerAmount(schedule, subtotal = 0) {
  const ret = schedule?.retainer;
  if (!ret || !ret.enabled) return 0;
  const val = parseFloat(ret.value) || 0;
  if (val <= 0) return 0;
  if (ret.mode === 'fixed') return Number(val.toFixed(2));
  return Number(((Math.max(0, subtotal) * val) / 100).toFixed(2));
}

export function computeMilestoneBreakdown(schedule, subtotal = 0) {
  const milestones = Array.isArray(schedule?.milestones) ? schedule.milestones : [];
  let totalPercent = 0;
  let totalAmount = 0;

  const rows = milestones.map((m, idx) => {
    const val = parseFloat(m.value) || 0;
    const isFixed = m.mode === 'fixed';
    const computedAmount = isFixed
      ? Number(val.toFixed(2))
      : Number(((Math.max(0, subtotal) * val) / 100).toFixed(2));

    if (!isFixed) {
      totalPercent += val;
    } else if (subtotal > 0) {
      totalPercent += (computedAmount / subtotal) * 100;
    }
    totalAmount += computedAmount;

    return {
      ...m,
      index: idx + 1,
      computedAmount,
    };
  });

  return {
    rows,
    totalPercent: Number(totalPercent.toFixed(1)),
    totalAmount: Number(totalAmount.toFixed(2)),
  };
}

function addIntervalDate(baseDateStr, stepIndex, frequency) {
  let d = baseDateStr ? new Date(`${baseDateStr}T12:00:00`) : new Date();
  if (Number.isNaN(d.getTime())) d = new Date();
  if (stepIndex === 0) return d.toISOString().slice(0, 10);

  if (frequency === 'Weekly') {
    d.setDate(d.getDate() + stepIndex * 7);
  } else if (frequency === 'Bi-Weekly') {
    d.setDate(d.getDate() + stepIndex * 14);
  } else {
    d.setMonth(d.getMonth() + stepIndex);
  }
  return d.toISOString().slice(0, 10);
}

export function generateInstallmentRows(paymentPlan = {}, subtotal = 0, retainerAmount = 0) {
  const count = Math.max(1, Math.min(36, parseInt(paymentPlan.installments, 10) || 1));
  const downPayment = Math.max(0, parseFloat(paymentPlan.downPayment) || 0);
  const frequency = PAYMENT_PLAN_FREQUENCIES.includes(paymentPlan.frequency)
    ? paymentPlan.frequency
    : 'Bi-Weekly';
  const startDate = paymentPlan.startDate || new Date().toISOString().slice(0, 10);

  const remaining = Math.max(0, Number((subtotal - downPayment - retainerAmount).toFixed(2)));
  const baseInstallment = Math.floor((remaining / count) * 100) / 100;
  let allocated = 0;

  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const amt = isLast
      ? Number(Math.max(0, remaining - allocated).toFixed(2))
      : baseInstallment;
    allocated += amt;
    rows.push({
      id: `inst-${Date.now()}-${i + 1}`,
      number: i + 1,
      dueDate: addIntervalDate(startDate, i, frequency),
      amount: amt,
      status: 'Pending',
    });
  }

  return rows;
}
