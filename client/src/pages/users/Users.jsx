import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, UserPlus, Users as UsersIcon, ShieldCheck, Clock, KeyRound, Pencil, Lock, Copy, Check,
  Ban, CheckCircle2, Trash2, MoreHorizontal, ChevronDown, Mail, Phone, UserCog, X, Layers,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Tabs from '../../components/ui/Tabs';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import SearchClear from '../../components/ui/SearchClear';
import { useUser } from '../../context/UserContext';
import { API_ENDPOINTS, getAuthHeaders, getJsonHeaders, getImageUrl } from '../../config/api';
import { ACCESS_SECTIONS, accessLevel, accessSummary } from '../../utils/roles';
import UserModal from './components/UserModal';
import PasswordModal from './components/PasswordModal';
import {
  ROLES, ROLE_ORDER, STATUSES, isFullRole, canManage, fullName, initials, lastSeenLabel, fullDate,
} from './userUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import './Users.css';

const WEEK = 7 * 24 * 60 * 60 * 1000;

const Avatar = ({ user }) => (
  <span className={`cu-avatar us-avatar is-${ROLES[user.role]?.tone || 'grey'}`} aria-hidden="true">{user.profile_url ? <img src={getImageUrl(user.profile_url)} alt="" /> : initials(user)}</span>
);

const RoleChip = ({ role }) => {
  const r = ROLES[role] || { label: role, tone: 'grey', icon: UserCog };
  return <span className={`us-role is-${r.tone}`}><r.icon size={12} />{r.label}</span>;
};

const StatusPill = ({ status }) => {
  const s = STATUSES[status] || { label: status || 'Unknown', tone: 'grey' };
  return <span className={`cu-status is-${s.tone}`}><i />{s.label}</span>;
};

/** Every section as a small square: filled = manage, light = view, empty = off. */
const AccessCell = ({ user }) => {
  if (isFullRole(user.role)) {
    return (
      <span className="us-access is-full">
        <span className="us-access-text"><b>Every section</b><small>Including Admin users and Settings</small></span>
      </span>
    );
  }
  const manage = ACCESS_SECTIONS.filter(s => accessLevel(s.key, user) === 'manage').length;
  const view = ACCESS_SECTIONS.filter(s => accessLevel(s.key, user) === 'view').length;
  const title = ACCESS_SECTIONS.map(s => `${s.label}: ${({ manage: 'Manage', view: 'View', none: 'Off' })[accessLevel(s.key, user)]}`).join('\n');
  return (
    <span className="us-access" title={title}>
      <span className="us-dots" aria-hidden="true">
        {ACCESS_SECTIONS.map(s => <i key={s.key} className={`is-${accessLevel(s.key, user)}`} />)}
      </span>
      <span className="us-access-text">
        <b>{accessSummary(user)}</b>
        <small>{manage || view ? [manage && `${manage} manage`, view && `${view} view`].filter(Boolean).join(' · ') : 'No sections yet'}</small>
      </span>
    </span>
  );
};

const Users = () => {
  const navigate = useNavigate();
  const { user: me, updateUser } = useUser();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const [role, setRole] = useState('all');
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [editing, setEditing] = useState(null); // { user?, focus? }
  const [passwordFor, setPasswordFor] = useState(null);
  const [copied, setCopied] = useState('');

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);
  const notify = (message, type = 'success') => setToast({ message, type });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(API_ENDPOINTS.USERS.LIST, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load admin users');
      setUsers(data.data || []);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const isMe = (u) => Number(u.id) === Number(me?.id);

  const counts = useMemo(() => ({
    all: users.length,
    active: users.filter(u => u.status === 'active').length,
    off: users.filter(u => u.status !== 'active').length,
  }), [users]);

  const stats = useMemo(() => ({
    admins: users.filter(u => isFullRole(u.role) && u.status === 'active').length,
    limited: users.filter(u => !isFullRole(u.role) && u.status === 'active').length,
    week: users.filter(u => u.last_login && Date.now() - new Date(u.last_login).getTime() < WEEK).length,
  }), [users]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter(u => tab === 'all' || (tab === 'active' ? u.status === 'active' : u.status !== 'active'))
      .filter(u => role === 'all' || u.role === role)
      .filter(u => !q || [fullName(u), u.email, u.phone_number, `#${u.id}`, ROLES[u.role]?.label]
        .some(v => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => (isMe(b) - isMe(a))
        || ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
        || fullName(a).localeCompare(fullName(b)));
  }, [users, query, tab, role, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtering = Boolean(query.trim()) || tab !== 'all' || role !== 'all';

  const replace = (updated) => {
    setUsers(list => list.map(u => (u.id === updated.id ? updated : u)));
    if (isMe(updated)) updateUser({ ...me, ...updated, permissions: me.permissions });
  };

  const put = async (u, body) => {
    const res = await fetch(API_ENDPOINTS.USERS.UPDATE(u.id), { method: 'PUT', headers: getJsonHeaders(), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.message || 'It was not saved');
    return data.data;
  };

  const setStatus = async (u, status) => {
    const name = fullName(u);
    const ok = await ask(status === 'active'
      ? { title: 'Let them sign in again?', tone: 'blue', icon: CheckCircle2, confirm: 'Make active', body: 'They can sign in with their current password and open the sections their access allows.' }
      : { title: 'Suspend this admin?', tone: 'red', icon: Ban, confirm: 'Suspend', cancel: 'Keep active', body: 'They are signed out right away: their next click in the panel takes them to the sign-in page, and they can’t sign in again until you make them active.' },
    name);
    if (!ok) return;
    try {
      replace(await put(u, { status }));
      notify(status === 'active' ? `${name} can sign in again` : `${name} is suspended`);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const remove = async (u) => {
    const name = fullName(u);
    const ok = await ask({
      title: 'Delete this admin user?', tone: 'red', icon: Trash2, confirm: 'Delete', cancel: 'Keep',
      body: 'Their account is removed for good and they are signed out right away. Orders, prizes and everything they changed stay as they are. To stop someone for a while, suspend them instead.',
    }, `${name} · ${u.email}`);
    if (!ok) return;
    try {
      const res = await fetch(API_ENDPOINTS.USERS.DELETE(u.id), { method: 'DELETE', headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'It was not deleted');
      setUsers(list => list.filter(x => x.id !== u.id));
      notify(`${name} was deleted`);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(''), 1500);
      notify(`Copied ${what}`, 'info');
    } catch {
      notify('Could not copy', 'error');
    }
  };

  const saved = (u, message) => {
    setEditing(null);
    if (u) {
      setUsers(list => (list.some(x => x.id === u.id) ? list.map(x => (x.id === u.id ? u : x)) : [...list, u]));
      if (isMe(u)) updateUser({ ...me, ...u, permissions: me.permissions });
    }
    notify(message);
  };

  const roleLabel = role === 'all' ? 'All roles' : ROLES[role].label;

  return (
    <Layout fill>
      <div className="orders-page cu-page us-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Admin users</h1>
              <div className="or-stats">
                <span className="or-stat"><UsersIcon size={13} /><b>{counts.active}</b> can sign in</span>
                <span className="or-stat"><ShieldCheck size={13} /><b>{stats.admins}</b> with every section</span>
                <span className="or-stat"><Layers size={13} /><b>{stats.limited}</b> with chosen sections</span>
                <span className="or-stat"><Clock size={13} /><b>{stats.week}</b> signed in this week</span>
              </div>
            </div>
            <button type="button" className="cu-add" onClick={() => setEditing({})}><UserPlus size={14} /> Add admin user</button>
          </div>

          <div className="or-bar">
            <Tabs
              label="Filter by status"
              value={tab}
              onChange={setTab}
              items={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'active', label: 'Active', count: counts.active },
                { value: 'off', label: 'Switched off', count: counts.off },
              ]}
            />
            <div className="or-bar-right">
              <div className="or-search us-search">
                <Search size={13} />
                <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email or phone" aria-label="Search admin users" />
                <SearchClear value={query} onClear={() => setQuery('')} />
              </div>
              <Dropdown
                label="Filter by role"
                button={({ open, toggle }) => (
                  <button type="button" className={`or-filter-btn${open || role !== 'all' ? ' is-on' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
                    <UserCog size={12} /> {roleLabel} <ChevronDown size={12} />
                  </button>
                )}
              >
                {(close) => ['all', ...ROLE_ORDER].map(r => (
                  <button key={r} type="button" role="menuitem" className={`cz-menu-item is-plain${role === r ? ' is-current' : ''}`} onClick={() => { setRole(r); close(); }}>
                    <span className="cz-menu-label">{r === 'all' ? 'All roles' : ROLES[r].label}</span>
                    <span className="us-menu-count">{r === 'all' ? users.length : users.filter(u => u.role === r).length}</span>
                    {role === r && <span className="cz-menu-check"><Check size={11} strokeWidth={3} /></span>}
                  </button>
                ))}
              </Dropdown>
            </div>
          </div>
        </div>

        <div className="or-scroll">
          <div className="or-card" role="table" aria-label="Admin users">
            <div className="or-row us-row or-head" role="row">
              <span role="columnheader">Admin user</span>
              <span role="columnheader">Role</span>
              <span role="columnheader">Access</span>
              <span role="columnheader" className="us-seen-col">Last sign-in</span>
              <span role="columnheader">Status</span>
              <span role="columnheader"><span className="customers-sr">Actions</span></span>
            </div>

            {loading && users.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading admin users</div>
            ) : loadError && users.length === 0 ? (
              <div className="cz-empty">
                <UsersIcon /><span className="cz-empty-title">Could not load admin users</span>
                {loadError}
                <button type="button" className="or-cta" onClick={fetchUsers}>Try again</button>
              </div>
            ) : shown.length === 0 ? (
              <div className="cz-empty">
                <Search />
                <span className="cz-empty-title">No admin users match</span>
                {filtering && <button type="button" className="or-cta" onClick={() => { setQuery(''); setTab('all'); setRole('all'); }}><X size={13} />Clear filters</button>}
              </div>
            ) : shown.map((u) => {
              const name = fullName(u);
              const self = isMe(u);
              const manageable = canManage(me, u);
              const editable = self || manageable;
              const open = () => (editable ? setEditing({ user: u }) : setEditing({ user: u, readOnly: true }));
              return (
                <div
                  key={u.id}
                  role="row"
                  tabIndex={0}
                  className={`or-row us-row or-item${u.status !== 'active' ? ' is-off' : ''}`}
                  onClick={open}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); }}
                >
                  <span role="cell" className="cu-who">
                    <Avatar user={u} />
                    <span className="cu-who-text">
                      <span className="cu-name-line">
                        <span className="cu-name">{name}</span>
                        {self ? <span className="us-you">You</span> : <span className="cu-id">#{u.id}</span>}
                      </span>
                      <span className="cu-email">{u.email}</span>
                      {u.phone_number && (
                        <span className="or-facts cu-facts"><span className="or-fact"><Phone size={12} />{u.phone_number}</span></span>
                      )}
                    </span>
                  </span>

                  <span role="cell"><RoleChip role={u.role} /></span>
                  <span role="cell"><AccessCell user={u} /></span>

                  <span role="cell" className="us-seen-col" title={fullDate(u.last_login) || 'Has not signed in yet'}>
                    <span className={`us-seen${u.last_login ? '' : ' is-never'}`}>{lastSeenLabel(u.last_login)}</span>
                    <span className="or-cell-sub">Added {new Date(u.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </span>

                  <span role="cell"><StatusPill status={u.status} /></span>

                  <span role="cell" className="cu-actions">
                    <Dropdown
                      label={`Actions for ${name}`}
                      button={({ open: isOpen, toggle }) => (
                        <button type="button" className={`cu-kebab${isOpen ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen} aria-label={`Actions for ${name}`}>
                          <MoreHorizontal size={16} />
                        </button>
                      )}
                    >
                      {(close) => (
                        <>
                          <div className="cz-menu-group">
                            {self ? (
                              <>
                                <MenuItem close={close} icon={Pencil} tone="rose" label="Edit my details" onClick={() => setEditing({ user: u })} />
                                <MenuItem close={close} icon={Lock} tone="amber" label="Change my password" onClick={() => navigate('/profile')} />
                              </>
                            ) : manageable ? (
                              <>
                                <MenuItem close={close} icon={Pencil} tone="rose" label="Edit details" onClick={() => setEditing({ user: u })} />
                                <MenuItem close={close} icon={KeyRound} tone="blue" label="Role and access" onClick={() => setEditing({ user: u, focus: 'access' })} />
                                <MenuItem close={close} icon={Lock} tone="amber" label="Set a new password" onClick={() => setPasswordFor(u)} />
                              </>
                            ) : (
                              <MenuItem close={close} icon={UserCog} label="View details" onClick={() => setEditing({ user: u, readOnly: true })} />
                            )}
                          </div>
                          <div className="cz-menu-group">
                            <MenuItem close={close} icon={copied === u.email ? Check : Mail} label="Copy email" onClick={() => copy(u.email, 'email')} />
                            {u.phone_number && <MenuItem close={close} icon={Copy} label="Copy phone" onClick={() => copy(u.phone_number, 'phone number')} />}
                          </div>
                          {manageable && (
                            <div className="cz-menu-group">
                              {u.status === 'active'
                                ? <MenuItem close={close} icon={Ban} tone="red" label="Suspend" onClick={() => setStatus(u, 'suspended')} />
                                : <MenuItem close={close} icon={CheckCircle2} tone="green" label="Make active" onClick={() => setStatus(u, 'active')} />}
                              <MenuItem close={close} icon={Trash2} tone="red" label="Delete" onClick={() => remove(u)} />
                            </div>
                          )}
                        </>
                      )}
                    </Dropdown>
                  </span>
                </div>
              );
            })}
          </div>
          <p className="us-foot">
            <ShieldCheck size={13} />
            Super admins and admins open every section. Managers and staff open only the sections you choose, and the server checks it on every click.
            {me?.role === 'admin' && ' As an admin you can add and change managers and staff; a super admin handles admins.'}
          </p>
        </div>

        {editing && (
          <UserModal
            user={editing.user || null}
            me={me}
            readOnly={Boolean(editing.readOnly)}
            focus={editing.focus}
            onClose={() => setEditing(null)}
            onSaved={saved}
            onDelete={(u) => { setEditing(null); remove(u); }}
          />
        )}
        {passwordFor && (
          <PasswordModal
            user={passwordFor}
            onClose={() => setPasswordFor(null)}
            onSave={async (password) => { await put(passwordFor, { password }); }}
            onDone={() => { notify(`New password saved for ${fullName(passwordFor)}`); setPasswordFor(null); }}
          />
        )}
      </div>
    </Layout>
  );
};

export default Users;
