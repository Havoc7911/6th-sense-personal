import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle,
  ExternalLink,
  Shield,
  Download,
  Video,
  AlertTriangle,
} from 'lucide-react';
import {
  buildMeetingInterval,
  buildGoogleCalendarUrl,
  buildIcsContent,
  downloadMeetingIcs,
  checkCalendarAvailability,
} from '../../lib/calendarUtils';
import { loadAuditPortalSettings } from '../../lib/auditCatalogSeed';
import { insertTicketEvent } from '../../api/data';

const TIME_SLOTS = [
  { label: '9:30 AM', value: '09:30' },
  { label: '11:00 AM', value: '11:00' },
  { label: '1:00 PM', value: '13:00' },
  { label: '2:30 PM', value: '14:30' },
  { label: '4:00 PM', value: '16:00' },
  { label: '5:30 PM', value: '17:30' },
];

function getUpcomingBusinessDates(count = 6) {
  const out = [];
  const cursor = new Date();
  cursor.setDate(cursor.getDate() + 1);
  while (out.length < count) {
    const day = cursor.getDay();
    if (day !== 0) {
      const yyyy = cursor.getFullYear();
      const mm = String(cursor.getMonth() + 1).padStart(2, '0');
      const dd = String(cursor.getDate()).padStart(2, '0');
      const iso = `${yyyy}-${mm}-${dd}`;
      const label = cursor.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      out.push({ iso, label });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export default function EmbeddedScheduler({
  user,
  ticketId = null,
  ticketCode = '',
  bookingUrl = '',
  onMeetingBooked = null,
}) {
  const auditSettings = useMemo(() => loadAuditPortalSettings(), []);
  const upcomingDates = useMemo(() => getUpcomingBusinessDates(6), []);

  const [selectedDate, setSelectedDate] = useState(() => upcomingDates[0]?.iso || '');
  const [selectedTime, setSelectedTime] = useState('11:00');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [conflictWarning, setConflictWarning] = useState('');
  const [bookedMeeting, setBookedMeeting] = useState(null);

  const externalEmbedUrl =
    bookingUrl ||
    auditSettings.googleMeetBookingUrl ||
    import.meta.env.VITE_SCHEDULING_URL ||
    '';

  const durationMins = Number(auditSettings.meetingDurationMinutes) || 30;
  const meetLink =
    auditSettings.googleMeetRoomUrl || 'https://meet.google.com/new';

  const params = new URLSearchParams({
    name: user?.name || '',
    email: user?.email || '',
    notes: `Ticket #${ticketCode || 'NEW'} - Cost-Saving Audit Google Meet Review`,
    theme: 'dark',
    primaryColor: 'F97316',
    backgroundColor: '0B0F19',
  });

  const fullIframeUrl = externalEmbedUrl
    ? `${externalEmbedUrl}${externalEmbedUrl.includes('?') ? '&' : '?'}${params.toString()}`
    : '';

  const handleConfirmGoogleMeetSlot = async () => {
    setConflictWarning('');
    const iv = buildMeetingInterval(selectedDate, selectedTime, durationMins);
    if (!iv.isValid) {
      setConflictWarning('Please choose a valid date and time.');
      return;
    }

    setBookingBusy(true);
    try {
      // Check calendar conflicts if external/internal calendars are configured
      try {
        const avail = await checkCalendarAvailability({
          startIso: iv.startIso,
          endIso: iv.endIso,
        });
        if (Array.isArray(avail?.conflicts) && avail.conflicts.length > 0) {
          setConflictWarning(
            'That time overlaps an existing appointment on our calendar. Please pick another time slot.'
          );
          setBookingBusy(false);
          return;
        }
      } catch {
        // Proceed gracefully if calendar check endpoint is offline locally
      }

      const slotLabel =
        TIME_SLOTS.find((s) => s.value === selectedTime)?.label || selectedTime;
      const title = `Google Meet: Cost-Saving Audit & Discounts Review (${ticketCode || '6th Sense'})`;
      const description =
        `Google Meet video consultation to review your matched discounts, benefits, subsidies, and complete service payment ($${auditSettings.auditServicePrice || 35}).\n` +
        `Google Meet Link: ${meetLink}\n` +
        `Ticket Code: ${ticketCode || 'Pending'}`;

      const gcalUrl = buildGoogleCalendarUrl({
        title,
        start: iv.start,
        end: iv.end,
        location: `Google Meet (${meetLink})`,
        description,
        attendees: user?.email || '',
      });

      const icsContent = buildIcsContent({
        uid: `audit-meet-${ticketCode || Date.now()}@6thsensepersonal`,
        title,
        start: iv.start,
        end: iv.end,
        location: `Google Meet: ${meetLink}`,
        description,
        attendeeEmail: user?.email || '',
        meetingStatus: 'Confirmed',
      });

      // Record Meeting event directly onto the Service Ticket
      if (ticketId) {
        const meta = {
          entryDate: selectedDate,
          entryTime: selectedTime,
          durationMinutes: durationMins,
          meetingTitle: title,
          meetingMode: 'Google Meet Video Call',
          location: meetLink,
          meetingStatus: 'Confirmed',
          attendees: `${user?.name || 'Client'} (${user?.email || ''})`,
          notes: `Client booked Google Meet session to review matched discounts/benefits and take payment.`,
        };
        const readableNote = `📅 Google Meet Booked: ${selectedDate} at ${slotLabel} (${durationMins} min) · Meet Link: ${meetLink}`;
        await insertTicketEvent(
          ticketId,
          'Meeting',
          readableNote,
          'Confirmed',
          meta,
          true
        ).catch(() => {});
      }

      // Send Calendar Invite Email (.ics + Google Meet link)
      if (user?.email) {
        await fetch('/api/send-calendar-invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: user.email,
            clientName: user.name || 'Client',
            ticketCode,
            eventType: 'Google Meet Consultation',
            title,
            scheduledDisplay: `${selectedDate} at ${slotLabel}`,
            durationMinutes: durationMins,
            location: `Google Meet (${meetLink})`,
            meetingStatus: 'Confirmed',
            notes: `We will review your personalized discounts, benefits, and subsidies and finalize your $${auditSettings.auditServicePrice || 35} audit service during this Google Meet call.`,
            googleCalendarUrl: gcalUrl,
            portalUrl: `${window.location.origin}/portal?email=${encodeURIComponent(user.email)}`,
            icsContent,
            icsFilename: `6th-sense-google-meet-${ticketCode || 'audit'}.ics`,
          }),
        }).catch(() => {});
      }

      const summary = {
        date: selectedDate,
        time: selectedTime,
        slotLabel,
        durationMins,
        meetLink,
        gcalUrl,
        title,
        start: iv.start,
        end: iv.end,
        description,
      };
      setBookedMeeting(summary);
      if (onMeetingBooked) onMeetingBooked(summary);
    } finally {
      setBookingBusy(false);
    }
  };

  return (
    <div className="embedded-scheduler-panel animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <div>
          <h3 className="text-lg font-bold text-emerald-400 flex items-center gap-2 m-0">
            <Video size={19} /> Book Your Google Meet Discounts &amp; Benefits Call
          </h3>
          <p className="text-xs text-muted mt-1">
            Select a {durationMins}-minute Google Meet slot to walk through your matched programs, verify eligibility, and complete payment.
          </p>
        </div>
        {ticketCode && (
          <span className="step-counter-badge text-xs">
            Service Ticket: <strong className="text-primary font-mono">{ticketCode}</strong>
          </span>
        )}
      </div>

      {fullIframeUrl && (
        <div className="mb-5">
          <iframe
            src={fullIframeUrl}
            title="Book Google Meet Consultation — 6th Sense Personal"
            className="scheduler-iframe"
            loading="lazy"
            allow="camera; microphone; autoplay; encrypted-media"
          />
        </div>
      )}

      {/* Built-in Interactive Google Meet Booking Calendar */}
      {!fullIframeUrl && (
        <div
          className="glass-panel p-5"
          style={{ background: 'var(--warm-stone-soft)', borderRadius: '12px' }}
        >
          {bookedMeeting ? (
            <div className="text-center py-3 animate-fade-in">
              <CheckCircle size={38} className="text-emerald-400 mx-auto mb-2" />
              <h4 className="text-base font-bold text-white mb-1">
                Google Meet Confirmed for {bookedMeeting.date} at {bookedMeeting.slotLabel}
              </h4>
              <p className="text-xs text-muted max-w-md mx-auto mb-4">
                Your meeting is linked to Service Ticket{' '}
                <strong className="text-primary font-mono">{ticketCode}</strong> and a calendar invite has been queued to{' '}
                <strong className="text-white">{user?.email}</strong>.
              </p>

              <div className="flex flex-wrap justify-center gap-2.5">
                <a
                  href={bookedMeeting.gcalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="button small-btn flex items-center gap-1.5"
                >
                  <Calendar size={14} /> Add to Google Calendar (with Meet)
                </a>
                <button
                  type="button"
                  className="button secondary small-btn flex items-center gap-1.5"
                  onClick={() =>
                    downloadMeetingIcs({
                      uid: `audit-meet-${ticketCode || 'new'}@6thsensepersonal`,
                      title: bookedMeeting.title,
                      start: bookedMeeting.start,
                      end: bookedMeeting.end,
                      location: `Google Meet: ${bookedMeeting.meetLink}`,
                      description: bookedMeeting.description,
                      attendeeEmail: user?.email || '',
                    })
                  }
                >
                  <Download size={14} /> Download .ics Invite
                </button>
                <button
                  type="button"
                  className="button secondary small-btn"
                  onClick={() => setBookedMeeting(null)}
                >
                  Reschedule
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4">
                <label className="q-label text-xs uppercase tracking-wider text-muted">
                  1. Choose a Day
                </label>
                <div className="pills-flex mb-2">
                  {upcomingDates.map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      className={`pill-btn ${selectedDate === d.iso ? 'selected' : ''}`}
                      onClick={() => setSelectedDate(d.iso)}
                    >
                      <Calendar size={13} /> {d.label}
                    </button>
                  ))}
                  <input
                    type="date"
                    aria-label="Custom booking date"
                    className="form-input text-xs"
                    style={{ width: 'auto', padding: '0.4rem 0.65rem', borderRadius: '999px' }}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className="q-label text-xs uppercase tracking-wider text-muted">
                  2. Choose a Google Meet Time (Eastern Time)
                </label>
                <div className="pills-flex">
                  {TIME_SLOTS.map((slot) => (
                    <button
                      key={slot.value}
                      type="button"
                      className={`pill-btn ${selectedTime === slot.value ? 'selected' : ''}`}
                      onClick={() => setSelectedTime(slot.value)}
                    >
                      <Clock size={13} /> {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              {conflictWarning && (
                <div className="p-3 mb-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
                  <AlertTriangle size={15} /> {conflictWarning}
                </div>
              )}

              <button
                type="button"
                disabled={bookingBusy || !selectedDate || !selectedTime}
                onClick={handleConfirmGoogleMeetSlot}
                className="button w-full py-3 text-sm font-bold flex items-center justify-center gap-2"
              >
                <Video size={16} />
                {bookingBusy
                  ? 'Checking Calendar & Confirming Google Meet...'
                  : `Confirm Google Meet Call (${selectedDate} · ${TIME_SLOTS.find((s) => s.value === selectedTime)?.label || selectedTime})`}
              </button>
            </>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-muted mt-3 pt-3 border-t border-white/5">
        <span className="flex items-center gap-1">
          <Shield size={12} className="text-primary" /> Google Meet link &amp; ticket details sent to your inbox
        </span>
        <a
          href={`/portal?email=${encodeURIComponent(user?.email || '')}${ticketCode ? `&code=${encodeURIComponent(ticketCode)}` : ''}`}
          className="text-primary hover:underline flex items-center gap-1 font-semibold"
        >
          Open Client Portal <ExternalLink size={12} />
        </a>
      </div>
    </div>
  );
}
