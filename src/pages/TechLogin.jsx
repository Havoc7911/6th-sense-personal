import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, AlertCircle } from 'lucide-react';
import './TechDashboard.css';

export default function TechLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signInWithPassword } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (email.trim().toLowerCase() !== 'jmcc5271@gmail.com') {
        throw new Error('Access denied. This portal is for technicians only.');
      }
      await signInWithPassword(email, password);
      navigate('/tech');
    } catch (err) {
      setError(err.message || 'Invalid login credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="page-container animate-fade-in"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '78vh' }}
    >
      <div className="glass-panel" style={{ maxWidth: '420px', width: '100%', padding: '2.5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <img
            src="/logo.png"
            alt="6th Sense Personal"
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '14px',
              objectFit: 'cover',
              border: '1px solid rgba(191, 219, 254, 0.25)',
              boxShadow: '0 0 22px rgba(255, 107, 0, 0.25)',
              marginBottom: '1rem',
            }}
          />
          <h1 className="section-title" style={{ fontSize: '1.55rem', marginBottom: '0.4rem' }}>
            Tech Command
          </h1>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            Authorized staff access for 6th Sense Personal
          </p>
        </div>

        {error && (
          <div
            className="form-error"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#fca5a5',
              fontSize: '0.9rem',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.28)',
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
              <Mail size={14} /> Email Address
            </label>
            <input
              type="email"
              className="form-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tech@6thsense.com"
            />
          </div>

          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Lock size={14} /> Password
            </label>
            <input
              type="password"
              className="form-input"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button type="submit" className="button w-full" style={{ marginTop: '0.75rem', width: '100%' }} disabled={loading}>
            {loading ? 'Authenticating...' : 'Sign In to Dashboard'}
          </button>
        </form>

        <p className="text-muted" style={{ textAlign: 'center', fontSize: '0.8rem', marginTop: '1.5rem' }}>
          Authorized personnel only. All access attempts are logged.
        </p>
      </div>
    </div>
  );
}
