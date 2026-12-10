import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera, Trash2, LogOut, Mail, Phone, CalendarDays, Clock, KeyRound, Eye, EyeOff, Check, X,
  ShieldCheck, Users as UsersIcon, ArrowRight, Lock, Timer, Save, RotateCcw,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import { useUser } from '../../context/UserContext';
import { API_ENDPOINTS, getAuthHeaders, getJsonHeaders, getImageUrl } from '../../config/api';
import { ACCESS_SECTIONS, accessLevel, hasFullAccess } from '../../utils/roles';
import {
  ROLES, STATUSES, fullName, initials, lastSeenLabel, fullDate, MIN_PASSWORD, EMAIL_RE,
} from '../users/userUtils';
import { IRAQ_TZ } from '../../utils/time';
import '../orders/Orders.css';
import './Profile.css';

const MAX_PHOTO = 3 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const detailsOf = (u) => ({
  first_name: u?.first_name || '',
  last_name: u?.last_name || '',
  email: u?.email || '',
  phone_number: u?.phone_number || '',
});

const monthYear = (iso) => (iso
  ? new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, month: 'short', year: 'numeric' })
  : '');

/** When this browser's sign-in runs out (the JWT "exp"), or null. */
const sessionEnds = () => {
  try {
    const payload = JSON.parse(atob(localStorage.getItem('token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp ? new Date(payload.exp * 1000) : null;
  } catch {
    return null;
  }
};

/** 0–4: length, mixed case, digits, symbols. */
const strengthOf = (pw) => {
  if (!pw) return 0;
  let score = pw.length >= MIN_PASSWORD ? 1 : 0;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
  return pw.length < MIN_PASSWORD ? Math.min(score, 1) : score;
};
const STRENGTH = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];

const SecretInput = ({ id, value, onChange, autoComplete, placeholder, invalid }) => {
  const [show, setShow] = useState(false);
  return (
    <div className={`pf-secret${invalid ? ' is-invalid' : ''}`}>
      <Lock size={14} className="pf-secret-ico" />
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
      />
      <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide' : 'Show'}>
        {show ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
};

const PasswordCard = ({ onDone }) => {
  const [form, setForm] = useState({ current: '', next: '', repeat: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (v) => { setForm(f => ({ ...f, [key]: v })); setError(''); };

  const strength = strengthOf(form.next);
  const checks = [
    { ok: form.next.length >= MIN_PASSWORD, label: `At least ${MIN_PASSWORD} characters` },
    { ok: Boolean(form.next) && form.next === form.repeat, label: 'Both new passwords match' },
    { ok: Boolean(form.next) && form.next !== form.current, label: 'Different from the current one' },
  ];
  const ready = form.current && checks.every(c => c.ok);

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.CHANGE_PASSWORD, {
        method: 'PUT',
        headers: getJsonHeaders(),
        body: JSON.stringify({ current_password: form.current, new_password: form.next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change the password');
      setForm({ current: '', next: '', repeat: '' });
      onDone('Password changed. Use the new one next time you sign in.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="or-card pf-card" onSubmit={submit} id="password">
      <div className="pf-card-head">
        <span className="pf-head-ico"><KeyRound size={15} /></span>
        <div>
          <h2>Password</h2>
          <p>You need your current password to set a new one.</p>
        </div>
      </div>
      <div className="pf-card-body">
        <div className="pf-fields">
          <div className="cz-field pf-span-2">
            <label className="cz-label" htmlFor="pf-current">Current password</label>
            <SecretInput id="pf-current" value={form.current} onChange={set('current')} autoComplete="current-password" invalid={Boolean(error)} />
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="pf-next">New password</label>
            <SecretInput id="pf-next" value={form.next} onChange={set('next')} autoComplete="new-password" placeholder={`At least ${MIN_PASSWORD} characters`} />
            <div className={`pf-meter is-${strength}`} aria-label={`Strength: ${STRENGTH[strength]}`}>
              <span /><span /><span /><span />
              <em>{form.next ? STRENGTH[strength] : ''}</em>
            </div>
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="pf-repeat">Repeat new password</label>
            <SecretInput id="pf-repeat" value={form.repeat} onChange={set('repeat')} autoComplete="new-password" invalid={Boolean(form.repeat) && form.repeat !== form.next} />
          </div>
        </div>
        <ul className="pf-checks">
          {checks.map(c => (
            <li key={c.label} className={c.ok ? 'is-ok' : ''}>{c.ok ? <Check size={12} /> : <span className="pf-dot" />}{c.label}</li>
          ))}
        </ul>
        {error && <div className="pf-error"><X size={13} /> {error}</div>}
      </div>
      <div className="pf-card-foot">
        <button type="submit" className="cz-btn cz-btn-primary" disabled={!ready || saving}>
          <KeyRound /> {saving ? 'Saving' : 'Update password'}
        </button>
      </div>
    </form>
  );
};

const Profile = () => {
  const { user, updateUser, logout } = useUser();
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState(() => detailsOf(user));
  const [emailPassword, setEmailPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);

  // The user record refreshes from the server after load: follow it until the form is touched.
  const saved = detailsOf(user);
  const [touched, setTouched] = useState(false);
  const shown = touched ? form : saved;
  const dirty = touched && Object.keys(saved).some(k => form[k].trim() !== saved[k]);
  const emailChanged = touched && form.email.trim().toLowerCase() !== saved.email.toLowerCase();

  const role = ROLES[user?.role] || ROLES.staff;
  const RoleIcon = role.icon;
  const status = STATUSES[user?.status] || STATUSES.active;
  const fullRole = hasFullAccess(user);
  const ends = useMemo(() => sessionEnds(), []);

  const granted = useMemo(() => ACCESS_SECTIONS
    .map(s => ({ ...s, level: accessLevel(s.key, user) }))
    .filter(s => s.level !== 'none'), [user]);

  const onField = (key) => (e) => {
    const value = e.target.value;
    setForm(f => ({ ...(touched ? f : saved), [key]: value }));
    setTouched(true);
    setErrors(er => ({ ...er, [key]: '' }));
  };

  const discard = () => {
    setForm(saved);
    setTouched(false);
    setEmailPassword('');
    setErrors({});
  };

  const applyUser = (next) => updateUser({ ...user, ...next });

  const saveDetails = async (e) => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
    const er = {};
    if (!next.first_name) er.first_name = 'Required';
    if (!next.last_name) er.last_name = 'Required';
    if (!EMAIL_RE.test(next.email)) er.email = 'Enter a valid email';
    if (emailChanged && !emailPassword) er.email_password = 'Needed to change your email';
    setErrors(er);
    if (Object.keys(er).length) return;

    setSaving(true);
    try {
      const body = { first_name: next.first_name, last_name: next.last_name, phone_number: next.phone_number };
      if (emailChanged) Object.assign(body, { email: next.email, current_password: emailPassword });
      const res = await fetch(API_ENDPOINTS.ADMIN.EDIT, { method: 'PUT', headers: getJsonHeaders(), body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.message || 'Could not save your details';
        if (/password/i.test(msg)) setErrors({ email_password: msg });
        else if (/email/i.test(msg)) setErrors({ email: msg });
        else throw new Error(msg);
        return;
      }
      applyUser(data.user);
      setTouched(false);
      setEmailPassword('');
      setToast({ type: 'success', message: emailChanged ? 'Saved. Sign in with your new email from now on.' : 'Your details are saved.' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (file) => {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) { setToast({ type: 'error', message: 'Use a JPG, PNG or WebP image.' }); return; }
    if (file.size > MAX_PHOTO) { setToast({ type: 'error', message: 'The photo must be 3 MB or smaller.' }); return; }
    setPhotoBusy(true);
    try {
      const body = new FormData();
      body.append('avatar', file);
      const res = await fetch(API_ENDPOINTS.ADMIN.AVATAR, { method: 'POST', headers: getAuthHeaders(), body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not upload the photo');
      applyUser(data.user);
      setToast({ type: 'success', message: 'Photo updated' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.AVATAR, { method: 'DELETE', headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not remove the photo');
      applyUser({ ...data.user, profile_url: null });
      setToast({ type: 'success', message: 'Photo removed' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <Layout fill>
      <div className="orders-page pf-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">My profile</h1>
              <div className="or-stats">
                <span className="or-stat"><RoleIcon size={13} /><b>{role.label}</b></span>
                <span className="or-stat"><Clock size={13} />Signed in <b>{user?.last_login ? lastSeenLabel(user.last_login).toLowerCase() : 'now'}</b></span>
                {user?.created_at && <span className="or-stat"><CalendarDays size={13} />Member since <b>{monthYear(user.created_at)}</b></span>}
              </div>
            </div>
            <button type="button" className="cz-btn cz-btn-secondary" onClick={logout}><LogOut /> Log out</button>
          </div>
        </div>

        <div className="or-scroll">
          <div className="pf-grid">
            <div className="pf-main">
              {/* Identity */}
              <section className={`or-card pf-hero is-${role.tone}`}>
                <div className="pf-avatar-wrap">
                  <span className="pf-avatar">
                    {user?.profile_url ? <img src={getImageUrl(user.profile_url)} alt="" /> : initials(user)}
                    {photoBusy && <span className="pf-avatar-busy"><span className="cz-spinner" /></span>}
                  </span>
                  <button type="button" className="pf-avatar-cam" onClick={() => fileRef.current?.click()} disabled={photoBusy} title="Upload a photo" aria-label="Upload a photo">
                    <Camera size={14} />
                  </button>
                  <input ref={fileRef} type="file" accept={PHOTO_TYPES.join(',')} hidden onChange={(e) => uploadPhoto(e.target.files?.[0])} />
                </div>
                <div className="pf-hero-text">
                  <h2>{fullName(user)}</h2>
                  <div className="pf-hero-meta">
                    <span><Mail size={13} />{user?.email}</span>
                    {user?.phone_number && <span><Phone size={13} />{user.phone_number}</span>}
                  </div>
                  <div className="pf-pills">
                    <span className="pf-role"><RoleIcon size={13} />{role.label}</span>
                    <span className={`pf-status tone-${status.tone}`}><i />{status.label}</span>
                  </div>
                </div>
                <div className="pf-hero-actions">
                  <button type="button" className="cz-btn cz-btn-secondary cz-btn-sm" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
                    <Camera /> {user?.profile_url ? 'Change photo' : 'Add photo'}
                  </button>
                  {user?.profile_url && (
                    <button type="button" className="pf-text-btn" onClick={removePhoto} disabled={photoBusy}><Trash2 size={13} /> Remove</button>
                  )}
                  <small>JPG, PNG or WebP, up to 3 MB</small>
                </div>
              </section>

              {/* Details */}
              <form className="or-card pf-card" onSubmit={saveDetails}>
                <div className="pf-card-head">
                  <span className="pf-head-ico"><ShieldCheck size={15} /></span>
                  <div>
                    <h2>Your details</h2>
                    <p>Your name shows in the sidebar and on order notes. Your email is how you sign in.</p>
                  </div>
                </div>
                <div className="pf-card-body">
                  <div className="pf-fields">
                    <div className="cz-field">
                      <label className="cz-label" htmlFor="pf-first">First name</label>
                      <input id="pf-first" className={`cz-input${errors.first_name ? ' is-invalid' : ''}`} value={shown.first_name} onChange={onField('first_name')} autoComplete="given-name" />
                      {errors.first_name && <span className="pf-field-err">{errors.first_name}</span>}
                    </div>
                    <div className="cz-field">
                      <label className="cz-label" htmlFor="pf-last">Last name</label>
                      <input id="pf-last" className={`cz-input${errors.last_name ? ' is-invalid' : ''}`} value={shown.last_name} onChange={onField('last_name')} autoComplete="family-name" />
                      {errors.last_name && <span className="pf-field-err">{errors.last_name}</span>}
                    </div>
                    <div className="cz-field">
                      <label className="cz-label" htmlFor="pf-email">Email (sign-in)</label>
                      <input id="pf-email" type="email" className={`cz-input${errors.email ? ' is-invalid' : ''}`} value={shown.email} onChange={onField('email')} autoComplete="email" />
                      {errors.email && <span className="pf-field-err">{errors.email}</span>}
                    </div>
                    <div className="cz-field">
                      <label className="cz-label" htmlFor="pf-phone">Phone</label>
                      <input id="pf-phone" type="tel" className="cz-input" value={shown.phone_number} onChange={onField('phone_number')} autoComplete="tel" placeholder="Optional" />
                    </div>
                    {emailChanged && (
                      <div className="cz-field pf-span-2 pf-email-confirm">
                        <label className="cz-label" htmlFor="pf-email-pw">Current password, to confirm the new email</label>
                        <SecretInput id="pf-email-pw" value={emailPassword} onChange={(v) => { setEmailPassword(v); setErrors(er => ({ ...er, email_password: '' })); }} autoComplete="current-password" invalid={Boolean(errors.email_password)} />
                        {errors.email_password && <span className="pf-field-err">{errors.email_password}</span>}
                      </div>
                    )}
                  </div>
                </div>
                <div className={`pf-card-foot${dirty ? ' is-dirty' : ''}`}>
                  <span className="pf-foot-note">{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
                  {dirty && <button type="button" className="pf-text-btn" onClick={discard}><RotateCcw size={13} /> Discard</button>}
                  <button type="submit" className="cz-btn cz-btn-primary" disabled={!dirty || saving}>
                    <Save /> {saving ? 'Saving' : 'Save changes'}
                  </button>
                </div>
              </form>

              <PasswordCard onDone={(message) => setToast({ type: 'success', message })} />
            </div>

            <aside className="pf-side">
              {/* Access */}
              <section className="or-card pf-card">
                <div className="pf-card-head">
                  <span className="pf-head-ico"><RoleIcon size={15} /></span>
                  <div>
                    <h2>Your access</h2>
                    <p>{role.label}. {fullRole ? 'Opens every section.' : 'Set by an admin.'}</p>
                  </div>
                </div>
                <ul className="pf-access">
                  {fullRole ? (
                    <>
                      {ACCESS_SECTIONS.map(s => (
                        <li key={s.key}><span>{s.label}</span><em className="is-manage">Manage</em></li>
                      ))}
                      <li><span>Admin users</span><em className="is-manage">Manage</em></li>
                      <li><span>Settings</span><em className="is-manage">Manage</em></li>
                    </>
                  ) : granted.length ? granted.map(s => (
                    <li key={s.key} title={s.level === 'manage' ? s.manage : s.view}>
                      <span>{s.label}</span>
                      <em className={`is-${s.level}`}>{s.level === 'manage' ? 'Manage' : 'View'}</em>
                    </li>
                  )) : (
                    <li className="pf-access-empty">No sections yet. Only this profile page.</li>
                  )}
                </ul>
                {!fullRole && <p className="pf-side-note">Need more? Ask an admin to change your access on Admin users.</p>}
              </section>

              {/* Session */}
              <section className="or-card pf-card">
                <div className="pf-card-head">
                  <span className="pf-head-ico"><Timer size={15} /></span>
                  <div>
                    <h2>This session</h2>
                    <p>Stays signed in while you use the panel. Ends after 7 days without use.</p>
                  </div>
                </div>
                <dl className="pf-facts">
                  <div><dt>Signed in</dt><dd title={fullDate(user?.last_login)}>{user?.last_login ? lastSeenLabel(user.last_login) : 'Now'}</dd></div>
                  {ends && <div><dt>Ends if unused</dt><dd title={fullDate(ends.toISOString())}>{ends.toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</dd></div>}
                  {user?.created_at && <div><dt>Account created</dt><dd>{new Date(user.created_at).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>}
                </dl>
                <div className="pf-card-foot">
                  <button type="button" className="cz-btn cz-btn-secondary pf-wide" onClick={logout}><LogOut /> Log out</button>
                </div>
              </section>

              {fullRole && (
                <Link to="/users" className="or-card pf-link">
                  <span className="pf-head-ico"><UsersIcon size={15} /></span>
                  <span><b>Admin users</b><small>Add people, set roles and access</small></span>
                  <ArrowRight size={15} />
                </Link>
              )}
            </aside>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Profile;
