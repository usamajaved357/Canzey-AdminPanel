import React, { useState, useEffect } from 'react';
import { API_ENDPOINTS, getJsonHeaders } from '../../../config/api';
import Modal from '../../../components/ui/Modal';
import StatusBadge from '../../../components/ui/StatusBadge';
import { IRAQ_TZ } from '../../../utils/time';

const ROLE_LABEL = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };
const ROLE_TONE = { super_admin: 'rose', admin: 'violet', manager: 'blue', staff: 'grey' };

const UserDetailsModal = ({ user, isOpen, onClose, onUpdateUser }) => {
  const [loading, setLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    location: '',
    bio: '',
    website: '',
    company: '',
    job_title: '',
    role: '',
    status: ''
  });

  useEffect(() => {
    if (user) {
      setFormData({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        email: user.email || '',
        phone_number: user.phone_number || '',
        location: user.location || '',
        bio: user.bio || '',
        website: user.website || '',
        company: user.company || '',
        job_title: user.job_title || '',
        role: user.role || '',
        status: user.status || ''
      });
    }
  }, [user]);

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      // One call: name/phone for any admin; role/status only when changed
      // (the server only lets a super admin change those, never on themselves).
      const body = {
        first_name: formData.first_name,
        last_name: formData.last_name,
        phone_number: formData.phone_number,
      };
      if (formData.role !== user.role) body.role = formData.role;
      if (formData.status !== user.status) body.status = formData.status;

      const response = await fetch(API_ENDPOINTS.USERS.UPDATE(user.id), {
        method: 'PUT',
        headers: getJsonHeaders(),
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Update failed');
      }
      onUpdateUser(result.data);
      setEditMode(false);
    } catch (error) {
      console.error('Error updating user:', error);
      alert(`Failed to update user: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const getUserInitials = (firstName, lastName) => {
    return [firstName?.[0], lastName?.[0]].filter(Boolean).join('').toUpperCase() || 'U';
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', { timeZone: IRAQ_TZ,
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  if (!isOpen || !user) return null;

  return (
    <Modal
      title={user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Unknown User'}
      onClose={onClose}
      footer={editMode ? (
        <>
          <button
            type="button"
            onClick={() => setEditMode(false)}
            className="cz-btn cz-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="cz-btn cz-btn-primary"
            disabled={loading}
          >
            {loading ? 'Saving...' : 'Save'}
          </button>
        </>
      ) : (
        <>
          <button type="button" onClick={onClose} className="cz-btn cz-btn-secondary">
            Close
          </button>
          <button
            type="button"
            onClick={() => setEditMode(true)}
            className="cz-btn cz-btn-primary"
          >
            Edit
          </button>
        </>
      )}
    >
      <div className="profile-modal-head">
        <span className="cz-avatar">
          {user.avatar_url ? (
            <img src={user.avatar_url} alt="Avatar" />
          ) : (
            getUserInitials(user.first_name, user.last_name)
          )}
        </span>
        <div>
          <div className="cz-cell-sub">{user.email}</div>
          <div className="cz-row profile-badges">
            <StatusBadge tone={ROLE_TONE[user.role] || 'grey'} label={ROLE_LABEL[user.role] || user.role} noDot />
            <StatusBadge status={user.status} />
          </div>
        </div>
      </div>

      <div className="profile-modal-body">
        <h3 className="cz-section-title">Personal information</h3>
        <div className="cz-form-grid">
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-first_name">First name</label>
            {editMode ? (
              <input
                id="udm-first_name"
                type="text"
                value={formData.first_name}
                onChange={(e) => handleInputChange('first_name', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.first_name || 'Not provided'}</div>
            )}
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-last_name">Last name</label>
            {editMode ? (
              <input
                id="udm-last_name"
                type="text"
                value={formData.last_name}
                onChange={(e) => handleInputChange('last_name', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.last_name || 'Not provided'}</div>
            )}
          </div>
          <div className="cz-field">
            <span className="cz-label">Email</span>
            <div className="profile-value">{user.email}</div>
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-phone_number">Phone</label>
            {editMode ? (
              <input
                id="udm-phone_number"
                type="tel"
                value={formData.phone_number}
                onChange={(e) => handleInputChange('phone_number', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.phone_number || 'Not provided'}</div>
            )}
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-location">Location</label>
            {editMode ? (
              <input
                id="udm-location"
                type="text"
                value={formData.location}
                onChange={(e) => handleInputChange('location', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.location || 'Not provided'}</div>
            )}
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-website">Website</label>
            {editMode ? (
              <input
                id="udm-website"
                type="url"
                value={formData.website}
                onChange={(e) => handleInputChange('website', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.website || 'Not provided'}</div>
            )}
          </div>
        </div>

        <hr className="cz-divider" />
        <h3 className="cz-section-title">Professional information</h3>
        <div className="cz-form-grid">
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-company">Company</label>
            {editMode ? (
              <input
                id="udm-company"
                type="text"
                value={formData.company}
                onChange={(e) => handleInputChange('company', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.company || 'Not provided'}</div>
            )}
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-job_title">Job title</label>
            {editMode ? (
              <input
                id="udm-job_title"
                type="text"
                value={formData.job_title}
                onChange={(e) => handleInputChange('job_title', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user.job_title || 'Not provided'}</div>
            )}
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-role">Role</label>
            {editMode ? (
              <select
                id="udm-role"
                value={formData.role}
                onChange={(e) => handleInputChange('role', e.target.value)}
                className="cz-select"
              >
                <option value="staff">Staff</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
                <option value="super_admin">Super admin</option>
              </select>
            ) : (
              <div className="profile-value"><StatusBadge tone={ROLE_TONE[user.role] || 'grey'} label={ROLE_LABEL[user.role] || user.role} noDot /></div>
            )}
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="udm-status">Status</label>
            {editMode ? (
              <select
                id="udm-status"
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="cz-select"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            ) : (
              <div className="profile-value"><StatusBadge status={user.status} /></div>
            )}
          </div>
        </div>

        <hr className="cz-divider" />
        <h3 className="cz-section-title">Bio</h3>
        {editMode ? (
          <textarea
            aria-label="Bio"
            value={formData.bio}
            onChange={(e) => handleInputChange('bio', e.target.value)}
            className="cz-textarea"
            rows="4"
            placeholder="Tell us about yourself..."
          />
        ) : (
          <p className="profile-bio">{user.bio || 'No bio provided'}</p>
        )}

        <hr className="cz-divider" />
        <h3 className="cz-section-title">System information</h3>
        <dl className="cz-kv">
          <dt>Member since</dt><dd>{formatDate(user.created_at)}</dd>
          <dt>Last login</dt><dd>{user.last_login_at ? formatDate(user.last_login_at) : 'Never'}</dd>
          <dt>User ID</dt><dd className="cz-mono">{user.id}</dd>
          <dt>UUID</dt><dd className="cz-mono">{user.uuid}</dd>
        </dl>
      </div>
    </Modal>
  );
};

export default UserDetailsModal;
