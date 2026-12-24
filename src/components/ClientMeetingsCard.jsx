import { useState, useMemo } from 'react';
import {
  Calendar, LayoutGrid, List, CalendarDays, ExternalLink, Download,
  ChevronLeft, ChevronRight, MapPin, Clock,
} from 'lucide-react';
import {
  buildMeetingInterval,
  buildGoogleCalendarUrl,
  downloadMeetingIcs,
} from '../lib/calendarUtils';
import {
  formatEntryDateTime,
  deriveCardHeadline,
} from '../lib/serviceLogSchema';
import './PortalComponents.css';

const STORAGE_KEY = '6s_meetings_view_mode';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function normalizeMeeting(ev) {
  const m = ev.metadata || {};
  const resolvedDate = m.entryDate || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[0] : '');
  const resolvedTime = m.entryTime || (m.scheduledDateTime ? String(m.scheduledDateTime).split('T')[1]?.slice(0, 5) : '') || '09:00';
  const iv = buildMeetingInterval(resolvedDate, resolvedTime, m.durationMinutes || 60);
  const title = deriveCardHeadline(ev) || m.meetingTitle || m.topic || `${ev.event_type} Session`;
  const whenText = formatEntryDateTime(resolvedDate, resolvedTime, m.dateTime, ev.created_at);
  const meetStatus = m.meetingStatus || 'Confirmed';
  const gcalUrl = iv.isValid
    ? buildGoogleCalendarUrl({
        title: `${title} (${meetStatus})`,
        start: iv.start,
        end: iv.end,
        location: m.location || '',
        description: m.notes || ev.note || '',
        attendees: m.attendees || '',
      })
    : '';

  const sortKey = resolvedDate ? `${resolvedDate}T${resolvedTime || '00:00'}` : (ev.created_at || '');
  return {
    raw: ev,
    id: ev.id,
    eventType: ev.event_type,
    ticketId: ev._ticketId || ev.ticket_id,
    ticketCode: ev._ticketCode || '',
    ticketTitle: ev._ticketTitle || '',
    resolvedDate,
    resolvedTime,
    durationMinutes: m.durationMinutes || '',
    location: m.location || '',
    notes: m.notes || '',
    attendees: m.attendees || '',
    title,
    whenText: whenText || 'Scheduled',
    meetStatus,
    interval: iv,
    gcalUrl,
    sortKey,
  };
}

function getStatusBadgeClass(status) {
  if (status === 'Confirmed') return 'emerald';
  if (status === 'Canceled' || status === 'Cancelled') return 'danger';
  return 'orange';
}

function getMonthDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ClientMeetingsCard({
  meetings = [],
  title = 'Scheduled Meetings & Consultations',
  showTicketBadge = false,
  onOpenTicket = null,
}) {
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'table' || saved === 'calendar' || saved === 'cards') return saved;
    } catch { /* ignore */ }
    return 'cards';
  });

  const normalized = useMemo(() => {
    return meetings
      .map(normalizeMeeting)
      .sort((a, b) => String(a.sortKey).localeCompare(String(b.sortKey)));
  }, [meetings]);

  const defaultCalendarDate = useMemo(() => {
    const todayKey = getMonthDateKey(new Date());
    const upcoming = normalized.find((m) => m.resolvedDate && m.resolvedDate >= todayKey);
    const firstWithDate = upcoming || normalized.find((m) => m.resolvedDate);
    if (firstWithDate?.resolvedDate) {
      const [y, mo] = firstWithDate.resolvedDate.split('-').map(Number);
      if (y && mo) return new Date(y, mo - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, [normalized]);

  const [calMonth, setCalMonth] = useState(defaultCalendarDate);
  const [selectedDayKey, setSelectedDayKey] = useState(() => {
    const todayKey = getMonthDateKey(new Date());
    const upcoming = normalized.find((m) => m.resolvedDate && m.resolvedDate >= todayKey);
    return upcoming?.resolvedDate || normalized[0]?.resolvedDate || todayKey;
  });

  const changeViewMode = (mode) => {
    setViewMode(mode);
    try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* ignore */ }
  };

  const meetingsByDate = useMemo(() => {
    const map = {};
    normalized.forEach((item) => {
      if (!item.resolvedDate) return;
      if (!map[item.resolvedDate]) map[item.resolvedDate] = [];
      map[item.resolvedDate].push(item);
    });
    return map;
  }, [normalized]);

  const calendarCells = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstDayWeekday; i += 1) {
      cells.push({ empty: true, key: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        empty: false,
        day: d,
        key: dateKey,
        items: meetingsByDate[dateKey] || [],
      });
    }
    return cells;
  }, [calMonth, meetingsByDate]);

  const todayKey = getMonthDateKey(new Date());
  const selectedDayMeetings = meetingsByDate[selectedDayKey] || [];
  const monthLabel = calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const renderMeetingActions = (item, compact = false) => {
    if (!item.interval.isValid) return null;
    return (
      <div className="flex gap-2 flex-wrap" style={{ marginTop: compact ? 0 : '0.75rem' }}>
        <a
          href={item.gcalUrl}
          target="_blank"
          rel="noreferrer"
          className="button secondary small-btn"
          style={{ textDecoration: 'none', fontSize: compact ? '0.7rem' : '0.74rem', padding: compact ? '0.28rem 0.55rem' : '0.35rem 0.68rem' }}
        >
          <ExternalLink size={11} /> {compact ? 'Google Cal' : 'Add to Google Calendar'}
        </a>
        <button
          type="button"
          className="button secondary small-btn"
          style={{ fontSize: compact ? '0.7rem' : '0.74rem', padding: compact ? '0.28rem 0.55rem' : '0.35rem 0.68rem' }}
          onClick={() =>
            downloadMeetingIcs({
              uid: `${String(item.eventType).toLowerCase()}-${item.id}@6thsensepersonal`,
              title: item.title,
              start: item.interval.start,
              end: item.interval.end,
              location: item.location,
              description: item.notes || item.raw.note || '',
              attendees: item.attendees,
              meetingStatus: item.meetStatus,
            })
          }
        >
          <Download size={11} /> {compact ? '.ics' : 'Download .ics'}
        </button>
      </div>
    );
  };

  const renderMeetingCard = (item) => (
    <div key={item.id} className="client-meeting-card">
      <div className="flex justify-between items-center gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="dev-badge blue" style={{ fontSize: '0.68rem' }}>{item.eventType}</span>
          {showTicketBadge && item.ticketCode && (
            <button
              type="button"
              className="dev-badge"
              style={{ fontSize: '0.68rem', cursor: onOpenTicket ? 'pointer' : 'default', fontFamily: 'var(--font-mono)' }}
              onClick={() => onOpenTicket && item.ticketId && onOpenTicket(item.ticketId)}
              title={item.ticketTitle ? `Open ${item.ticketCode}: ${item.ticketTitle}` : `Open ${item.ticketCode}`}
            >
              {item.ticketCode}
            </button>
          )}
        </div>
        <span className={`dev-badge ${getStatusBadgeClass(item.meetStatus)}`} style={{ fontSize: '0.68rem' }}>
          {item.meetStatus}
        </span>
      </div>
      <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#F8FAFC' }}>{item.title}</div>
      <div className="text-xs text-muted mt-1 flex items-center gap-1.5 flex-wrap">
        <Clock size={11} />
        <span>{item.whenText}{item.durationMinutes ? ` · ${item.durationMinutes} mins` : ''}</span>
      </div>
      {item.location && (
        <div className="text-xs mt-1 flex items-center gap-1.5" style={{ color: '#94A3B8' }}>
          <MapPin size={11} />
          <span>{item.location}</span>
        </div>
      )}
      {item.notes && (
        <div className="text-xs text-muted mt-2" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
          {item.notes}
        </div>
      )}
      {renderMeetingActions(item)}
    </div>
  );

  return (
    <div className="p-6 glass-panel client-meetings-panel" style={{ borderRadius: '12px' }}>
      <div className="client-panel-header-row" style={{ marginBottom: '1rem' }}>
        <h3 className="flex items-center gap-2 text-lg font-semibold m-0">
          <Calendar size={20} style={{ color: '#60A5FA' }} /> {title}
          {normalized.length > 0 && (
            <span className="dev-badge blue" style={{ fontSize: '0.7rem' }}>{normalized.length}</span>
          )}
        </h3>

        <div className="client-view-toggle" role="group" aria-label="Schedule layout mode">
          <button
            type="button"
            className={`client-view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
            onClick={() => changeViewMode('cards')}
          >
            <LayoutGrid size={13} /> Cards
          </button>
          <button
            type="button"
            className={`client-view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => changeViewMode('table')}
          >
            <List size={13} /> List / Table
          </button>
          <button
            type="button"
            className={`client-view-toggle-btn ${viewMode === 'calendar' ? 'active' : ''}`}
            onClick={() => changeViewMode('calendar')}
          >
            <CalendarDays size={13} /> Calendar
          </button>
        </div>
      </div>

      {normalized.length === 0 && viewMode !== 'calendar' ? (
        <p className="text-muted text-sm" style={{ margin: 0 }}>
          No consultations or meetings scheduled yet.
        </p>
      ) : viewMode === 'cards' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(265px, 1fr))', gap: '0.85rem' }}>
          {normalized.map(renderMeetingCard)}
        </div>
      ) : viewMode === 'table' ? (
        <div className="dev-table-wrap">
          <table className="dev-spec-table">
            <thead>
              <tr>
                <th>Date &amp; Time</th>
                <th>Meeting / Consultation</th>
                <th>Status</th>
                <th>Location / Details</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {normalized.map((item) => (
                <tr key={item.id}>
                  <td className="monospace" style={{ fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                    <div>{item.whenText}</div>
                    {item.durationMinutes && <div className="text-muted">{item.durationMinutes} mins</div>}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#F8FAFC' }}>{item.title}</div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="dev-badge blue" style={{ fontSize: '0.65rem' }}>{item.eventType}</span>
                      {showTicketBadge && item.ticketCode && (
                        <button
                          type="button"
                          className="dev-badge"
                          style={{ fontSize: '0.65rem', cursor: onOpenTicket ? 'pointer' : 'default', fontFamily: 'var(--font-mono)' }}
                          onClick={() => onOpenTicket && item.ticketId && onOpenTicket(item.ticketId)}
                        >
                          {item.ticketCode}
                        </button>
                      )}
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`dev-badge ${getStatusBadgeClass(item.meetStatus)}`} style={{ fontSize: '0.68rem' }}>
                      {item.meetStatus}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.78rem', color: '#CBD5E1', maxWidth: '260px' }}>
                    {item.location && <div style={{ fontWeight: 500 }}>{item.location}</div>}
                    {item.notes && <div className="text-muted text-xs mt-0.5">{item.notes}</div>}
                    {!item.location && !item.notes && <span className="text-muted">—</span>}
                  </td>
                  <td>{renderMeetingActions(item, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="client-cal-wrap">
          <div className="client-cal-toolbar">
            <button
              type="button"
              className="button secondary small-btn"
              style={{ padding: '0.32rem 0.6rem' }}
              onClick={() => setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={15} />
            </button>
            <strong className="client-cal-month-label">{monthLabel}</strong>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="slog-mini-btn"
                onClick={() => {
                  const now = new Date();
                  setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDayKey(getMonthDateKey(now));
                }}
              >
                Today
              </button>
              <button
                type="button"
                className="button secondary small-btn"
                style={{ padding: '0.32rem 0.6rem' }}
                onClick={() => setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                aria-label="Next month"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="client-cal-grid">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="client-cal-weekday">{wd}</div>
            ))}
            {calendarCells.map((cell) => {
              if (cell.empty) {
                return <div key={cell.key} className="client-cal-cell empty" />;
              }
              const isSelected = cell.key === selectedDayKey;
              const isToday = cell.key === todayKey;
              const hasEvents = cell.items.length > 0;
              return (
                <button
                  key={cell.key}
                  type="button"
                  className={`client-cal-cell ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${hasEvents ? 'has-events' : ''}`}
                  onClick={() => setSelectedDayKey(cell.key)}
                >
                  <span className="client-cal-day-num">{cell.day}</span>
                  {hasEvents && (
                    <div className="client-cal-events-dots">
                      {cell.items.slice(0, 2).map((ev) => (
                        <span
                          key={ev.id}
                          className={`client-cal-event-pill ${getStatusBadgeClass(ev.meetStatus)}`}
                          title={ev.title}
                        >
                          {ev.resolvedTime ? `${ev.resolvedTime} ` : ''}{ev.title}
                        </span>
                      ))}
                      {cell.items.length > 2 && (
                        <span className="client-cal-more">+{cell.items.length - 2} more</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="client-cal-selected-panel">
            <div className="client-cal-selected-header">
              <span>
                Sessions on{' '}
                <strong>
                  {selectedDayKey
                    ? new Date(`${selectedDayKey}T12:00:00`).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'Selected Day'}
                </strong>
              </span>
              <span className="dev-badge blue" style={{ fontSize: '0.68rem' }}>
                {selectedDayMeetings.length} scheduled
              </span>
            </div>
            {selectedDayMeetings.length === 0 ? (
              <p className="text-muted text-xs" style={{ margin: '0.5rem 0 0' }}>
                No meetings or consultations scheduled on this date. Select a highlighted date to view details.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
                {selectedDayMeetings.map(renderMeetingCard)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
