import { extractTextFromPdf } from './pdfTextExtractor.js';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif']);
const PDF_EXTS = new Set(['pdf']);
const HTML_EXTS = new Set(['html', 'htm']);
const TEXT_EXTS = new Set(['txt', 'md', 'csv', 'log', 'json', 'xml', 'rtf']);
const OFFICE_EXTS = new Set(['doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'ppt', 'pptx']);

const KEEP_UPPER_TOKENS = new Set([
  'PDF',
  'SMS',
  'MMS',
  'ID',
  'AUTH',
  'PIN',
  'SIM',
  'ESIM',
  'PSIM',
  'IMEI',
  'ICCID',
  'HTML',
  'CSV',
  'JSON',
  'AI',
  'PA',
  'IT',
  'UI',
  'UX',
  'URL',
  'SNAP',
  'EBT',
  'SSO',
  '2FA',
  'ITIN',
  'SSN',
  'EIN',
  '6SP',
]);

export function getFileExtension(fileName = '', url = '') {
  const tryExtract = (str) => {
    const clean = String(str || '').split('?')[0].split('#')[0].trim();
    const lastSegment = clean.split('/').pop() || '';
    const dotIdx = lastSegment.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === lastSegment.length - 1) return '';
    return lastSegment.slice(dotIdx + 1).toLowerCase();
  };
  return tryExtract(fileName) || tryExtract(url) || '';
}

export function formatDocumentTitle(fileName = '', extractedTitle = '') {
  const cleanExtracted = String(extractedTitle || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleanExtracted && cleanExtracted.length >= 3 && !/[<>{}]/.test(cleanExtracted)) {
    return cleanExtracted;
  }

  let base = String(fileName || 'Attached Document').split('/').pop()?.split('?')[0] || 'Attached Document';
  // Strip leading epoch timestamps / hex IDs like "1796584618123_" or "sms_1796584_"
  base = base.replace(/^(?:sms[_-])?\d{10,16}[_-]+/i, '');
  // Strip file extension
  base = base.replace(/\.[A-Za-z0-9]{1,6}$/, '');
  // Preserve ticket codes like 6S-A3K7 before turning separators into spaces (even after underscores)
  const protectedCodes = [];
  base = base.replace(/(?:^|(?<=[^A-Za-z0-9]))(6S[P]?-[A-Z0-9]{3,10})(?=$|[^A-Za-z0-9])/gi, (_, code) => {
    const token = `TCODE${protectedCodes.length}END`;
    protectedCodes.push(code.toUpperCase());
    return token;
  });

  base = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return String(fileName || 'Attached Document');

  const words = base.split(' ').map((w) => {
    const codeMatch = w.match(/^TCODE(\d+)END$/);
    if (codeMatch) return protectedCodes[Number(codeMatch[1])] || w;
    const upper = w.toUpperCase();
    if (KEEP_UPPER_TOKENS.has(upper)) return upper;
    if (/^[A-Z0-9]{2,5}$/.test(w) && /\d/.test(w)) return w;
    if (/^[A-Z][a-z]+$/.test(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  });

  return words.join(' ').trim() || String(fileName || 'Attached Document');
}

export function isReadableExtractedText(text = '') {
  const raw = String(text || '').trim();
  if (!raw || raw.length < 4) return false;
  if (/<!doctype\s+html|<html[\s>]|<style[\s>]|<script[\s>]|^\s*\{\s*\\rtf/i.test(raw)) {
    return false;
  }
  const sample = raw.slice(0, 4000);
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(sample)) {
    return false;
  }
  const readableMatches = sample.match(/[A-Za-z0-9\s.,;:'"!?()/@#&%$+\-*=[\]_]/g) || [];
  const ratio = readableMatches.length / sample.length;
  const wordMatches = sample.match(/\b[A-Za-z]{2,}\b/g) || [];
  return ratio >= 0.72 && wordMatches.length >= 2;
}

export function stripRtfToPlainText(rtf = '') {
  const src = String(rtf || '');
  if (!src.trim()) return '';
  return src
    .replace(/\{\\\*\\[^{}]*\}/g, ' ')
    .replace(/\\par[d]?\b/gi, '\n')
    .replace(/\\line\b/gi, '\n')
    .replace(/\\tab\b/gi, '  ')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractHtmlDocumentPreview(html = '') {
  const raw = String(html || '');
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? titleMatch[1]
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim()
    : '';

  // Sanitized HTML for safe iframe srcdoc screen preview (strips scripts & inline handlers)
  const sanitizedHtml = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Extract body fragment if available for readable prose summary in print/PDF fallback
  const bodyMatch = sanitizedHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodySource = bodyMatch ? bodyMatch[1] : sanitizedHtml;

  const readableText = bodySource
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(?:br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|header|footer|article|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<(?:td|th)[^>]*>/gi, '  ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&bull;/gi, '•')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    title,
    sanitizedHtml,
    readableText,
  };
}

export function classifyFile(fileName = '', url = '') {
  const ext = getFileExtension(fileName, url);
  if (IMAGE_EXTS.has(ext)) {
    return {
      ext,
      category: 'image',
      label: ext.toUpperCase() || 'IMG',
      isImage: true,
      isDocument: false,
      isPreviewable: true,
    };
  }
  if (PDF_EXTS.has(ext)) {
    return {
      ext,
      category: 'pdf',
      label: 'PDF',
      isImage: false,
      isDocument: true,
      isPreviewable: true,
    };
  }
  if (HTML_EXTS.has(ext)) {
    return {
      ext,
      category: 'html',
      label: 'HTML DOC',
      isImage: false,
      isDocument: true,
      isPreviewable: true,
    };
  }
  if (TEXT_EXTS.has(ext)) {
    return {
      ext,
      category: 'text',
      label: ext.toUpperCase(),
      isImage: false,
      isDocument: true,
      isPreviewable: true,
    };
  }
  if (OFFICE_EXTS.has(ext)) {
    return {
      ext,
      category: 'office',
      label: ext.toUpperCase(),
      isImage: false,
      isDocument: true,
      isPreviewable: true,
    };
  }
  return {
    ext,
    category: 'other',
    label: ext ? ext.toUpperCase() : 'FILE',
    isImage: false,
    isDocument: false,
    isPreviewable: false,
  };
}

export function collectTicketAttachments(ticketFiles = [], events = [], resources = []) {
  const map = new Map();

  const addFile = (entry) => {
    const url = String(entry?.url || entry?.storage_path || '').trim();
    const fileName = String(entry?.fileName || entry?.file_name || entry?.name || '').trim();
    if (!url && !fileName) return;
    const key = url ? url.toLowerCase() : `name:${fileName.toLowerCase()}`;
    if (map.has(key)) return;
    const info = classifyFile(fileName, url);
    const displayFileName = fileName || 'Attachment';
    map.set(key, {
      id: entry?.id || key,
      fileName: displayFileName,
      title: formatDocumentTitle(displayFileName),
      url,
      ...info,
    });
  };

  (Array.isArray(ticketFiles) ? ticketFiles : []).forEach((f) => addFile(f));

  (Array.isArray(events) ? events : []).forEach((ev) => {
    const m = ev?.metadata || {};
    if (Array.isArray(m.attachments)) {
      m.attachments.forEach((a) => addFile(a));
    }
    if (m.transcriptFile && (m.transcriptFile.url || m.transcriptFile.fileName)) {
      addFile(m.transcriptFile);
    }
  });

  (Array.isArray(resources) ? resources : []).forEach((res) => {
    if (Array.isArray(res?.attachments)) {
      res.attachments.forEach((a) => addFile(a));
    }
  });

  return Array.from(map.values());
}

export async function fetchDocumentAppendixContent(file) {
  if (!file || !file.url) {
    return { kind: file?.category || 'other', error: 'No file URL available.', url: '' };
  }

  try {
    if (file.category === 'image') {
      return { kind: 'image', url: file.url };
    }

    if (file.category === 'html') {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rawHtml = await res.text();
      const preview = extractHtmlDocumentPreview(rawHtml);
      return {
        kind: 'html',
        title: formatDocumentTitle(file.fileName, preview.title),
        sanitizedHtml: preview.sanitizedHtml,
        readableText: preview.readableText.slice(0, 20000),
        url: file.url,
      };
    }

    if (file.category === 'text') {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let text = await res.text();
      if (/^\s*<!doctype\s+html|<html[\s>]/i.test(text)) {
        const preview = extractHtmlDocumentPreview(text);
        return {
          kind: 'html',
          title: formatDocumentTitle(file.fileName, preview.title),
          sanitizedHtml: preview.sanitizedHtml,
          readableText: preview.readableText.slice(0, 20000),
          url: file.url,
        };
      }
      if (file.ext === 'rtf' || /^\s*\{\\rtf/i.test(text)) {
        text = stripRtfToPlainText(text);
      }
      const maxLen = 50000;
      if (text.length > maxLen) {
        text = `${text.slice(0, maxLen)}\n\n... [Truncated at ${maxLen.toLocaleString()} characters for print]`;
      }
      if (!isReadableExtractedText(text)) {
        return {
          kind: 'text',
          text: '',
          url: file.url,
        };
      }
      return { kind: 'text', text, url: file.url };
    }

    if (file.category === 'pdf') {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const rawExtracted = (await extractTextFromPdf(blob)) || '';
      const extractedText = isReadableExtractedText(rawExtracted) ? rawExtracted.trim() : '';
      return { kind: 'pdf', extractedText, url: file.url };
    }

    if (file.category === 'office') {
      return {
        kind: 'office',
        viewerUrl: `https://docs.google.com/gview?url=${encodeURIComponent(file.url)}&embedded=true`,
        url: file.url,
      };
    }

    return { kind: file.category || 'other', url: file.url };
  } catch (err) {
    return {
      kind: file.category || 'other',
      error: err?.message || 'Could not load inline document content; open via the link above.',
      url: file.url,
    };
  }
}
