import React from 'react';
import { Pencil, Camera, Save, X, LogOut } from 'lucide-react';
import StatusBadge from '../../../components/ui/StatusBadge';
import { IRAQ_TZ } from '../../../utils/time';

const ROLE_LABEL = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };
const ROLE_TONE = { super_admin: 'rose', admin: 'violet', manager: 'blue', staff: 'grey' };

const ProfileInfo = ({ 
  user, 
  isEditing, 
  tempData, 
  onEdit, 
  onSave, 
  onCancel, 
  onLogout, 
  onInputChange,
  getUserInitials 
}) => {
  const role = user?.role || 'User';
  return (
    <section className="cz-card">
      <div className="cz-card-head">
        <div className="profile-identity">
          <span className="cz-avatar profile-avatar">
            {user?.avatar ? (
              <img src={user.avatar} alt="Profile" />
            ) : (
              getUserInitials(user?.name)
            )}
            {isEditing && (
              <button type="button" className="profile-avatar-edit" aria-label="Change photo" title="Change photo">
                <Camera />
              </button>
            )}
          </span>
          <div>
            <div className="cz-cell-main">{user?.display_name || [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'User'}</div>
            <div className="cz-row profile-badges">
              <StatusBadge tone={ROLE_TONE[role] || 'grey'} label={ROLE_LABEL[role] || role} noDot />
              <StatusBadge status={user?.status || 'active'} />
            </div>
          </div>
        </div>
        <div className="cz-row">
          {!isEditing ? (
            <button type="button" onClick={onEdit} className="cz-btn cz-btn-secondary cz-btn-sm">
              <Pencil />
              Edit profile
            </button>
          ) : (
            <>
              <button type="button" onClick={onCancel} className="cz-btn cz-btn-secondary cz-btn-sm">
                <X />
                Cancel
              </button>
              <button type="button" onClick={onSave} className="cz-btn cz-btn-primary cz-btn-sm">
                <Save />
                Save
              </button>
            </>
          )}
          <button type="button" onClick={onLogout} className="cz-btn cz-btn-ghost cz-btn-sm">
            <LogOut />
            Log out
          </button>
        </div>
      </div>

      <div className="cz-card-body">
        <div className="cz-form-grid">
          <div className="cz-field">
            <label className="cz-label" htmlFor="profile-first-name">First name</label>
            {isEditing ? (
              <input
                id="profile-first-name"
                type="text"
                value={tempData.first_name}
                onChange={(e) => onInputChange('first_name', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user?.first_name || 'N/A'}</div>
            )}
          </div>

          <div className="cz-field">
            <label className="cz-label" htmlFor="profile-last-name">Last name</label>
            {isEditing ? (
              <input
                id="profile-last-name"
                type="text"
                value={tempData.last_name}
                onChange={(e) => onInputChange('last_name', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user?.last_name || 'N/A'}</div>
            )}
          </div>

          <div className="cz-field">
            <span className="cz-label">Email</span>
            <div className="profile-value">{user?.email || 'N/A'}</div>
          </div>

          <div className="cz-field">
            <label className="cz-label" htmlFor="profile-phone">Phone</label>
            {isEditing ? (
              <input
                id="profile-phone"
                type="tel"
                value={tempData.phone_number}
                onChange={(e) => onInputChange('phone_number', e.target.value)}
                className="cz-input"
              />
            ) : (
              <div className="profile-value">{user?.phone_number || 'Not provided'}</div>
            )}
          </div>

          <div className="cz-field">
            <span className="cz-label">Member since</span>
            <div className="profile-value">
              {user?.created_at ? new Date(user.created_at).toLocaleDateString('en-US', { timeZone: IRAQ_TZ }) : 'N/A'}
            </div>
          </div>

          <div className="cz-field">
            <span className="cz-label">Last login</span>
            <div className="profile-value">
              {user?.last_login ? new Date(user.last_login).toLocaleString('en-US', { timeZone: IRAQ_TZ }) : 'Never'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProfileInfo;
