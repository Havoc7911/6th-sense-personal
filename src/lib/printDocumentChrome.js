import {
  escapeHtmlRep,
  renderBusinessRepSignatureHtml,
} from './businessSettings.js';
import { renderClientDigitalSignatureHtml } from './authorization.js';

export const BUSINESS_CONTACT_LINE =
  'Confluence, PA • (724) 780-3223 • jmcc5271@gmail.com • 6th-sense-personal.vercel.app';

export const PRINT_BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
    color: #1E242B;
    background: #ffffff;
    padding: 40px;
    line-height: 1.55;
  }
  .doc-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 20px;
    margin-bottom: 24px;
    border-bottom: 3px solid #F97316;
    padding-bottom: 18px;
  }
  .doc-brand {
    font-family: 'Manrope', 'Segoe UI', Arial, sans-serif;
    font-size: 26px;
    font-weight: 800;
    color: #1E242B;
    letter-spacing: -0.5px;
    line-height: 1.1;
  }
  .doc-brand span { color: #C2410C; }
  .doc-brand-sub {
    font-size: 12.5px;
    font-weight: 600;
    color: #475569;
    margin-top: 5px;
  }
  .doc-brand-contact {
    font-size: 11.5px;
    color: #64748B;
    margin-top: 2px;
  }
  .doc-meta {
    text-align: right;
    flex-shrink: 0;
  }
  .doc-meta h2 {
    font-family: 'Manrope', 'Segoe UI', Arial, sans-serif;
    font-size: 21px;
    font-weight: 800;
    color: #1E242B;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    line-height: 1.15;
  }
  .doc-meta p {
    font-size: 12.5px;
    color: #5B6470;
    margin-top: 3px;
  }
  .doc-meta .doc-ref-code {
    font-family: 'IBM Plex Mono', monospace;
    font-weight: 700;
    color: #0F172A;
  }
  .doc-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 4px;
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    margin-top: 6px;
    border: 1px solid transparent;
  }
  .doc-badge.orange {
    background: #FFF7ED;
    color: #C2410C;
    border-color: #FDBA74;
  }
  .doc-badge.emerald {
    background: #ECFDF5;
    color: #047857;
    border-color: #6EE7B7;
  }
  .doc-badge.blue {
    background: #EFF6FF;
    color: #1D4ED8;
    border-color: #93C5FD;
  }
  .doc-badge.amber {
    background: #FFFBEB;
    color: #B45309;
    border-color: #FCD34D;
  }
  .doc-info-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 28px;
    margin-bottom: 24px;
    background: #F8F6F2;
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    padding: 16px 20px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .doc-section-title {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1.4px;
    color: #475569;
    margin-bottom: 8px;
    font-weight: 700;
  }
  .doc-field-value {
    font-size: 15px;
    font-weight: 700;
    color: #1E242B;
  }
  .doc-field-label {
    font-size: 12px;
    color: #5B6470;
    margin-top: 2px;
  }
  .doc-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 13px;
  }
  .doc-table thead th {
    background: #F1F5F9;
    padding: 10px 13px;
    text-align: left;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #475569;
    font-weight: 700;
    border-bottom: 2px solid #CBD5E1;
  }
  .doc-table tbody td {
    padding: 12px 13px;
    border-bottom: 1px solid #E2E8F0;
    vertical-align: top;
  }
  .doc-table tfoot td {
    background: #F8FAFC;
    padding: 12px 13px;
    font-weight: 700;
    border-top: 2px solid #CBD5E1;
  }
  .doc-signoff-grid {
    margin-top: 36px;
    padding-top: 22px;
    border-top: 1px solid #CBD5E1;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 28px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .doc-footer {
    margin-top: 36px;
    padding-top: 16px;
    border-top: 1px solid #E2E8F0;
    font-size: 11.5px;
    color: #64748B;
    text-align: center;
    line-height: 1.55;
  }
  @media print {
    body { padding: 20px; }
  }
`;

export function renderPrintHeaderHtml({
  docTitle = 'Service Report',
  docRef = '',
  refLabel = 'Reference',
  dateLabel = 'Date',
  dateValue = '',
  badgeText = '',
  badgeTone = 'orange',
  subtitle = 'Tech Support & Consulting',
} = {}) {
  const safeTone = ['orange', 'emerald', 'blue', 'amber'].includes(badgeTone)
    ? badgeTone
    : 'orange';
  return `
    <div class="doc-header">
      <div>
        <div class="doc-brand">6th <span>Sense</span> Personal</div>
        <div class="doc-brand-sub">${escapeHtmlRep(subtitle)}</div>
        <div class="doc-brand-contact">${escapeHtmlRep(BUSINESS_CONTACT_LINE)}</div>
      </div>
      <div class="doc-meta">
        <h2>${escapeHtmlRep(docTitle)}</h2>
        ${docRef ? `<p>${escapeHtmlRep(refLabel)}: <span class="doc-ref-code">${escapeHtmlRep(docRef)}</span></p>` : ''}
        ${dateValue ? `<p>${escapeHtmlRep(dateLabel)}: ${escapeHtmlRep(dateValue)}</p>` : ''}
        ${badgeText ? `<span class="doc-badge ${safeTone}">${escapeHtmlRep(badgeText)}</span>` : ''}
      </div>
    </div>
  `;
}

export function renderPrintSignoffHtml({
  formType = '',
  ticket = null,
  settings = null,
  signatureOverride = null,
  documentRef = '',
  documentTitle = '',
  dateDisplay = '',
  clientSectionLabel = 'Client Acknowledgement & Signature',
  clientEmptyLineLabel = 'Client Signature / Date: ________________',
} = {}) {
  return `
    <div class="doc-signoff-grid">
      ${renderBusinessRepSignatureHtml({
        formType,
        ticket,
        settings,
        signatureOverride,
        sectionLabel: 'Authorized Business Representative',
        documentRef,
        documentTitle,
        dateDisplay,
      })}
      ${renderClientDigitalSignatureHtml(ticket, {
        sectionLabel: clientSectionLabel,
        emptyLineLabel: clientEmptyLineLabel,
        documentRef,
        documentTitle,
      })}
    </div>
  `;
}

export function renderPrintFooterHtml({ extraNote = '' } = {}) {
  return `
    <div class="doc-footer">
      ${extraNote ? `<div>${escapeHtmlRep(extraNote)}</div>` : ''}
      <div>6th Sense Personal • Tech Support &amp; Consulting • Plain-Spoken Local Help • ${escapeHtmlRep(BUSINESS_CONTACT_LINE)}</div>
    </div>
  `;
}
