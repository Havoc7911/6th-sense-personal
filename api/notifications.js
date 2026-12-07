import notifyTech from './_handlers/notify-tech.js';
import sendAssignmentNotification from './_handlers/send-assignment-notification.js';
import sendAuditConfirmation from './_handlers/send-audit-confirmation.js';
import sendCalendarInvite from './_handlers/send-calendar-invite.js';
import sendSignedDocuments from './_handlers/send-signed-documents.js';

const HANDLERS = {
  'notify-tech': notifyTech,
  'send-assignment-notification': sendAssignmentNotification,
  'send-audit-confirmation': sendAuditConfirmation,
  'send-calendar-invite': sendCalendarInvite,
  'send-signed-documents': sendSignedDocuments,
};

export default async function handler(req, res) {
  const action = String(
    req.query?.action ||
      new URL(req.url || '/', 'http://localhost').searchParams.get('action') ||
      ''
  ).trim();
  const target = HANDLERS[action];
  if (!target) {
    return res.status(404).json({ error: `Unknown notification action: ${action || '(none)'}` });
  }
  return target(req, res);
}
