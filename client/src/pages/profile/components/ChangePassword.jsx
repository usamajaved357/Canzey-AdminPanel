import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { API_ENDPOINTS, getJsonHeaders } from '../../../config/api';

const EMPTY = { current_password: '', new_password: '', confirm_password: '' };

/** Signed-in admin changes their own password (PUT /api/admin/password). */
const ChangePassword = () => {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const onChange = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setMessage(null);
    if (form.new_password !== form.confirm_password) {
      setMessage({ ok: false, text: 'The new passwords don’t match.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.CHANGE_PASSWORD, {
        method: 'PUT',
        headers: getJsonHeaders(),
        body: JSON.stringify({
          current_password: form.current_password,
          new_password: form.new_password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change the password');
      setForm(EMPTY);
      setMessage({ ok: true, text: 'Password changed. Use the new one next time you sign in.' });
    } catch (error) {
      setMessage({ ok: false, text: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="cz-card">
      <div className="cz-card-head">
        <h2 className="cz-card-title"><KeyRound size={16} /> Change password</h2>
      </div>
      <div className="cz-card-body cz-stack profile-password">
        {[
          ['current_password', 'Current password', 'current-password'],
          ['new_password', 'New password', 'new-password'],
          ['confirm_password', 'Repeat new password', 'new-password'],
        ].map(([field, label, autoComplete]) => (
          <div className="cz-field" key={field}>
            <label className="cz-label" htmlFor={`cp-${field}`}>{label}</label>
            <input
              id={`cp-${field}`}
              className="cz-input"
              type="password"
              required
              minLength={field === 'current_password' ? undefined : 8}
              autoComplete={autoComplete}
              value={form[field]}
              onChange={onChange(field)}
            />
            {field === 'new_password' && <span className="cz-hint">At least 8 characters.</span>}
          </div>
        ))}
        {message && (
          <div className={`cz-alert ${message.ok ? 'tone-green' : 'tone-red'}`}>{message.text}</div>
        )}
        <div>
          <button type="submit" disabled={saving} className="cz-btn cz-btn-primary">
            {saving ? 'Saving...' : 'Change password'}
          </button>
        </div>
      </div>
    </form>
  );
};

export default ChangePassword;
