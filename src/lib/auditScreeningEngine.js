/**
 * auditScreeningEngine.js
 * Single-source-of-truth deterministic screening, overlap math, rule compilation,
 * and exclusivity-group conflict resolution engine for Cost-Saving Audits.
 */

import { resolveEffectiveFplPercent, getFplThreshold } from './fplLookup.js';
import {
  AUDIT_PILLARS,
  PILLAR_TO_LEGACY_CATEGORY,
  WIRELESS_SPEND_BRACKETS,
  SUBSCRIPTION_PRICE_MAP,
  SUBSCRIPTION_CATALOG,
  REFERRAL_APP_CATALOG,
  CURATED_SEED_PROGRAMS,
  loadAuditPortalSettings,
} from './auditCatalogSeed.js';

const SUB_LABEL_MAP = Object.fromEntries(SUBSCRIPTION_CATALOG.map((s) => [s.key, s.label]));
const APP_LABEL_MAP = Object.fromEntries(REFERRAL_APP_CATALOG.map((a) => [a.key, a.label]));

/**
 * Deterministically compiles structured eligibility_rules & v2 metadata from
 * unstructured or partially-structured program fields (used for web/PDF/CSV ingestion
 * and backwards compatibility with legacy v1 rows).
 */
export function compileRulesFromProgramText(raw = {}) {
  const blob = [
    raw.name,
    raw.inclusion_criteria,
    raw.description,
    raw.tc_notes,
    raw.category,
    raw.pillar,
    raw.benefit_type,
    raw.benefit_amount,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const existingRules =
    raw.eligibility_rules && typeof raw.eligibility_rules === 'object'
      ? { ...raw.eligibility_rules }
      : {};

  // 1. Infer Pillar
  let pillar = raw.pillar;
  if (!pillar || !AUDIT_PILLARS[pillar]) {
    if (
      /sofi|chime|cash\s*app|cashapp|paypal|venmo|instacart|uber|samsung\s*wallet|referral\s*bonus|sign-?up\s*bonus|invite\s*bonus/.test(
        blob
      )
    ) {
      pillar = 'FINTECH_REFERRAL';
    } else if (/first\s*responder|firstnet|firefighter|emt|paramedic|law\s*enforcement|military|veteran|dd-214|nurse|educator|teacher/.test(blob)) {
      pillar = 'FIRST_RESPONDER';
    } else if (/\bstudent\b|\.edu|sheerid|unidays|higher-education|college/.test(blob)) {
      pillar = 'STUDENT_DISCOUNT';
    } else if (/lifeline|liheap|snap\b|medicaid|pell\s*grant|section\s*8|fpl|poverty|low-income|internet\s*essentials|verizon\s*forward|prime\s*access|walmart\+\s*assist/.test(blob)) {
      pillar = 'GOV_SUBSIDY';
    } else if (/keep\s*&\s*switch|payoff|buyout|trade-?in|installment|equipment\s*subsidy|port-?in.*phone|free\s*5g\s*phone|24-36\s*month|36-month/.test(blob)) {
      pillar = 'DEVICE_SUBSIDY';
    } else if (/bundle|apple\s*one|trio|paramount\+|convergence|home\s*internet.*mobile|perk/.test(blob)) {
      pillar = 'BUNDLE';
    } else {
      pillar = 'BILL_OPTIMIZATION';
    }
  }

  // 2. Infer States (PA, WV, MD, or ALL)
  let allowedStates = Array.isArray(raw.allowed_states) && raw.allowed_states.length > 0
    ? [...raw.allowed_states]
    : Array.isArray(existingRules.allowed_states) && existingRules.allowed_states.length > 0
      ? [...existingRules.allowed_states]
      : null;

  if (!allowedStates) {
    const detectedStates = [];
    if (/\bpa\b|pennsylvania|compass/.test(blob)) detectedStates.push('PA');
    if (/\bwv\b|west\s*virginia|wv\s*path/.test(blob)) detectedStates.push('WV');
    if (/\bmd\b|maryland|ohep/.test(blob)) detectedStates.push('MD');
    allowedStates = detectedStates.length > 0 && !/nationwide|all\s*50\s*states|federal\s*lifeline/.test(blob)
      ? detectedStates
      : ['ALL'];
  }

  // 3. Infer Assistance & FPL rules
  if (!existingRules.qualifying_assistance_any) {
    const asst = [];
    if (/\bsnap\b|\bebt\b|food\s*stamps/.test(blob)) asst.push('snap');
    if (/medicaid|medical\s*assistance/.test(blob)) asst.push('medicaid');
    if (/\bssi\b|\bssdi\b/.test(blob)) asst.push('ssi');
    if (/\bwic\b/.test(blob)) asst.push('wic');
    if (/pell\s*grant/.test(blob)) asst.push('pell_grant');
    if (/section\s*8|public\s*housing/.test(blob)) asst.push('section_8');
    if (/liheap|heating\s*assistance/.test(blob)) asst.push('liheap');
    if (/veterans?\s*pension/.test(blob)) asst.push('va_pension');
    if (asst.length > 0) existingRules.qualifying_assistance_any = asst;
    else if (pillar === 'GOV_SUBSIDY') {
      existingRules.qualifying_assistance_any = ['snap', 'medicaid', 'ssi'];
    }
  }

  if (existingRules.max_fpl_percent === undefined) {
    const fplMatch = blob.match(/(\d{3})\s*%\s*(?:of\s*(?:the\s*)?)?(?:federal\s*poverty|fpl)/);
    if (fplMatch) {
      existingRules.max_fpl_percent = Number(fplMatch[1]);
    } else if (/lifeline/.test(blob)) {
      existingRules.max_fpl_percent = 135;
    } else if (/liheap/.test(blob)) {
      existingRules.max_fpl_percent = 150;
    } else if (/internet\s*essentials|low-income.*broadband/.test(blob)) {
      existingRules.max_fpl_percent = 200;
    }
  }

  // 4. Infer Student & Occupational Affinity rules
  if (existingRules.requires_student === undefined && pillar === 'STUDENT_DISCOUNT') {
    existingRules.requires_student = true;
  }

  if (!existingRules.qualifying_affinities_any && pillar === 'FIRST_RESPONDER') {
    const aff = [];
    if (/first\s*responder|firstnet|police|law\s*enforcement|firefighter|emt|paramedic|911|dispatcher/.test(blob)) {
      aff.push('first_responder');
    }
    if (/nurse|physician|healthcare|medical|hospital/.test(blob)) aff.push('nurse_physician');
    if (/military|veteran|dd-214|armed\s*forces/.test(blob)) aff.push('military_veteran');
    if (/teacher|educator|faculty|school/.test(blob)) aff.push('educator');
    existingRules.qualifying_affinities_any = aff.length > 0 ? aff : ['first_responder', 'military_veteran'];
  }

  // 5. Infer Referral App exclusions & Direct Deposit
  let provider = raw.provider || 'general';
  const appDetectMap = [
    { key: 'sofi', regex: /\bsofi\b/ },
    { key: 'cashapp', regex: /cash\s*app|cashapp/ },
    { key: 'paypal', regex: /\bpaypal\b/ },
    { key: 'chime', regex: /\bchime\b/ },
    { key: 'venmo', regex: /\bvenmo\b/ },
    { key: 'instacart', regex: /\binstacart\b/ },
    { key: 'uber', regex: /\buber\b/ },
    { key: 'samsung_wallet', regex: /samsung\s*wallet|samsung\s*pay/ },
  ];
  for (const item of appDetectMap) {
    if (item.regex.test(blob)) {
      if (provider === 'general') provider = item.key;
      if (pillar === 'FINTECH_REFERRAL' && !existingRules.excluded_existing_fintechs) {
        existingRules.excluded_existing_fintechs = [item.key];
      }
      if (item.key === 'samsung_wallet' && !existingRules.excluded_device_ecosystems) {
        existingRules.excluded_device_ecosystems = ['apple_only'];
      }
    }
  }

  if (existingRules.requires_direct_deposit === undefined && /direct\s*deposit/.test(blob) && !/no\s*direct\s*deposit/.test(blob)) {
    existingRules.requires_direct_deposit = true;
  }

  // 6. Infer Device / Insurance / Autopay / Home Internet flags
  if (existingRules.requires_carrier_insurance === undefined && /carrier\s*protection|monthly\s*insurance|cellular.*protection|applecare/.test(blob) && raw.category === 'INSURANCE') {
    existingRules.requires_carrier_insurance = true;
  }
  if (existingRules.requires_home_internet === undefined && /home\s*internet|home\s*broadband|internet\s*essentials|verizon\s*forward/.test(blob) && !/wireless\s*&\s*broadband/.test(blob)) {
    existingRules.requires_home_internet = true;
  }
  if (!existingRules.required_payment_methods_any && /autopay/.test(blob) && pillar === 'BILL_OPTIMIZATION') {
    existingRules.required_payment_methods_any = ['card_missing_autopay', 'manual_unsure'];
  }
  if (existingRules.requires_devices_paid_off === undefined && /mvno|sim-unlocked|owns\s*phones\s*unlocked/.test(blob)) {
    existingRules.requires_devices_paid_off = true;
    if (!existingRules.excluded_providers) existingRules.excluded_providers = ['mint_visible_usmobile'];
  }
  if (existingRules.requires_device_balance === undefined && /payoff|buyout|keep\s*&\s*switch|remaining\s*balance\s*over/.test(blob)) {
    existingRules.requires_device_balance = true;
  }

  // 7. Infer Subscription / Bundle overlaps if not explicitly set
  if (!existingRules.included_service_keys && !existingRules.required_subscriptions_any) {
    const subMatches = [];
    if (/netflix/.test(blob)) subMatches.push('netflix');
    if (/hulu|disney/.test(blob)) subMatches.push('hulu_disney');
    if (/\bmax\b|hbo/.test(blob)) subMatches.push('max');
    if (/paramount/.test(blob)) subMatches.push('paramount_plus');
    if (/peacock/.test(blob)) subMatches.push('peacock');
    if (/youtube\s*premium/.test(blob)) subMatches.push('youtube_premium');
    if (/spotify/.test(blob)) subMatches.push('spotify');
    if (/apple\s*music/.test(blob)) subMatches.push('apple_music');
    if (/apple\s*tv/.test(blob)) subMatches.push('apple_tv');
    if (/amazon\s*prime|prime\s*access|prime\s*student/.test(blob)) subMatches.push('amazon_prime');
    if (/walmart\+/.test(blob)) subMatches.push('walmart_plus');
    if (/icloud/.test(blob)) subMatches.push('icloud_plus');
    if (/google\s*one/.test(blob)) subMatches.push('google_one');
    if (/microsoft\s*365|onedrive/.test(blob)) subMatches.push('microsoft_365');
    if (/chatgpt/.test(blob)) subMatches.push('chatgpt_plus');
    if (/claude|perplexity/.test(blob)) subMatches.push('claude_pro');

    if (pillar === 'BUNDLE' && subMatches.length >= 2) {
      existingRules.included_service_keys = subMatches;
      existingRules.min_overlap_count = 2;
    } else if (subMatches.length > 0 && (pillar === 'STUDENT_DISCOUNT' || /prime\s*access/.test(blob))) {
      existingRules.required_subscriptions_any = subMatches;
    }
  }

  // 8. Infer Value Bucket, Calc Mode & Amount
  const amountText = String(raw.benefit_amount || '');
  const numMatch = amountText.match(/\$?\s*(\d+(?:\.\d+)?)/);
  const pctMatch = amountText.match(/(\d+(?:\.\d+)?)\s*%/);

  let valueBucket = raw.value_bucket;
  if (!valueBucket) {
    if (pillar === 'FINTECH_REFERRAL' || /one-?time|bonus|grant/.test(blob)) {
      valueBucket = 'one_time_cash';
    } else if (pillar === 'DEVICE_SUBSIDY' || raw.benefit_type === 'Equipment Subsidy') {
      valueBucket = 'hardware_subsidy';
    } else {
      valueBucket = 'recurring_monthly';
    }
  }

  let calcMode = raw.calc_mode;
  let amount = raw.amount !== undefined && raw.amount !== null && raw.amount !== '' ? Number(raw.amount) : null;

  if (!calcMode) {
    if (valueBucket === 'one_time_cash') {
      calcMode = 'one_time_fixed';
    } else if (valueBucket === 'hardware_subsidy') {
      calcMode = /\/?\s*line/.test(amountText.toLowerCase()) ? 'per_line_one_time' : 'one_time_fixed';
    } else if (existingRules.included_service_keys?.length >= 2 && existingRules.bundle_cost_monthly) {
      calcMode = 'bundle_overlap_delta';
    } else if (pctMatch && !numMatch) {
      calcMode = 'percent_of_wireless_bill';
    } else if (/\/\s*line|per\s*line/.test(amountText.toLowerCase())) {
      calcMode = 'per_line_monthly';
    } else {
      calcMode = 'flat_monthly';
    }
  }

  if (amount === null || Number.isNaN(amount) || amount === 0) {
    if (calcMode === 'percent_of_wireless_bill' && pctMatch) {
      amount = Number(pctMatch[1]) / 100;
    } else if (numMatch) {
      amount = Number(numMatch[1]);
    } else if (raw.benefit_numeric) {
      amount = valueBucket === 'recurring_monthly' ? Math.round(Number(raw.benefit_numeric) / 12) : Number(raw.benefit_numeric);
    } else {
      amount = 15;
    }
  }

  const unlockImmediately =
    raw.unlock_immediately !== undefined
      ? Boolean(raw.unlock_immediately)
      : pillar === 'FINTECH_REFERRAL';

  const exclusivityGroup =
    raw.exclusivity_group ||
    (pillar === 'DEVICE_SUBSIDY'
      ? 'DEVICE_UPGRADE_DEAL'
      : /lifeline/.test(blob)
        ? 'LIFELINE_HOUSEHOLD'
        : /mvno|firstnet/.test(blob)
          ? 'PRIMARY_MOBILE_PLAN'
          : 'NONE');

  const publicTeaserTitle =
    raw.public_teaser_title ||
    buildRedactedTeaserTitle(raw.name || 'Qualified Savings Program', pillar, valueBucket);

  return {
    pillar,
    category: raw.category || PILLAR_TO_LEGACY_CATEGORY[pillar] || 'OTHER',
    provider,
    parent_network: raw.parent_network || 'none',
    value_bucket: valueBucket,
    calc_mode: calcMode,
    amount,
    max_units: Number(raw.max_units) || (calcMode.includes('line') ? 4 : 1),
    required_plan_cost: Number(raw.required_plan_cost) || 0,
    agreement_months: Number(raw.agreement_months) || 0,
    allowed_states: allowedStates,
    exclusivity_group: exclusivityGroup,
    unlock_immediately: unlockImmediately,
    public_teaser_title: publicTeaserTitle,
    eligibility_rules: existingRules,
  };
}

function buildRedactedTeaserTitle(name = '', pillar = 'BILL_OPTIMIZATION', valueBucket = 'recurring_monthly') {
  if (pillar === 'FINTECH_REFERRAL') return name;
  // Redact common specific brand names for pre-conversion teaser
  const redacted = String(name)
    .replace(/\b(Verizon|AT&T|FirstNet|T-Mobile|Xfinity|Spectrum|Breezeline|US Mobile|Visible|Mint|Cricket|Metro|Total Wireless|Apple One|Apple|Walmart\+|Walmart|Amazon Prime|Amazon|Spotify|Hulu|Disney\+|Max|Paramount\+|YouTube|Peacock|Microsoft 365)\b/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–/]+|[\s\-–/]+$/g, '')
    .trim();

  if (redacted.length >= 14) return redacted;
  const fallbackLabels = {
    GOV_SUBSIDY: 'Qualified Government / Income-Based Monthly Subsidy',
    DEVICE_SUBSIDY: 'Qualified Carrier Service-Agreement Hardware Subsidy',
    STUDENT_DISCOUNT: 'Verified Student Subscription Rate Reduction',
    FIRST_RESPONDER: 'Verified First Responder / Affinity Rate Reduction',
    BUNDLE: 'Multi-Service Subscription Bundle Consolidation',
    BILL_OPTIMIZATION: valueBucket === 'recurring_monthly' ? 'Recurring Carrier & Billing Rate Cut' : 'One-Time Bill Credit',
  };
  return fallbackLabels[pillar] || 'Qualified Cost-Reduction Program';
}

/**
 * Hydrates a raw program row (from Supabase, localStorage, CSV, or defaults)
 * into a complete v2 normalized program object and applies referral overrides from Settings.
 */
export function normalizeProgramRecord(raw = {}, auditSettings = null) {
  const settings = auditSettings || loadAuditPortalSettings();
  const embeddedV2 =
    raw?.document && typeof raw.document === 'object' && raw.document.v2_schema
      ? raw.document.v2_schema
      : {};

  const merged = {
    ...embeddedV2,
    ...raw,
    // Prefer non-empty v2 rules
    eligibility_rules:
      raw.eligibility_rules && Object.keys(raw.eligibility_rules).length > 0
        ? raw.eligibility_rules
        : embeddedV2.eligibility_rules || {},
  };

  const compiled = compileRulesFromProgramText(merged);
  const providerKey = String(merged.provider || compiled.provider || '').toLowerCase();
  const override = settings?.referralOverrides?.[providerKey] || null;

  const referralUrl =
    (override?.url && String(override.url).trim()) ||
    (merged.referral_url && String(merged.referral_url).trim()) ||
    '';
  const promoCode =
    (override?.code && String(override.code).trim()) ||
    (merged.promo_code && String(merged.promo_code).trim()) ||
    '';

  return {
    ...merged,
    ...compiled,
    id: merged.id || `prog-${Date.now()}`,
    program_code:
      merged.program_code ||
      String(merged.id || merged.name || 'PROG')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '-')
        .slice(0, 28),
    name: String(merged.name || 'Untitled Program').trim(),
    referral_url: referralUrl,
    promo_code: promoCode,
    verification_channel: merged.verification_channel || embeddedV2.verification_channel || 'Provider Portal',
    required_client_docs: Array.isArray(merged.required_client_docs)
      ? merged.required_client_docs
      : Array.isArray(embeddedV2.required_client_docs)
        ? embeddedV2.required_client_docs
        : [],
    active: merged.active !== false,
  };
}

/**
 * Normalizes wizard answers (both v2 4-step rapid intake and legacy v1 keys)
 * into a deterministic profile object.
 */
export function normalizeClientAnswers(answers = {}) {
  const state = String(answers.state || 'PA').toUpperCase();
  const householdSize = Math.max(1, Math.min(12, Number(answers.household_size || answers.householdSize) || 1));

  // Assistance tags
  const rawAsst = Array.isArray(answers.assistance_programs)
    ? answers.assistance_programs
    : Array.isArray(answers.subsidies)
      ? answers.subsidies.map((s) => String(s).toLowerCase())
      : [];
  const assistanceTags = new Set(
    rawAsst
      .filter((x) => x && x !== 'none' && x !== 'check_income')
      .map((x) => {
        if (x.includes('snap')) return 'snap';
        if (x.includes('medicaid')) return 'medicaid';
        if (x.includes('ssi') || x.includes('ssdi')) return 'ssi';
        if (x.includes('wic')) return 'wic';
        if (x.includes('pell')) return 'pell_grant';
        if (x.includes('section')) return 'section_8';
        if (x.includes('liheap')) return 'liheap';
        return x;
      })
  );
  if (answers.snap_medicaid === 'yes' || answers.snapMedicaid === 'yes') {
    assistanceTags.add('snap');
    assistanceTags.add('medicaid');
  }

  const effectiveFplPercent = resolveEffectiveFplPercent(
    householdSize,
    answers.income_bracket || '',
    answers.annual_income ?? null
  );

  // Affinities & Student
  const rawAff = Array.isArray(answers.affinity_badges) ? answers.affinity_badges : [];
  const affinityTags = new Set(rawAff.filter((x) => x && x !== 'none' && x !== 'student'));
  if (answers.veteranStatus === 'Yes' || answers.isVeteran) {
    affinityTags.add('military_veteran');
  }

  const isStudent = Boolean(
    answers.is_student === true ||
      answers.isStudent === 'Yes' ||
      rawAff.includes('student')
  );

  // Wireless & Devices
  const linesCount = Math.max(1, Math.min(10, Number(answers.lines_count || answers.numLines) || 1));
  const deviceEcosystem = answers.device_ecosystem || 'mixed';

  let currentProvider = answers.current_carrier || '';
  if (!currentProvider) {
    if (answers.carrier_type === 'postpaid_major' || answers.carrier_type === 'postpaid_legacy') {
      currentProvider = 'verizon';
    } else if (answers.carrier_type === 'mvno') {
      currentProvider = 'mint_visible_usmobile';
    } else {
      currentProvider = 'other';
    }
  }

  const bracketObj = WIRELESS_SPEND_BRACKETS.find((b) => b.key === answers.wireless_spend_bracket);
  const defaultEstBill =
    currentProvider === 'mint_visible_usmobile'
      ? linesCount * 25
      : currentProvider === 'cricket_metro_boost' || currentProvider === 'xfinity_spectrum'
        ? linesCount * 40
        : linesCount === 1
          ? 80
          : linesCount * 55;
  const estimatedWirelessBill = bracketObj ? bracketObj.midpoint : defaultEstBill;

  let deviceStatus = answers.device_status || '';
  if (!deviceStatus) {
    if (answers.financing_status === 'carrier_financed_multi' || answers.financing_status === 'carrier_financed_single') {
      deviceStatus = 'owing_balance';
    } else {
      deviceStatus = 'paid_off';
    }
  }

  const payoffMap = { under_250: 180, '250_to_650': 450, over_650: 720 };
  const payoffPerLineEst = payoffMap[answers.device_payoff_bracket] || 450;
  const acceptsServiceAgreement = answers.accepts_service_agreement !== false && answers.accepts_service_agreement !== 'no';

  const hasCarrierInsurance = Boolean(
    answers.has_carrier_insurance === true ||
      answers.has_carrier_insurance === 'yes' ||
      answers.insurance_coverage === 'carrier_protection' ||
      answers.insurance_coverage === 'store_warranty'
  );

  const needsNewPhone =
    answers.needs_new_phone || (deviceStatus === 'want_upgrade' ? 'reduced_phone' : 'no');
  const wantsNewPhone =
    needsNewPhone === 'free_phone' ||
    needsNewPhone === 'reduced_phone' ||
    deviceStatus === 'want_upgrade';
  const wantsFreeMonthTrial =
    answers.wants_free_month_trial === 'yes_free_month' ||
    answers.wants_free_month_trial === true;

  const homeInternetProvider = answers.home_internet_provider || '';
  const isComcastXfinitySubscriber = homeInternetProvider === 'comcast_xfinity';
  const hasHomeInternet = Boolean(
    (homeInternetProvider && homeInternetProvider !== 'none') ||
      answers.has_home_internet === true ||
      answers.has_home_internet === 'yes'
  );

  const needsLaptopComputer =
    answers.needs_laptop_computer === 'yes_work_edu_health' ||
    answers.needs_laptop_computer === true;
  const paLocalArea =
    answers.pa_local_area ||
    (answers.in_somerset_county === false ? 'other_pa' : 'confluence_somerset');
  const inSomersetCounty =
    state === 'PA' && (paLocalArea === 'confluence_somerset' || paLocalArea === 'other_somerset');
  const isConfluenceArea = state === 'PA' && paLocalArea === 'confluence_somerset';

  // Subscriptions (combine v2 active_subscriptions + legacy ai_tools / cloud / streaming)
  const activeSubscriptions = new Set(
    (Array.isArray(answers.active_subscriptions) ? answers.active_subscriptions : []).filter(
      (x) => x && x !== 'none'
    )
  );
  if (Array.isArray(answers.ai_tools)) {
    if (answers.ai_tools.includes('chatgpt')) activeSubscriptions.add('chatgpt_plus');
    if (answers.ai_tools.some((k) => ['claude', 'perplexity', 'copilot', 'midjourney'].includes(k))) {
      activeSubscriptions.add('claude_pro');
    }
  }
  if (answers.cloud_storage_setup === 'fragmented') {
    activeSubscriptions.add('icloud_plus');
    activeSubscriptions.add('apple_music');
  }
  if (answers.streaming_bundles === 'standalone_heavy') {
    activeSubscriptions.add('netflix');
    activeSubscriptions.add('hulu_disney');
    activeSubscriptions.add('max');
  }

  // Existing Fintech / Referral Apps
  const existingFintechs = new Set(
    (Array.isArray(answers.existing_fintechs) ? answers.existing_fintechs : []).filter(
      (x) => x && x !== 'none'
    )
  );

  const hasDirectDeposit = Boolean(
    answers.has_direct_deposit === true || answers.has_direct_deposit === 'yes'
  );

  const billPaymentMethod = answers.bill_payment_method || 'card_missing_autopay';

  return {
    state,
    householdSize,
    effectiveFplPercent,
    assistanceTags,
    affinityTags,
    isStudent,
    linesCount,
    deviceEcosystem,
    currentProvider,
    estimatedWirelessBill,
    deviceStatus,
    payoffPerLineEst,
    acceptsServiceAgreement,
    hasCarrierInsurance,
    hasHomeInternet,
    homeInternetProvider,
    isComcastXfinitySubscriber,
    needsNewPhone,
    wantsNewPhone,
    wantsFreeMonthTrial,
    needsLaptopComputer,
    paLocalArea,
    inSomersetCounty,
    isConfluenceArea,
    activeSubscriptions,
    existingFintechs,
    hasDirectDeposit,
    billPaymentMethod,
  };
}

/**
 * Evaluates a single normalized program against a normalized client profile.
 * Returns null if ineligible, or a rich match result with exact dollar savings.
 */
export function evaluateSingleProgram(prog, profile) {
  if (!prog || prog.active === false) return null;

  // Location-aware T-Mobile coverage flag (include deals everywhere; flag reliability warning for Confluence, PA)
  const pLower = String(prog.provider || '').toLowerCase();
  const nLower = String(prog.parent_network || '').toLowerCase();
  const isTmobileBased =
    ['tmobile', 't-mobile', 'metro', 'mint'].includes(pLower) ||
    ['tmobile', 't-mobile', 'metro', 'mint'].includes(nLower);

  if (prog.expires_at) {
    const exp = new Date(prog.expires_at);
    if (!Number.isNaN(exp.getTime())) {
      exp.setHours(23, 59, 59, 999);
      if (exp.getTime() < Date.now()) return null;
    }
  }

  const rules = prog.eligibility_rules || {};

  // 1. Geographic State Filter (PA, WV, MD, or ALL)
  const states = Array.isArray(prog.allowed_states) && prog.allowed_states.length > 0
    ? prog.allowed_states
    : Array.isArray(rules.allowed_states) && rules.allowed_states.length > 0
      ? rules.allowed_states
      : ['ALL'];
  if (!states.includes('ALL') && !states.includes(profile.state)) {
    return null;
  }

  const reasons = [];

  // 2. Low-Income / Assistance + FPL Gate
  const hasAsstRule = Array.isArray(rules.qualifying_assistance_any) && rules.qualifying_assistance_any.length > 0;
  const hasFplRule = typeof rules.max_fpl_percent === 'number' && rules.max_fpl_percent > 0;

  if (hasAsstRule || hasFplRule) {
    const matchedAsst = hasAsstRule
      ? rules.qualifying_assistance_any.filter((tag) => profile.assistanceTags.has(tag))
      : [];
    const matchedFpl =
      hasFplRule &&
      profile.effectiveFplPercent !== null &&
      profile.effectiveFplPercent <= rules.max_fpl_percent;

    if (matchedAsst.length === 0 && !matchedFpl) {
      return null;
    }
    if (matchedAsst.length > 0) {
      reasons.push(`Enrolled in qualifying assistance (${matchedAsst.map((t) => t.toUpperCase()).join(', ')})`);
    } else if (matchedFpl) {
      const thresh = getFplThreshold(profile.householdSize, rules.max_fpl_percent);
      reasons.push(
        `Household of ${profile.householdSize} meets ≤${rules.max_fpl_percent}% Federal Poverty Guideline ($${thresh.monthly.toLocaleString()}/mo cap)`
      );
    }
  }

  // 3. Student Rule
  if (rules.requires_student && !profile.isStudent) {
    return null;
  }
  if (rules.requires_student) {
    reasons.push('Verified college/university student status');
  }

  // 4. First Responder / Affinity Rule
  if (Array.isArray(rules.qualifying_affinities_any) && rules.qualifying_affinities_any.length > 0) {
    const hitAff = rules.qualifying_affinities_any.filter((a) => profile.affinityTags.has(a));
    if (hitAff.length === 0) return null;
    reasons.push(
      `Qualifies via ${hitAff.map((a) => a.replace(/_/g, ' ')).join(' / ')} credentials`
    );
  }

  // 5. Provider / Network Inclusion & Exclusion
  if (Array.isArray(rules.required_providers_any) && rules.required_providers_any.length > 0) {
    if (!rules.required_providers_any.includes(profile.currentProvider)) return null;
  }
  if (Array.isArray(rules.excluded_providers) && rules.excluded_providers.length > 0) {
    if (rules.excluded_providers.includes(profile.currentProvider)) return null;
  }

  // 6. Line Count Bounds
  if (rules.min_lines && profile.linesCount < Number(rules.min_lines)) return null;
  if (rules.max_lines && profile.linesCount > Number(rules.max_lines)) return null;

  // 7. Device & Agreement Status Rules
  if (rules.requires_devices_paid_off && profile.deviceStatus === 'owing_balance') {
    return null;
  }
  if (rules.requires_device_balance && profile.deviceStatus !== 'owing_balance') {
    return null;
  }
  if (rules.requires_new_phone_interest) {
    if (!profile.wantsNewPhone) return null;
    reasons.push('Client wants a free or greatly reduced cost new smartphone');
  }
  if (rules.requires_free_month_interest) {
    if (!profile.wantsFreeMonthTrial) return null;
    reasons.push('Requested a free month of unlimited talk, text & data (US Mobile 30-Day Free Trial)');
  }
  if (rules.requires_upgrade_intent && !profile.wantsNewPhone && profile.deviceStatus !== 'want_upgrade') {
    return null;
  }
  if (rules.accepts_service_agreement && !profile.acceptsServiceAgreement) {
    return null;
  }
  if (rules.requires_comcast_xfinity) {
    if (!profile.isComcastXfinitySubscriber) return null;
    reasons.push('Current Comcast / Xfinity Internet subscriber — unlocks exclusive Xfinity Mobile & phone deals');
  }
  if (rules.requires_laptop_need) {
    if (!profile.needsLaptopComputer) return null;
    reasons.push(
      `Needs a free laptop/computer for work, education, or healthcare online${profile.inSomersetCounty ? ' (Somerset County, PA)' : ''}`
    );
  }
  if (rules.prefers_no_contract && profile.acceptsServiceAgreement && profile.linesCount >= 2) {
    // Multi-line agreement subsidy will compete in DEVICE_UPGRADE_DEAL exclusivity group anyway,
    // allow evaluation so highest net value wins cleanly.
  }

  // 8. Insurance & Home Internet Rules
  if (rules.requires_carrier_insurance && !profile.hasCarrierInsurance) return null;
  if (rules.requires_home_internet && !profile.hasHomeInternet) return null;

  // 9. Fintech / Referral Existing-Account Exclusions & Direct Deposit
  if (Array.isArray(rules.excluded_existing_fintechs) && rules.excluded_existing_fintechs.length > 0) {
    const alreadyHas = rules.excluded_existing_fintechs.some((app) => profile.existingFintechs.has(app));
    if (alreadyHas) return null;
    const appNames = rules.excluded_existing_fintechs.map((k) => APP_LABEL_MAP[k] || k).join(', ');
    reasons.push(`Eligible as a new ${appNames} user`);
  }
  if (rules.requires_direct_deposit && !profile.hasDirectDeposit) {
    return null;
  }
  if (rules.requires_direct_deposit) {
    reasons.push('Qualifying direct deposit available');
  }
  if (Array.isArray(rules.excluded_device_ecosystems) && rules.excluded_device_ecosystems.includes(profile.deviceEcosystem)) {
    return null;
  }

  // 10. Bill Payment Method Rule
  if (Array.isArray(rules.required_payment_methods_any) && rules.required_payment_methods_any.length > 0) {
    if (!rules.required_payment_methods_any.includes(profile.billPaymentMethod)) return null;
    reasons.push('Current wireless payment method misses carrier autopay discount');
  }

  // 11. Active Subscription Requirement
  if (Array.isArray(rules.required_subscriptions_any) && rules.required_subscriptions_any.length > 0) {
    const subHits = rules.required_subscriptions_any.filter((s) => profile.activeSubscriptions.has(s));
    if (subHits.length === 0) return null;
    reasons.push(`Currently paying retail rate for ${subHits.map((s) => SUB_LABEL_MAP[s] || s).join(', ')}`);
  }

  // 12. Bundle Overlap Calculation & Dollar Value Computation
  let monthlySavings = 0;
  let oneTimeCash = 0;
  let hardwareSubsidy = 0;

  const units = Math.min(profile.linesCount, Math.max(1, Number(prog.max_units) || 1));

  if (Array.isArray(rules.included_service_keys) && rules.included_service_keys.length > 0) {
    const minOverlap = Number(rules.min_overlap_count) || 2;
    const overlapping = rules.included_service_keys.filter((k) => profile.activeSubscriptions.has(k));
    if (overlapping.length < minOverlap) return null;

    const currentOverlapSpend = overlapping.reduce(
      (sum, k) => sum + (SUBSCRIPTION_PRICE_MAP[k] || 10),
      0
    );
    const bundleCost =
      rules.bundle_cost_monthly !== undefined
        ? Number(rules.bundle_cost_monthly)
        : Number(prog.amount) || 0;
    const delta = Number((currentOverlapSpend - bundleCost).toFixed(2));
    if (delta <= 1) return null;
    monthlySavings = delta;
    reasons.push(
      `Consolidates ${overlapping.map((k) => SUB_LABEL_MAP[k] || k).join(' + ')} ($${currentOverlapSpend.toFixed(2)}/mo standalone → $${bundleCost.toFixed(2)}/mo)`
    );
  } else {
    switch (prog.calc_mode) {
      case 'flat_monthly':
      case 'subscription_discount_delta':
        monthlySavings = Number(prog.amount) || 0;
        break;
      case 'per_line_monthly':
        monthlySavings = (Number(prog.amount) || 0) * units;
        break;
      case 'percent_of_wireless_bill': {
        const pct = Number(prog.amount) > 1 ? Number(prog.amount) / 100 : Number(prog.amount) || 0.2;
        monthlySavings = Math.round(profile.estimatedWirelessBill * pct);
        if (monthlySavings < 8) return null;
        reasons.push(
          `Saves ~${Math.round(pct * 100)}% off ~$${profile.estimatedWirelessBill}/mo wireless spend across ${profile.linesCount} line(s)`
        );
        break;
      }
      case 'mvno_rate_delta': {
        const targetPerLine = Number(prog.amount) || 25;
        const targetTotal = targetPerLine * profile.linesCount;
        const delta = Math.round(profile.estimatedWirelessBill - targetTotal);
        if (delta < 12) return null;
        monthlySavings = delta;
        reasons.push(
          `Drops ~$${profile.estimatedWirelessBill}/mo wireless spend to $${targetTotal}/mo ($${targetPerLine}/line tax-inclusive) on ${profile.linesCount} unlocked line(s)`
        );
        break;
      }
      case 'one_time_fixed':
        if (prog.value_bucket === 'hardware_subsidy') {
          hardwareSubsidy = Number(prog.amount) || 0;
        } else {
          oneTimeCash = Number(prog.amount) || 0;
        }
        break;
      case 'per_line_one_time': {
        const perUnit =
          prog.program_code === 'DEV-CARRIER-BUYOUT'
            ? Math.min(800, profile.payoffPerLineEst || Number(prog.amount) || 450)
            : Number(prog.amount) || 450;
        const gross = perUnit * units;
        if (prog.value_bucket === 'hardware_subsidy') {
          hardwareSubsidy = gross;
        } else {
          oneTimeCash = gross;
        }
        reasons.push(`Applies across ${units} eligible line(s) (~$${perUnit}/line)`);
        break;
      }
      default:
        if (prog.value_bucket === 'recurring_monthly') {
          monthlySavings = Number(prog.amount) || 10;
        } else if (prog.value_bucket === 'hardware_subsidy') {
          hardwareSubsidy = Number(prog.amount) || 250;
        } else {
          oneTimeCash = Number(prog.amount) || 25;
        }
    }
  }

  monthlySavings = Number(Math.max(0, monthlySavings).toFixed(2));
  const annualRecurringSavings = Math.round(monthlySavings * 12);
  oneTimeCash = Math.round(Math.max(0, oneTimeCash));
  hardwareSubsidy = Math.round(Math.max(0, hardwareSubsidy));

  if (monthlySavings <= 0 && oneTimeCash <= 0 && hardwareSubsidy <= 0) {
    return null;
  }

  // Ranking score for exclusivity-group winner selection (12-month weighted value)
  const netScore = annualRecurringSavings + oneTimeCash + Math.round(hardwareSubsidy * 0.75);

  const matchReason =
    reasons.length > 0
      ? `${reasons.join(' · ')}.`
      : prog.inclusion_criteria || 'Matches household & service profile.';

  const teaserSummary = buildTeaserSummaryLine(prog, profile, {
    monthlySavings,
    annualRecurringSavings,
    oneTimeCash,
    hardwareSubsidy,
  });

  return {
    ...prog,
    monthlySavings,
    annualRecurringSavings,
    oneTimeCash,
    hardwareSubsidy,
    estimatedYearlyValue: annualRecurringSavings + oneTimeCash + hardwareSubsidy,
    netScore,
    matchReason,
    teaserSummary,
    ...(isTmobileBased && profile.isConfluenceArea
      ? { coverageWarning: 'T-Mobile does not have reliable service in the Confluence, PA area.' }
      : {}),
  };
}

function buildTeaserSummaryLine(prog, profile, vals) {
  if (prog.pillar === 'GOV_SUBSIDY') {
    return vals.monthlySavings > 0
      ? `Income/assistance eligibility unlocks ~$${vals.monthlySavings.toFixed(0)}/mo in verified public or regional broadband/membership relief.`
      : `State/federal assistance profile qualifies for ~$${vals.oneTimeCash} in direct annual utility grant support in ${profile.state}.`;
  }
  if (prog.pillar === 'DEVICE_SUBSIDY') {
    return prog.agreement_months > 0
      ? `Qualifies for ~$${vals.hardwareSubsidy.toLocaleString()} in promotional smartphone bill credits over ${prog.agreement_months} months.`
      : `Qualifies for ~$${vals.hardwareSubsidy.toLocaleString()} in contract-free switcher device payoff / port-in hardware subsidy.`;
  }
  if (prog.pillar === 'STUDENT_DISCOUNT') {
    return `Verified student eligibility recovers ~$${vals.monthlySavings.toFixed(0)}/mo across active subscriptions & wireless plans.`;
  }
  if (prog.pillar === 'FIRST_RESPONDER') {
    return `Occupational / military verification unlocks ~$${vals.monthlySavings.toFixed(0)}/mo in priority network & partner discounts.`;
  }
  if (prog.pillar === 'BUNDLE') {
    return `Eliminates duplicate standalone billing by merging overlapping services for ~$${vals.monthlySavings.toFixed(0)}/mo net savings.`;
  }
  return `Recovers ~$${vals.monthlySavings.toFixed(0)}/mo by eliminating avoidable carrier plan, autopay, or insurance surcharges.`;
}

/**
 * Main Screening Pipeline:
 * Evaluates all programs against client answers, resolves exclusivity groups so
 * mutually-exclusive options never double-count, and returns dual-bucket totals,
 * immediately-unlocked referral matches, locked teaser matches, and runner-up options.
 */
export function runAuditScreening(rawAnswers = {}, rawPrograms = null, auditSettings = null) {
  const settings = auditSettings || loadAuditPortalSettings();
  const catalog =
    Array.isArray(rawPrograms) && rawPrograms.length > 0
      ? rawPrograms
      : CURATED_SEED_PROGRAMS;

  const profile = normalizeClientAnswers(rawAnswers);
  const normalizedPrograms = catalog.map((p) => normalizeProgramRecord(p, settings));

  const rawMatches = [];
  for (const prog of normalizedPrograms) {
    const evaluated = evaluateSingleProgram(prog, profile);
    if (evaluated) {
      rawMatches.push(evaluated);
    }
  }

  // Resolve Exclusivity Groups (Best 1 Winner per non-NONE group)
  const winners = [];
  const runnerUps = [];
  const byGroup = new Map();

  for (const match of rawMatches) {
    const grp = match.exclusivity_group || 'NONE';
    if (grp === 'NONE') {
      winners.push(match);
    } else {
      if (!byGroup.has(grp)) byGroup.set(grp, []);
      byGroup.get(grp).push(match);
    }
  }

  for (const [grp, groupItems] of byGroup.entries()) {
    groupItems.sort((a, b) => b.netScore - a.netScore);
    winners.push(groupItems[0]);
    for (let i = 1; i < groupItems.length; i++) {
      runnerUps.push({
        ...groupItems[i],
        supersededBy: groupItems[0].name,
        exclusivityGroup: grp,
      });
    }
  }

  // Sort winners by highest impact first
  winners.sort((a, b) => b.netScore - a.netScore);

  const unlockedReferralMatches = winners.filter(
    (m) => m.unlock_immediately === true || m.pillar === 'FINTECH_REFERRAL'
  );
  const lockedTeaserMatches = winners.filter(
    (m) => !(m.unlock_immediately === true || m.pillar === 'FINTECH_REFERRAL')
  );

  const totalMonthlyRecurring = Number(
    winners.reduce((sum, m) => sum + (m.monthlySavings || 0), 0).toFixed(2)
  );
  const totalAnnualRecurring = Math.round(totalMonthlyRecurring * 12);
  const totalImmediateCashBonuses = winners.reduce((sum, m) => sum + (m.oneTimeCash || 0), 0);
  const totalHardwareSubsidies = winners.reduce((sum, m) => sum + (m.hardwareSubsidy || 0), 0);
  const totalUpfrontAndHardware = totalImmediateCashBonuses + totalHardwareSubsidies;
  const totalFirstYearImpact = totalAnnualRecurring + totalUpfrontAndHardware;

  // Build pillar-grouped breakdown (backwards-compatible with breakdown[] consumers)
  const pillarMap = new Map();
  for (const m of winners) {
    const pKey = m.pillar || 'BILL_OPTIMIZATION';
    if (!pillarMap.has(pKey)) {
      pillarMap.set(pKey, {
        pillar: pKey,
        category: AUDIT_PILLARS[pKey] || pKey,
        monthly: 0,
        annual: 0,
        upfront: 0,
        programCount: 0,
        isUnlockedReferralPillar: pKey === 'FINTECH_REFERRAL',
        insights: [],
      });
    }
    const bucket = pillarMap.get(pKey);
    bucket.monthly = Number((bucket.monthly + (m.monthlySavings || 0)).toFixed(2));
    bucket.annual += m.annualRecurringSavings || 0;
    bucket.upfront += (m.oneTimeCash || 0) + (m.hardwareSubsidy || 0);
    bucket.programCount += 1;
    bucket.insights.push(m.teaserSummary);
  }

  const breakdown = Array.from(pillarMap.values()).map((b) => ({
    pillar: b.pillar,
    category: b.category,
    monthly: Math.round(b.monthly),
    annual: b.annual > 0 ? b.annual : b.upfront,
    annualRecurring: b.annual,
    upfrontBonus: b.upfront,
    programCount: b.programCount,
    isUnlockedReferralPillar: b.isUnlockedReferralPillar,
    insight: b.insights.slice(0, 2).join(' '),
  }));

  return {
    profile,
    matchedPrograms: winners,
    runnerUpAlternatives: runnerUps,
    unlockedReferralMatches,
    lockedTeaserMatches,
    breakdown,
    totalMonthlyRecurring,
    totalAnnualRecurring,
    totalImmediateCashBonuses,
    totalHardwareSubsidies,
    totalUpfrontAndHardware,
    totalFirstYearImpact,
    // Legacy compatibility aliases
    totalMonthly: totalMonthlyRecurring,
    totalAnnual: totalFirstYearImpact,
  };
}
