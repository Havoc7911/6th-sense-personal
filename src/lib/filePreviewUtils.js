import { extractTextFromPdf } from './pdfTextExtractor.js';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif']);
const PDF_EXTS = new Set(['pdf']);
const TEXT_EXTS = new Set(['txt', 'md', 'csv', 'log', 'json', 'xml', 'html', 'htm', 'rtf']);
const OFFICE_EXTS = new Set(['doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'ppt', 'pptx']);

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
    map.set(key, {
      id: entry?.id || key,
      fileName: fileName || 'Attachment',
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
    if (file.category === 'text') {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let text = await res.text();
      const maxLen = 50000;
      if (text.length > maxLen) {
        text = `${text.slice(0, maxLen)}\n\n... [Truncated at ${maxLen.toLocaleString()} characters for print]`;
      }
      return { kind: 'text', text, url: file.url };
    }

    if (file.category === 'pdf') {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const extractedText = (await extractTextFromPdf(blob)) || '';
      return { kind: 'pdf', extractedText: extractedText.trim(), url: file.url };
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
      error: err?.message || 'Could not load inline document content; open via the link below.',
      url: file.url,
    };
  }
}
