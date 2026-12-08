import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, AlertCircle, LogIn, Eye, EyeOff, Trophy, Ticket } from 'lucide-react';
import { useUser } from '../../context/UserContext';
import { API_ENDPOINTS } from '../../config/api';
import { offerToSaveLogin, getSavedLogin } from '../../utils/savedLogin';
import ConfettiCanvas from './ConfettiCanvas';
import './Auth.css';
import { homePathFor } from '../../utils/roles';

const Login = () => {
  const navigate = useNavigate();
  const { login } = useUser();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  // Shown when the session guard sent the admin back here.
  const sessionReason = new URLSearchParams(window.location.search).get('session');
  const [error, setError] = useState(
    sessionReason === 'inactive'
      ? 'Your admin account was switched off or removed. Ask an admin for access.'
      : sessionReason === 'expired'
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
    if (['expired', 'inactive'].includes(new URLSearchParams(window.location.search).get('session'))) {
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
      
      // First page this account may open (Overview for admins).
      navigate(homePathFor(data.user));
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
        <div className="auth-sky" aria-hidden="true">
          <span className="auth-orb auth-orb-1" />
          <span className="auth-orb auth-orb-2" />
          <span className="auth-orb auth-orb-3" />
          <ConfettiCanvas />
        </div>
        <figure className="auth-prize" aria-hidden="true">
          <div className="auth-prize-photo">
            <img src="/images/login-tee.jpg" alt="" />
          </div>
          <figcaption className="auth-prize-info">
            <span className="auth-prize-kicker">New drop</span>
            <strong>Canzey Classic Tee</strong>
            <span className="auth-prize-price">IQD 25,000</span>
            <span className="auth-prize-chip"><Ticket size={13} /> 1 shirt = 1 ticket</span>
          </figcaption>
          <div className="auth-prize-stub">
            <span className="auth-stub-label">Ticket</span>
            <strong>0128</strong>
            <span className="auth-stub-draw"><Trophy size={12} /> Prize draw</span>
          </div>
        </figure>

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
