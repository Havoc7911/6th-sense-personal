import { pushSiteSettingToCloud, SETTING_KEYS } from './siteSettingsSync.js';

export const CALENDAR_SETTINGS_KEY = '6s_calendar_settings';

export function getDefaultCalendarSettings() {
  return {
    googleWorkspace: { enabled: false, icsUrl: '' },
    samsungCalendar: { enabled: false, icsUrl: '' },
    nextcloud: {
      enabled: false,
      caldavUrl: '',
      username: '',
      appPassword: '',
      icsUrl: '',
      webUrl: '',
    },
  };
}

export function loadCalendarSettings() {
  const defaults = getDefaultCalendarSettings();
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(CALENDAR_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      googleWorkspace: { ...defaults.googleWorkspace, ...(parsed.googleWorkspace || {}) },
      samsungCalendar: { ...defaults.samsungCalendar, ...(parsed.samsungCalendar || {}) },
      nextcloud: { ...defaults.nextcloud, ...(parsed.nextcloud || {}) },
    };
  } catch {
    return defaults;
  }
}

export function saveCalendarSettings(cfg) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CALENDAR_SETTINGS_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota issues
  }
  pushSiteSettingToCloud(SETTING_KEYS.CALENDAR, cfg, { isPublic: false });
}

export function buildMeetingInterval(entryDate, entryTime = '', durationMinutes = 60) {
  const dateStr = String(entryDate || '').trim();
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return { start: null, end: null, startIso: '', endIso: '', isValid: false };

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  let hours = 9;
  let minutes = 0;
  const timeMatch = String(entryTime || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (timeMatch) {
    hours = Number(timeMatch[1]);
    minutes = Number(timeMatch[2]);
  }

  const dur = Math.max(15, Number(durationMinutes) || 60);
  const start = new Date(year, month, day, hours, minutes, 0, 0);
  if (Number.isNaN(start.getTime())) {
    return { start: null, end: null, startIso: '', endIso: '', isValid: false };
  }
  const end = new Date(start.getTime() + dur * 60 * 1000);
  return {
    start,
    end,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    isValid: true,
    hasExplicitTime: Boolean(timeMatch),
  };
}

function toIcsUtcString(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line) {
  if (line.length <= 75) return line;
  const chunks = [];
  let idx = 0;
  chunks.push(line.slice(0, 75));
  idx = 75;
  while (idx < line.length) {
    chunks.push(` ${line.slice(idx, idx + 74)}`);
    idx += 74;
  }
  return chunks.join('\r\n');
}

export function buildGoogleCalendarUrl({
  title = '6th Sense Personal Consultation',
  start,
  end,
  location = '',
  description = '',
  attendees = '',
}) {
  if (!start || !end) return '';
  const startStr = toIcsUtcString(start);
  const endStr = toIcsUtcString(end);
  const details = [description, attendees ? `Attendees: ${attendees}` : '']
    .filter(Boolean)
    .join('\n\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startStr}/${endStr}`,
    details,
    location: location || '',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsContent({
  uid,
  title = '6th Sense Personal Consultation',
  start,
  end,
  location = '',
  description = '',
  attendees = '',
  attendeeEmail = '',
  meetingStatus = 'Confirmed',
  organizerName = 'Jonathan McCulley',
  organizerEmail = 'jmcc5271@gmail.com',
}) {
  if (!start || !end) return '';
  const safeUid = uid || `6sp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@6thsensepersonal`;
  const dtStamp = toIcsUtcString(new Date());
  const dtStart = toIcsUtcString(start);
  const dtEnd = toIcsUtcString(end);
  const normalizedStatus = String(meetingStatus || 'Confirmed').trim().toLowerCase();
  const icsMethod = normalizedStatus === 'canceled' ? 'CANCEL' : 'PUBLISH';
  const icsStatus =
    normalizedStatus === 'canceled'
      ? 'CANCELLED'
      : normalizedStatus === 'tentative'
        ? 'TENTATIVE'
        : 'CONFIRMED';
  const fullDesc = [description, attendees ? `Attendees: ${attendees}` : '']
    .filter(Boolean)
    .join('\n\n');

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//6th Sense Personal//Service Portal//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${icsMethod}`,
    'BEGIN:VEVENT',
    `UID:${safeUid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(title)}`,
    location ? `LOCATION:${escapeIcsText(location)}` : null,
    fullDesc ? `DESCRIPTION:${escapeIcsText(fullDesc)}` : null,
    organizerEmail ? `ORGANIZER;CN=${escapeIcsText(organizerName)}:mailto:${organizerEmail}` : null,
    attendeeEmail ? `ATTENDEE;RSVP=TRUE;ROLE=REQ-PARTICIPANT:mailto:${attendeeEmail}` : null,
    `STATUS:${icsStatus}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Reminder',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  return rawLines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadMeetingIcs(meetingData) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const ics = buildIcsContent(meetingData);
  if (!ics) return;
  const slug = String(meetingData.title || 'meeting')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'meeting';
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function checkCalendarAvailability({
  startIso,
  endIso,
  excludeEventId = null,
  internalMeetings = [],
}) {
  const targetStart = new Date(startIso);
  const targetEnd = new Date(endIso);
  if (Number.isNaN(targetStart.getTime()) || Number.isNaN(targetEnd.getTime())) {
    throw new Error('Invalid meeting date or time.');
  }

  // 1. Check internal portal meetings across tickets
  const internalConflicts = [];
  (Array.isArray(internalMeetings) ? internalMeetings : []).forEach((ev) => {
    if (excludeEventId && ev.id === excludeEventId) return;
    if (ev.event_type !== 'Meeting' && ev.event_type !== 'Consult') return;
    const m = ev.metadata || {};
    if (m.meetingStatus === 'Canceled') return;
    if (!m.entryDate) return;
    const iv = buildMeetingInterval(m.entryDate, m.entryTime || '09:00', m.durationMinutes || 60);
    if (!iv.isValid) return;
    if (iv.start < targetEnd && iv.end > targetStart) {
      internalConflicts.push({
        provider: 'Portal Meetings',
        summary: m.meetingTitle || m.location || 'Scheduled Ticket Meeting',
        start: iv.startIso,
        end: iv.endIso,
        location: m.location || '',
        ticketCode: ev.ticket_code || '',
      });
    }
  });

  // 2. Check external calendars via /api/check-calendar-conflicts
  let externalData = {
    providers: {
      googleWorkspace: { status: 'unconfigured', label: 'Google Workspace' },
      samsungCalendar: { status: 'unconfigured', label: 'Samsung Calendar' },
      nextcloud: { status: 'unconfigured', label: 'Nextcloud' },
    },
    conflicts: [],
    suggestedSlots: [],
  };

  try {
    const settings = loadCalendarSettings();
    const res = await fetch('/api/check-calendar-conflicts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startIso,
        endIso,
        sources: settings,
      }),
    });
    if (res.ok) {
      externalData = await res.json();
    } else {
      const msg = `Server returned ${res.status}`;
      Object.keys(externalData.providers).forEach((k) => {
        externalData.providers[k].status = 'error';
        externalData.providers[k].message = msg;
      });
    }
  } catch (err) {
    Object.keys(externalData.providers).forEach((k) => {
      externalData.providers[k].status = 'error';
      externalData.providers[k].message = err?.message || 'Calendar check endpoint unavailable locally';
    });
  }

  const allConflicts = [...internalConflicts, ...(externalData.conflicts || [])];

  const providers = {
    portalMeetings: {
      label: 'Portal Meetings',
      status: internalConflicts.length > 0 ? 'conflict' : 'clear',
      conflictCount: internalConflicts.length,
    },
    ...(externalData.providers || {}),
  };

  return {
    providers,
    conflicts: allConflicts,
    suggestedSlots: externalData.suggestedSlots || [],
    checkedAt: new Date().toISOString(),
  };
}
