import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle, Home, Copy, Search, UserPlus, ArrowRight } from 'lucide-react';
import { lookupByCode } from '../api/data';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatJobType } from '../lib/formatJobType';
import LookupResultCard from '../components/LookupResultCard';

export { LookupResultCard };

export default function SuccessPage() {
  const location = useLocation();
  const ticketCode = location.state?.ticketCode || null;
  const submissionType = location.state?.type || 'info_request';
  const [copied, setCopied] = useState(false);

  // Lookup state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const copyCode = () => {
    if (ticketCode) {
      navigator.clipboard.writeText(ticketCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!lookupCode.trim() || !isSupabaseConfigured()) return;
    setLookupError('');
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const result = await lookupByCode(lookupCode);
      if (!result) {
        setLookupError('No request found with that code. Please check and try again.');
      } else {
        setLookupResult(result);
      }
    } catch (err) {
      setLookupError(err.message || 'Lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const typeLabel = submissionType === 'intake' ? 'Service Ticket' : 'Information Request';

  return (
    <div className="page-container animate-fade-in flex items-center justify-center" style={{ minHeight: '70vh' }}>
      <div className="glass-panel text-center" style={{ maxWidth: lookupResult ? '940px' : '640px', width: '100%', padding: '3rem', transition: 'max-width 0.28s ease' }}>
        {/* ── Success Header ── */}
        <div className="flex justify-center mb-6">
          <div style={{ 
            background: 'rgba(5, 150, 105, 0.1)', 
            color: 'var(--status-emerald-ink)',
            padding: '1.5rem',
            borderRadius: '50%',
            display: 'inline-flex'
          }}>
            <CheckCircle size={48} />
          </div>
        </div>
        
        <h1 className="section-title" style={{ marginBottom: '1rem' }}>
          {typeLabel} Received!
        </h1>
        
        <p className="hero-subtitle" style={{ fontSize: '1.1rem', lineHeight: '1.6', marginBottom: '1.5rem' }}>
          Thanks for your submission! I will contact you via your preferred method of contact shortly.
        </p>

        {/* ── Ticket Code Display ── */}
        {ticketCode && (
          <div style={{
            background: 'rgba(5, 150, 105, 0.07)',
            border: '2px solid rgba(5, 150, 105, 0.28)',
            borderRadius: '12px',
            padding: '1.5rem',
            marginBottom: '2rem',
          }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Your Request Code
            </p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
              <span style={{
                fontSize: '2rem',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                color: 'var(--status-emerald-ink)',
                letterSpacing: '3px',
              }}>
                {ticketCode}
              </span>
              <button
                onClick={copyCode}
                style={{
                  background: copied ? 'rgba(5, 150, 105, 0.16)' : 'var(--surface-white)',
                  border: '1px solid var(--champagne-silver)',
                  borderRadius: '8px',
                  padding: '0.5rem',
                  cursor: 'pointer',
                  color: copied ? 'var(--status-emerald-ink)' : 'var(--text-muted)',
                  transition: 'all 0.2s',
                }}
                title="Copy code"
              >
                <Copy size={18} />
              </button>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.75rem', lineHeight: '1.5' }}>
              Save this code — you can use it anytime to check your request status and view updates.
            </p>
          </div>
        )}

        {/* ── Action Buttons ── */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center', marginBottom: '2rem' }}>
          <Link to="/" className="button secondary">
            <Home size={18} /> Back to Home
          </Link>
          <Link to="/portal" className="button">
            <ArrowRight size={18} /> View My Requests
          </Link>
        </div>

        {/* ── Create Account CTA ── */}
        <div style={{
          background: 'rgba(59, 130, 246, 0.06)',
          border: '1px solid rgba(59, 130, 246, 0.22)',
          borderRadius: '12px',
          padding: '1.5rem',
          marginBottom: '2rem',
          textAlign: 'left',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
            <UserPlus size={22} style={{ color: 'var(--command-blue-hover)' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Create a Free Account</h3>
            <span style={{
              background: 'rgba(249, 115, 22, 0.14)',
              color: 'var(--warm-amber-ink)',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}>Recommended</span>
          </div>
          <ul style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.7', paddingLeft: '1.25rem', margin: 0 }}>
            <li>View <strong>all</strong> your current and past requests in one place</li>
            <li>Real-time status updates and progress tracking</li>
            <li>Direct messaging with your technician</li>
            <li>Service summaries and invoices</li>
          </ul>
          <Link
            to="/portal"
            className="button"
            style={{ marginTop: '1rem', width: '100%' }}
          >
            <UserPlus size={16} /> Create Account (Sign in via Email)
          </Link>
        </div>

        {/* ── Lookup By Code ── */}
        <div style={{
          borderTop: '1px solid rgba(200, 194, 184, 0.16)',
          paddingTop: '1.5rem',
          marginBottom: '1.5rem',
        }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}>
            <Search size={16} /> Look Up an Existing Request
          </h3>
          <form onSubmit={handleLookup} style={{ display: 'flex', gap: '0.5rem', maxWidth: '320px', margin: '0 auto' }}>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. 6S-A3K7"
              value={lookupCode}
              onChange={e => setLookupCode(e.target.value.toUpperCase())}
              style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', letterSpacing: '2px', fontWeight: 600 }}
            />
            <button type="submit" className="button" disabled={lookupLoading || !lookupCode.trim()}>
              {lookupLoading ? '...' : 'Go'}
            </button>
          </form>
          {lookupError && <p style={{ color: 'var(--status-danger-ink)', fontSize: '0.85rem', marginTop: '0.5rem' }}>{lookupError}</p>}
          {lookupResult && <LookupResultCard lookupResult={lookupResult} />}
        </div>

        <div style={{ borderTop: '1px solid rgba(200, 194, 184, 0.16)', paddingTop: '1.5rem' }}>
          <p className="text-muted text-sm">
            Need immediate help? Give us a call at <br/>
            <strong style={{ color: 'var(--deep-slate)' }}>(724) 780-3223</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
