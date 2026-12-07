import React, { useState } from 'react';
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

  const input = {
    width: '100%', padding: '10px 12px', border: '1px solid #e5e7eb',
    borderRadius: 10, fontSize: 14, background: '#fff',
  };

  return (
    <form
      onSubmit={onSubmit}
      style={{ marginTop: 24, background: '#fff', border: '1px solid #f1e4e4', borderRadius: 16, padding: 24, maxWidth: 520 }}
    >
      <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Change password</h3>
      <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 16 }}>At least 8 characters.</p>
      {[
        ['current_password', 'Current password', 'current-password'],
        ['new_password', 'New password', 'new-password'],
        ['confirm_password', 'Repeat new password', 'new-password'],
      ].map(([field, label, autoComplete]) => (
        <label key={field} style={{ display: 'block', marginBottom: 12, fontSize: 13, fontWeight: 600 }}>
          {label}
          <input
            type="password"
            required
            minLength={field === 'current_password' ? undefined : 8}
            autoComplete={autoComplete}
            value={form[field]}
            onChange={onChange(field)}
            style={{ ...input, marginTop: 6 }}
          />
        </label>
      ))}
      {message && (
        <p style={{ fontSize: 13, marginBottom: 12, color: message.ok ? '#047857' : '#dc2626' }}>{message.text}</p>
      )}
      <button
        type="submit"
        disabled={saving}
        style={{ padding: '10px 18px', borderRadius: 10, background: '#e88e8e', color: '#fff', fontWeight: 700, border: 'none', cursor: 'pointer' }}
      >
        {saving ? 'Saving...' : 'Change password'}
      </button>
    </form>
  );
};

export default ChangePassword;
