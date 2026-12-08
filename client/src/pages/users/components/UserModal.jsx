import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Lock, Eye, EyeOff, RefreshCw, Copy, Check, Info, Trash2, Ban, CheckCircle2, MinusCircle,
  PanelLeft, Pencil, ShieldCheck, UserCog, Settings2,
} from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { API_ENDPOINTS, getJsonHeaders } from '../../../config/api';
import { ACCESS_SECTIONS } from '../../../utils/roles';
import {
  ROLES, ROLE_ORDER, STATUSES, PRESETS, DEFAULT_ACCESS, isFullRole, isLimitedRole, assignableRoles, canManage,
  manageBlock, sameAccess, fullName, generatePassword, MIN_PASSWORD, EMAIL_RE, lastSeenLabel, fullDate,
} from '../userUtils';

const LEVELS = [
  { value: 'none', label: 'Off' },
  { value: 'view', label: 'View' },
  { value: 'manage', label: 'Manage' },
];
const GROUPS = ['Sales', 'Prizes', 'Marketing'];
const STATUS_ICON = { active: CheckCircle2, inactive: MinusCircle, suspended: Ban };

// Only real levels; sections with nothing to change (Overview) top out at View.
const clean = (perms = {}) => Object.fromEntries(
  ACCESS_SECTIONS
    .filter(s => perms[s.key] === 'view' || perms[s.key] === 'manage')
    .map(s => [s.key, perms[s.key] === 'manage' && !s.manage ? 'view' : perms[s.key]]),
);

/** Password field with show / generate / copy. */
export const PasswordField = ({ id, value, onChange, error, autoFocus }) => {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };
  return (
    <>
      <div className={`usm-pw${error ? ' has-error' : ''}`}>
        <Lock size={14} className="usm-pw-ico" />
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="usm-pw-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          placeholder={`At least ${MIN_PASSWORD} characters`}
          autoFocus={autoFocus}
        />
        <button type="button" className="usm-pw-btn" onClick={() => setShow(s => !s)} title={show ? 'Hide' : 'Show'} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        {value && (
          <button type="button" className="usm-pw-btn" onClick={copy} title="Copy" aria-label="Copy password">
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
        )}
        <button type="button" className="usm-pw-gen" onClick={() => { onChange(generatePassword()); setShow(true); }}>
          <RefreshCw size={12} />Generate
        </button>
      </div>
      {error ? <span className="bnm-error">{error}</span> : (
        <span className="bnm-note">{value && value.length < MIN_PASSWORD ? `${MIN_PASSWORD - value.length} more character${MIN_PASSWORD - value.length === 1 ? '' : 's'}` : 'Share it with them privately. They can change it on My profile.'}</span>
      )}
    </>
  );
};

const UserModal = ({ user, me, readOnly = false, focus, onClose, onSaved, onDelete }) => {
  const isNew = !user;
  const self = !isNew && Number(user.id) === Number(me?.id);
  const manageable = isNew || canManage(me, user);
  const locked = readOnly || (!manageable && !self); // nothing editable
  const accessLocked = locked || self; // role / access / status / password

  const [first, setFirst] = useState(user?.first_name || '');
  const [last, setLast] = useState(user?.last_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone_number || '');
  const [role, setRole] = useState(user?.role || 'staff');
  const [access, setAccess] = useState(() => clean(user ? user.permissions : DEFAULT_ACCESS.staff));
  const [status, setStatus] = useState(user?.status || 'active');
  const [password, setPassword] = useState('');
  const [newPw, setNewPw] = useState(isNew);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const accessRef = useRef(null);

  useEffect(() => {
    if (focus === 'access') setTimeout(() => accessRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  }, [focus]);

  const allowedRoles = assignableRoles(me?.role);
  const pickRole = (r) => {
    if (accessLocked || !allowedRoles.includes(r)) return;
    // Moving from an admin role to a limited one: start from that role's usual access.
    if (isLimitedRole(r) && !isLimitedRole(role) && Object.keys(access).length === 0) setAccess(clean(DEFAULT_ACCESS[r]));
    if (isNew && isLimitedRole(r) && isLimitedRole(role) && sameAccess(access, clean(DEFAULT_ACCESS[role]))) setAccess(clean(DEFAULT_ACCESS[r]));
    setRole(r);
  };
  const setLevel = (key, level) => setAccess(a => clean({ ...a, [key]: level }));
  const preset = PRESETS.find(p => sameAccess(access, clean(p.perms)));

  const granted = useMemo(() => ACCESS_SECTIONS.filter(s => isFullRole(role) || access[s.key]), [role, access]);

  const validate = () => {
    const e = {};
    if (!first.trim()) e.first = 'Enter a first name';
    if (!last.trim()) e.last = 'Enter a last name';
    if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email address';
    if (phone.trim().length > 20) e.phone = 'Too long (20 characters at most)';
    if ((isNew || (newPw && !accessLocked)) && password.length < MIN_PASSWORD) {
      e.password = password ? `At least ${MIN_PASSWORD} characters` : 'Enter a password or press Generate';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (locked || saving || !validate()) return;
    setSaving(true);
    setServerError('');
    try {
      const identity = { first_name: first.trim(), last_name: last.trim(), email: email.trim().toLowerCase(), phone_number: phone.trim() };
      let body;
      if (isNew) {
        body = { ...identity, password, role, status, permissions: isLimitedRole(role) ? access : undefined };
      } else {
        body = {};
        for (const [k, v] of Object.entries(identity)) if (v !== (user[k] || '')) body[k] = v;
        if (!accessLocked) {
          if (role !== user.role) body.role = role;
          if (status !== user.status) body.status = status;
          if (isLimitedRole(role) && (!sameAccess(access, user.permissions) || role !== user.role)) body.permissions = access;
          if (newPw && password) body.password = password;
        }
        if (Object.keys(body).length === 0) { onClose(); return; }
      }
      const res = await fetch(isNew ? API_ENDPOINTS.AUTH.SIGNUP : API_ENDPOINTS.USERS.UPDATE(user.id), {
        method: isNew ? 'POST' : 'PUT',
        headers: getJsonHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.message || 'It was not saved';
        if (/email/i.test(msg)) { setErrors(x => ({ ...x, email: /already|uses/i.test(msg) ? 'Another admin already uses this email' : msg })); setSaving(false); return; }
        throw new Error(msg);
      }
      const saved = isNew ? data.user : data.data;
      onSaved(saved, isNew
        ? `${fullName(saved)} was added${status === 'active' ? ' and can sign in now' : ''}`
        : body.password ? 'Saved, with the new password' : 'Saved');
    } catch (err) {
      setServerError(err.message);
      setSaving(false);
    }
  };

  const title = isNew ? 'Add admin user' : locked ? fullName(user) : self ? 'Edit my details' : `Edit ${fullName(user)}`;
  const blockNote = !isNew && manageBlock(me, user);

  return (
    <Modal
      title={title}
      onClose={onClose}
      size="wide"
      closeOnBackdrop={!saving}
      footer={locked ? (
        <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
      ) : (
        <>
          {serverError && <span className="bnm-server-error"><AlertTriangle size={13} />{serverError}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="us-form" className="cz-btn cz-btn-primary" disabled={saving}>
            {saving && <span className="cz-spinner" />}
            {saving ? 'Saving…' : isNew ? 'Add admin user' : 'Save changes'}
          </button>
        </>
      )}
    >
      <form id="us-form" className="bnm usm" onSubmit={submit} noValidate>
        <div className="bnm-form">
          {!isNew && (
            <div className="usm-meta">
              <span><b>Last sign-in</b>{user.last_login ? <span title={fullDate(user.last_login)}>{lastSeenLabel(user.last_login)}</span> : 'Never'}</span>
              <span><b>Added</b>{new Date(user.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <span><b>ID</b>#{user.id}</span>
            </div>
          )}
          {blockNote && (
            <p className="usm-banner"><Info size={14} />{blockNote}{self ? ' Your password is on My profile.' : ''}</p>
          )}

          {/* who */}
          <section className="usm-sec">
            <h3 className="usm-h"><UserCog size={14} />Who is it?</h3>
            <div className="usm-grid">
              <label className="bnm-field">
                <span className="bnm-label">First name</span>
                <input className={`bnm-input${errors.first ? ' has-error' : ''}`} value={first} onChange={(e) => setFirst(e.target.value)} disabled={locked} autoFocus={isNew} maxLength={100} />
                {errors.first && <span className="bnm-error">{errors.first}</span>}
              </label>
              <label className="bnm-field">
                <span className="bnm-label">Last name</span>
                <input className={`bnm-input${errors.last ? ' has-error' : ''}`} value={last} onChange={(e) => setLast(e.target.value)} disabled={locked} maxLength={100} />
                {errors.last && <span className="bnm-error">{errors.last}</span>}
              </label>
              <label className="bnm-field">
                <span className="bnm-label">Email<em>used to sign in</em></span>
                <input type="email" className={`bnm-input${errors.email ? ' has-error' : ''}`} value={email} onChange={(e) => setEmail(e.target.value)} disabled={locked} autoComplete="off" maxLength={255} />
                {errors.email && <span className="bnm-error">{errors.email}</span>}
              </label>
              <label className="bnm-field">
                <span className="bnm-label">Phone<em>optional</em></span>
                <input type="tel" className={`bnm-input${errors.phone ? ' has-error' : ''}`} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={locked} placeholder="07XX XXX XXXX" maxLength={20} />
                {errors.phone && <span className="bnm-error">{errors.phone}</span>}
              </label>
            </div>
          </section>

          {/* role */}
          <section className="usm-sec" ref={accessRef}>
            <h3 className="usm-h"><ShieldCheck size={14} />Role</h3>
            <div className="usm-roles" role="radiogroup" aria-label="Role">
              {ROLE_ORDER.map(r => {
                const info = ROLES[r];
                const can = !accessLocked && allowedRoles.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={role === r}
                    className={`usm-role is-${info.tone}${role === r ? ' is-on' : ''}${can ? '' : ' is-locked'}`}
                    onClick={() => pickRole(r)}
                    disabled={!can && role !== r}
                    title={!can && role !== r ? (me?.role === 'admin' && isFullRole(r) ? 'Only a super admin can give this role' : '') : undefined}
                  >
                    <span className="usm-role-ico"><info.icon size={15} /></span>
                    <b>{info.label}</b>
                    <small>{info.sub}</small>
                    {!can && role !== r && <Lock size={11} className="usm-role-lock" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* access */}
          <section className="usm-sec">
            <h3 className="usm-h"><Settings2 size={14} />What they can open</h3>
            {isFullRole(role) ? (
              <p className="usm-full"><ShieldCheck size={15} />
                <span><b>{ROLES[role].label}s open every section</b>, including Admin users and Testing.
                  {role === 'admin' ? ' They can add and change managers and staff, but not other admins.' : ' They can change anyone, including other super admins.'}</span>
              </p>
            ) : (
              <>
                {!accessLocked && (
                  <div className="usm-presets">
                    <span>Start from</span>
                    {PRESETS.map(p => (
                      <button key={p.key} type="button" className={`usm-chip${preset?.key === p.key ? ' is-on' : ''}`} onClick={() => setAccess(clean(p.perms))}>{p.label}</button>
                    ))}
                    <button type="button" className="usm-chip is-ghost" onClick={() => setAccess({})} disabled={!Object.keys(access).length}>Clear</button>
                  </div>
                )}
                <div className="usm-matrix">
                  {GROUPS.map(g => (
                    <div key={g} className="usm-group">
                      <span className="usm-group-name">{g}</span>
                      {ACCESS_SECTIONS.filter(s => s.group === g).map(s => {
                        const level = access[s.key] || 'none';
                        return (
                          <div key={s.key} className={`usm-sec-row is-${level}`}>
                            <span className="usm-sec-text">
                              <b>{s.label}</b>
                              <small>{level === 'manage' ? (s.manage ? `${s.view}. ${s.manage}` : s.view) : level === 'view' ? `${s.view}. No changes` : 'Hidden from them'}</small>
                            </span>
                            <span className="usm-seg" role="radiogroup" aria-label={`${s.label} access`}>
                              {LEVELS.filter(l => l.value !== 'manage' || s.manage).map(l => (
                                <button
                                  key={l.value}
                                  type="button"
                                  role="radio"
                                  aria-checked={level === l.value}
                                  className={`usm-seg-btn is-${l.value}${level === l.value ? ' is-on' : ''}`}
                                  onClick={() => setLevel(s.key, l.value)}
                                  disabled={accessLocked}
                                >{l.label}</button>
                              ))}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
                {granted.length === 0 && (
                  <p className="usm-warn"><AlertTriangle size={13} />With nothing switched on they can only open their own profile.</p>
                )}
              </>
            )}
          </section>

          {/* sign-in */}
          {!accessLocked && (
            <section className="usm-sec">
              <h3 className="usm-h"><Lock size={14} />Sign-in</h3>
              {isNew ? (
                <div className="bnm-field">
                  <span className="bnm-label">Password</span>
                  <PasswordField id="usm-password" value={password} onChange={setPassword} error={errors.password} />
                </div>
              ) : newPw ? (
                <div className="bnm-field">
                  <span className="bnm-label">New password<button type="button" className="usm-link" onClick={() => { setNewPw(false); setPassword(''); setErrors(x => ({ ...x, password: undefined })); }}>Keep the current one</button></span>
                  <PasswordField id="usm-password" value={password} onChange={setPassword} error={errors.password} autoFocus />
                </div>
              ) : (
                <button type="button" className="usm-row-btn" onClick={() => setNewPw(true)}>
                  <span className="usm-row-ico"><Lock size={14} /></span>
                  <span className="usm-row-text"><b>Set a new password</b><small>For when they forgot it. Their current sign-in keeps working until it expires.</small></span>
                  <Pencil size={13} className="usm-row-go" />
                </button>
              )}

              <div className="usm-status" role="radiogroup" aria-label="Status">
                {Object.entries(STATUSES).map(([value, s]) => {
                  const Icon = STATUS_ICON[value];
                  return (
                    <button key={value} type="button" role="radio" aria-checked={status === value} className={`usm-status-btn is-${s.tone}${status === value ? ' is-on' : ''}`} onClick={() => setStatus(value)}>
                      <span className="usm-status-ico"><Icon size={16} /></span>
                      <span className="usm-status-text">
                        <b>{s.label}</b>
                        <small>{value === 'active' ? (isNew ? 'Can sign in now' : 'Can sign in') : value === 'inactive' ? 'Paused, e.g. on leave' : 'Blocked and signed out'}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {!isNew && manageable && !readOnly && (
            <section className="usm-danger">
              <span className="usm-row-text"><b>Delete this admin user</b><small>Removes the account for good. What they changed stays.</small></span>
              <button type="button" className="usm-del" onClick={() => onDelete(user)}><Trash2 size={13} />Delete</button>
            </section>
          )}
        </div>

        <aside className="bnm-side usm-side">
          <span className="bnm-label"><PanelLeft size={13} />Their sidebar</span>
          <div className="usm-nav">
            <div className="usm-nav-me">
              <span className={`cu-avatar us-avatar is-${ROLES[role].tone}`}>{`${first[0] || ''}${last[0] || ''}`.toUpperCase() || '?'}</span>
              <span><b>{[first, last].filter(Boolean).join(' ') || 'New admin'}</b><small>{ROLES[role].label}{status !== 'active' ? ` · ${STATUSES[status].label}` : ''}</small></span>
            </div>
            {[...GROUPS, 'Admin'].map(g => {
              const items = g === 'Admin'
                ? (isFullRole(role) ? [{ key: 'users', label: 'Admin users' }, { key: 'settings', label: 'Testing' }] : [])
                : ACCESS_SECTIONS.filter(s => s.group === g && (isFullRole(role) || access[s.key]));
              if (!items.length) return null;
              return (
                <div key={g} className="usm-nav-group">
                  <span>{g}</span>
                  {items.map(s => {
                    const level = isFullRole(role) ? 'manage' : access[s.key];
                    return (
                      <span key={s.key} className="usm-nav-item">
                        {s.label}
                        <i className={`is-${level}`}>{level === 'manage' ? <Pencil size={10} /> : <Eye size={10} />}{level === 'manage' ? 'Manage' : 'View'}</i>
                      </span>
                    );
                  })}
                </div>
              );
            })}
            <div className="usm-nav-group">
              <span>Account</span>
              <span className="usm-nav-item">My profile</span>
            </div>
          </div>
          <p className="bnm-hint"><Info size={13} />
            {status !== 'active'
              ? 'Switched off: they can’t sign in, and an open session ends on their next click.'
              : isFullRole(role)
                ? 'Admins see every page and can change everything on it.'
                : '“View” shows a section with a View only tag; the server refuses any change there.'}
          </p>
        </aside>
      </form>
    </Modal>
  );
};

export default UserModal;
