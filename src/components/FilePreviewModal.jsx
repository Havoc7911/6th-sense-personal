import { useState, useEffect } from 'react';
import {
  X, Download, ExternalLink, FileText, Image as ImageIcon,
  FileSpreadsheet, Paperclip, ZoomIn, ZoomOut, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { classifyFile } from '../lib/filePreviewUtils';
import './PortalComponents.css';

function renderCategoryIcon(category, size = 18) {
  if (category === 'image') return <ImageIcon size={size} />;
  if (category === 'office') return <FileSpreadsheet size={size} />;
  if (category === 'pdf' || category === 'text') return <FileText size={size} />;
  return <Paperclip size={size} />;
}

export default function FilePreviewModal({
  file,
  files = [],
  onSelectFile,
  onClose,
}) {
  const [zoomFull, setZoomFull] = useState(false);
  const [textContent, setTextContent] = useState('');
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState('');

  const info = file ? classifyFile(file.fileName, file.url) : null;

  const currentIdx = file && files.length > 0
    ? files.findIndex((f) => (f.url && file.url && f.url === file.url) || (f.id && file.id && f.id === file.id))
    : -1;

  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx !== -1 && currentIdx < files.length - 1;

  useEffect(() => {
    setZoomFull(false);
    setTextContent('');
    setTextError('');
    if (!file || !info || info.category !== 'text' || !file.url) return undefined;

    let cancelled = false;
    setTextLoading(true);
    fetch(file.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) setTextContent(txt);
      })
      .catch((err) => {
        if (!cancelled) setTextError(err?.message || 'Could not load document contents.');
      })
      .finally(() => {
        if (!cancelled) setTextLoading(false);
      });

    return () => { cancelled = true; };
  }, [file?.url, file?.fileName, info?.category]);

  useEffect(() => {
    if (!file) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev && onSelectFile) {
        onSelectFile(files[currentIdx - 1]);
      } else if (e.key === 'ArrowRight' && hasNext && onSelectFile) {
        onSelectFile(files[currentIdx + 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, hasPrev, hasNext, currentIdx, files, onSelectFile, onClose]);

  if (!file || !info) return null;

  return (
    <div className="file-preview-overlay" onClick={onClose}>
      <div className="file-preview-modal glass-panel animate-fade-in" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="file-preview-header">
          <div className="file-preview-title-wrap">
            <span className={`file-type-icon cat-${info.category}`}>
              {renderCategoryIcon(info.category, 18)}
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="file-preview-name" title={file.fileName}>{file.fileName}</div>
              <div className="file-preview-sub">
                <span className="file-ext-badge">{info.label}</span>
                {currentIdx !== -1 && files.length > 1 && (
                  <span className="text-xs text-muted">
                    File {currentIdx + 1} of {files.length}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="file-preview-actions">
            {info.category === 'image' && (
              <button
                type="button"
                className="button secondary small-btn"
                onClick={() => setZoomFull((z) => !z)}
                title={zoomFull ? 'Fit to window' : 'View full size'}
              >
                {zoomFull ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
                {zoomFull ? 'Fit' : 'Full Size'}
              </button>
            )}
            {file.url && (
              <>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="button secondary small-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={14} /> Open Tab
                </a>
                <a
                  href={file.url}
                  download={file.fileName}
                  target="_blank"
                  rel="noreferrer"
                  className="button small-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={14} /> Download
                </a>
              </>
            )}
            <button type="button" className="icon-button" onClick={onClose} title="Close Preview (Esc)">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Preview Body */}
        <div className="file-preview-body">
          {info.category === 'image' && (
            <div className={`file-preview-img-wrap ${zoomFull ? 'zoom-full' : ''}`}>
              <img
                src={file.url}
                alt={file.fileName}
                className={`file-preview-img ${zoomFull ? 'zoom-full' : ''}`}
              />
            </div>
          )}

          {info.category === 'pdf' && (
            <div className="file-preview-frame-wrap">
              <iframe
                src={file.url}
                title={file.fileName}
                className="file-preview-iframe"
              />
            </div>
          )}

          {info.category === 'text' && (
            <div className="file-preview-text-wrap">
              {textLoading ? (
                <div className="text-muted text-sm" style={{ padding: '2rem', textAlign: 'center' }}>
                  Loading document contents...
                </div>
              ) : textError ? (
                <div className="file-preview-fallback">
                  <p style={{ color: '#fca5a5', marginBottom: '0.75rem' }}>{textError}</p>
                  <a href={file.url} target="_blank" rel="noreferrer" className="button small-btn">
                    <ExternalLink size={14} /> Open Document Directly
                  </a>
                </div>
              ) : (
                <pre className="file-preview-text">{textContent || '(Empty document)'}</pre>
              )}
            </div>
          )}

          {info.category === 'office' && (
            <div className="file-preview-frame-wrap">
              <div className="file-preview-office-banner">
                <span>Previewing Office document via Google Docs Viewer. If it fails to render, use Open Tab or Download above.</span>
              </div>
              <iframe
                src={`https://docs.google.com/gview?url=${encodeURIComponent(file.url)}&embedded=true`}
                title={file.fileName}
                className="file-preview-iframe"
              />
            </div>
          )}

          {info.category === 'other' && (
            <div className="file-preview-fallback">
              <Paperclip size={36} style={{ color: 'var(--primary)', marginBottom: '0.75rem' }} />
              <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: '0.35rem' }}>
                Inline preview is not available for .{info.ext || 'this'} files
              </div>
              <p className="text-muted text-sm" style={{ marginBottom: '1rem' }}>
                Download or open the file in a new browser tab to view it.
              </p>
              {file.url && (
                <a href={file.url} target="_blank" rel="noreferrer" className="button small-btn">
                  <Download size={14} /> Download / Open File
                </a>
              )}
            </div>
          )}
        </div>

        {/* Footer Navigation if multiple files */}
        {files.length > 1 && currentIdx !== -1 && onSelectFile && (
          <div className="file-preview-footer">
            <button
              type="button"
              className="button secondary small-btn"
              disabled={!hasPrev}
              onClick={() => hasPrev && onSelectFile(files[currentIdx - 1])}
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <span className="text-xs text-muted">Use ← / → keys to switch files • Esc to close</span>
            <button
              type="button"
              className="button secondary small-btn"
              disabled={!hasNext}
              onClick={() => hasNext && onSelectFile(files[currentIdx + 1])}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
