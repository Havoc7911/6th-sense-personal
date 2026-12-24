import crypto from 'node:crypto';
import {
  normalizePhoneE164,
  formatPhoneDisplay,
  classifySmsAttachmentDelivery,
  buildWelcomeSmsText,
} from '../../src/lib/smsUtils.js';

export { normalizePhoneE164, formatPhoneDisplay, classifySmsAttachmentDelivery, buildWelcomeSmsText };

const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_TEXTBEE_ENDPOINT = 'https://api.textbee.dev/api/v1/gateway/send-sms';

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/calendar': 'ics',
  'text/csv': 'csv',
  'text/vcard': 'vcf',
  'text/x-vcard': 'vcf',
  'application/rtf': 'rtf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

function isAllowedMediaMime(mime = '') {
  const lower = String(mime || '').split(';')[0].trim().toLowerCase();
  if (!lower) return false;
  if (lower.startsWith('image/')) return true;
  if (lower in MIME_TO_EXT) return true;
  if (lower.startsWith('application/vnd.openxmlformats-officedocument.')) return true;
  return false;
}

export function getSmsProviderConfig() {
  const textbeeApiKey = String(process.env.TEXTBEE_API_KEY || '').trim();
  const textbeeDeviceId = String(process.env.TEXTBEE_DEVICE_ID || '').trim();
  const textbeeEndpoint = String(process.env.TEXTBEE_API_URL || DEFAULT_TEXTBEE_ENDPOINT).trim();
  const textbeeFromRaw = String(process.env.TEXTBEE_FROM_NUMBER || '').trim();
  const textbeeFromNumber = normalizePhoneE164(textbeeFromRaw) || textbeeFromRaw;

  const accountSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const fromNumberRaw = String(process.env.TWILIO_FROM_NUMBER || '').trim();
  const twilioFromNumber = normalizePhoneE164(fromNumberRaw) || fromNumberRaw;
  const messagingServiceSid = String(process.env.TWILIO_MESSAGING_SERVICE_SID || '').trim();

  const publicBaseUrl = String(process.env.SMS_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  const enableIcsMmsEnv = String(process.env.SMS_ENABLE_ICS_MMS ?? 'true').trim().toLowerCase() !== 'false';
  const requestedProvider = String(process.env.SMS_PROVIDER || '').trim().toLowerCase();

  const textbeeConfigured = Boolean(textbeeApiKey);
  const twilioConfigured = Boolean(accountSid && authToken && (twilioFromNumber || messagingServiceSid));

  let provider = 'logged';
  if (requestedProvider === 'textbee' && textbeeConfigured) {
    provider = 'textbee';
  } else if (requestedProvider === 'twilio' && twilioConfigured) {
    provider = 'twilio';
  } else if (textbeeConfigured) {
    provider = 'textbee';
  } else if (twilioConfigured) {
    provider = 'twilio';
  }

  const fromNumber =
    provider === 'textbee'
      ? (textbeeFromNumber || (textbeeDeviceId ? `TextBee (${textbeeDeviceId.slice(-6)})` : 'TextBee'))
      : twilioFromNumber;

  const fromNumberDisplay =
    provider === 'textbee'
      ? (textbeeFromNumber ? formatPhoneDisplay(textbeeFromNumber) : '')
      : formatPhoneDisplay(twilioFromNumber);

  return {
    provider,
    configured: provider !== 'logged',
    textbeeConfigured,
    twilioConfigured,
    textbeeApiKey,
    textbeeDeviceId,
    textbeeEndpoint,
    accountSid,
    authToken,
    fromNumber,
    fromNumberDisplay,
    messagingServiceSid,
    publicBaseUrl,
    enableIcsMms: provider === 'twilio' ? enableIcsMmsEnv : false,
  };
}

export function resolvePublicBaseUrl(req) {
  const config = getSmsProviderConfig();
  if (config.publicBaseUrl) return config.publicBaseUrl;
  const proto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  if (!host) return '';
  return `${proto}://${host}`;
}

export async function sendProviderSms({ to, body = '', mediaUrls = [], statusCallback = '' }) {
  const config = getSmsProviderConfig();
  const toE164 = normalizePhoneE164(to);
  if (!toE164) {
    return { ok: false, provider: config.provider, status: 'failed', error: 'Invalid destination phone number.' };
  }

  const cleanMedia = (Array.isArray(mediaUrls) ? mediaUrls : [])
    .map((u) => String(u || '').trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 10);

  if (!config.configured) {
    const sid = `LOGGED-${Date.now().toString(36).toUpperCase()}`;
    console.log('[SMS Logged Fallback]', {
      to: toE164,
      from: config.fromNumber || 'LOGGED_MODE',
      bodyLength: String(body || '').length,
      mediaCount: cleanMedia.length,
      sid,
    });
    return {
      ok: true,
      provider: 'logged',
      sid,
      status: 'logged',
      from: config.fromNumber || 'LOGGED_MODE',
      mediaUrls: cleanMedia,
    };
  }

  if (config.provider === 'textbee') {
    const baseText = String(body || '').trim();
    const extraLinks = cleanMedia.filter((url) => !baseText.includes(url));
    const finalMessage = [baseText, ...extraLinks].filter(Boolean).join('\n\n').trim();

    if (!finalMessage) {
      return {
        ok: false,
        provider: 'textbee',
        sid: null,
        status: 'failed',
        from: config.fromNumber || 'TextBee',
        error: 'Message body is required for TextBee SMS.',
      };
    }

    const payload = {
      recipients: [toE164],
      message: finalMessage,
    };
    if (config.textbeeDeviceId) {
      payload.deviceId = config.textbeeDeviceId;
    }

    const resp = await fetch(config.textbeeEndpoint, {
      method: 'POST',
      headers: {
        'x-api-key': config.textbeeApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data?.success === false) {
      return {
        ok: false,
        provider: 'textbee',
        sid: null,
        status: 'failed',
        from: config.fromNumber || 'TextBee',
        error: data?.message || data?.error || `TextBee HTTP ${resp.status}`,
        errorCode: data?.code || resp.status,
      };
    }

    const sid =
      data?.data?.smsBatchId ||
      data?.data?._id ||
      data?.data?.id ||
      data?.smsBatchId ||
      data?._id ||
      data?.id ||
      `TXB-${Date.now().toString(36).toUpperCase()}`;

    return {
      ok: true,
      provider: 'textbee',
      sid,
      status: 'sent',
      from: config.fromNumber || 'TextBee',
      mediaUrls: [],
    };
  }

  const params = new URLSearchParams();
  params.set('To', toE164);
  if (config.messagingServiceSid) {
    params.set('MessagingServiceSid', config.messagingServiceSid);
  } else {
    params.set('From', config.fromNumber);
  }
  if (body) {
    params.set('Body', String(body));
  }
  if (statusCallback && /^https:\/\//i.test(statusCallback)) {
    params.set('StatusCallback', statusCallback);
  }
  cleanMedia.forEach((url) => {
    params.append('MediaUrl', url);
  });

  const authHeader = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`;

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      provider: 'twilio',
      sid: data?.sid || null,
      status: 'failed',
      from: config.fromNumber || config.messagingServiceSid,
      error: data?.message || `Twilio HTTP ${resp.status}`,
      errorCode: data?.code || null,
    };
  }

  return {
    ok: true,
    provider: 'twilio',
    sid: data?.sid || null,
    status: data?.status || 'queued',
    from: data?.from || config.fromNumber || config.messagingServiceSid,
    mediaUrls: cleanMedia,
  };
}

export async function parseFormBody(req) {
  if (req?.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    const out = {};
    for (const [k, v] of Object.entries(req.body)) {
      out[k] = Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
    }
    return out;
  }

  let rawText = '';
  if (typeof req?.body === 'string') {
    rawText = req.body;
  } else if (Buffer.isBuffer(req?.body)) {
    rawText = req.body.toString('utf8');
  } else if (req && typeof req.on === 'function') {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    rawText = Buffer.concat(chunks).toString('utf8');
  }

  const contentType = String(req?.headers?.['content-type'] || '').toLowerCase();
  if (contentType.includes('application/json') && rawText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawText);
      const out = {};
      for (const [k, v] of Object.entries(parsed || {})) {
        out[k] = String(v ?? '');
      }
      return out;
    } catch {
      // fall through
    }
  }

  const usp = new URLSearchParams(rawText);
  const out = {};
  for (const [k, v] of usp.entries()) {
    out[k] = v;
  }
  return out;
}

export function verifyTwilioSignature(req, params = {}) {
  const { authToken } = getSmsProviderConfig();
  if (!authToken) {
    return { valid: true, skipped: true };
  }

  const signature = String(req?.headers?.['x-twilio-signature'] || req?.headers?.['X-Twilio-Signature'] || '').trim();
  if (!signature) {
    return { valid: false, error: 'Missing X-Twilio-Signature header.' };
  }

  const baseUrl = resolvePublicBaseUrl(req);
  const reqUrl = String(req?.url || '/').startsWith('http')
    ? String(req.url)
    : `${baseUrl}${String(req?.url || '/')}`;

  const sortedKeys = Object.keys(params || {}).sort();
  let dataToSign = reqUrl;
  for (const key of sortedKeys) {
    dataToSign += key + String(params[key] ?? '');
  }

  const expected = crypto.createHmac('sha1', authToken).update(dataToSign, 'utf8').digest('base64');
  const bufA = Buffer.from(signature, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { valid: false, error: 'Invalid Twilio webhook signature.' };
  }

  return { valid: true, skipped: false };
}

export async function fetchTwilioMedia(mediaUrl, contentTypeHint = '') {
  const { accountSid, authToken } = getSmsProviderConfig();
  const cleanUrl = String(mediaUrl || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Invalid media URL.');
  }

  const headers = {};
  let parsedUrl;
  try {
    parsedUrl = new URL(cleanUrl);
  } catch {
    throw new Error('Malformed media URL.');
  }

  if (accountSid && authToken && parsedUrl.hostname.endsWith('twilio.com')) {
    headers.Authorization = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`;
  }

  let resp = await fetch(cleanUrl, { method: 'GET', headers, redirect: 'manual' });
  if (resp.status >= 300 && resp.status < 400) {
    const location = resp.headers.get('location');
    if (!location) {
      throw new Error(`Media redirect missing location (${resp.status}).`);
    }
    const redirectUrl = new URL(location, cleanUrl).toString();
    const redirectHeaders = {};
    if (accountSid && authToken && new URL(redirectUrl).hostname.endsWith('twilio.com')) {
      redirectHeaders.Authorization = headers.Authorization;
    }
    resp = await fetch(redirectUrl, { method: 'GET', headers: redirectHeaders, redirect: 'follow' });
  }

  if (!resp.ok) {
    throw new Error(`Failed to fetch inbound media: HTTP ${resp.status}`);
  }

  const rawType = String(resp.headers.get('content-type') || contentTypeHint || 'application/octet-stream')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (!isAllowedMediaMime(rawType)) {
    throw new Error(`Unsupported inbound media type: ${rawType}`);
  }

  const arrayBuf = await resp.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  if (buffer.byteLength > MAX_MEDIA_BYTES) {
    throw new Error(`Inbound media exceeds 10 MB limit (${buffer.byteLength} bytes).`);
  }

  const ext = MIME_TO_EXT[rawType] || rawType.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin';
  return {
    buffer,
    contentType: rawType,
    extension: ext,
    sizeBytes: buffer.byteLength,
  };
}

export function escapeXml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTwimlResponse(messageText = '') {
  const msg = String(messageText || '').trim();
  if (!msg) {
    return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
  }
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(msg)}</Message></Response>`;
}
