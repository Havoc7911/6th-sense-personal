/**
 * pdfTextExtractor.js
 * Client-side PDF text extraction and file handling utility.
 * Decodes PDF streams using browser-native DecompressionStream and extracts text strings.
 */

/**
 * Extracts plain text from an uploaded PDF File or Blob.
 */
export async function extractTextFromPdf(file) {
  if (!file) return '';

  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const latin1String = new TextDecoder('latin1').decode(bytes);

    // Look for stream ... endstream blocks
    const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
    let match;
    const extractedBlocks = [];

    while ((match = streamRegex.exec(latin1String)) !== null) {
      const streamContent = match[1];
      const streamStart = match.index;
      // Look back for dictionary before the stream
      const dictChunk = latin1String.slice(Math.max(0, streamStart - 400), streamStart);

      // Check if compressed with FlateDecode
      const isFlate = /\/FlateDecode/.test(dictChunk);

      if (isFlate) {
        try {
          const rawBytes = new Uint8Array(streamContent.length);
          for (let i = 0; i < streamContent.length; i++) {
            rawBytes[i] = streamContent.charCodeAt(i) & 0xff;
          }

          if (typeof DecompressionStream !== 'undefined') {
            const ds = new DecompressionStream('deflate');
            const writer = ds.writable.getWriter();
            writer.write(rawBytes);
            writer.close();
            const decompressedBuffer = await new Response(ds.readable).arrayBuffer();
            const decompressedText = new TextDecoder('latin1').decode(decompressedBuffer);
            const textLines = extractTextFromPdfStream(decompressedText);
            if (textLines) extractedBlocks.push(textLines);
          }
        } catch {
          // If stream decompression fails for an image/font stream, ignore silently
        }
      } else {
        const textLines = extractTextFromPdfStream(streamContent);
        if (textLines) extractedBlocks.push(textLines);
      }
    }

    if (extractedBlocks.length > 0) {
      return extractedBlocks.join('\n\n');
    }

    // Fallback: extract literal string tokens (readable text in parentheses only)
    const fallbackMatches = latin1String.match(/\(([^()\\]{4,})\)/g) || [];
    const pdfSyntaxPattern = /^\/[A-Za-z]|^(?:endobj|endstream|xref|trailer|startxref|obj|stream|BT|ET|Tf|Tj|TJ|Tm|Td|TD|rg|RG|re|cm|gs|Do|q|Q)$/;
    const cleanTokens = fallbackMatches
      .map((m) => m.slice(1, -1).replace(/\\[rntbf]/g, ' ').trim())
      .filter((t) => {
        if (t.length < 4 || pdfSyntaxPattern.test(t)) return false;
        if (/[\x00-\x08\x0b-\x1f\x7f-\xff]/.test(t)) return false;
        const readableChars = (t.match(/[A-Za-z0-9\s.,;:'"!?()-]/g) || []).length;
        const hasWord = /[A-Za-z]{2,}/.test(t);
        return hasWord && readableChars / t.length >= 0.85;
      });

    return cleanTokens.join(' ');
  } catch (err) {
    console.warn('PDF extraction notice:', err);
    return '';
  }
}

/**
 * Extracts strings from inside a PDF content stream (between BT and ET).
 */
function extractTextFromPdfStream(streamText) {
  const btEtRegex = /BT[\r\n]+([\s\S]*?)[\r\n]+ET/g;
  let blockMatch;
  const lines = [];

  while ((blockMatch = btEtRegex.exec(streamText)) !== null) {
    const textChunk = blockMatch[1];
    // Find strings in ( ... ) or [ ... ]
    const tjMatch = textChunk.match(/\((.*?)\)\s*T[jJ]|\((.*?)\)\s*['"]/g);
    if (tjMatch) {
      tjMatch.forEach(m => {
        const inner = m.replace(/^\(/, '').replace(/\)\s*.*$/, '');
        if (inner && inner.length > 0) {
          lines.push(inner.replace(/\\([()\\])/g, '$1').replace(/\\[rnt]/g, ' '));
        }
      });
    }

    // Also match array of strings: [(...) ... (...)] TJ
    const arrayMatch = textChunk.match(/\[([\s\S]*?)\]\s*TJ/g);
    if (arrayMatch) {
      arrayMatch.forEach(arr => {
        const parts = arr.match(/\((.*?)\)/g);
        if (parts) {
          const joined = parts.map(p => p.slice(1, -1).replace(/\\([()\\])/g, '$1')).join('');
          if (joined) lines.push(joined);
        }
      });
    }
  }

  return lines.join(' ');
}

/**
 * Universal client-side document text extractor supporting PDF, DOCX, HTML,
 * TXT, Markdown, RTF, CSV, TSV, and JSON files for automated program ingestion.
 */
export async function extractTextFromAnyDocument(file) {
  if (!file) return '';
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();

  if (name.endsWith('.pdf') || type.includes('pdf')) {
    return extractTextFromPdf(file);
  }

  if (name.endsWith('.docx') || type.includes('officedocument.wordprocessingml')) {
    return extractTextFromDocx(file);
  }

  try {
    return await file.text();
  } catch {
    return '';
  }
}

async function extractTextFromDocx(file) {
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);
    // Walk ZIP local file headers (0x04034b50) to locate word/document.xml
    let offset = 0;
    while (offset + 30 < bytes.length) {
      if (view.getUint32(offset, true) !== 0x04034b50) {
        offset++;
        continue;
      }
      const compression = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const entryName = new TextDecoder('utf-8').decode(
        bytes.subarray(offset + 30, offset + 30 + nameLen)
      );
      const dataStart = offset + 30 + nameLen + extraLen;
      const dataEnd = Math.min(bytes.length, dataStart + compSize);

      if (entryName === 'word/document.xml' && compSize > 0) {
        const entryBytes = bytes.subarray(dataStart, dataEnd);
        let xmlText = '';
        if (compression === 0) {
          xmlText = new TextDecoder('utf-8').decode(entryBytes);
        } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
          const ds = new DecompressionStream('deflate-raw');
          const writer = ds.writable.getWriter();
          writer.write(entryBytes);
          writer.close();
          const outBuf = await new Response(ds.readable).arrayBuffer();
          xmlText = new TextDecoder('utf-8').decode(outBuf);
        }
        if (xmlText) {
          return xmlText
            .replace(/<\/w:p>/gi, '\n')
            .replace(/<\/w:tr>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .trim();
        }
      }
      offset = dataEnd > offset ? dataEnd : offset + 30;
    }
  } catch (err) {
    console.warn('DOCX extraction fallback notice:', err);
  }
  return '';
}

/**
 * Reads a File into a base64 Data URL for persistent storage and in-browser preview.
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}
