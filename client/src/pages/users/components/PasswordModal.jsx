import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { PasswordField } from './UserModal';
import { fullName, initials, ROLES, MIN_PASSWORD, generatePassword } from '../userUtils';

/** Set a new password for another admin user (e.g. they forgot theirs). */
const PasswordModal = ({ user, onClose, onSave, onDone }) => {
  const [password, setPassword] = useState(() => generatePassword());
  const [error, setError] = useState('');
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) { setError(`At least ${MIN_PASSWORD} characters`); return; }
    setSaving(true);
    setServerError('');
    try {
      await onSave(password);
      onDone();
    } catch (err) {
      setServerError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Set a new password"
      onClose={onClose}
      size="narrow"
      closeOnBackdrop={!saving}
      footer={
        <>
          {serverError && <span className="bnm-server-error"><AlertTriangle size={13} />{serverError}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="us-pw-form" className="cz-btn cz-btn-primary" disabled={saving}>
            {saving && <span className="cz-spinner" />}
            {saving ? 'Saving…' : 'Save password'}
          </button>
        </>
      }
    >
      <form id="us-pw-form" className="usm-pwm" onSubmit={submit} noValidate>
        <div className="usm-nav-me">
          <span className={`cu-avatar us-avatar is-${ROLES[user.role]?.tone || 'grey'}`}>{initials(user)}</span>
          <span><b>{fullName(user)}</b><small>{user.email}</small></span>
        </div>
        <div className="bnm-field">
          <span className="bnm-label">New password</span>
          <PasswordField id="us-pw-new" value={password} onChange={(v) => { setPassword(v); setError(''); }} error={error} autoFocus />
        </div>
        <p className="bnm-hint">Copy it before saving and send it to them privately. Their current sign-in keeps working until it expires; next time they use the new password.</p>
      </form>
    </Modal>
  );
};

export default PasswordModal;
