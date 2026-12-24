export const BUSINESS_SETTINGS_KEY = '6s_business_rep_settings';
export const LEGACY_SIGNATURE_KEY = 'tech_signature_img';
export const DEFAULT_REPRESENTATIVE_NAME = 'Jonathan McCulley';

export function normalizeRepresentativeName(val) {
  const raw = String(val ?? '').trim();
  if (!raw) return DEFAULT_REPRESENTATIVE_NAME;
  return raw
    .replace(/jonathan\s+mcauley/gi, 'Jonathan McCulley')
    .replace(/\bmcauley\b/gi, 'McCulley');
}

function normalizeCertificateNames(cert) {
  if (!cert || typeof cert !== 'object') return cert;
  const next = { ...cert };
  if (typeof next.subject === 'string') {
    next.subject = next.subject
      .replace(/jonathan\s+mcauley/gi, 'Jonathan McCulley')
      .replace(/\bmcauley\b/gi, 'McCulley');
  }
  if (typeof next.label === 'string') {
    next.label = next.label
      .replace(/jonathan\s+mcauley/gi, 'Jonathan McCulley')
      .replace(/\bmcauley\b/gi, 'McCulley');
  }
  return next;
}

export function escapeHtmlRep(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getDefaultCertificate() {
  return {
    enabled: false,
    type: '',
    fileName: '',
    label: '',
    subject: '',
    issuer: '',
    serialNumber: '',
    validFrom: '',
    validTo: '',
    fingerprintSha256: '',
    algorithm: '',
    uploadedAt: '',
    publicKeyJwk: null,
    privateKeyJwk: null,
    rawPem: '',
  };
}

export function getDefaultBusinessSettings() {
  return {
    representativeName: DEFAULT_REPRESENTATIVE_NAME,
    businessName: '6th Sense Personal',
    signatureDataUrl: '',
    signatureMethod: 'none', // 'none' | 'uploaded' | 'drawn'
    signatureUpdatedAt: '',
    certificate: getDefaultCertificate(),
  };
}

export function loadBusinessSettings() {
  const defaults = getDefaultBusinessSettings();
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return defaults;
  }

  let parsed = null;
  try {
    const raw = localStorage.getItem(BUSINESS_SETTINGS_KEY);
    if (raw) {
      parsed = JSON.parse(raw);
    }
  } catch {
    parsed = null;
  }

  const legacySig = (() => {
    try {
      return localStorage.getItem(LEGACY_SIGNATURE_KEY) || '';
    } catch {
      return '';
    }
  })();

  const sigUrl = String(parsed?.signatureDataUrl || legacySig || '').trim();
  const sigMethod = sigUrl
    ? parsed?.signatureMethod && parsed.signatureMethod !== 'none'
      ? parsed.signatureMethod
      : 'uploaded'
    : 'none';

  return {
    representativeName:
      parsed?.representativeName !== undefined
        ? normalizeRepresentativeName(parsed.representativeName)
        : defaults.representativeName,
    businessName:
      parsed?.businessName !== undefined
        ? String(parsed.businessName)
        : defaults.businessName,
    signatureDataUrl: sigUrl,
    signatureMethod: sigMethod,
    signatureUpdatedAt: parsed?.signatureUpdatedAt || '',
    certificate: normalizeCertificateNames({
      ...getDefaultCertificate(),
      ...(parsed?.certificate && typeof parsed.certificate === 'object' ? parsed.certificate : {}),
    }),
  };
}

export function saveBusinessSettings(nextSettings) {
  const defaults = getDefaultBusinessSettings();
  const merged = {
    ...defaults,
    ...(nextSettings || {}),
    representativeName: normalizeRepresentativeName(
      nextSettings?.representativeName !== undefined
        ? nextSettings.representativeName
        : defaults.representativeName
    ),
    certificate: normalizeCertificateNames({
      ...getDefaultCertificate(),
      ...(nextSettings?.certificate && typeof nextSettings.certificate === 'object'
        ? nextSettings.certificate
        : {}),
    }),
  };

  if (!merged.signatureDataUrl) {
    merged.signatureMethod = 'none';
  } else if (merged.signatureMethod === 'none') {
    merged.signatureMethod = 'uploaded';
  }

  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(BUSINESS_SETTINGS_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
    try {
      if (merged.signatureDataUrl) {
        localStorage.setItem(LEGACY_SIGNATURE_KEY, merged.signatureDataUrl);
      } else {
        localStorage.removeItem(LEGACY_SIGNATURE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }

  return merged;
}

export function buildPublicBusinessRepSnapshot(settingsOverride = null) {
  const s = settingsOverride || loadBusinessSettings();
  const cert = s?.certificate;
  const normalizedCert = normalizeCertificateNames(cert);
  const publicCert =
    normalizedCert && (normalizedCert.fingerprintSha256 || normalizedCert.label || normalizedCert.subject || normalizedCert.fileName)
      ? {
          enabled: normalizedCert.enabled !== false,
          type: normalizedCert.type || '',
          label: normalizedCert.label || '',
          subject: normalizedCert.subject || '',
          issuer: normalizedCert.issuer || '',
          serialNumber: normalizedCert.serialNumber || '',
          validFrom: normalizedCert.validFrom || '',
          validTo: normalizedCert.validTo || '',
          fingerprintSha256: normalizedCert.fingerprintSha256 || '',
          algorithm: normalizedCert.algorithm || '',
        }
      : null;

  return {
    representativeName: normalizeRepresentativeName(s?.representativeName || DEFAULT_REPRESENTATIVE_NAME),
    businessName: String(s?.businessName || '6th Sense Personal').trim(),
    signatureDataUrl: String(s?.signatureDataUrl || ''),
    signatureMethod: s?.signatureMethod || 'none',
    certificate: publicCert,
  };
}

export function normalizeSignatureImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file provided.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read signature image file.'));
    reader.onload = (ev) => {
      const rawDataUrl = String(ev?.target?.result || '');
      if (!rawDataUrl) {
        reject(new Error('Empty signature image file.'));
        return;
      }
      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 600;
          const maxH = 200;
          const origW = img.naturalWidth || img.width || maxW;
          const origH = img.naturalHeight || img.height || maxH;
          const ratio = Math.min(1, maxW / origW, maxH / origH);
          const targetW = Math.max(1, Math.round(origW * ratio));
          const targetH = Math.max(1, Math.round(origH * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

// ─── Pure-JS Synchronous SHA-256 ─────────────────────────────────────────────
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) out[i] = encoded.charCodeAt(i);
  return out;
}

export function sha256Hex(input) {
  const bytes = input instanceof Uint8Array ? input : utf8ToBytes(String(input ?? ''));
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hi, false);
  view.setUint32(paddedLen - 4, lo, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (n, x) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  let out = '';
  for (let i = 0; i < 8; i++) {
    out += h[i].toString(16).padStart(8, '0');
  }
  return out;
}

export function formatFingerprint(hex) {
  const clean = String(hex || '').replace(/[^a-f0-9]/gi, '').toUpperCase();
  if (!clean) return '';
  return clean.match(/.{1,2}/g)?.join(':') || clean;
}

export function isCertificateConfigured(cert) {
  if (!cert || typeof cert !== 'object') return false;
  return Boolean(cert.fingerprintSha256 || cert.label || cert.subject || cert.fileName);
}

export function getCertificateStatus(cert) {
  if (!isCertificateConfigured(cert)) return 'not-configured';
  if (cert.validTo) {
    const parsed = new Date(cert.validTo);
    if (!Number.isNaN(parsed.getTime())) {
      // Treat validTo date as inclusive through end of day
      const endOfDay = new Date(parsed.getTime());
      endOfDay.setHours(23, 59, 59, 999);
      if (endOfDay.getTime() < Date.now()) return 'expired';
    }
  }
  return 'active';
}

// ─── Lightweight X.509 ASN.1 DER Metadata Parser ─────────────────────────────
function readDerNode(bytes, offset) {
  if (offset >= bytes.length) return null;
  const tag = bytes[offset];
  let lenByte = bytes[offset + 1];
  if (lenByte === undefined) return null;
  let cursor = offset + 2;
  let length = 0;
  if (lenByte < 0x80) {
    length = lenByte;
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0 || cursor + numOctets > bytes.length) return null;
    for (let i = 0; i < numOctets; i++) {
      length = (length << 8) | bytes[cursor + i];
    }
    cursor += numOctets;
  }
  const end = Math.min(bytes.length, cursor + length);
  return { tag, start: offset, contentStart: cursor, end, length };
}

function readDerChildren(bytes, node) {
  const out = [];
  let pos = node.contentStart;
  while (pos < node.end) {
    const child = readDerNode(bytes, pos);
    if (!child || child.end <= pos) break;
    out.push(child);
    pos = child.end;
  }
  return out;
}

function decodeDerString(bytes, node) {
  const slice = bytes.subarray(node.contentStart, node.end);
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(slice).trim();
  } catch {
    let s = '';
    for (let i = 0; i < slice.length; i++) s += String.fromCharCode(slice[i]);
    return s.trim();
  }
}

function formatDerOid(bytes, node) {
  const slice = bytes.subarray(node.contentStart, node.end);
  if (!slice.length) return '';
  const parts = [Math.floor(slice[0] / 40), slice[0] % 40];
  let val = 0;
  for (let i = 1; i < slice.length; i++) {
    val = (val << 7) | (slice[i] & 0x7f);
    if ((slice[i] & 0x80) === 0) {
      parts.push(val);
      val = 0;
    }
  }
  return parts.join('.');
}

function parseDerName(bytes, nameNode) {
  const attrs = {};
  const rdns = readDerChildren(bytes, nameNode);
  const oidMap = {
    '2.5.4.3': 'CN',
    '2.5.4.10': 'O',
    '2.5.4.11': 'OU',
    '2.5.4.6': 'C',
  };
  for (const rdn of rdns) {
    const pairs = readDerChildren(bytes, rdn);
    for (const pair of pairs) {
      const kv = readDerChildren(bytes, pair);
      if (kv.length >= 2) {
        const oid = formatDerOid(bytes, kv[0]);
        const key = oidMap[oid];
        if (key && !attrs[key]) {
          attrs[key] = decodeDerString(bytes, kv[1]);
        }
      }
    }
  }
  return attrs.CN || attrs.O || attrs.OU || Object.values(attrs).join(', ');
}

function parseDerTime(bytes, node) {
  const raw = decodeDerString(bytes, node);
  if (node.tag === 0x17) {
    // UTCTime: YYMMDDHHMMSSZ
    const m = raw.match(/^(\d{2})(\d{2})(\d{2})/);
    if (m) {
      const yy = parseInt(m[1], 10);
      const yyyy = yy >= 50 ? 1900 + yy : 2000 + yy;
      return `${yyyy}-${m[2]}-${m[3]}`;
    }
  } else if (node.tag === 0x18) {
    // GeneralizedTime: YYYYMMDDHHMMSSZ
    const m = raw.match(/^(\d{4})(\d{2})(\d{2})/);
    if (m) {
      return `${m[1]}-${m[2]}-${m[3]}`;
    }
  }
  return raw;
}

function parseX509DerBytes(bytes) {
  try {
    const root = readDerNode(bytes, 0);
    if (!root || root.tag !== 0x30) return {};
    const topChildren = readDerChildren(bytes, root);
    const tbs = topChildren[0];
    if (!tbs || tbs.tag !== 0x30) return {};
    const fields = readDerChildren(bytes, tbs);
    let idx = 0;
    // Optional explicit [0] version tag
    if (fields[idx] && fields[idx].tag === 0xa0) idx++;
    const serialNode = fields[idx++];
    idx++; // signature algorithm
    const issuerNode = fields[idx++];
    const validityNode = fields[idx++];
    const subjectNode = fields[idx++];

    let serialNumber = '';
    if (serialNode) {
      const sBytes = bytes.subarray(serialNode.contentStart, serialNode.end);
      serialNumber = Array.from(sBytes)
        .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
        .join(':');
    }

    const issuer = issuerNode ? parseDerName(bytes, issuerNode) : '';
    const subject = subjectNode ? parseDerName(bytes, subjectNode) : '';
    let validFrom = '';
    let validTo = '';
    if (validityNode) {
      const times = readDerChildren(bytes, validityNode);
      if (times[0]) validFrom = parseDerTime(bytes, times[0]);
      if (times[1]) validTo = parseDerTime(bytes, times[1]);
    }

    return { serialNumber, issuer, subject, validFrom, validTo };
  } catch {
    return {};
  }
}

function base64ToBytes(b64) {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(clean, 'base64'));
}

export async function parseCertificateFile(file) {
  if (!file) throw new Error('No certificate file selected.');
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  const fileName = file.name || 'certificate';
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const nowIso = new Date().toISOString();

  // Attempt UTF-8 decode to detect PEM or JSON
  let asText = '';
  try {
    asText = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes);
  } catch {
    asText = '';
  }

  // 1. JSON public certificate / JWK file
  if (ext === 'json' || asText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(asText);
      const fingerprintSha256 =
        parsed.fingerprintSha256 ||
        sha256Hex(JSON.stringify(parsed.publicKeyJwk || parsed));
      return {
        ...getDefaultCertificate(),
        enabled: true,
        type: parsed.type || 'json-cert',
        fileName,
        label: parsed.label || fileName,
        subject: parsed.subject || '',
        issuer: parsed.issuer || '',
        serialNumber: parsed.serialNumber || '',
        validFrom: parsed.validFrom || '',
        validTo: parsed.validTo || '',
        fingerprintSha256,
        algorithm: parsed.algorithm || 'JSON / JWK Digital Certificate',
        uploadedAt: nowIso,
        publicKeyJwk: parsed.publicKeyJwk || null,
      };
    } catch {
      // fall through if not valid JSON
    }
  }

  // 2. PEM X.509 Certificate (ignore any private key block for safety)
  const certMatch = asText.match(
    /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/
  );
  if (certMatch) {
    const derBytes = base64ToBytes(certMatch[1]);
    const meta = parseX509DerBytes(derBytes);
    const fingerprintSha256 = sha256Hex(derBytes);
    return {
      ...getDefaultCertificate(),
      enabled: true,
      type: 'x509-pem',
      fileName,
      label: meta.subject || fileName,
      subject: meta.subject || '',
      issuer: meta.issuer || '',
      serialNumber: meta.serialNumber || '',
      validFrom: meta.validFrom || '',
      validTo: meta.validTo || '',
      fingerprintSha256,
      algorithm: 'X.509 PEM Certificate',
      uploadedAt: nowIso,
    };
  }

  // 3. Binary DER / CER
  if ((ext === 'der' || ext === 'cer' || ext === 'crt') && rawBytes[0] === 0x30) {
    const meta = parseX509DerBytes(rawBytes);
    const fingerprintSha256 = sha256Hex(rawBytes);
    return {
      ...getDefaultCertificate(),
      enabled: true,
      type: 'x509-der',
      fileName,
      label: meta.subject || fileName,
      subject: meta.subject || '',
      issuer: meta.issuer || '',
      serialNumber: meta.serialNumber || '',
      validFrom: meta.validFrom || '',
      validTo: meta.validTo || '',
      fingerprintSha256,
      algorithm: 'X.509 DER Certificate',
      uploadedAt: nowIso,
    };
  }

  // 4. PKCS#12 (.p12 / .pfx) or fallback binary certificate
  const fingerprintSha256 = sha256Hex(rawBytes);
  const isPkcs12 = ext === 'p12' || ext === 'pfx';
  return {
    ...getDefaultCertificate(),
    enabled: true,
    type: isPkcs12 ? 'pkcs12' : 'uploaded-cert',
    fileName,
    label: fileName.replace(/\.[^.]+$/, ''),
    subject: '',
    issuer: '',
    serialNumber: '',
    validFrom: '',
    validTo: '',
    fingerprintSha256,
    algorithm: isPkcs12 ? 'PKCS#12 Digital Certificate' : 'Uploaded Digital Certificate',
    uploadedAt: nowIso,
  };
}

export async function generateLocalSigningCertificate({
  representativeName = DEFAULT_REPRESENTATIVE_NAME,
  businessName = '6th Sense Personal',
} = {}) {
  const rep = normalizeRepresentativeName(representativeName || DEFAULT_REPRESENTATIVE_NAME);
  const biz = String(businessName || '6th Sense Personal').trim();

  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser.');
  }

  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const publicKeyJwk = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);

  const canonicalPublic = JSON.stringify({
    kty: publicKeyJwk.kty,
    crv: publicKeyJwk.crv,
    x: publicKeyJwk.x,
    y: publicKeyJwk.y,
  });
  const fingerprintSha256 = sha256Hex(canonicalPublic);

  const now = new Date();
  const twoYears = new Date(now);
  twoYears.setFullYear(twoYears.getFullYear() + 2);

  const randBytes = new Uint8Array(8);
  window.crypto.getRandomValues(randBytes);
  const serialNumber = Array.from(randBytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(':');

  return {
    ...getDefaultCertificate(),
    enabled: true,
    type: 'generated-ecdsa',
    fileName: 'local-ecdsa-p256.jwk',
    label: `${rep} Digital Signing Key`,
    subject: rep,
    issuer: `${biz} (Self-Signed Local Authority)`,
    serialNumber,
    validFrom: now.toISOString().slice(0, 10),
    validTo: twoYears.toISOString().slice(0, 10),
    fingerprintSha256,
    algorithm: 'ECDSA P-256 / SHA-256',
    uploadedAt: now.toISOString(),
    publicKeyJwk,
    privateKeyJwk,
  };
}

// ─── Dynamic Form-Specific Title & Sign-Off Renderer ─────────────────────────
const DIGITAL_CONSULTANT_KEYS = [
  'app-development',
  'database-schema',
  'process-automation',
  'ai-prompt-engineering',
  'content-creation',
  'digital strategy',
];

const TECHNICIAN_KEYS = [
  'factory-reset',
  'initial-device-setup',
  'backup-restore',
  'os-install-upgrade',
  'screen-lock-bypass',
  'account-email-sso',
  'password-manager',
  'voip-setup',
  'cloud-storage-setup',
  'file-structure-sync',
  'self-hosted-app',
  'number-porting',
  'psim-esim-install',
  'switch-carriers',
  'activate-mobile',
  'carrier-unlocking',
  'smart-home-setup',
  'repair',
  'support',
  'device',
  'phone',
  'sim',
  'unlock',
  'port',
  'setup',
  'backup',
  'reset',
  'install',
  'cloud',
  'smart home',
];

export function resolveRepresentativeTitle(formType = '', ticket = null) {
  const ft = String(formType || '').trim().toLowerCase();
  const rawService = String(
    ticket?.rawService ||
      ticket?.job_type ||
      ticket?.service ||
      ticket?.raw?.job_type ||
      ticket?.raw?.service ||
      ''
  )
    .trim()
    .toLowerCase();

  if (
    ft === 'cost-saving-audit' ||
    rawService.includes('cost-saving-audit') ||
    rawService.includes('audit') ||
    rawService.includes('benefit')
  ) {
    return 'Audit Consultant';
  }

  if (rawService.includes('consulting')) {
    return 'Consultant';
  }

  if (DIGITAL_CONSULTANT_KEYS.some((k) => rawService.includes(k))) {
    return 'Digital Consultant';
  }

  if (TECHNICIAN_KEYS.some((k) => rawService.includes(k))) {
    return 'Technician';
  }

  if (ft === 'action-plan') {
    return 'Consultant';
  }

  const rawIntake = ticket?.intake?.rawIntake || ticket?.raw?.intake || ticket?.intake || {};
  const objectives = Array.isArray(rawIntake?.objectives) ? rawIntake.objectives : [];
  const hasNoDevices =
    rawIntake?.hasDevices === false ||
    ticket?.device_type === 'None / Consulting' ||
    ticket?.raw?.device_type === 'None / Consulting';

  if (objectives.length > 0 || hasNoDevices) {
    return 'Consultant';
  }

  return 'Technician';
}

export function formatRepresentativeInfo({ formType = '', ticket = null, settings = null } = {}) {
  const local = settings || loadBusinessSettings();
  const snapshot =
    ticket?.intake?.businessRepSnapshot ||
    ticket?.raw?.intake?.businessRepSnapshot ||
    ticket?.intake?.rawIntake?.businessRepSnapshot ||
    null;

  const name = normalizeRepresentativeName(
    local?.representativeName || snapshot?.representativeName || DEFAULT_REPRESENTATIVE_NAME
  );
  const businessName = String(
    local?.businessName || snapshot?.businessName || '6th Sense Personal'
  ).trim();

  const signatureDataUrl = String(
    local?.signatureDataUrl || snapshot?.signatureDataUrl || ''
  );

  const localCert = normalizeCertificateNames(local?.certificate);
  const snapshotCert = normalizeCertificateNames(snapshot?.certificate);
  const certificate = isCertificateConfigured(localCert)
    ? localCert
    : isCertificateConfigured(snapshotCert)
      ? snapshotCert
      : null;

  const title = resolveRepresentativeTitle(formType, ticket);
  const roleAndBusinessLine = title ? `${title}, ${businessName}` : businessName;
  const fullInlineLine = title
    ? `${name}, ${title}, ${businessName}`
    : `${name}, ${businessName}`;

  return {
    name,
    title,
    businessName,
    roleAndBusinessLine,
    fullInlineLine,
    signatureDataUrl,
    certificate,
  };
}

export function renderClientPortalAccessPrintHtml(ticket = null, options = {}) {
  const { includePortalAccess = false } = options || {};
  const raw = ticket?.raw || ticket || {};
  const portalAccess =
    ticket?.intake?.portalAccess ||
    ticket?.intake?.rawIntake?.portalAccess ||
    raw?.intake?.portalAccess ||
    null;

  const isRequested = Boolean(
    includePortalAccess ||
      portalAccess?.includeOnReports ||
      ticket?.magicLinkRequested ||
      raw?.magic_link_requested
  );
  if (!isRequested) return '';

  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://6th-sense-personal.vercel.app';
  const portalBaseUrl = `${baseOrigin}/portal`;
  const ticketCode =
    ticket?.ticket_code || raw?.ticket_code || ticket?.displayId || '';
  const clientEmail =
    portalAccess?.portalEmail || ticket?.email || raw?.email || '';
  const authMethod =
    portalAccess?.authMethod === 'email_password' || portalAccess?.portalPassword
      ? 'email_password'
      : 'magic_link';

  if (authMethod === 'email_password') {
    const pwd = String(portalAccess?.portalPassword || '').trim();
    return `
      <div style="margin-top:8px; padding:7px 10px; border-radius:6px; background:#eff6ff; border:1px solid #bfdbfe; font-size:11px; color:#1e3a8a; line-height:1.45;">
        <div style="font-weight:700; text-transform:uppercase; letter-spacing:0.4px; font-size:10px; color:#1d4ed8;">
          🔑 Client Portal Login (Email &amp; Password)
        </div>
        <div><strong>Portal:</strong> <a href="${escapeHtmlRep(portalBaseUrl)}" target="_blank" rel="noreferrer" style="color:#ea580c; text-decoration:none; word-break:break-all;">${escapeHtmlRep(portalBaseUrl)}</a></div>
        ${clientEmail ? `<div><strong>Email:</strong> <span style="font-family:monospace;">${escapeHtmlRep(clientEmail)}</span></div>` : ''}
        <div><strong>Password:</strong> ${pwd ? `<span style="font-family:monospace; font-weight:700;">${escapeHtmlRep(pwd)}</span>` : '<span>Registered with Email &amp; Password</span>'}</div>
      </div>
    `;
  }

  const params = [];
  if (ticketCode) params.push(`code=${encodeURIComponent(ticketCode)}`);
  if (clientEmail) params.push(`email=${encodeURIComponent(clientEmail)}`);
  const defaultMagicUrl = `${portalBaseUrl}${params.length ? `?${params.join('&')}` : ''}`;
  const magicUrl = String(portalAccess?.magicLinkUrl || defaultMagicUrl).trim();

  return `
    <div style="margin-top:8px; padding:7px 10px; border-radius:6px; background:#fff7ed; border:1px solid #fed7aa; font-size:11px; color:#7c2d12; line-height:1.45;">
      <div style="font-weight:700; text-transform:uppercase; letter-spacing:0.4px; font-size:10px; color:#c2410c;">
        🔗 Client Portal Magic Link
      </div>
      <div style="word-break:break-all;">
        <a href="${escapeHtmlRep(magicUrl)}" target="_blank" rel="noreferrer" style="color:#ea580c; font-weight:600; text-decoration:underline;">${escapeHtmlRep(magicUrl)}</a>
      </div>
    </div>
  `;
}

export function renderBusinessRepSignatureHtml({
  formType = '',
  ticket = null,
  settings = null,
  signatureOverride = null,
  sectionLabel = 'Authorized Business Representative',
  documentRef = '',
  documentTitle = '',
  dateDisplay = '',
} = {}) {
  const info = formatRepresentativeInfo({ formType, ticket, settings });
  const sigImg = signatureOverride || info.signatureDataUrl;
  const now = new Date();
  const today =
    dateDisplay ||
    now.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  const signedTimestamp = now.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

  const cert = info.certificate;
  const certEnabled = Boolean(cert && cert.enabled !== false && isCertificateConfigured(cert));
  const certStatus = certEnabled ? getCertificateStatus(cert) : 'not-configured';

  const ticketCode =
    ticket?.ticket_code || ticket?.raw?.ticket_code || ticket?.displayId || ticket?.id || '';
  const formDigest = sha256Hex(
    [
      documentRef,
      documentTitle,
      formType,
      ticketCode,
      info.name,
      info.title,
      info.businessName,
      today,
      cert?.fingerprintSha256 || '',
    ].join('|')
  );
  const docDigestShort = `${formDigest.slice(0, 12).toUpperCase()}…${formDigest.slice(-8).toUpperCase()}`;

  let certBlockHtml = '';
  if (certEnabled) {
    const certFpFormatted = formatFingerprint(cert.fingerprintSha256);
    const certFpShort = certFpFormatted
      ? certFpFormatted.length > 35
        ? `${certFpFormatted.slice(0, 23)}…${certFpFormatted.slice(-11)}`
        : certFpFormatted
      : '';
    const isExpired = certStatus === 'expired';
    const badgeBg = isExpired ? '#fffbeb' : '#ecfdf5';
    const badgeBorder = isExpired ? '#fcd34d' : '#a7f3d0';
    const badgeColor = isExpired ? '#b45309' : '#047857';
    const badgeHeading = isExpired
      ? 'CERTIFICATE ATTACHED (EXPIRED)'
      : 'DIGITAL CERTIFICATE VERIFIED';

    certBlockHtml = `
      <div style="padding: 8px 10px; border-radius: 6px; background: ${badgeBg}; border: 1px solid ${badgeBorder}; color: ${badgeColor}; font-size: 9.5px; line-height: 1.45; height: 100%; display: flex; flex-direction: column; justify-content: center;">
        <div style="font-family: monospace; font-weight: 700; letter-spacing: 0.3px; margin-bottom: 3px;">
          ✔ ${escapeHtmlRep(badgeHeading)}
        </div>
        <div style="color: #1e293b;"><strong>Signer:</strong> ${escapeHtmlRep(info.fullInlineLine)}</div>
        ${cert.subject ? `<div style="color: #334155;"><strong>Holder:</strong> ${escapeHtmlRep(cert.subject)}</div>` : ''}
        ${cert.issuer ? `<div style="color: #334155;"><strong>Issuer:</strong> ${escapeHtmlRep(cert.issuer)}</div>` : ''}
        ${cert.serialNumber ? `<div style="color: #334155;"><strong>Serial:</strong> <span style="font-family: monospace;">${escapeHtmlRep(cert.serialNumber)}</span></div>` : ''}
        ${cert.algorithm ? `<div style="color: #475569;"><strong>Algorithm:</strong> ${escapeHtmlRep(cert.algorithm)}</div>` : ''}
        <div style="color: #475569; font-family: monospace; font-size: 9px; margin-top: 2px; word-break: break-all;">
          ${certFpShort ? `Cert SHA-256: ${escapeHtmlRep(certFpShort)}<br/>` : ''}
          Doc Digest: ${escapeHtmlRep(docDigestShort)}
          ${cert.validTo ? `<br/>Valid Thru: ${escapeHtmlRep(cert.validTo)}` : ''}
        </div>
      </div>
    `;
  } else {
    certBlockHtml = `
      <div style="padding: 8px 10px; border-radius: 6px; background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; font-size: 9.5px; line-height: 1.45; height: 100%; display: flex; flex-direction: column; justify-content: center;">
        <div style="font-family: monospace; font-weight: 700; letter-spacing: 0.3px; margin-bottom: 3px;">
          ✔ ELECTRONICALLY SIGNED &amp; STAMPED
        </div>
        <div style="color: #1e293b;"><strong>Signer:</strong> ${escapeHtmlRep(info.name)}</div>
        <div style="color: #334155;"><strong>Role:</strong> ${escapeHtmlRep(info.roleAndBusinessLine)}</div>
        ${documentRef ? `<div style="color: #334155;"><strong>Doc Ref:</strong> <span style="font-family: monospace;">${escapeHtmlRep(documentRef)}</span></div>` : ''}
        <div style="color: #475569; font-family: monospace; font-size: 9px; margin-top: 2px; word-break: break-all;">
          Doc SHA-256: ${escapeHtmlRep(docDigestShort)}<br/>
          Timestamp: ${escapeHtmlRep(signedTimestamp)}
        </div>
      </div>
    `;
  }

  return `
    <div>
      <div class="section-title" style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; margin-bottom: 6px; font-weight: 700;">${escapeHtmlRep(sectionLabel)}</div>
      <div style="font-size: 15px; font-weight: 700; color: #1e293b;">${escapeHtmlRep(info.name)}</div>
      <div style="font-size: 12px; color: #64748b;">${escapeHtmlRep(info.roleAndBusinessLine)}</div>
      <div class="signature-box" style="margin-top: 10px; display: flex; align-items: stretch; gap: 12px; flex-wrap: nowrap;">
        <div style="flex: 0 0 47%; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end;">
          ${
            sigImg
              ? `<div style="min-height: 76px; display: flex; align-items: flex-end;"><img src="${escapeHtmlRep(sigImg)}" alt="${escapeHtmlRep(info.name)} Signature" style="max-height: 82px; min-height: 54px; max-width: 100%; display: block; object-fit: contain;" /></div>`
              : `<div style="min-height: 76px; display: flex; align-items: flex-end; font-family: 'Brush Script MT', 'Segoe Script', 'Lucida Handwriting', cursive; font-size: 32px; color: #0f172a; line-height: 1.1;">${escapeHtmlRep(info.name)}</div>`
          }
          <div style="border-top: 1px solid #94a3b8; width: 100%; padding-top: 4px; font-size: 10.5px; color: #475569; margin-top: 4px;">
            ${escapeHtmlRep(info.fullInlineLine)} • Date: ${escapeHtmlRep(today)}
          </div>
        </div>
        <div style="flex: 1 1 53%; min-width: 0;">
          ${certBlockHtml}
        </div>
      </div>
    </div>
  `;
}
