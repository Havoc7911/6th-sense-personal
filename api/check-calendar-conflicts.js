/**
 * Vercel Serverless Function: /api/check-calendar-conflicts
 * Checks availability & schedule conflicts against:
 *  - Google Workspace (ICS feed URL)
 *  - Samsung Calendar (synced ICS feed URL)
 *  - Nextcloud (CalDAV REPORT or ICS feed URL)
 */

function unfoldIcsLines(icsText = '') {
  return String(icsText || '')
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '')
    .split(/\r?\n/);
}

function unescapeIcsText(val = '') {
  return String(val)
    .replace(/\\n/gi, '\n')
    .replace(/\\;/g, ';')
    .replace(/\\,/g, ',')
    .replace(/\\\\/g, '\\');
}

function parseIcsTimestamp(rawVal, params = '') {
  const val = String(rawVal || '').trim();
  if (!val) return null;

  // All-day YYYYMMDD
  const dateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly && (params.includes('VALUE=DATE') || val.length === 8)) {
    const d = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 0, 0, 0, 0);
    return { date: d, allDay: true };
  }

  // DateTime YYYYMMDDTHHMMSS(Z)
  const dt = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i);
  if (dt) {
    const y = Number(dt[1]);
    const mo = Number(dt[2]) - 1;
    const da = Number(dt[3]);
    const hh = Number(dt[4]);
    const mm = Number(dt[5]);
    const ss = Number(dt[6]);
    const isUtc = Boolean(dt[7]);
    const d = isUtc
      ? new Date(Date.UTC(y, mo, da, hh, mm, ss))
      : new Date(y, mo, da, hh, mm, ss);
    return { date: d, allDay: false };
  }

  const fallback = new Date(val);
  if (!Number.isNaN(fallback.getTime())) {
    return { date: fallback, allDay: false };
  }
  return null;
}

function parseIcsDurationMs(durStr = '') {
  const m = String(durStr || '').match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!m) return 60 * 60 * 1000;
  const weeks = Number(m[1] || 0);
  const days = Number(m[2] || 0);
  const hours = Number(m[3] || 0);
  const mins = Number(m[4] || 0);
  const secs = Number(m[5] || 0);
  return ((((weeks * 7 + days) * 24 + hours) * 60 + mins) * 60 + secs) * 1000;
}

export function parseIcsEvents(icsText = '', windowStart = null, windowEnd = null) {
  const lines = unfoldIcsLines(icsText);
  const events = [];
  let cur = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      cur = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (cur && cur.dtstart) {
        events.push(cur);
      }
      cur = null;
      continue;
    }
    if (!cur) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const left = line.slice(0, colonIdx);
    const val = line.slice(colonIdx + 1);
    const [propName, ...paramParts] = left.split(';');
    const prop = propName.toUpperCase();
    const params = paramParts.join(';').toUpperCase();

    if (prop === 'DTSTART') cur.dtstart = parseIcsTimestamp(val, params);
    else if (prop === 'DTEND') cur.dtend = parseIcsTimestamp(val, params);
    else if (prop === 'DURATION') cur.duration = val;
    else if (prop === 'SUMMARY') cur.summary = unescapeIcsText(val);
    else if (prop === 'LOCATION') cur.location = unescapeIcsText(val);
    else if (prop === 'STATUS') cur.status = val.trim().toUpperCase();
    else if (prop === 'RRULE') cur.rrule = val.trim().toUpperCase();
  }

  const expanded = [];
  const wStart = windowStart ? new Date(windowStart) : null;
  const wEnd = windowEnd ? new Date(windowEnd) : null;

  for (const ev of events) {
    if (ev.status === 'CANCELLED') continue;
    const startDate = ev.dtstart?.date;
    if (!startDate || Number.isNaN(startDate.getTime())) continue;

    let endDate = ev.dtend?.date;
    if (!endDate || Number.isNaN(endDate.getTime())) {
      const durMs = ev.duration
        ? parseIcsDurationMs(ev.duration)
        : (ev.dtstart.allDay ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000);
      endDate = new Date(startDate.getTime() + durMs);
    }

    const baseDuration = Math.max(60 * 1000, endDate.getTime() - startDate.getTime());

    if (!ev.rrule || !wStart || !wEnd) {
      expanded.push({
        summary: ev.summary || 'Busy',
        location: ev.location || '',
        start: startDate,
        end: endDate,
        allDay: Boolean(ev.dtstart?.allDay),
      });
      continue;
    }

    // Basic RRULE expansion (DAILY / WEEKLY) within window
    const freqMatch = ev.rrule.match(/FREQ=(DAILY|WEEKLY)/);
    const intervalMatch = ev.rrule.match(/INTERVAL=(\d+)/);
    const untilMatch = ev.rrule.match(/UNTIL=([0-9TZ]+)/);
    const countMatch = ev.rrule.match(/COUNT=(\d+)/);

    if (!freqMatch) {
      expanded.push({
        summary: ev.summary || 'Busy',
        location: ev.location || '',
        start: startDate,
        end: endDate,
        allDay: Boolean(ev.dtstart?.allDay),
      });
      continue;
    }

    const freq = freqMatch[1];
    const stepDays = (freq === 'WEEKLY' ? 7 : 1) * (intervalMatch ? Math.max(1, Number(intervalMatch[1])) : 1);
    const untilDate = untilMatch ? parseIcsTimestamp(untilMatch[1])?.date : null;
    const maxCount = countMatch ? Number(countMatch[1]) : 500;

    let cursor = new Date(startDate.getTime());
    let iter = 0;
    while (iter < maxCount && cursor <= wEnd && (!untilDate || cursor <= untilDate)) {
      const occEnd = new Date(cursor.getTime() + baseDuration);
      if (occEnd >= wStart) {
        expanded.push({
          summary: ev.summary || 'Busy',
          location: ev.location || '',
          start: new Date(cursor.getTime()),
          end: occEnd,
          allDay: Boolean(ev.dtstart?.allDay),
        });
      }
      cursor = new Date(cursor.getTime() + stepDays * 24 * 60 * 60 * 1000);
      iter += 1;
    }
  }

  return expanded;
}

export function findOverlappingEvents(events = [], targetStart, targetEnd, providerLabel = '') {
  const s = new Date(targetStart);
  const e = new Date(targetEnd);
  return events
    .filter((ev) => ev.start < e && ev.end > s)
    .map((ev) => ({
      provider: providerLabel,
      summary: ev.summary || 'Busy',
      location: ev.location || '',
      start: ev.start.toISOString(),
      end: ev.end.toISOString(),
      allDay: Boolean(ev.allDay),
    }));
}

async function fetchIcsFeed(url, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ICS feed`);
  }
  return res.text();
}

async function fetchNextcloudEvents({ caldavUrl, username, appPassword, icsUrl }, windowStart, windowEnd) {
  if (caldavUrl && username && appPassword) {
    const startUtc = new Date(windowStart).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const endUtc = new Date(windowEnd).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const body = `<?xml version="1.0" encoding="utf-8" ?>
<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:prop>
    <D:getetag/>
    <C:calendar-data/>
  </D:prop>
  <C:filter>
    <C:comp-filter name="VCALENDAR">
      <C:comp-filter name="VEVENT">
        <C:time-range start="${startUtc}" end="${endUtc}"/>
      </C:comp-filter>
    </C:comp-filter>
  </C:filter>
</C:calendar-query>`;
    const auth = Buffer.from(`${username}:${appPassword}`).toString('base64');
    const res = await fetch(caldavUrl, {
      method: 'REPORT',
      headers: {
        Authorization: `Basic ${auth}`,
        Depth: '1',
        'Content-Type': 'application/xml; charset=utf-8',
      },
      body,
    });
    if (!res.ok) {
      throw new Error(`Nextcloud CalDAV HTTP ${res.status}`);
    }
    const xml = await res.text();
    const calDataMatches = [...xml.matchAll(/<[\w:]*calendar-data[^>]*>([\s\S]*?)<\/[\w:]*calendar-data>/gi)];
    const events = [];
    for (const m of calDataMatches) {
      const decoded = m[1]
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
      events.push(...parseIcsEvents(decoded, windowStart, windowEnd));
    }
    return events;
  }

  if (icsUrl) {
    const text = await fetchIcsFeed(icsUrl);
    return parseIcsEvents(text, windowStart, windowEnd);
  }

  return null;
}

function suggestAlternativeSlots(targetStart, durationMs, allEvents = []) {
  const dayStart = new Date(targetStart);
  dayStart.setHours(9, 0, 0, 0);
  const dayEnd = new Date(targetStart);
  dayEnd.setHours(18, 0, 0, 0);

  const suggestions = [];
  const stepMs = 30 * 60 * 1000;
  for (let t = dayStart.getTime(); t + durationMs <= dayEnd.getTime(); t += stepMs) {
    const slotStart = new Date(t);
    const slotEnd = new Date(t + durationMs);
    const busy = allEvents.some((ev) => ev.start < slotEnd && ev.end > slotStart);
    if (!busy) {
      suggestions.push({
        startIso: slotStart.toISOString(),
        endIso: slotEnd.toISOString(),
        time24: `${String(slotStart.getHours()).padStart(2, '0')}:${String(slotStart.getMinutes()).padStart(2, '0')}`,
        label: slotStart.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      });
      if (suggestions.length >= 3) break;
    }
  }
  return suggestions;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { startIso, endIso, sources = {} } = req.body || {};
    const targetStart = new Date(startIso);
    const targetEnd = new Date(endIso);
    if (Number.isNaN(targetStart.getTime()) || Number.isNaN(targetEnd.getTime())) {
      return res.status(400).json({ error: 'Valid startIso and endIso are required.' });
    }

    const dayWindowStart = new Date(targetStart);
    dayWindowStart.setHours(0, 0, 0, 0);
    const dayWindowEnd = new Date(targetStart);
    dayWindowEnd.setHours(23, 59, 59, 999);

    const googleUrl = sources?.googleWorkspace?.icsUrl || process.env.GOOGLE_WORKSPACE_ICS_URL || '';
    const samsungUrl = sources?.samsungCalendar?.icsUrl || process.env.SAMSUNG_CALENDAR_ICS_URL || '';
    const ncCfg = {
      caldavUrl: sources?.nextcloud?.caldavUrl || process.env.NEXTCLOUD_CALDAV_URL || '',
      username: sources?.nextcloud?.username || process.env.NEXTCLOUD_USERNAME || '',
      appPassword: sources?.nextcloud?.appPassword || process.env.NEXTCLOUD_APP_PASSWORD || '',
      icsUrl: sources?.nextcloud?.icsUrl || process.env.NEXTCLOUD_ICS_URL || '',
    };

    const providers = {
      googleWorkspace: { label: 'Google Workspace', status: 'unconfigured', conflictCount: 0 },
      samsungCalendar: { label: 'Samsung Calendar', status: 'unconfigured', conflictCount: 0 },
      nextcloud: { label: 'Nextcloud', status: 'unconfigured', conflictCount: 0 },
    };
    const allConflicts = [];
    const allDayEvents = [];

    // 1. Google Workspace
    if (googleUrl && (sources?.googleWorkspace?.enabled !== false || process.env.GOOGLE_WORKSPACE_ICS_URL)) {
      try {
        const icsText = await fetchIcsFeed(googleUrl);
        const events = parseIcsEvents(icsText, dayWindowStart, dayWindowEnd);
        allDayEvents.push(...events);
        const conflicts = findOverlappingEvents(events, targetStart, targetEnd, 'Google Workspace');
        allConflicts.push(...conflicts);
        providers.googleWorkspace.status = conflicts.length > 0 ? 'conflict' : 'clear';
        providers.googleWorkspace.conflictCount = conflicts.length;
      } catch (err) {
        providers.googleWorkspace.status = 'error';
        providers.googleWorkspace.message = err.message;
      }
    }

    // 2. Samsung Calendar
    if (samsungUrl && (sources?.samsungCalendar?.enabled !== false || process.env.SAMSUNG_CALENDAR_ICS_URL)) {
      try {
        const icsText = await fetchIcsFeed(samsungUrl);
        const events = parseIcsEvents(icsText, dayWindowStart, dayWindowEnd);
        allDayEvents.push(...events);
        const conflicts = findOverlappingEvents(events, targetStart, targetEnd, 'Samsung Calendar');
        allConflicts.push(...conflicts);
        providers.samsungCalendar.status = conflicts.length > 0 ? 'conflict' : 'clear';
        providers.samsungCalendar.conflictCount = conflicts.length;
      } catch (err) {
        providers.samsungCalendar.status = 'error';
        providers.samsungCalendar.message = err.message;
      }
    }

    // 3. Nextcloud
    const hasNcConfig = (ncCfg.caldavUrl && ncCfg.username && ncCfg.appPassword) || ncCfg.icsUrl;
    if (hasNcConfig && (sources?.nextcloud?.enabled !== false || process.env.NEXTCLOUD_CALDAV_URL || process.env.NEXTCLOUD_ICS_URL)) {
      try {
        const events = await fetchNextcloudEvents(ncCfg, dayWindowStart, dayWindowEnd);
        if (events) {
          allDayEvents.push(...events);
          const conflicts = findOverlappingEvents(events, targetStart, targetEnd, 'Nextcloud');
          allConflicts.push(...conflicts);
          providers.nextcloud.status = conflicts.length > 0 ? 'conflict' : 'clear';
          providers.nextcloud.conflictCount = conflicts.length;
        }
      } catch (err) {
        providers.nextcloud.status = 'error';
        providers.nextcloud.message = err.message;
      }
    }

    const durationMs = Math.max(15 * 60 * 1000, targetEnd.getTime() - targetStart.getTime());
    const suggestedSlots = allConflicts.length > 0
      ? suggestAlternativeSlots(targetStart, durationMs, allDayEvents)
      : [];

    return res.status(200).json({
      providers,
      conflicts: allConflicts,
      suggestedSlots,
    });
  } catch (err) {
    console.error('check-calendar-conflicts error:', err);
    return res.status(500).json({ error: err.message || 'Calendar conflict check failed' });
  }
}
