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
      <div className="auth-card">
        {/* Logo/Header */}
        <div className="auth-header">
          <div className="auth-logo">
            <h1 className="auth-wordmark">Canzey</h1>
          </div>
          <p className="auth-subtitle">Sign in to manage your dashboard</p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="auth-form" autoComplete="on" method="post" action="#">
          {error && (
            <div className="error-message">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* Email Input */}
          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <div className="input-wrapper">
              <Mail className="input-icon" size={20} />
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
              <Lock className="input-icon" size={20} />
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
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <p className="auth-password-hint" style={{ fontSize: 12, color: '#6b7280', margin: '-4px 0 12px' }}>
            {filledFromManager
              ? 'Filled from your saved password.'
              : 'Tip: let Google Password Manager or the Passwords app save this login, and it fills in automatically next time.'}
          </p>

          {/* Remember Me */}
          <div className="form-options">
            <label className="checkbox-label">
              <input type="checkbox" />
              <span>Remember me</span>
            </label>
          </div>

          {/* Submit Button */}
          <button 
            type="submit" 
            className="auth-btn"
            disabled={loading}
          >
            {loading ? (
              <span>Signing in...</span>
            ) : (
              <>
                <LogIn size={20} />
                <span>Sign In</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Background Design */}
      <div className="auth-bg">
        <div className="bg-circle bg-circle-1"></div>
        <div className="bg-circle bg-circle-2"></div>
        <div className="bg-circle bg-circle-3"></div>
      </div>
    </div>
  );
};

export default Login;
