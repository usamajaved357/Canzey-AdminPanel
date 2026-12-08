import React, { useState, useEffect, useMemo } from 'react';
import Layout from '../../components/layout/Layout';
import { useUser } from '../../context/UserContext';
import { API_ENDPOINTS, getAuthHeaders, getJsonHeaders } from '../../config/api';
import { Search, CheckCircle, XCircle, UserPlus, Users as UsersIcon, ShieldCheck, AlertTriangle } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import Tabs from '../../components/ui/Tabs';
import Modal from '../../components/ui/Modal';
import './Users.css';
import { IRAQ_TZ } from '../../utils/time';
import SearchClear from '../../components/ui/SearchClear';

// Admin panel users (admin_users table). Customers live on the Customers page.
const ROLES = ['super_admin', 'admin', 'manager', 'staff'];
const STATUSES = ['active', 'inactive', 'suspended'];
const ROLE_LABEL = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };
const ROLE_TONE = { super_admin: 'rose', admin: 'violet', manager: 'blue', staff: 'grey' };
const STATUS_LABEL = { active: 'Active', inactive: 'Inactive', suspended: 'Suspended' };
const EMPTY_NEW_USER = { first_name: '', last_name: '', email: '', phone_number: '', password: '', role: 'staff' };

const Users = () => {
  const { user } = useUser();
  const isSuperAdmin = user?.role === 'super_admin';
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [edit, setEdit] = useState({ role: '', status: '', password: '' });
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newUser, setNewUser] = useState(EMPTY_NEW_USER);
  const [addError, setAddError] = useState('');

  const fetchUsers = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(API_ENDPOINTS.USERS.LIST, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load admin users');
      setUsers(data.data || []);
    } catch (error) {
      setLoadError(error.message);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users.filter((u) =>
      (filterRole === 'all' || u.role === filterRole) &&
      (filterStatus === 'all' || u.status === filterStatus) &&
      (!q ||
        u.first_name?.toLowerCase().includes(q) ||
        u.last_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        String(u.id).includes(q))
    );
  }, [users, searchTerm, filterRole, filterStatus]);

  const openDetails = (u) => {
    setSelectedUser(u);
    setEdit({ role: u.role, status: u.status, password: '' });
    setDialogError('');
  };

  const isSelf = selectedUser && Number(selectedUser.id) === Number(user?.id);
  const canChangeAccess = isSuperAdmin && !isSelf;

  const saveAccess = async () => {
    setSaving(true);
    setDialogError('');
    try {
      const res = await fetch(API_ENDPOINTS.USERS.UPDATE(selectedUser.id), {
        method: 'PUT',
        headers: getJsonHeaders(),
        body: JSON.stringify({ role: edit.role, status: edit.status, ...(edit.password ? { password: edit.password } : {}) }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Update failed');
      setUsers((prev) => prev.map((u) => (u.id === data.data.id ? data.data : u)));
      setSelectedUser(data.data);
      setEdit((prev) => ({ ...prev, password: '' }));
    } catch (error) {
      setDialogError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const addUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAddError('');
    try {
      const res = await fetch(API_ENDPOINTS.AUTH.SIGNUP, {
        method: 'POST',
        headers: getJsonHeaders(),
        body: JSON.stringify(newUser),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not create the user');
      setShowAdd(false);
      setNewUser(EMPTY_NEW_USER);
      fetchUsers();
    } catch (error) {
      setAddError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (value, withTime = false) =>
    value
      ? new Date(value)[withTime ? 'toLocaleString' : 'toLocaleDateString']('en-US', { timeZone: IRAQ_TZ })
      : 'N/A';

  const initials = (u) => [u.first_name?.[0], u.last_name?.[0]].filter(Boolean).join('').toUpperCase() || '?';

  return (
    <Layout>
      <div className="cz-page users-page">
        <PageHeader
          title="Admin users"
          subtitle="People who can sign in to this admin panel. Customers are on the Customers page."
          actions={
            <button type="button" className="cz-btn cz-btn-primary" onClick={() => { setShowAdd(true); setAddError(''); }}>
              <UserPlus /> Add admin user
            </button>
          }
        />

        <div className="cz-stats">
          <div className="cz-stat">
            <span className="cz-stat-label"><UsersIcon /> Total</span>
            <span className="cz-stat-value">{users.length}</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><ShieldCheck /> Super admins / admins</span>
            <span className="cz-stat-value">{users.filter((u) => u.role === 'super_admin' || u.role === 'admin').length}</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><CheckCircle /> Active</span>
            <span className="cz-stat-value">{users.filter((u) => u.status === 'active').length}</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><XCircle /> Inactive / suspended</span>
            <span className="cz-stat-value">{users.filter((u) => u.status !== 'active').length}</span>
          </div>
        </div>

        <section className="cz-card">
          <div className="cz-toolbar">
            <Tabs
              label="Filter by status"
              value={filterStatus}
              onChange={setFilterStatus}
              items={[{ value: 'all', label: 'All' }, ...STATUSES.map((st) => ({ value: st, label: STATUS_LABEL[st] }))]}
            />
            <div className="cz-input-icon cz-grow">
              <Search />
              <input
                type="text"
                className="cz-input"
                placeholder="Search by name, email or ID"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search admin users"
              />
              <SearchClear value={searchTerm} onClear={() => setSearchTerm('')} />
            </div>
            <select className="cz-select users-filter" value={filterRole} onChange={(e) => setFilterRole(e.target.value)} aria-label="Filter by role">
              <option value="all">All roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </div>

          {loading ? (
            <div className="cz-loading"><span className="cz-spinner" /> Loading admin users</div>
          ) : loadError ? (
            <div className="users-alert"><div className="cz-alert tone-red"><AlertTriangle />{loadError}</div></div>
          ) : filteredUsers.length === 0 ? (
            <div className="cz-empty">
              <UsersIcon />
              <span className="cz-empty-title">No admin users found</span>
              Try a different search, role or status.
            </div>
          ) : (
            <div className="cz-table-wrap">
              <table className="cz-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th className="actions"><span className="users-sr">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="is-clickable" onClick={() => openDetails(u)}>
                      <td className="cz-mono cz-muted">#{u.id}</td>
                      <td>
                        <div className="cz-cell-media">
                          <span className="cz-avatar">{initials(u)}</span>
                          <div>
                            <div className="cz-cell-main">{u.first_name} {u.last_name}</div>
                            <div className="cz-cell-sub">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td><StatusBadge tone={ROLE_TONE[u.role] || 'grey'} label={ROLE_LABEL[u.role] || u.role} noDot /></td>
                      <td><StatusBadge status={u.status} /></td>
                      <td className="actions">
                        <button
                          type="button"
                          className="cz-btn cz-btn-secondary cz-btn-sm"
                          onClick={(e) => { e.stopPropagation(); openDetails(u); }}
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selectedUser && (
          <Modal
            title="Admin user"
            onClose={() => setSelectedUser(null)}
            footer={
              <>
                <button type="button" className="cz-btn cz-btn-secondary" onClick={() => setSelectedUser(null)}>Close</button>
                {canChangeAccess && (
                  <button
                    type="button"
                    className="cz-btn cz-btn-primary"
                    disabled={saving || (edit.role === selectedUser.role && edit.status === selectedUser.status && !edit.password)}
                    onClick={saveAccess}
                  >
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                )}
              </>
            }
          >
            <div className="users-modal-head">
              <span className="cz-avatar">{initials(selectedUser)}</span>
              <div>
                <div className="cz-cell-main">{selectedUser.first_name} {selectedUser.last_name}</div>
                <div className="cz-cell-sub">{selectedUser.email}</div>
              </div>
            </div>

            <dl className="cz-kv">
              <dt>ID</dt><dd className="cz-mono">#{selectedUser.id}</dd>
              <dt>Phone</dt><dd>{selectedUser.phone_number || 'N/A'}</dd>
              <dt>Joined</dt><dd>{formatDate(selectedUser.created_at)}</dd>
              <dt>Last login</dt><dd>{selectedUser.last_login ? formatDate(selectedUser.last_login, true) : 'Never'}</dd>
              {!canChangeAccess && (
                <>
                  <dt>Role</dt>
                  <dd><StatusBadge tone={ROLE_TONE[selectedUser.role] || 'grey'} label={ROLE_LABEL[selectedUser.role] || selectedUser.role} noDot /></dd>
                  <dt>Status</dt>
                  <dd><StatusBadge status={selectedUser.status} /></dd>
                </>
              )}
            </dl>

            <hr className="cz-divider" />

            {canChangeAccess ? (
              <div className="cz-form-grid">
                <div className="cz-field">
                  <label className="cz-label" htmlFor="users-edit-role">Role</label>
                  <select id="users-edit-role" className="cz-select" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </div>
                <div className="cz-field">
                  <label className="cz-label" htmlFor="users-edit-status">Status</label>
                  <select id="users-edit-status" className="cz-select" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                    {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </div>
                <div className="cz-field span-2">
                  <label className="cz-label" htmlFor="users-edit-password">New password</label>
                  <input
                    id="users-edit-password"
                    className="cz-input"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="Leave empty to keep"
                    value={edit.password}
                    onChange={(e) => setEdit({ ...edit, password: e.target.value })}
                  />
                </div>
              </div>
            ) : (
              <p className="cz-hint">
                {isSelf ? 'You can’t change your own role or status.' : 'Only a super admin can change roles and status.'}
              </p>
            )}
            {dialogError && <div className="cz-alert tone-red users-modal-error"><AlertTriangle />{dialogError}</div>}
          </Modal>
        )}

        {showAdd && (
          <Modal
            title="Add admin user"
            onClose={() => setShowAdd(false)}
            footer={
              <>
                <button type="button" className="cz-btn cz-btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" form="users-add-form" className="cz-btn cz-btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create user'}</button>
              </>
            }
          >
            <form id="users-add-form" className="cz-form-grid" onSubmit={addUser}>
              {[
                ['first_name', 'First name', 'text', true],
                ['last_name', 'Last name', 'text', true],
                ['email', 'Email', 'email', true],
                ['phone_number', 'Phone (optional)', 'tel', false],
                ['password', 'Password', 'password', true],
              ].map(([field, label, type, required]) => (
                <div className="cz-field" key={field}>
                  <label className="cz-label" htmlFor={`users-add-${field}`}>{label}</label>
                  <input
                    id={`users-add-${field}`}
                    className="cz-input"
                    type={type}
                    required={required}
                    minLength={field === 'password' ? 8 : undefined}
                    autoComplete={field === 'password' ? 'new-password' : 'off'}
                    value={newUser[field]}
                    onChange={(e) => setNewUser({ ...newUser, [field]: e.target.value })}
                  />
                  {field === 'password' && <span className="cz-hint">At least 8 characters.</span>}
                </div>
              ))}
              <div className="cz-field">
                <label className="cz-label" htmlFor="users-add-role">Role</label>
                <select id="users-add-role" className="cz-select" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                  {ROLES.filter((r) => isSuperAdmin || r !== 'super_admin').map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              </div>
              <p className="cz-hint span-2">
                Only admins and super admins can use the panel’s admin pages.
              </p>
              {addError && <div className="cz-alert tone-red span-2"><AlertTriangle />{addError}</div>}
            </form>
          </Modal>
        )}
      </div>
    </Layout>
  );
};

export default Users;
