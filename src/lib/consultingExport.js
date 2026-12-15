import {
  normalizeObjectives,
  normalizeResources,
  CLIENT_TIER_DISPLAY,
  resolveAssigneeDisplay,
} from './consultingSchema.js';
import {
  renderClientDigitalSignatureHtml,
  renderAuthorizationBannerHtml,
} from './authorization.js';
import {
  renderBusinessRepSignatureHtml,
  renderClientPortalAccessPrintHtml,
} from './businessSettings.js';
import { formatDocumentTitle } from './filePreviewUtils.js';

function getTicketMeta(ticket = {}) {
  const raw = ticket.raw || ticket;
  const ticketCode =
    ticket.ticket_code ||
    raw.ticket_code ||
    ticket.displayId ||
    (ticket.id ? String(ticket.id).slice(0, 8).toUpperCase() : 'DRAFT');
  const clientName = ticket.client || ticket.name || raw.name || 'Client';
  const email = ticket.email || raw.email || '';
  const phone = ticket.phone || raw.phone || '';
  const address = ticket.address || raw.address || '';
  const service = ticket.service || raw.service || raw.job_type || 'Consulting/Custom';
  const status = ticket.status || raw.status || 'Pending';
  return {
    id: ticket.id || raw.id || '',
    ticketCode,
    clientName,
    email,
    phone,
    address,
    service,
    status,
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXml(val) {
  return String(val ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerDownload(content, filename, mimeType) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildLookupMaps(objectives, resources) {
  const objById = new Map();
  objectives.forEach((o) => objById.set(o.id, o));
  const resById = new Map();
  resources.forEach((r) => resById.set(r.id, r));
  return { objById, resById };
}

function getLinkedResourceCodesForObjective(obj, resources) {
  return resources
    .filter((r) => (r.linkedObjectiveIds || []).includes(obj.id))
    .map((r) => r.code);
}

function getLinkedObjectiveCodesForResource(res, objById) {
  return (res.linkedObjectiveIds || [])
    .map((oid) => objById.get(oid)?.code)
    .filter(Boolean);
}

export function buildConsultingCsvString(ticket, rawObjectives = [], rawResources = []) {
  const meta = getTicketMeta(ticket);
  const objectives = normalizeObjectives(rawObjectives);
  const resources = normalizeResources(rawResources);
  const { objById, resById } = buildLookupMaps(objectives, resources);

  const headers = [
    'Ticket Code',
    'Client Name',
    'Client Email',
    'Client Phone',
    'Record Type',
    'Code',
    'Parent Objective Code',
    'Tier',
    'Origin',
    'Title / Name',
    'Category',
    'Description / Instructions',
    'Status',
    'Assigned To',
    'Due Date',
    'Linked Objectives',
    'Linked Resources',
    'Location / URL / Contact',
    'Notes',
  ];

  const rows = [headers];

  objectives.forEach((obj) => {
    const parentCode = obj.parentObjectiveId ? objById.get(obj.parentObjectiveId)?.code || '' : '';
    const linkedResCodes = getLinkedResourceCodesForObjective(obj, resources).join('; ');
    rows.push([
      meta.ticketCode,
      meta.clientName,
      meta.email,
      meta.phone,
      'Objective',
      obj.code,
      parentCode,
      obj.tier,
      obj.origin,
      obj.title,
      '',
      obj.description,
      obj.status,
      resolveAssigneeDisplay(obj.assignedTo, meta.clientName),
      obj.dueDate,
      '',
      linkedResCodes,
      '',
      obj.clientOriginalText && obj.clientOriginalText !== obj.title
        ? `Client original wording: ${obj.clientOriginalText}`
        : obj.clientNotes || '',
    ]);

    (obj.steps || []).forEach((step) => {
      const stepResCodes = (step.linkedResourceIds || [])
        .map((rid) => resById.get(rid)?.code)
        .filter(Boolean)
        .join('; ');
      rows.push([
        meta.ticketCode,
        meta.clientName,
        meta.email,
        meta.phone,
        'Task / Step',
        `${obj.code}-S${step.order}`,
        obj.code,
        obj.tier,
        obj.origin,
        step.title,
        'Action Step',
        step.instructions,
        step.completed ? 'Completed' : 'Open',
        resolveAssigneeDisplay(step.assignedTo, meta.clientName),
        obj.dueDate,
        obj.code,
        stepResCodes,
        '',
        '',
      ]);
    });
  });

  resources.forEach((res) => {
    const linkedObjCodes = getLinkedObjectiveCodesForResource(res, objById).join('; ');
    const attNames = (res.attachments || []).map((a) => a.fileName).filter(Boolean).join('; ');
    const notesWithFiles = [res.notes, attNames ? `Files: ${attNames}` : ''].filter(Boolean).join(' | ');
    rows.push([
      meta.ticketCode,
      meta.clientName,
      meta.email,
      meta.phone,
      'Resource',
      res.code,
      '',
      '',
      '',
      res.name,
      res.category,
      '',
      res.status,
      resolveAssigneeDisplay(res.assignedTo, meta.clientName),
      '',
      linkedObjCodes,
      '',
      res.contactOrLocation,
      notesWithFiles,
    ]);
  });

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}`;
}

export function exportConsultingCSV(ticket, objectives = [], resources = []) {
  const meta = getTicketMeta(ticket);
  const csv = buildConsultingCsvString(ticket, objectives, resources);
  triggerDownload(csv, `${meta.ticketCode}_objectives_resources.csv`, 'text/csv;charset=utf-8;');
}

function buildSpreadsheetRow(cells, styleId = null) {
  const cellXml = cells
    .map((val) => {
      const sAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
      return `<Cell${sAttr}><Data ss:Type="String">${escapeXml(val)}</Data></Cell>`;
    })
    .join('');
  return `<Row>${cellXml}</Row>`;
}

export function buildConsultingExcelXml(ticket, rawObjectives = [], rawResources = []) {
  const meta = getTicketMeta(ticket);
  const objectives = normalizeObjectives(rawObjectives);
  const resources = normalizeResources(rawResources);
  const { objById, resById } = buildLookupMaps(objectives, resources);

  const objHeaders = [
    'Code',
    'Tier',
    'Origin',
    'Supports / Parent',
    'Title',
    'Description',
    'Client Original Wording',
    'Status',
    'Assigned To',
    'Due Date',
    'Linked Resources',
    'Step Count',
  ];
  const objRows = [
    buildSpreadsheetRow(objHeaders, 'Header'),
    ...objectives.map((obj) => {
      const parentCode = obj.parentObjectiveId ? objById.get(obj.parentObjectiveId)?.code || '' : '';
      const linkedRes = getLinkedResourceCodesForObjective(obj, resources).join(', ');
      return buildSpreadsheetRow([
        obj.code,
        obj.tier,
        obj.origin,
        parentCode,
        obj.title,
        obj.description,
        obj.clientOriginalText,
        obj.status,
        obj.assignedTo,
        obj.dueDate,
        linkedRes,
        String((obj.steps || []).length),
      ]);
    }),
  ].join('');

  const taskHeaders = [
    'Objective Code',
    'Objective Title',
    'Step #',
    'Step Title',
    'Instructions',
    'Assigned To',
    'Completed',
    'Linked Resources',
  ];
  const taskRowsList = [];
  objectives.forEach((obj) => {
    (obj.steps || []).forEach((step) => {
      const stepRes = (step.linkedResourceIds || [])
        .map((rid) => resById.get(rid)?.code)
        .filter(Boolean)
        .join(', ');
      taskRowsList.push(
        buildSpreadsheetRow([
          obj.code,
          obj.title,
          String(step.order),
          step.title,
          step.instructions,
          step.assignedTo,
          step.completed ? 'Yes' : 'No',
          stepRes,
        ])
      );
    });
  });
  const taskRows = [buildSpreadsheetRow(taskHeaders, 'Header'), ...taskRowsList].join('');

  const resHeaders = [
    'Code',
    'Resource Name',
    'Category',
    'Status',
    'Linked Objectives',
    'Assigned To',
    'Location / URL / Contact',
    'Notes',
  ];
  const resRows = [
    buildSpreadsheetRow(resHeaders, 'Header'),
    ...resources.map((res) => {
      const linkedObjs = getLinkedObjectiveCodesForResource(res, objById).join(', ');
      const attNames = (res.attachments || []).map((a) => a.fileName).filter(Boolean).join(', ');
      const notesWithFiles = [res.notes, attNames ? `Files: ${attNames}` : ''].filter(Boolean).join(' | ');
      return buildSpreadsheetRow([
        res.code,
        res.name,
        res.category,
        res.status,
        linkedObjs,
        res.assignedTo,
        res.contactOrLocation,
        notesWithFiles,
      ]);
    }),
  ].join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
    <Title>${escapeXml(meta.ticketCode)} - ${escapeXml(meta.clientName)} Objectives &amp; Resources</Title>
    <Author>6th Sense Personal</Author>
  </DocumentProperties>
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Top" ss:WrapText="1"/>
      <Font ss:FontName="Calibri" ss:Size="11"/>
    </Style>
    <Style ss:ID="Header">
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#1E242B" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Objectives">
    <Table>${objRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Tasks &amp; Steps">
    <Table>${taskRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Required Resources">
    <Table>${resRows}</Table>
  </Worksheet>
</Workbook>`;
}

export function exportConsultingExcel(ticket, objectives = [], resources = []) {
  const meta = getTicketMeta(ticket);
  const xml = buildConsultingExcelXml(ticket, objectives, resources);
  triggerDownload(xml, `${meta.ticketCode}_consulting_plan.xls`, 'application/vnd.ms-excel;charset=utf-8;');
}

export function buildConsultingJsonPayload(ticket, rawObjectives = [], rawResources = []) {
  const meta = getTicketMeta(ticket);
  const objectives = normalizeObjectives(rawObjectives);
  const resources = normalizeResources(rawResources);
  const { objById, resById } = buildLookupMaps(objectives, resources);

  const tasks = [];
  const enrichedObjectives = objectives.map((obj) => {
    const parentObjectiveCode = obj.parentObjectiveId
      ? objById.get(obj.parentObjectiveId)?.code || null
      : null;
    const linkedResourceCodes = getLinkedResourceCodesForObjective(obj, resources);

    (obj.steps || []).forEach((s) => {
      tasks.push({
        id: s.id,
        taskCode: `${obj.code}-S${s.order}`,
        objectiveId: obj.id,
        objectiveCode: obj.code,
        objectiveTitle: obj.title,
        order: s.order,
        title: s.title,
        instructions: s.instructions,
        assignedTo: s.assignedTo,
        completed: s.completed,
        linkedResourceIds: s.linkedResourceIds || [],
        linkedResourceCodes: (s.linkedResourceIds || [])
          .map((rid) => resById.get(rid)?.code)
          .filter(Boolean),
      });
    });

    return {
      ...obj,
      parentObjectiveCode,
      linkedResourceCodes,
    };
  });

  const enrichedResources = resources.map((res) => ({
    ...res,
    linkedObjectiveCodes: getLinkedObjectiveCodesForResource(res, objById),
  }));

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: '1.0',
    ticket: meta,
    objectives: enrichedObjectives,
    tasks,
    resources: enrichedResources,
  };
}

export function exportConsultingJSON(ticket, objectives = [], resources = []) {
  const meta = getTicketMeta(ticket);
  const payload = buildConsultingJsonPayload(ticket, objectives, resources);
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `${meta.ticketCode}_objectives_resources.json`,
    'application/json;charset=utf-8;'
  );
}

function buildObjectiveHierarchy(objectives = []) {
  const byId = new Map();
  objectives.forEach((o) => byId.set(o.id, o));

  const childrenMap = new Map();
  const roots = [];

  objectives.forEach((o) => {
    if (o.parentObjectiveId && byId.has(o.parentObjectiveId) && o.parentObjectiveId !== o.id) {
      if (!childrenMap.has(o.parentObjectiveId)) childrenMap.set(o.parentObjectiveId, []);
      childrenMap.get(o.parentObjectiveId).push(o);
    } else {
      roots.push(o);
    }
  });

  return { roots, childrenMap, byId };
}

export function buildConsultingActionPlanHtml(
  ticket,
  rawObjectives = [],
  rawResources = [],
  options = {}
) {
  const {
    clientOnly = false,
    signatureOverride = null,
    autoPrint = true,
    includePortalAccess = false,
  } = options || {};
  const meta = getTicketMeta(ticket);
  const allObjectives = normalizeObjectives(rawObjectives);
  const objectives = clientOnly
    ? allObjectives.filter((o) => o.clientVisible !== false)
    : allObjectives;
  const resources = normalizeResources(rawResources);
  const { objById, resById } = buildLookupMaps(objectives, resources);
  const { roots, childrenMap } = buildObjectiveHierarchy(objectives);

  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const renderObjectiveCard = (obj, depth = 0) => {
    const tierLabel = clientOnly ? CLIENT_TIER_DISPLAY[obj.tier] || obj.tier : obj.tier;
    const tierClass =
      obj.tier === 'Primary'
        ? 'badge-primary'
        : obj.tier === 'Secondary'
          ? 'badge-secondary'
          : 'badge-tertiary';
    const originClass =
      obj.origin === 'Client-Specified' ? 'badge-client' : 'badge-tech';
    const linkedRes = getLinkedResourceCodesForObjective(obj, resources)
      .map((code) => resources.find((r) => r.code === code))
      .filter(Boolean);
    const children = childrenMap.get(obj.id) || [];

    return `
      <div class="obj-card ${depth > 0 ? 'obj-child' : ''}">
        <div class="obj-header">
          <div class="obj-title-row">
            <span class="obj-code">${escapeHtml(obj.code)}</span>
            <span class="badge ${tierClass}">${escapeHtml(tierLabel)}</span>
            <span class="badge ${originClass}">${escapeHtml(obj.origin)}</span>
            <span class="badge badge-status">${escapeHtml(obj.status)}</span>
          </div>
          <div class="obj-meta-right">
            <span><strong>Owner:</strong> ${escapeHtml(resolveAssigneeDisplay(obj.assignedTo, meta.clientName))}</span>
            ${obj.dueDate ? `<span><strong>Target Date:</strong> ${escapeHtml(obj.dueDate)}</span>` : ''}
          </div>
        </div>

        <h3 class="obj-title">${escapeHtml(obj.title || 'Untitled Objective')}</h3>
        ${obj.description ? `<p class="obj-desc">${escapeHtml(obj.description).replace(/\n/g, '<br/>')}</p>` : ''}
        ${
          !clientOnly && obj.clientOriginalText && obj.clientOriginalText !== obj.title
            ? `<div class="client-quote"><strong>Client&apos;s original words:</strong> &ldquo;${escapeHtml(obj.clientOriginalText)}&rdquo;</div>`
            : ''
        }

        ${
          linkedRes.length > 0
            ? `<div class="linked-res">
                <strong>Required Resources:</strong>
                ${linkedRes.map((r) => `<span class="res-chip">${escapeHtml(r.code)}: ${escapeHtml(r.name)} (${escapeHtml(r.status)})</span>`).join(' ')}
              </div>`
            : ''
        }

        ${
          obj.steps && obj.steps.length > 0
            ? `<div class="steps-block">
                <div class="steps-heading">Step-by-Step Guide</div>
                <ol class="steps-list">
                  ${obj.steps
                    .map((s) => {
                      const stepResources = (s.linkedResourceIds || [])
                        .map((rid) => resById.get(rid))
                        .filter(Boolean);
                      return `
                        <li class="step-item ${s.completed ? 'step-done' : ''}">
                          <span class="step-check">${s.completed ? '☑' : '☐'}</span>
                          <div class="step-body">
                            <div class="step-top">
                              <strong>Step ${s.order}: ${escapeHtml(s.title)}</strong>
                              <span class="step-owner">Assigned: ${escapeHtml(resolveAssigneeDisplay(s.assignedTo, meta.clientName))}</span>
                            </div>
                            ${s.instructions ? `<div class="step-inst">${escapeHtml(s.instructions).replace(/\n/g, '<br/>')}</div>` : ''}
                            ${
                              stepResources.length > 0
                                ? `<div class="step-res">Needs: ${stepResources.map((r) => `${escapeHtml(r.code)} (${escapeHtml(r.name)})`).join(', ')}</div>`
                                : ''
                            }
                          </div>
                        </li>
                      `;
                    })
                    .join('')}
                </ol>
              </div>`
            : `<div class="no-steps">No detailed action steps added yet.</div>`
        }

        ${
          children.length > 0
            ? `<div class="children-wrap">
                <div class="children-label">Supporting Objectives for ${escapeHtml(obj.code)}</div>
                ${children.map((ch) => renderObjectiveCard(ch, depth + 1)).join('')}
              </div>`
            : ''
        }
      </div>
    `;
  };

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Action Plan &amp; Step-by-Step Guide - ${escapeHtml(meta.ticketCode)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color: #1E242B; background: #fff; padding: 40px; line-height: 1.55; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #F97316; padding-bottom: 20px; margin-bottom: 28px; }
    .brand { font-family: 'Manrope', 'Segoe UI', Arial, sans-serif; font-size: 24px; font-weight: 800; color: #1E242B; letter-spacing: -0.5px; }
    .brand span { color: #C2410C; }
    .meta-right { text-align: right; }
    .meta-right h2 { font-family: 'Manrope', 'Segoe UI', Arial, sans-serif; font-size: 20px; text-transform: uppercase; letter-spacing: 0.5px; color: #1E242B; }
    .meta-right p { font-size: 12px; color: #5B6470; margin-top: 3px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 28px; background: #F8F6F2; border: 1px solid #C8C2B8; border-radius: 8px; padding: 16px 20px; }
    .section-label { font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #64748b; font-weight: 700; margin-bottom: 6px; }
    .section-heading { font-size: 16px; font-weight: 700; color: #0f172a; margin: 24px 0 12px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0; text-transform: uppercase; letter-spacing: 0.5px; }
    .obj-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin-bottom: 14px; background: #ffffff; page-break-inside: avoid; }
    .obj-child { border-left: 4px solid #3b82f6; background: #f8fafc; margin-top: 10px; margin-bottom: 8px; }
    .obj-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .obj-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .obj-code { font-family: monospace; font-weight: 700; font-size: 12px; background: #0f172a; color: #fff; padding: 2px 7px; border-radius: 4px; }
    .badge { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
    .badge-primary { background: #ffedd5; color: #c2410c; border: 1px solid #fdba74; }
    .badge-secondary { background: #dbeafe; color: #1d4ed8; border: 1px solid #93c5fd; }
    .badge-tertiary { background: #f3e8ff; color: #7e22ce; border: 1px solid #d8b4fe; }
    .badge-client { background: #d1fae5; color: #065f46; }
    .badge-tech { background: #fef3c7; color: #92400e; }
    .badge-status { background: #e2e8f0; color: #334155; }
    .obj-meta-right { font-size: 12px; color: #475569; display: flex; gap: 12px; }
    .obj-title { font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 4px; }
    .obj-desc { font-size: 13px; color: #334155; margin-bottom: 8px; }
    .client-quote { font-size: 12px; color: #475569; background: #f1f5f9; padding: 6px 10px; border-radius: 4px; margin-bottom: 8px; }
    .linked-res { font-size: 12px; color: #334155; margin-bottom: 10px; }
    .res-chip { display: inline-block; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 1px 7px; border-radius: 4px; font-size: 11px; margin: 2px 2px 0 0; }
    .steps-block { margin-top: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 14px; }
    .steps-heading { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #475569; margin-bottom: 8px; }
    .steps-list { list-style: none; }
    .step-item { display: flex; gap: 10px; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; }
    .step-item:last-child { border-bottom: none; }
    .step-check { font-size: 16px; line-height: 1.2; color: #C2410C; }
    .step-done .step-body { opacity: 0.7; }
    .step-body { flex: 1; font-size: 13px; }
    .step-top { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .step-owner { font-size: 11px; color: #64748b; font-weight: 600; }
    .step-inst { font-size: 12px; color: #475569; margin-top: 2px; }
    .step-res { font-size: 11px; color: #0369a1; margin-top: 3px; }
    .no-steps { font-size: 12px; color: #94a3b8; font-style: italic; margin-top: 6px; }
    .children-wrap { margin-top: 12px; padding-top: 10px; border-top: 1px dashed #cbd5e1; }
    .children-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #1d4ed8; margin-bottom: 6px; }
    .res-checklist-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 8px; }
    .res-checklist-card { border: 1px solid #cbd5e1; border-left-width: 4px; border-radius: 8px; padding: 11px 13px; background: #f8fafc; page-break-inside: avoid; break-inside: avoid; }
    .res-card-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
    .res-card-title { font-size: 13.5px; font-weight: 700; color: #0f172a; }
    .res-tag-strip { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 7px; }
    .res-tag { display: inline-block; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; border: 1px solid transparent; }
    .res-card-detail { font-size: 12px; color: #334155; margin-top: 3px; word-break: break-word; }
    .res-card-link { color: #ea580c; font-weight: 600; text-decoration: underline; word-break: break-all; }
    .res-att-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .res-att-pill { display: inline-block; font-size: 10.5px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #e0f2fe; border: 1px solid #bae6fd; color: #0369a1; text-decoration: none; }
    @media screen and (max-width: 640px) { .res-checklist-grid { grid-template-columns: 1fr; } }
    .signoff { margin-top: 32px; padding-top: 20px; border-top: 1px solid #e2e8f0; display: grid; grid-template-columns: 1fr 1fr; gap: 28px; page-break-inside: avoid; }
    .footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">6th <span>Sense</span> Personal</div>
      <p style="font-size:12px; color:#64748b; margin-top:4px;">Consulting, Advocacy &amp; Custom Technology Support</p>
      <p style="font-size:12px; color:#64748b;">Confluence, PA • (724) 780-3223 • jmcc5271@gmail.com</p>
    </div>
    <div class="meta-right">
      <h2>Action Plan &amp; Step-by-Step Guide</h2>
      <p>Ticket: <strong>${escapeHtml(meta.ticketCode)}</strong></p>
      <p>Generated: ${escapeHtml(today)}</p>
    </div>
  </div>

  <div class="two-col">
    <div>
      <div class="section-label">Client</div>
      <div style="font-size:15px; font-weight:700;">${escapeHtml(meta.clientName)}</div>
      ${meta.address ? `<div style="font-size:12px; color:#475569;">${escapeHtml(meta.address)}</div>` : ''}
      <div style="font-size:12px; color:#64748b;">${escapeHtml(meta.email)}${meta.phone ? ` • ${escapeHtml(meta.phone)}` : ''}</div>
      ${renderClientPortalAccessPrintHtml(ticket, { includePortalAccess })}
    </div>
    <div>
      <div class="section-label">Consulting Scope</div>
      <div style="font-size:14px; font-weight:600;">${escapeHtml(meta.service)}</div>
      <div style="font-size:12px; color:#64748b; margin-top:3px;">
        ${objectives.length} Objective${objectives.length === 1 ? '' : 's'} • ${resources.length} Resource${resources.length === 1 ? '' : 's'}
      </div>
    </div>
  </div>

  ${renderAuthorizationBannerHtml(ticket)}

  <div class="section-heading">Goals &amp; Action Plan</div>
  ${
    roots.length > 0
      ? roots.map((o) => renderObjectiveCard(o, 0)).join('')
      : '<p style="font-size:13px; color:#64748b;">No objectives recorded yet.</p>'
  }

  <div class="section-heading">Required Resources &amp; Preparation Checklist</div>
  ${
    resources.length > 0
      ? `<div class="res-checklist-grid">
          ${resources
            .map((r) => {
              const linkedCodes = getLinkedObjectiveCodesForResource(r, objById);
              const ownerLabel = resolveAssigneeDisplay(r.assignedTo, meta.clientName);
              const isUrl = /^https?:\/\//i.test(String(r.contactOrLocation || '').trim());
              const catPalette = (() => {
                const c = String(r.category || '').toLowerCase();
                if (c.includes('document')) return { bg: '#eff6ff', border: '#93c5fd', accent: '#2563eb', text: '#1d4ed8' };
                if (c.includes('account') || c.includes('card')) return { bg: '#faf5ff', border: '#d8b4fe', accent: '#7e22ce', text: '#6b21a8' };
                if (c.includes('transport')) return { bg: '#ecfdf5', border: '#6ee7b7', accent: '#059669', text: '#047857' };
                if (c.includes('program') || c.includes('agency')) return { bg: '#fff7ed', border: '#fdba74', accent: '#ea580c', text: '#c2410c' };
                if (c.includes('website') || c.includes('link')) return { bg: '#f0f9ff', border: '#7dd3fc', accent: '#0284c7', text: '#0369a1' };
                return { bg: '#f8fafc', border: '#cbd5e1', accent: '#475569', text: '#334155' };
              })();
              const statusColors = (() => {
                const s = String(r.status || '').toLowerCase();
                if (/ready|acquired|verified|completed|on file/.test(s)) return { bg: '#dcfce7', border: '#86efac', text: '#15803d' };
                if (/progress|ordered|scheduled/.test(s)) return { bg: '#dbeafe', border: '#93c5fd', text: '#1d4ed8' };
                if (/blocked|missing|unavailable/.test(s)) return { bg: '#fee2e2', border: '#fca5a5', text: '#b91c1c' };
                return { bg: '#fef3c7', border: '#fcd34d', text: '#92400e' };
              })();
              const isTechOwner = String(r.assignedTo || '').toLowerCase() === 'technician' || ownerLabel.toLowerCase().includes('jonathan');
              const ownerColors = isTechOwner
                ? { bg: '#ffedd5', border: '#fdba74', text: '#9a3412' }
                : { bg: '#d1fae5', border: '#6ee7b7', text: '#065f46' };
              const atts = Array.isArray(r.attachments) ? r.attachments : [];

              return `
                <div class="res-checklist-card" style="background:${catPalette.bg}; border-color:${catPalette.border}; border-left-color:${catPalette.accent};">
                  <div class="res-card-head">
                    <span class="obj-code" style="background:${catPalette.accent};">${escapeHtml(r.code)}</span>
                    <span class="res-card-title">${escapeHtml(r.name)}</span>
                  </div>
                  <div class="res-tag-strip">
                    <span class="res-tag" style="background:#ffffff; border-color:${catPalette.border}; color:${catPalette.text};">
                      Category: ${escapeHtml(r.category || 'Other')}
                    </span>
                    <span class="res-tag" style="background:${statusColors.bg}; border-color:${statusColors.border}; color:${statusColors.text};">
                      Status: ${escapeHtml(r.status || 'Needed')}
                    </span>
                    <span class="res-tag" style="background:${ownerColors.bg}; border-color:${ownerColors.border}; color:${ownerColors.text};">
                      Responsible: ${escapeHtml(ownerLabel)}
                    </span>
                    ${
                      linkedCodes.length > 0
                        ? linkedCodes
                            .map(
                              (code) =>
                                `<span class="res-tag" style="background:#e0e7ff; border-color:#a5b4fc; color:#3730a3; font-family:monospace;">For: ${escapeHtml(code)}</span>`
                            )
                            .join('')
                        : `<span class="res-tag" style="background:#f1f5f9; border-color:#cbd5e1; color:#475569;">Scope: General</span>`
                    }
                  </div>
                  ${
                    r.contactOrLocation
                      ? `<div class="res-card-detail">
                          <strong>Where / Contact:</strong> ${
                            isUrl
                              ? `<a href="${escapeHtml(r.contactOrLocation)}" target="_blank" rel="noreferrer" class="res-card-link">${escapeHtml(r.contactOrLocation)} ↗</a>`
                              : escapeHtml(r.contactOrLocation)
                          }
                        </div>`
                      : ''
                  }
                  ${r.notes ? `<div class="res-card-detail">${escapeHtml(r.notes)}</div>` : ''}
                  ${
                    atts.length > 0
                      ? `<div class="res-att-row">
                          ${atts
                            .map((att) => {
                              const docTitle = formatDocumentTitle(att.fileName || att.name || 'File');
                              return att.url
                                ? `<a href="${escapeHtml(att.url)}" target="_blank" rel="noreferrer" class="res-att-pill" title="${escapeHtml(att.fileName || docTitle)}">📎 ${escapeHtml(docTitle)} ↗</a>`
                                : `<span class="res-att-pill">📎 ${escapeHtml(docTitle)}</span>`;
                            })
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>`
      : '<p style="font-size:13px; color:#64748b;">No required resources listed.</p>'
  }

  <div class="signoff">
    ${renderBusinessRepSignatureHtml({
      formType: 'action-plan',
      ticket,
      signatureOverride,
      sectionLabel: 'Prepared By',
      documentRef: meta.ticketCode,
      documentTitle: 'Action Plan & Step-by-Step Guide',
      dateDisplay: today,
    })}
    ${renderClientDigitalSignatureHtml(ticket, {
      sectionLabel: 'Client Authorization & Digital Signature',
      emptyLineLabel: 'Reviewed / Date: ________',
      documentRef: meta.ticketCode,
      documentTitle: 'Action Plan & Step-by-Step Guide',
    })}
  </div>

  <div class="footer">
    6th Sense Personal • Confluence, PA • (724) 780-3223 • 6th-sense-personal.vercel.app
  </div>

  ${autoPrint !== false ? '<script>window.print();</script>' : ''}
</body>
</html>`;
  return html;
}

export function generateConsultingActionPlanPrint(
  ticket,
  rawObjectives = [],
  rawResources = [],
  options = {}
) {
  const html = buildConsultingActionPlanHtml(ticket, rawObjectives, rawResources, {
    ...(options || {}),
    autoPrint: true,
  });
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}
