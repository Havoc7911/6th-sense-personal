import { getSupabase, isSupabaseConfigured } from './supabase.js';

export const SITE_SETTINGS_SYNC_EVENT = '6s-site-settings-synced';
const LAST_SYNC_META_KEY = '6s_site_settings_last_sync';

export const SETTING_KEYS = {
  BUSINESS: 'business_settings',
  BUSINESS_PUBLIC: 'business_settings_public',
  CALENDAR: 'calendar_settings',
  AUDIT_PORTAL: 'audit_portal_settings',
  WIRELESS_DEALS: 'wireless_deals_catalog',
  TECH_UI_PREFS: 'tech_ui_prefs',
};

export const UI_PREF_STORAGE_KEYS = [
  '6s_tech_tickets_view',
  '6s_tech_quotes_view',
  '6s_tech_slog_view',
  '6s_audit_programs_view',
];

const LOCAL_KEYS = {
  BUSINESS: '6s_business_rep_settings',
  LEGACY_SIGNATURE: 'tech_signature_img',
  CALENDAR: '6s_calendar_settings',
  AUDIT_PORTAL: '6s_audit_portal_settings_v2',
  WIRELESS_DEALS: '6s_wireless_deals_catalog_v1',
};

function canUseStorage() {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

function readJsonLocal(storageKey) {
  if (!canUseStorage()) return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJsonLocal(storageKey, value) {
  if (!canUseStorage()) return false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function normalizeNameText(val) {
  return String(val ?? '')
    .replace(/jonathan\s+mcauley/gi, 'Jonathan McCulley')
    .replace(/\bmcauley\b/gi, 'McCulley');
}

function buildPublicBusinessSnapshot(settings) {
  if (!settings || typeof settings !== 'object') return null;
  const cert = settings.certificate && typeof settings.certificate === 'object' ? settings.certificate : null;
  const hasPublicCert =
    cert && (cert.fingerprintSha256 || cert.label || cert.subject || cert.fileName);

  const publicCert = hasPublicCert
    ? {
        enabled: cert.enabled !== false,
        type: cert.type || '',
        label: cert.label ? normalizeNameText(cert.label) : '',
        subject: cert.subject ? normalizeNameText(cert.subject) : '',
        issuer: cert.issuer || '',
        serialNumber: cert.serialNumber || '',
        validFrom: cert.validFrom || '',
        validTo: cert.validTo || '',
        fingerprintSha256: cert.fingerprintSha256 || '',
        algorithm: cert.algorithm || '',
      }
    : null;

  return {
    representativeName: normalizeNameText(settings.representativeName || 'Jonathan McCulley').trim() || 'Jonathan McCulley',
    businessName: String(settings.businessName || '6th Sense Personal').trim(),
    signatureDataUrl: String(settings.signatureDataUrl || ''),
    signatureMethod: settings.signatureDataUrl ? (settings.signatureMethod && settings.signatureMethod !== 'none' ? settings.signatureMethod : 'uploaded') : 'none',
    certificate: publicCert,
  };
}

function collectLocalUiPrefs() {
  if (!canUseStorage()) return null;
  const prefs = {};
  let hasAny = false;
  for (const key of UI_PREF_STORAGE_KEYS) {
    try {
      const val = localStorage.getItem(key);
      if (val === 'cards' || val === 'table') {
        prefs[key] = val;
        hasAny = true;
      }
    } catch {
      // ignore storage errors
    }
  }
  return hasAny ? prefs : null;
}

export function getLastSettingsSyncTime() {
  if (!canUseStorage()) return '';
  try {
    return localStorage.getItem(LAST_SYNC_META_KEY) || '';
  } catch {
    return '';
  }
}

function setLastSettingsSyncTime(iso) {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(LAST_SYNC_META_KEY, iso);
  } catch {
    // ignore storage errors
  }
}

export async function pushSiteSettingToCloud(key, value, { isPublic = false, updatedBy = null } = {}) {
  if (!key || !isSupabaseConfigured()) {
    return { ok: false, reason: 'not-configured' };
  }
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: 'no-client' };

  try {
    let email = updatedBy;
    if (!email) {
      const { data: sessionData } = await sb.auth.getSession();
      email = sessionData?.session?.user?.email || null;
      if (!email) {
        return { ok: false, reason: 'unauthenticated' };
      }
    }

    const updatedAt = new Date().toISOString();
    const { error } = await sb.from('site_settings').upsert(
      {
        key,
        value: value ?? {},
        is_public: Boolean(isPublic),
        updated_by: email,
        updated_at: updatedAt,
      },
      { onConflict: 'key' }
    );

    if (error) {
      console.warn(`[siteSettingsSync] Failed to push "${key}":`, error.message);
      return { ok: false, error };
    }

    setLastSettingsSyncTime(updatedAt);
    return { ok: true, updatedAt };
  } catch (err) {
    console.warn(`[siteSettingsSync] Error pushing "${key}":`, err?.message || err);
    return { ok: false, error: err };
  }
}

export function pushTechUiPref(storageKey, value) {
  if (!storageKey || (value !== 'cards' && value !== 'table')) return Promise.resolve({ ok: false, reason: 'invalid' });
  const prefs = collectLocalUiPrefs() || {};
  prefs[storageKey] = value;
  return pushSiteSettingToCloud(SETTING_KEYS.TECH_UI_PREFS, prefs, { isPublic: false });
}

export async function hydrateSiteSettingsFromCloud({
  includePrivate = false,
  migrateLocalIfMissing = true,
} = {}) {
  if (!isSupabaseConfigured()) {
    return { ok: false, reason: 'not-configured', keysUpdated: [], keysMigrated: [] };
  }
  const sb = getSupabase();
  if (!sb) {
    return { ok: false, reason: 'no-client', keysUpdated: [], keysMigrated: [] };
  }

  const keysToFetch = includePrivate
    ? [
        SETTING_KEYS.BUSINESS,
        SETTING_KEYS.BUSINESS_PUBLIC,
        SETTING_KEYS.CALENDAR,
        SETTING_KEYS.AUDIT_PORTAL,
        SETTING_KEYS.WIRELESS_DEALS,
        SETTING_KEYS.TECH_UI_PREFS,
      ]
    : [SETTING_KEYS.BUSINESS_PUBLIC, SETTING_KEYS.AUDIT_PORTAL, SETTING_KEYS.WIRELESS_DEALS];

  try {
    const { data, error } = await sb
      .from('site_settings')
      .select('key, value, is_public, updated_at')
      .in('key', keysToFetch);

    if (error) {
      console.warn('[siteSettingsSync] Hydration query failed:', error.message);
      return { ok: false, error, keysUpdated: [], keysMigrated: [] };
    }

    const rowMap = new Map();
    for (const row of data || []) {
      if (row && row.key) rowMap.set(row.key, row);
    }

    const keysUpdated = [];
    const keysMigrated = [];

    // 1. Business settings (private for admin, public snapshot for non-admin/fallback)
    const bizPrivateRow = includePrivate ? rowMap.get(SETTING_KEYS.BUSINESS) : null;
    const bizPublicRow = rowMap.get(SETTING_KEYS.BUSINESS_PUBLIC);
    const activeBiz = bizPrivateRow?.value || bizPublicRow?.value || null;

    if (activeBiz && typeof activeBiz === 'object') {
      const hasContent = Object.keys(activeBiz).length > 0;
      if (hasContent) {
        writeJsonLocal(LOCAL_KEYS.BUSINESS, activeBiz);
        if (canUseStorage()) {
          try {
            if (activeBiz.signatureDataUrl) {
              localStorage.setItem(LOCAL_KEYS.LEGACY_SIGNATURE, activeBiz.signatureDataUrl);
            } else {
              localStorage.removeItem(LOCAL_KEYS.LEGACY_SIGNATURE);
            }
          } catch {
            // ignore storage errors
          }
        }
        keysUpdated.push(bizPrivateRow ? SETTING_KEYS.BUSINESS : SETTING_KEYS.BUSINESS_PUBLIC);
      }
    }

    // 2. Calendar settings (private admin-only)
    if (includePrivate) {
      const calRow = rowMap.get(SETTING_KEYS.CALENDAR);
      if (calRow?.value && typeof calRow.value === 'object' && Object.keys(calRow.value).length > 0) {
        writeJsonLocal(LOCAL_KEYS.CALENDAR, calRow.value);
        keysUpdated.push(SETTING_KEYS.CALENDAR);
      }
    }

    // 3. Audit portal settings (public)
    const auditRow = rowMap.get(SETTING_KEYS.AUDIT_PORTAL);
    if (auditRow?.value && typeof auditRow.value === 'object' && Object.keys(auditRow.value).length > 0) {
      writeJsonLocal(LOCAL_KEYS.AUDIT_PORTAL, auditRow.value);
      keysUpdated.push(SETTING_KEYS.AUDIT_PORTAL);
    }

    // 3b. Wireless deals catalog (public)
    const dealsRow = rowMap.get(SETTING_KEYS.WIRELESS_DEALS);
    if (dealsRow?.value && typeof dealsRow.value === 'object' && Object.keys(dealsRow.value).length > 0) {
      writeJsonLocal(LOCAL_KEYS.WIRELESS_DEALS, dealsRow.value);
      keysUpdated.push(SETTING_KEYS.WIRELESS_DEALS);
    }

    // 4. Tech Portal UI view prefs (private admin-only)
    if (includePrivate) {
      const prefsRow = rowMap.get(SETTING_KEYS.TECH_UI_PREFS);
      if (prefsRow?.value && typeof prefsRow.value === 'object' && canUseStorage()) {
        let updatedAny = false;
        for (const prefKey of UI_PREF_STORAGE_KEYS) {
          const val = prefsRow.value[prefKey];
          if (val === 'cards' || val === 'table') {
            try {
              localStorage.setItem(prefKey, val);
              updatedAny = true;
            } catch {
              // ignore
            }
          }
        }
        if (updatedAny) keysUpdated.push(SETTING_KEYS.TECH_UI_PREFS);
      }
    }

    // First-device auto-migration: push local settings up when cloud rows are missing
    if (includePrivate && migrateLocalIfMissing) {
      const localBiz = readJsonLocal(LOCAL_KEYS.BUSINESS);
      const localLegacySig = canUseStorage() ? localStorage.getItem(LOCAL_KEYS.LEGACY_SIGNATURE) || '' : '';
      const effectiveLocalBiz =
        localBiz || (localLegacySig ? { representativeName: 'Jonathan McCulley', businessName: '6th Sense Personal', signatureDataUrl: localLegacySig, signatureMethod: 'uploaded' } : null);

      if (effectiveLocalBiz && !rowMap.has(SETTING_KEYS.BUSINESS)) {
        const res = await pushSiteSettingToCloud(SETTING_KEYS.BUSINESS, effectiveLocalBiz, { isPublic: false });
        if (res.ok) keysMigrated.push(SETTING_KEYS.BUSINESS);
      }
      if (effectiveLocalBiz && !rowMap.has(SETTING_KEYS.BUSINESS_PUBLIC)) {
        const publicSnap = buildPublicBusinessSnapshot(effectiveLocalBiz);
        if (publicSnap) {
          const res = await pushSiteSettingToCloud(SETTING_KEYS.BUSINESS_PUBLIC, publicSnap, { isPublic: true });
          if (res.ok) keysMigrated.push(SETTING_KEYS.BUSINESS_PUBLIC);
        }
      }

      if (!rowMap.has(SETTING_KEYS.CALENDAR)) {
        const localCal = readJsonLocal(LOCAL_KEYS.CALENDAR);
        if (localCal && typeof localCal === 'object' && Object.keys(localCal).length > 0) {
          const res = await pushSiteSettingToCloud(SETTING_KEYS.CALENDAR, localCal, { isPublic: false });
          if (res.ok) keysMigrated.push(SETTING_KEYS.CALENDAR);
        }
      }

      if (!rowMap.has(SETTING_KEYS.AUDIT_PORTAL)) {
        const localAudit = readJsonLocal(LOCAL_KEYS.AUDIT_PORTAL);
        if (localAudit && typeof localAudit === 'object' && Object.keys(localAudit).length > 0) {
          const res = await pushSiteSettingToCloud(SETTING_KEYS.AUDIT_PORTAL, localAudit, { isPublic: true });
          if (res.ok) keysMigrated.push(SETTING_KEYS.AUDIT_PORTAL);
        }
      }

      if (!rowMap.has(SETTING_KEYS.TECH_UI_PREFS)) {
        const localPrefs = collectLocalUiPrefs();
        if (localPrefs) {
          const res = await pushSiteSettingToCloud(SETTING_KEYS.TECH_UI_PREFS, localPrefs, { isPublic: false });
          if (res.ok) keysMigrated.push(SETTING_KEYS.TECH_UI_PREFS);
        }
      }
    }

    const syncedAt = new Date().toISOString();
    setLastSettingsSyncTime(syncedAt);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(SITE_SETTINGS_SYNC_EVENT, {
          detail: { keysUpdated, keysMigrated, syncedAt, includePrivate },
        })
      );
    }

    return { ok: true, keysUpdated, keysMigrated, syncedAt };
  } catch (err) {
    console.warn('[siteSettingsSync] Unexpected hydration error:', err?.message || err);
    return { ok: false, error: err, keysUpdated: [], keysMigrated: [] };
  }
}
