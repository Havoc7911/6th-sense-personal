import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Shield, AlertCircle, CheckCircle } from 'lucide-react';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const { updatePassword, session } = useAuth();
  const navigate = useNavigate();

  // Basic check: Supabase recovery links log you in automatically.
  // If there's no session, they shouldn't be on this page.
  useEffect(() => {
    if (!session) {
      const timer = setTimeout(() => {
        if (!session) {
          setError('Invalid or expired reset session. Please request a new link.');
        }
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [session]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await updatePassword(password);
      setSuccess(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="page-container animate-fade-in"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '78vh' }}
    >
      <div className="glass-panel" style={{ maxWidth: '420px', width: '100%', padding: '2.5rem', borderTop: '3px solid var(--warm-amber)' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <img
            src="/logo.png"
            alt="6th Sense Personal"
            style={{
              width: '60px',
              height: '60px',
              objectFit: 'contain',
              background: 'transparent',
              border: 'none',
              marginBottom: '0.85rem',
            }}
          />
          <div>
            <span className="page-eyebrow">01 // Account Recovery</span>
          </div>
          <h1 className="section-title" style={{ fontSize: '1.5rem', marginBottom: '0.4rem' }}>
            Set New Password
          </h1>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            6th Sense Personal · Tech Support &amp; Consulting
          </p>
        </div>

        {success ? (
          <div className="animate-fade-in" style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem', color: 'var(--status-emerald-ink)' }}>
              <CheckCircle size={48} />
            </div>
            <h2 style={{ marginBottom: '0.5rem' }}>Password Updated!</h2>
            <p className="text-muted" style={{ fontSize: '0.875rem' }}>
              Redirecting to login...
            </p>
          </div>
        ) : (
          <>
            {error && (
              <div
                className="form-error"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  color: 'var(--status-danger-ink)',
                  fontSize: '0.9rem',
                  background: 'rgba(220, 38, 38, 0.08)',
                  border: '1px solid rgba(220, 38, 38, 0.28)',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  marginBottom: '1.25rem',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="intake-form">
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Shield size={14} /> New Password
                </label>
                <input
                  type="password"
                  className="form-input"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Shield size={14} /> Confirm Password
                </label>
                <input
                  type="password"
                  className="form-input"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                />
              </div>

              <button
                type="submit"
                className="button"
                style={{ width: '100%', marginTop: '0.75rem' }}
                disabled={loading || error.includes('expired')}
              >
                {loading ? 'Updating...' : 'Save New Password'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
