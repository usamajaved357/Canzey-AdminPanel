import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, AlertCircle, LogIn, Eye, EyeOff } from 'lucide-react';
import { useUser } from '../../context/UserContext';
import { API_ENDPOINTS } from '../../config/api';
import { offerToSaveLogin, getSavedLogin } from '../../utils/savedLogin';
import './Auth.css';

const Login = () => {
  const navigate = useNavigate();
  const { login } = useUser();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  // Shown when the session guard sent the admin back here (expired login).
  const [error, setError] = useState(
    new URLSearchParams(window.location.search).get('session') === 'expired'
      ? 'Your session has ended. Please sign in again.'
      : ''
  );
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Fill the form from the browser's password manager (Chrome/Edge/Android).
  // Safari/iCloud and extensions fill through the autocomplete attributes below.
  const [filledFromManager, setFilledFromManager] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getSavedLogin().then((saved) => {
      if (!saved || cancelled) return;
      setFormData((current) =>
        current.email || current.password ? current : { email: saved.email, password: saved.password }
      );
      setFilledFromManager(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Arriving here because the session ended: drop the stale login.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('session') === 'expired') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  }, []);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(API_ENDPOINTS.AUTH.SIGNIN, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.message || 'Sign in failed');
        setLoading(false);
        return;
      }

      // Login with actual user data and token
      login(data.user, data.token);

      // Let the browser offer "Save password?" (Google Password Manager etc.)
      const fullName = [data.user?.first_name, data.user?.last_name].filter(Boolean).join(' ');
      await offerToSaveLogin({ email: formData.email, password: formData.password, name: fullName });
      
      // Redirect to dashboard
      navigate('/dashboard');
    } catch (err) {
      setError('Connection error. Please check if server is running.');
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <aside className="auth-brand" aria-hidden="true">
        <div className="auth-brand-top">
          <img src="/favicon.svg" alt="" className="auth-brand-mark" />
          <span className="auth-brand-name">Canzey</span>
        </div>
        <svg className="auth-ticket" viewBox="0 0 420 220" role="presentation">
          <defs>
            <mask id="stub">
              <rect width="420" height="220" rx="18" fill="#fff" />
              <circle cx="300" cy="0" r="16" fill="#000" />
              <circle cx="300" cy="220" r="16" fill="#000" />
            </mask>
          </defs>
          <g transform="rotate(-6 210 110)">
            <rect width="420" height="220" rx="18" fill="#ea948a" mask="url(#stub)" />
            <line x1="300" y1="26" x2="300" y2="194" stroke="#191919" strokeWidth="2" strokeDasharray="6 8" opacity=".55" />
            <path d="M92 70l26-16h24c4 10 16 16 28 16s24-6 28-16h24l26 16-14 26-16-8v76H122V88l-16 8z" fill="#191919" />
            <text x="40" y="196" fill="#191919" fontFamily="Unbounded, sans-serif" fontWeight="600" fontSize="15">ONE SHIRT · ONE TICKET</text>
            <text x="320" y="92" fill="#191919" fontFamily="Manrope, sans-serif" fontWeight="700" fontSize="12">TICKET</text>
            <text x="320" y="128" fill="#191919" fontFamily="Unbounded, sans-serif" fontWeight="600" fontSize="26">0128</text>
          </g>
        </svg>
        <div className="auth-brand-copy">
          <h2>Run every drop from one place.</h2>
          <p>Orders, prizes, draws and shipping for the Canzey app.</p>
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <div className="auth-header">
            <div className="auth-mobile-brand">
              <img src="/favicon.svg" alt="" />
              <span>Canzey</span>
            </div>
            <h1 className="auth-title">Sign in</h1>
            <p className="auth-subtitle">Use your Canzey admin account.</p>
          </div>

        <form onSubmit={handleSubmit} className="auth-form" autoComplete="on" method="post" action="#">
          {error && (
            <div className="cz-alert tone-red">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* Email Input */}
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <div className="input-wrapper">
              <Mail className="input-icon" size={18} />
              <input
                type="email"
                id="email"
                name="email"
                autoComplete="username"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="input-wrapper">
              <Lock className="input-icon" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                className="password-input"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={formData.password}
                onChange={handleChange}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <p className="auth-password-hint">
            {filledFromManager
              ? 'Filled from your saved password.'
              : 'Your browser can save this login and fill it in next time.'}
          </p>

          <button type="submit" className="cz-btn cz-btn-primary cz-btn-block auth-submit" disabled={loading}>
            {loading ? 'Signing in…' : (<><LogIn size={18} /> Sign in</>)}
          </button>
        </form>
        </div>
      </main>
    </div>
  );
};

export default Login;
