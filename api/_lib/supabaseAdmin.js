import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export function getAdminTechEmail() {
  return String(process.env.ADMIN_TECH_EMAIL || 'jmcc5271@gmail.com').trim().toLowerCase();
}

export function getSupabaseConfig() {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceRoleKey };
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'models/gemini-2.5-flash',
  'gemini-2.0-flash',
  'models/gemini-2.0-flash',
]);

export function getGeminiApiKey() {
  return String(process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
}

export function getDefaultGeminiModel() {
  const raw = String(process.env.GEMINI_MODEL || '').trim().replace(/^models\//i, '');
  if (!raw || DEPRECATED_GEMINI_MODELS.has(raw)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return raw;
}

export function resolveGeminiModel(requestedModel) {
  const raw = String(requestedModel || '').trim().replace(/^models\//i, '');
  if (!raw || DEPRECATED_GEMINI_MODELS.has(raw)) {
    return getDefaultGeminiModel();
  }
  return raw;
}

export function getIntegrationHealth() {
  const { url, anonKey, serviceRoleKey } = getSupabaseConfig();
  const hasTextbeeApiKey = Boolean(process.env.TEXTBEE_API_KEY);
  const hasTextbeeDeviceId = Boolean(process.env.TEXTBEE_DEVICE_ID);
  const textbeeConfigured = hasTextbeeApiKey;

  const hasTwilioAccountSid = Boolean(process.env.TWILIO_ACCOUNT_SID);
  const hasTwilioAuthToken = Boolean(process.env.TWILIO_AUTH_TOKEN);
  const rawFrom = String(process.env.TWILIO_FROM_NUMBER || '').trim();
  const hasTwilioFromNumber = Boolean(rawFrom || process.env.TWILIO_MESSAGING_SERVICE_SID);
  const twilioConfigured = Boolean(hasTwilioAccountSid && hasTwilioAuthToken && hasTwilioFromNumber);

  const smsProvider = textbeeConfigured ? 'textbee' : (twilioConfigured ? 'twilio' : 'logged');
  const rawTextbeeFrom = String(process.env.TEXTBEE_FROM_NUMBER || '').trim();
  const smsFromNumber = textbeeConfigured ? (rawTextbeeFrom || rawFrom || '') : (rawFrom || '');

  return {
    hasGeminiKey: Boolean(getGeminiApiKey()),
    geminiModel: getDefaultGeminiModel(),
    hasSupabaseUrl: Boolean(url),
    hasSupabaseAnonKey: Boolean(anonKey),
    hasServiceRoleKey: Boolean(serviceRoleKey),
    hasMcpApiKey: Boolean(process.env.TECH_MCP_API_KEY),
    hasResendKey: Boolean(process.env.RESEND_API_KEY),
    hasTextbeeApiKey,
    hasTextbeeDeviceId,
    textbeeConfigured,
    hasTwilioAccountSid,
    hasTwilioAuthToken,
    hasTwilioFromNumber,
    smsProvider,
    smsConfigured: Boolean(textbeeConfigured || twilioConfigured),
    smsFromNumber,
    adminEmail: getAdminTechEmail(),
  };
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function extractBearerToken(req) {
  const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const apiKeyHeader = String(req?.headers?.['x-api-key'] || req?.headers?.['X-API-Key'] || '').trim();
  if (apiKeyHeader) return apiKeyHeader;
  return '';
}

export async function authenticateTechRequest(req) {
  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Missing Authorization Bearer token or x-api-key header.',
    };
  }

  const configuredMcpKey = String(process.env.TECH_MCP_API_KEY || '').trim();
  if (configuredMcpKey && timingSafeEqualStr(token, configuredMcpKey)) {
    return {
      ok: true,
      mode: 'api-key',
      email: getAdminTechEmail(),
    };
  }

  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Supabase environment variables (SUPABASE_URL / SUPABASE_ANON_KEY) are not configured on the server.',
    };
  }

  try {
    const userResp = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userResp.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid or expired authentication token.',
      };
    }
    const userData = await userResp.json();
    const userEmail = String(userData?.email || '').trim().toLowerCase();
    if (!userEmail || userEmail !== getAdminTechEmail()) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: admin technician access only.',
      };
    }
    return {
      ok: true,
      mode: 'admin-jwt',
      email: userEmail,
      userId: userData.id || null,
      accessToken: token,
    };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error: `Auth verification failed: ${err?.message || 'Unknown error'}`,
    };
  }
}

export function createServerSupabase(authContext) {
  const { url, anonKey, serviceRoleKey } = getSupabaseConfig();
  if (!url) {
    throw new Error('SUPABASE_URL (or VITE_SUPABASE_URL) is not configured.');
  }

  if (serviceRoleKey) {
    return createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  if (authContext?.mode === 'admin-jwt' && authContext?.accessToken && anonKey) {
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: {
          Authorization: `Bearer ${authContext.accessToken}`,
        },
      },
    });
  }

  throw new Error(
    'SUPABASE_SERVICE_ROLE_KEY is required on Vercel when authenticating with TECH_MCP_API_KEY.'
  );
}
