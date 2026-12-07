import React, { useState, useEffect, useMemo } from 'react';
import Layout from '../../components/layout/Layout';
import { useUser } from '../../context/UserContext';
import { API_ENDPOINTS, getAuthHeaders, getJsonHeaders } from '../../config/api';
import { Search, Filter, CheckCircle, XCircle, UserPlus } from 'lucide-react';
import './Users.css';
import { IRAQ_TZ } from '../../utils/time';

// Admin panel users (admin_users table). Customers live on the Customers page.
const ROLES = ['super_admin', 'admin', 'manager', 'staff'];
const STATUSES = ['active', 'inactive', 'suspended'];
const ROLE_LABEL = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };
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

  const getStatusColor = (status) =>
    ({ active: 'status-active', inactive: 'status-inactive', suspended: 'status-suspended' }[status] || '');

  const formatDate = (value, withTime = false) =>
    value
      ? new Date(value)[withTime ? 'toLocaleString' : 'toLocaleDateString']('en-US', { timeZone: IRAQ_TZ })
      : 'N/A';

  return (
    <Layout>
      <div className="users-container">
        <div className="users-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h1>Admin Users</h1>
            <p>People who can sign in to this admin panel. Customers are on the Customers page.</p>
          </div>
          <button className="detail-btn" onClick={() => { setShowAdd(true); setAddError(''); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <UserPlus size={16} /> Add admin user
          </button>
        </div>

        <div className="users-filters">
          <div className="search-box">
            <Search size={20} />
            <input
              type="text"
              placeholder="Search by name, email, or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
          </div>
          <div className="filter-group">
            <Filter size={20} />
            <select value={filterRole} onChange={(e) => setFilterRole(e.target.value)} className="filter-select">
              <option value="all">All roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <div className="filter-group">
            <Filter size={20} />
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="filter-select">
              <option value="all">All status</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <div className="users-table-container">
          {loading ? (
            <div className="loading">Loading admin users...</div>
          ) : loadError ? (
            <div className="no-users">{loadError}</div>
          ) : filteredUsers.length === 0 ? (
            <div className="no-users">No admin users found</div>
          ) : (
            <table className="users-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="user-id">#{u.id}</td>
                    <td className="user-name">{u.first_name} {u.last_name}</td>
                    <td className="user-email">{u.email}</td>
                    <td><span className="badge type-admin">{ROLE_LABEL[u.role] || u.role}</span></td>
                    <td>
                      <span className={`badge ${getStatusColor(u.status)}`}>
                        {u.status === 'active' ? <CheckCircle size={14} /> : <XCircle size={14} />}
                        {u.status}
                      </span>
                    </td>
                    <td className="user-action">
                      <button className="detail-btn" onClick={() => openDetails(u)}>View Details</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="users-stats">
          <div className="stat-card">
            <h3>Total</h3>
            <p className="stat-number">{users.length}</p>
          </div>
          <div className="stat-card">
            <h3>Super admins / Admins</h3>
            <p className="stat-number">{users.filter((u) => u.role === 'super_admin' || u.role === 'admin').length}</p>
          </div>
          <div className="stat-card">
            <h3>Active</h3>
            <p className="stat-number">{users.filter((u) => u.status === 'active').length}</p>
          </div>
          <div className="stat-card">
            <h3>Inactive / Suspended</h3>
            <p className="stat-number">{users.filter((u) => u.status !== 'active').length}</p>
          </div>
        </div>

        {selectedUser && (
          <div className="detail-dialog-overlay" onClick={() => setSelectedUser(null)}>
            <div className="detail-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="detail-dialog-header">
                <h2>Admin user</h2>
                <button className="close-btn" onClick={() => setSelectedUser(null)}>✕</button>
              </div>
              <div className="detail-dialog-content">
                <div className="detail-row"><span className="detail-label">ID:</span><span className="detail-value">#{selectedUser.id}</span></div>
                <div className="detail-row"><span className="detail-label">Name:</span><span className="detail-value">{selectedUser.first_name} {selectedUser.last_name}</span></div>
                <div className="detail-row"><span className="detail-label">Email:</span><span className="detail-value">{selectedUser.email}</span></div>
                <div className="detail-row"><span className="detail-label">Phone:</span><span className="detail-value">{selectedUser.phone_number || 'N/A'}</span></div>
                <div className="detail-row"><span className="detail-label">Joined:</span><span className="detail-value">{formatDate(selectedUser.created_at)}</span></div>
                <div className="detail-row"><span className="detail-label">Last login:</span><span className="detail-value">{selectedUser.last_login ? formatDate(selectedUser.last_login, true) : 'Never'}</span></div>
                <div className="detail-row">
                  <span className="detail-label">Role:</span>
                  {canChangeAccess ? (
                    <select className="filter-select" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  ) : (
                    <span className="detail-value">{ROLE_LABEL[selectedUser.role] || selectedUser.role}</span>
                  )}
                </div>
                <div className="detail-row">
                  <span className="detail-label">Status:</span>
                  {canChangeAccess ? (
                    <select className="filter-select" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  ) : (
                    <span className={`badge ${getStatusColor(selectedUser.status)}`}>{selectedUser.status}</span>
                  )}
                </div>
                {canChangeAccess && (
                  <div className="detail-row">
                    <span className="detail-label">New password:</span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      placeholder="Leave empty to keep"
                      value={edit.password}
                      onChange={(e) => setEdit({ ...edit, password: e.target.value })}
                      style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '6px 10px', flex: 1 }}
                    />
                  </div>
                )}
                {!canChangeAccess && (
                  <p style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>
                    {isSelf ? 'You can’t change your own role or status.' : 'Only a super admin can change roles and status.'}
                  </p>
                )}
                {dialogError && <p style={{ fontSize: 13, color: '#dc2626', marginTop: 8 }}>{dialogError}</p>}
              </div>
              <div className="detail-dialog-footer">
                {canChangeAccess && (
                  <button
                    className="detail-btn"
                    disabled={saving || (edit.role === selectedUser.role && edit.status === selectedUser.status && !edit.password)}
                    onClick={saveAccess}
                  >
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                )}
                <button className="close-dialog-btn" onClick={() => setSelectedUser(null)}>Close</button>
              </div>
            </div>
          </div>
        )}

        {showAdd && (
          <div className="detail-dialog-overlay" onClick={() => setShowAdd(false)}>
            <form className="detail-dialog" onClick={(e) => e.stopPropagation()} onSubmit={addUser}>
              <div className="detail-dialog-header">
                <h2>Add admin user</h2>
                <button type="button" className="close-btn" onClick={() => setShowAdd(false)}>✕</button>
              </div>
              <div className="detail-dialog-content">
                {[
                  ['first_name', 'First name', 'text', true],
                  ['last_name', 'Last name', 'text', true],
                  ['email', 'Email', 'email', true],
                  ['phone_number', 'Phone (optional)', 'tel', false],
                  ['password', 'Password', 'password', true],
                ].map(([field, label, type, required]) => (
                  <div className="detail-row" key={field}>
                    <span className="detail-label">{label}:</span>
                    <input
                      className="search-input"
                      style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '6px 10px', flex: 1 }}
                      type={type}
                      required={required}
                      minLength={field === 'password' ? 8 : undefined}
                      autoComplete={field === 'password' ? 'new-password' : 'off'}
                      value={newUser[field]}
                      onChange={(e) => setNewUser({ ...newUser, [field]: e.target.value })}
                    />
                  </div>
                ))}
                <div className="detail-row">
                  <span className="detail-label">Role:</span>
                  <select className="filter-select" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                    {ROLES.filter((r) => isSuperAdmin || r !== 'super_admin').map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </div>
                <p style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>
                  Only admins and super admins can use the panel’s admin pages.
                </p>
                {addError && <p style={{ fontSize: 13, color: '#dc2626', marginTop: 8 }}>{addError}</p>}
              </div>
              <div className="detail-dialog-footer">
                <button type="submit" className="detail-btn" disabled={saving}>{saving ? 'Creating...' : 'Create user'}</button>
                <button type="button" className="close-dialog-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Users;
