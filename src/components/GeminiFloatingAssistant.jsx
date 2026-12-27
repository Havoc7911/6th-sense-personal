import { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';
import GeminiAssistantPanel, { GeminiSparkleIcon } from './GeminiAssistantPanel';
import './GeminiFloatingAssistant.css';

export default function GeminiFloatingAssistant({
  tickets = [],
  selectedTicket = null,
  activeView = 'tickets',
  messages = null,
  onMessagesChange = null,
  onDataMutated = null,
  onOpenFullView = null,
}) {
  const [open, setOpen] = useState(false);
  const [docked, setDocked] = useState(false);
  const [assistantStatus, setAssistantStatus] = useState({
    sending: false,
    hasGeminiKey: null,
  });
  const drawerRef = useRef(null);

  const handleStatusChange = useCallback((status) => {
    setAssistantStatus((prev) => {
      if (prev.sending === status.sending && prev.hasGeminiKey === status.hasGeminiKey) {
        return prev;
      }
      return status;
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Alt + G toggles Gemini assistant anywhere in the Tech Portal
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }
      // Escape closes drawer if open and focus is inside or no modal overlay is active
      if (e.key === 'Escape' && open) {
        const focusInside = drawerRef.current?.contains(document.activeElement);
        const modalActive = Boolean(
          document.querySelector('.modal-backdrop, .sms-modal-backdrop, .file-preview-backdrop')
        );
        if (focusInside || !modalActive) {
          setOpen(false);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Hide floating orb when already on the dedicated full-page Gemini view
  if (activeView === 'gemini') return null;

  const ticketCode = selectedTicket?.ticket_code || selectedTicket?.displayId || '';
  const pillLabel = ticketCode ? `Ask Gemini · ${ticketCode}` : 'Ask Gemini (Alt+G)';

  const statusDotClass = assistantStatus.sending
    ? 'sending'
    : assistantStatus.hasGeminiKey === true
      ? 'ready'
      : assistantStatus.hasGeminiKey === false
        ? 'warn'
        : '';

  return (
    <div className={`gfa-root ${open ? 'is-open' : ''} ${docked && open ? 'is-docked' : ''}`}>
      {/* Floating Popover or Right-Docked Side Panel */}
      {open && (
        <div
          ref={drawerRef}
          className={`gfa-drawer ${docked ? 'docked' : 'popover'}`}
          role="dialog"
          aria-label="Gemini AI Assistant"
        >
          <GeminiAssistantPanel
            compact={true}
            tickets={tickets}
            selectedTicket={selectedTicket}
            onDataMutated={onDataMutated}
            messagesProp={messages}
            onMessagesChange={onMessagesChange}
            onStatusChange={handleStatusChange}
            onClose={() => setOpen(false)}
            onOpenFullView={(tab) => {
              setOpen(false);
              onOpenFullView?.(tab);
            }}
            isDocked={docked}
            onToggleDocked={() => setDocked((prev) => !prev)}
          />
        </div>
      )}

      {/* Bottom-Right Floating Gemini Orb + Hover Context Pill */}
      <div className="gfa-fab-wrap">
        {!open && (
          <button
            type="button"
            className={`gfa-context-pill ${ticketCode ? 'has-ticket' : ''}`}
            onClick={() => setOpen(true)}
            tabIndex={-1}
          >
            {pillLabel}
          </button>
        )}

        <button
          type="button"
          className={`gfa-fab ${open ? 'open' : ''} ${assistantStatus.sending ? 'sending' : ''}`}
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={open ? 'Close Gemini Assistant' : 'Open Gemini Assistant (Alt+G)'}
          title={open ? 'Close Gemini Assistant (Alt+G)' : `${pillLabel}`}
        >
          <span className="gfa-fab-halo" aria-hidden="true" />
          <span className="gfa-fab-core">
            {open ? <X size={21} /> : <GeminiSparkleIcon size={25} className="gfa-fab-sparkle" />}
          </span>
          {statusDotClass && (
            <span className={`gfa-fab-dot ${statusDotClass}`} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
