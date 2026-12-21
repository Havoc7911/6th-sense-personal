/**
 * auditPrograms.js
 * Lookup-table persistence (Supabase + localStorage fallback), lossless CSV/JSON
 * round-trip import/export, text/document parser fallback, and screening wrapper.
 */

import { getSupabase } from './supabase.js';
import {
  AUDIT_PILLARS,
  PILLAR_TO_LEGACY_CATEGORY,
  VALUE_BUCKETS,
  CALC_MODES,
  EXCLUSIVITY_GROUPS,
  SUPPORTED_STATES,
  ASSISTANCE_TAGS,
  AFFINITY_TAGS,
  CARRIER_OPTIONS,
  SUBSCRIPTION_CATALOG,
  REFERRAL_APP_CATALOG,
  CURATED_SEED_PROGRAMS,
  loadAuditPortalSettings,
} from './auditCatalogSeed.js';
import {
  compileRulesFromProgramText,
  normalizeProgramRecord,
  runAuditScreening,
} from './auditScreeningEngine.js';

export {
  AUDIT_PILLARS,
  VALUE_BUCKETS,
  CALC_MODES,
  EXCLUSIVITY_GROUPS,
  SUPPORTED_STATES,
  ASSISTANCE_TAGS,
  AFFINITY_TAGS,
  CARRIER_OPTIONS,
  SUBSCRIPTION_CATALOG,
  REFERRAL_APP_CATALOG,
};

export const BENEFIT_TYPES = [
  'Monthly Discount',
  'Bill Credit',
  'Cash Back / Rebate',
  'Fee Waiver',
  'Equipment Subsidy',
  'Plan Optimization',
  'One-Time Incentive',
  'Service Upgrade',
];

export const PROGRAM_CATEGORIES = {
  TELECOM: 'Mobile & Network (MVNO / Carrier)',
  ASSISTANCE: 'Government & Digital Equity Assistance',
  AI_TOOLS: 'AI & Productivity Subscriptions',
  ECOSYSTEM: 'Cloud & Tech Ecosystems',
  STREAMING: 'Streaming & Digital Media Bundles',
  HARDWARE: 'Device Financing & Hardware Strategy',
  INSURANCE: 'Device Protection & Warranties',
  FINTECH: 'Fintech, Referrals & Autopay Cashback',
  OTHER: 'General Discounts & Perks',
};

export const DEFAULT_PROGRAMS = CURATED_SEED_PROGRAMS;

const LOCAL_STORAGE_KEY = '6th_sense_audit_programs_v2';

// Legacy v1 default IDs that were superseded by the v2 30-program seed catalog
const LEGACY_V1_DEFAULT_IDS = new Set([
  'prog-autopay-credit',
  'prog-lifeline-equity',
  'prog-military-veteran',
  'prog-mvno-migration',
  'prog-card-insurance',
  'prog-cloud-family-pool',
  'prog-ai-consolidation',
  'prog-student-perks',
  'prog-fintech-cashback',
]);

function isMissingColumnErr(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('column') ||
    msg.includes('schema cache')
  );
}

/**
 * Packs v2 structured fields into both top-level columns (for v2 migrated DB)
 * and document.v2_schema (for un-migrated v1 DB backwards compatibility).
 */
function buildDbPayloads(prog) {
  const now = new Date().toISOString();
  const normalized = normalizeProgramRecord(prog);

  const rawDoc =
    prog.document && typeof prog.document === 'object' ? { ...prog.document } : {};
  delete rawDoc.v2_schema;
  const hasFileAttachment = Boolean(rawDoc.fileName || rawDoc.dataUrl);

  const v2SchemaSnapshot = {
    program_code: normalized.program_code,
    pillar: normalized.pillar,
    public_teaser_title: normalized.public_teaser_title,
    provider: normalized.provider,
    parent_network: normalized.parent_network,
    value_bucket: normalized.value_bucket,
    calc_mode: normalized.calc_mode,
    amount: Number(normalized.amount) || 0,
    max_units: Number(normalized.max_units) || 1,
    required_plan_cost: Number(normalized.required_plan_cost) || 0,
    agreement_months: Number(normalized.agreement_months) || 0,
    allowed_states: Array.isArray(normalized.allowed_states) ? normalized.allowed_states : ['ALL'],
    exclusivity_group: normalized.exclusivity_group || 'NONE',
    unlock_immediately: Boolean(normalized.unlock_immediately),
    referral_url: normalized.referral_url || '',
    promo_code: normalized.promo_code || '',
    verification_channel: normalized.verification_channel || '',
    required_client_docs: Array.isArray(normalized.required_client_docs)
      ? normalized.required_client_docs
      : [],
    eligibility_rules: normalized.eligibility_rules || {},
    expires_at: normalized.expires_at || null,
  };

  const documentJson = {
    ...(hasFileAttachment ? rawDoc : {}),
    v2_schema: v2SchemaSnapshot,
  };

  const baseV1Payload = {
    id: normalized.id || `prog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: (normalized.name || 'Untitled Program').trim(),
    category: normalized.category || PILLAR_TO_LEGACY_CATEGORY[normalized.pillar] || 'TELECOM',
    inclusion_criteria:
      (normalized.inclusion_criteria || 'Structured rule criteria configured.').trim(),
    benefit_type: normalized.benefit_type || 'Monthly Discount',
    benefit_amount:
      (normalized.benefit_amount || formatBenefitDisplay(normalized)).trim(),
    benefit_numeric:
      Number(normalized.benefit_numeric) || computeAnnualNumericEstimate(normalized),
    timeframe: (normalized.timeframe || 'Ongoing Monthly').trim(),
    description: (normalized.description || '').trim(),
    tc_notes: (normalized.tc_notes || '').trim(),
    active: normalized.active !== false,
    document: documentJson,
    created_at: prog.created_at || now,
    updated_at: now,
  };

  const fullV2Payload = {
    ...baseV1Payload,
    ...v2SchemaSnapshot,
  };

  return { normalized: { ...fullV2Payload }, fullV2Payload, baseV1Payload };
}

function formatBenefitDisplay(p) {
  const amt = Number(p.amount) || 0;
  if (p.calc_mode === 'percent_of_wireless_bill') {
    const pct = amt <= 1 ? Math.round(amt * 100) : Math.round(amt);
    return `${pct}% Off Wireless Bill`;
  }
  if (p.calc_mode === 'per_line_monthly') return `$${amt} / line / mo`;
  if (p.calc_mode === 'per_line_one_time') return `Up to $${amt} / line`;
  if (p.value_bucket === 'recurring_monthly') return `$${amt} / mo`;
  return `$${amt} Bonus / Credit`;
}

function computeAnnualNumericEstimate(p) {
  const amt = Number(p.amount) || 0;
  if (p.calc_mode === 'percent_of_wireless_bill') {
    const pct = amt <= 1 ? amt : amt / 100;
    return Math.round(140 * pct * 12);
  }
  if (p.value_bucket === 'recurring_monthly') return Math.round(amt * 12);
  return Math.round(amt);
}

/**
 * Merges the curated v2 seed catalog into existing DB rows if none of the v2
 * seed IDs are present yet (preserving any custom user-created rows).
 */
function ensureSeedCatalogMerged(rows = [], settings = null) {
  const customNonLegacy = rows.filter((r) => !LEGACY_V1_DEFAULT_IDS.has(r.id));
  const hasAnyV2Seed = customNonLegacy.some((r) =>
    CURATED_SEED_PROGRAMS.some((s) => s.id === r.id || s.program_code === r.program_code)
  );

  let mergedRows = customNonLegacy;
  if (!hasAnyV2Seed) {
    const existingNames = new Set(customNonLegacy.map((r) => String(r.name || '').toLowerCase()));
    const seedsToAdd = CURATED_SEED_PROGRAMS.filter(
      (s) => !existingNames.has(s.name.toLowerCase())
    );
    mergedRows = [...customNonLegacy, ...seedsToAdd];
  }

  return mergedRows.map((r) => normalizeProgramRecord(r, settings));
}

/**
 * Fetch all audit programs from Supabase or fallback to localStorage / curated seed catalog.
 */
export async function fetchAuditPrograms() {
  const settings = loadAuditPortalSettings();

  try {
    const sb = getSupabase();
    if (sb) {
      const { data, error } = await sb
        .from('audit_programs')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        const hydrated = ensureSeedCatalogMerged(data, settings);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(hydrated));
        } catch {}
        return hydrated;
      }
    }
  } catch (err) {
    console.warn('Supabase audit_programs fetch fallback to local storage:', err?.message);
  }

  try {
    const local = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (local) {
      const parsed = JSON.parse(local);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((p) => normalizeProgramRecord(p, settings));
      }
    }
  } catch (err) {
    console.warn('Error reading audit_programs from localStorage:', err);
  }

  const seeded = CURATED_SEED_PROGRAMS.map((p) => normalizeProgramRecord(p, settings));
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
  } catch {}
  return seeded;
}

/**
 * Save (insert or update) an audit program with automatic v2/v1 column fallback.
 */
export async function saveAuditProgram(program) {
  const currentPrograms = await fetchAuditPrograms();
  const { normalized, fullV2Payload, baseV1Payload } = buildDbPayloads(program);

  try {
    const sb = getSupabase();
    if (sb) {
      let { error } = await sb.from('audit_programs').upsert(fullV2Payload);
      if (error && isMissingColumnErr(error)) {
        ({ error } = await sb.from('audit_programs').upsert(baseV1Payload));
      }
      if (error) {
        console.warn('Supabase upsert warning (saved locally):', error.message);
      }
    }
  } catch (e) {
    console.warn('Could not upsert program to Supabase, saving locally:', e?.message);
  }

  const existingIdx = currentPrograms.findIndex(
    (p) => p.id === normalized.id || (p.program_code && p.program_code === normalized.program_code)
  );
  let updatedList;
  if (existingIdx >= 0) {
    updatedList = [...currentPrograms];
    updatedList[existingIdx] = normalized;
  } else {
    updatedList = [normalized, ...currentPrograms];
  }

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedList));
  } catch {}

  return normalized;
}

/**
 * Delete an audit program by ID.
 */
export async function deleteAuditProgram(id) {
  try {
    const sb = getSupabase();
    if (sb) {
      await sb.from('audit_programs').delete().eq('id', id);
    }
  } catch (e) {
    console.warn('Could not delete from Supabase:', e?.message);
  }

  const currentPrograms = await fetchAuditPrograms();
  const filtered = currentPrograms.filter((p) => p.id !== id);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
  } catch {}
  return true;
}

/**
 * Bulk upsert / import a list of programs (deduplicating or updating by program_code / name).
 */
export async function bulkImportAuditPrograms(newProgramsList) {
  if (!Array.isArray(newProgramsList) || newProgramsList.length === 0) return [];
  const current = await fetchAuditPrograms();

  const built = newProgramsList.map((prog, idx) =>
    buildDbPayloads({
      ...prog,
      id:
        prog.id ||
        `prog-import-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    })
  );

  try {
    const sb = getSupabase();
    if (sb) {
      let { error } = await sb
        .from('audit_programs')
        .upsert(built.map((b) => b.fullV2Payload));
      if (error && isMissingColumnErr(error)) {
        await sb.from('audit_programs').upsert(built.map((b) => b.baseV1Payload));
      }
    }
  } catch (e) {
    console.warn('Bulk upsert to Supabase skipped:', e?.message);
  }

  const mapByCodeOrName = new Map();
  current.forEach((p) => {
    const key = (p.program_code || p.name || p.id).toLowerCase().trim();
    mapByCodeOrName.set(key, p);
  });
  built.forEach(({ normalized }) => {
    const key = (normalized.program_code || normalized.name || normalized.id).toLowerCase().trim();
    const existing = mapByCodeOrName.get(key);
    mapByCodeOrName.set(key, existing ? { ...existing, ...normalized, id: existing.id } : normalized);
  });

  const combined = Array.from(mapByCodeOrName.values());
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(combined));
  } catch {}

  return built.map((b) => b.normalized);
}

/**
 * Syncs curated v2 seed catalog into Supabase & localStorage when resetting defaults.
 */
export async function resetToCuratedSeedCatalog() {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {}
  return bulkImportAuditPrograms(CURATED_SEED_PROGRAMS);
}

export function extractNumericBenefit(amountStr) {
  if (!amountStr) return 0;
  const str = String(amountStr);
  const match = str.match(/\$?\s*([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  if (Number.isNaN(num)) return 0;

  const lower = str.toLowerCase();
  if (lower.includes('/yr') || lower.includes('/year') || lower.includes('annual')) return num;
  if (lower.includes('/mo') || lower.includes('/month') || lower.includes('monthly') || lower.includes('/line')) {
    return num * 12;
  }
  return num;
}

// ═════════════════════════════════════════════════════════════════════════════
// MASTER CSV / SPREADSHEET TEMPLATE EXPORT & LOSSLESS PARSER
// ═════════════════════════════════════════════════════════════════════════════

export const MASTER_CSV_HEADERS = [
  'program_code',
  'pillar',
  'name',
  'public_teaser_title',
  'provider',
  'value_bucket',
  'calc_mode',
  'amount',
  'max_units',
  'agreement_months',
  'allowed_states',
  'exclusivity_group',
  'unlock_immediately',
  'referral_url',
  'promo_code',
  'qualifying_assistance',
  'max_fpl_percent',
  'requires_student',
  'qualifying_affinities',
  'required_providers',
  'excluded_providers',
  'excluded_fintechs',
  'requires_direct_deposit',
  'requires_device_balance',
  'requires_upgrade_intent',
  'requires_home_internet',
  'requires_carrier_insurance',
  'bundle_services',
  'bundle_cost_monthly',
  'benefit_type',
  'benefit_amount',
  'timeframe',
  'verification_channel',
  'inclusion_criteria',
  'tc_notes',
  'active',
];

function csvEscape(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportProgramsToCsv(programs = []) {
  const lines = [MASTER_CSV_HEADERS.join(',')];
  for (const raw of programs) {
    const p = normalizeProgramRecord(raw);
    const r = p.eligibility_rules || {};
    const row = [
      p.program_code || '',
      p.pillar || 'BILL_OPTIMIZATION',
      p.name || '',
      p.public_teaser_title || '',
      p.provider || '',
      p.value_bucket || 'recurring_monthly',
      p.calc_mode || 'flat_monthly',
      p.amount ?? 0,
      p.max_units ?? 1,
      p.agreement_months ?? 0,
      (p.allowed_states || ['ALL']).join('|'),
      p.exclusivity_group || 'NONE',
      p.unlock_immediately ? 'true' : 'false',
      p.referral_url || '',
      p.promo_code || '',
      (r.qualifying_assistance_any || []).join('|'),
      r.max_fpl_percent ?? '',
      r.requires_student ? 'true' : 'false',
      (r.qualifying_affinities_any || []).join('|'),
      (r.required_providers_any || []).join('|'),
      (r.excluded_providers || []).join('|'),
      (r.excluded_existing_fintechs || []).join('|'),
      r.requires_direct_deposit ? 'true' : 'false',
      r.requires_device_balance ? 'true' : 'false',
      r.requires_upgrade_intent ? 'true' : 'false',
      r.requires_home_internet ? 'true' : 'false',
      r.requires_carrier_insurance ? 'true' : 'false',
      (r.included_service_keys || []).join('|'),
      r.bundle_cost_monthly ?? '',
      p.benefit_type || 'Monthly Discount',
      p.benefit_amount || '',
      p.timeframe || 'Ongoing Monthly',
      p.verification_channel || '',
      p.inclusion_criteria || '',
      p.tc_notes || '',
      p.active !== false ? 'true' : 'false',
    ];
    lines.push(row.map(csvEscape).join(','));
  }
  return lines.join('\r\n');
}

export function buildMasterCsvTemplate() {
  return exportProgramsToCsv(CURATED_SEED_PROGRAMS.slice(0, 6));
}

function splitPipeList(str = '') {
  return String(str || '')
    .split(/[|;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBool(val, fallback = false) {
  if (val === undefined || val === null || val === '') return fallback;
  const s = String(val).trim().toLowerCase();
  if (['true', 'yes', '1', 'y'].includes(s)) return true;
  if (['false', 'no', '0', 'n'].includes(s)) return false;
  return fallback;
}

/**
 * Parses CSV, TSV, or JSON into fully normalized v2 programs with deterministic rules.
 */
export function parseTabularData(content) {
  if (!content || !content.trim()) return [];
  const trimmed = content.trim();

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => normalizeProgramRecord(item));
      }
    } catch {}
  }

  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter = tabCount > commaCount ? '\t' : ',';

  const parseLine = (text) => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (inQuotes && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = parseLine(lines[0]).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, '')
  );
  const results = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseLine(lines[i]);
    if (values.length === 0 || values.every((v) => !v)) continue;

    const row = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });

    const name =
      row.name || row.program || row.program_name || row.programname || row.title || values[0];
    if (!name) continue;

    const rules = {};
    const asst = splitPipeList(row.qualifying_assistance || row.qualifyingassistance || row.assistance);
    if (asst.length) rules.qualifying_assistance_any = asst.map((a) => a.toLowerCase());

    const fpl = row.max_fpl_percent || row.maxfplpercent || row.fpl;
    if (fpl !== undefined && fpl !== '') rules.max_fpl_percent = Number(fpl);

    if (row.requires_student || row.requiresstudent) {
      rules.requires_student = parseBool(row.requires_student || row.requiresstudent);
    }

    const aff = splitPipeList(row.qualifying_affinities || row.qualifyingaffinities || row.affinities);
    if (aff.length) rules.qualifying_affinities_any = aff.map((a) => a.toLowerCase());

    const reqProv = splitPipeList(row.required_providers || row.requiredproviders);
    if (reqProv.length) rules.required_providers_any = reqProv.map((p) => p.toLowerCase());

    const excProv = splitPipeList(row.excluded_providers || row.excludedproviders);
    if (excProv.length) rules.excluded_providers = excProv.map((p) => p.toLowerCase());

    const excFin = splitPipeList(row.excluded_fintechs || row.excludedfintechs);
    if (excFin.length) rules.excluded_existing_fintechs = excFin.map((f) => f.toLowerCase());

    if (row.requires_direct_deposit || row.requiresdirectdeposit) {
      rules.requires_direct_deposit = parseBool(row.requires_direct_deposit || row.requiresdirectdeposit);
    }
    if (row.requires_device_balance || row.requiresdevicebalance) {
      rules.requires_device_balance = parseBool(row.requires_device_balance || row.requiresdevicebalance);
    }
    if (row.requires_upgrade_intent || row.requiresupgradeintent) {
      rules.requires_upgrade_intent = parseBool(row.requires_upgrade_intent || row.requiresupgradeintent);
    }
    if (row.requires_home_internet || row.requireshomeinternet) {
      rules.requires_home_internet = parseBool(row.requires_home_internet || row.requireshomeinternet);
    }
    if (row.requires_carrier_insurance || row.requirescarrierinsurance) {
      rules.requires_carrier_insurance = parseBool(row.requires_carrier_insurance || row.requirescarrierinsurance);
    }

    const bundleSvcs = splitPipeList(row.bundle_services || row.bundleservices);
    if (bundleSvcs.length) {
      rules.included_service_keys = bundleSvcs.map((s) => s.toLowerCase());
      rules.min_overlap_count = bundleSvcs.length >= 2 ? 2 : 1;
    }
    const bundleCost = row.bundle_cost_monthly || row.bundlecostmonthly;
    if (bundleCost !== undefined && bundleCost !== '') {
      rules.bundle_cost_monthly = Number(bundleCost);
    }

    const statesRaw = splitPipeList(row.allowed_states || row.allowedstates || row.states);

    const draft = {
      program_code: row.program_code || row.programcode || '',
      pillar: (row.pillar || '').toUpperCase(),
      name,
      public_teaser_title: row.public_teaser_title || row.publicteasertitle || '',
      provider: row.provider || '',
      value_bucket: row.value_bucket || row.valuebucket || '',
      calc_mode: row.calc_mode || row.calcmode || '',
      amount: row.amount !== undefined && row.amount !== '' ? Number(row.amount) : undefined,
      max_units: row.max_units || row.maxunits ? Number(row.max_units || row.maxunits) : undefined,
      agreement_months:
        row.agreement_months || row.agreementmonths
          ? Number(row.agreement_months || row.agreementmonths)
          : 0,
      allowed_states: statesRaw.length ? statesRaw.map((s) => s.toUpperCase()) : undefined,
      exclusivity_group: (row.exclusivity_group || row.exclusivitygroup || '').toUpperCase() || undefined,
      unlock_immediately:
        row.unlock_immediately !== undefined && row.unlock_immediately !== ''
          ? parseBool(row.unlock_immediately)
          : undefined,
      referral_url: row.referral_url || row.referralurl || '',
      promo_code: row.promo_code || row.promocode || '',
      benefit_type: row.benefit_type || row.benefittype || 'Monthly Discount',
      benefit_amount: row.benefit_amount || row.benefitamount || row.savings || '',
      timeframe: row.timeframe || row.duration || 'Ongoing Monthly',
      verification_channel: row.verification_channel || row.verificationchannel || '',
      inclusion_criteria:
        row.inclusion_criteria || row.inclusioncriteria || row.criteria || row.eligibility || '',
      tc_notes: row.tc_notes || row.tcnotes || row.terms || '',
      active: parseBool(row.active, true),
      eligibility_rules: rules,
    };

    results.push(normalizeProgramRecord(draft));
  }

  return results;
}

/**
 * Deterministic client-side fallback parser for freeform web text or PDF text,
 * compiling extracted blocks directly into structured v2 screening rules.
 */
export function parseWebOrTextContent(content, sourceUrl = '') {
  if (!content) return [];
  const text = String(content)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<\/(h[1-6]|p|li|tr|div|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]{2,}/g, ' ');

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);

  const dollarRegex = /\$\s*(\d+(?:\.\d{2})?)\s*(?:\/|\s+per|\s+a)?\s*(mo|month|line|yr|year|bonus|credit|off)?/i;
  const percentRegex = /(\d{1,2}%\s*(?:off|discount|cashback|cash\s*back|savings))/i;

  const candidates = [];
  let block = [];

  const flush = (bLines) => {
    if (!bLines.length) return;
    const joined = bLines.join(' ');
    const dMatch = joined.match(dollarRegex);
    const pMatch = joined.match(percentRegex);

    if (
      dMatch ||
      pMatch ||
      /discount|subsidy|lifeline|liheap|referral|bonus|first\s*responder|student|bundle|trade-?in|payoff/i.test(
        joined
      )
    ) {
      const title =
        bLines.find((l) => l.length >= 8 && l.length <= 88 && !/^https?:/i.test(l)) ||
        bLines[0].slice(0, 80);
      const amountStr = dMatch ? dMatch[0] : pMatch ? pMatch[0] : '$15 / mo';
      const criteriaLines = bLines.filter((l) =>
        /eligib|qualif|require|must|enroll|snap|medicaid|fpl|student|responder|military|new\s*(?:user|member|customer)|port/i.test(
          l
        )
      );
      const rawDraft = {
        name: title.replace(/^[-•*#\d.)]+\s*/, '').trim(),
        inclusion_criteria:
          criteriaLines.join(' ').slice(0, 260) || joined.slice(0, 220),
        benefit_amount: amountStr,
        timeframe: /one-?time|bonus|instant/i.test(joined)
          ? 'One-Time Incentive'
          : /24\s*mo|36\s*mo/i.test(joined)
            ? '24–36 Month Service Agreement'
            : 'Ongoing Monthly',
        description: `${sourceUrl ? `[Source: ${sourceUrl}] ` : ''}${joined.slice(0, 240)}`,
        active: true,
      };
      candidates.push(normalizeProgramRecord(rawDraft));
    }
  };

  for (const line of lines) {
    if (
      (/^[#*•-]/.test(line) || (line.length < 72 && /\b(discount|bonus|program|subsidy|offer|plan|bundle|credit)\b/i.test(line))) &&
      block.length >= 2
    ) {
      flush(block);
      block = [line];
    } else {
      block.push(line);
      if (block.length >= 7) {
        flush(block);
        block = [];
      }
    }
  }
  flush(block);

  if (candidates.length === 0 && lines.length > 0) {
    candidates.push(
      normalizeProgramRecord({
        name: lines[0].slice(0, 72),
        inclusion_criteria: lines.slice(1, 5).join(' ').slice(0, 240) || 'Verify program terms.',
        benefit_amount: '$15 / mo',
        description: sourceUrl ? `Ingested from ${sourceUrl}` : lines.join(' ').slice(0, 200),
        active: true,
      })
    );
  }

  const seen = new Set();
  return candidates.filter((c) => {
    const k = c.name.toLowerCase();
    if (seen.has(k) || k.length < 4) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Unified screening entrypoint used by Reports, Printouts, and Tech Dashboard.
 */
export function screenUserAgainstPrograms(answers = {}, programs = []) {
  const result = runAuditScreening(answers, programs);
  return result.matchedPrograms;
}
