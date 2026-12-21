/**
 * fplLookup.js
 * Federal Poverty Level (FPL) lookup & income-bracket helper for low-income
 * government, broadband, and PA / WV / MD utility subsidy screening.
 *
 * Uses official 48-contiguous-state HHS Poverty Guidelines (applicable to PA, WV, MD).
 * Base (1 person): $15,650 + $5,500 per additional household member.
 */

export const FPL_BASE_1_PERSON = 15650;
export const FPL_PER_ADDITIONAL_PERSON = 5500;

/**
 * Returns 100% Federal Poverty Guideline annual income for a given household size.
 */
export function getAnnualFpl100(householdSize = 1) {
  const size = Math.max(1, Math.min(12, Math.round(Number(householdSize) || 1)));
  return FPL_BASE_1_PERSON + (size - 1) * FPL_PER_ADDITIONAL_PERSON;
}

/**
 * Returns the annual & monthly dollar threshold for a target FPL percentage
 * (e.g. 135 for Lifeline, 150 for PA/WV/MD LIHEAP, 200 for ISP broadband tiers).
 */
export function getFplThreshold(householdSize = 1, fplPercent = 135) {
  const base = getAnnualFpl100(householdSize);
  const pct = Number(fplPercent) || 100;
  const annual = Math.round((base * pct) / 100);
  const monthly = Math.round(annual / 12);
  return { annual, monthly, fplPercent: pct, householdSize: Math.max(1, Math.round(Number(householdSize) || 1)) };
}

/**
 * Generates dynamic, tap-friendly household income brackets for a selected household size
 * so the client never has to type exact tax figures—just one tap.
 */
export function getIncomeBracketsForHousehold(householdSize = 1) {
  const t135 = getFplThreshold(householdSize, 135);
  const t150 = getFplThreshold(householdSize, 150);
  const t200 = getFplThreshold(householdSize, 200);

  return [
    {
      value: 'under_135_fpl',
      effectiveFplPct: 120,
      label: `Up to $${t135.monthly.toLocaleString()}/mo ($${t135.annual.toLocaleString()}/yr)`,
      sublabel: 'Qualifies for Federal Lifeline, LIHEAP & Low-Income Broadband (≤135% FPL)',
    },
    {
      value: '136_to_150_fpl',
      effectiveFplPct: 148,
      label: `$${(t135.monthly + 1).toLocaleString()}–$${t150.monthly.toLocaleString()}/mo (up to $${t150.annual.toLocaleString()}/yr)`,
      sublabel: 'Qualifies for PA/WV/MD Utility Grants & Low-Income ISP Tiers (≤150% FPL)',
    },
    {
      value: '151_to_200_fpl',
      effectiveFplPct: 185,
      label: `$${(t150.monthly + 1).toLocaleString()}–$${t200.monthly.toLocaleString()}/mo (up to $${t200.annual.toLocaleString()}/yr)`,
      sublabel: 'Qualifies for Discounted Home Internet & Regional Assistance (≤200% FPL)',
    },
    {
      value: 'over_200_fpl',
      effectiveFplPct: 300,
      label: `Over $${t200.monthly.toLocaleString()}/mo ($${t200.annual.toLocaleString()}+/yr)`,
      sublabel: 'Above income-capped thresholds (still eligible for carrier, bundle & referral savings)',
    },
  ];
}

/**
 * Resolves a client's effective FPL percentage from an income bracket choice or explicit annual income.
 */
export function resolveEffectiveFplPercent(householdSize = 1, incomeBracket = '', explicitAnnualIncome = null) {
  if (explicitAnnualIncome !== null && explicitAnnualIncome !== '' && !Number.isNaN(Number(explicitAnnualIncome))) {
    const base = getAnnualFpl100(householdSize);
    return Math.round((Number(explicitAnnualIncome) / base) * 100);
  }
  switch (incomeBracket) {
    case 'under_135_fpl':
      return 120;
    case '136_to_150_fpl':
      return 148;
    case '151_to_200_fpl':
      return 185;
    case 'over_200_fpl':
      return 300;
    default:
      return null;
  }
}
