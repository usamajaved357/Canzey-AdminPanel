import React from 'react';
import { User, Users } from 'lucide-react';

const ProfileTabs = ({ activeTab, setActiveTab, userRole }) => {
  return (
    <div className="cz-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'profile'}
        className={`cz-tab${activeTab === 'profile' ? ' is-active' : ''}`}
        onClick={() => setActiveTab('profile')}
      >
        <User size={16} />
        Profile
      </button>

      {(userRole === 'admin' || userRole === 'super_admin') && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          className={`cz-tab${activeTab === 'users' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          <Users size={16} />
          User management
        </button>
      )}
    </div>
  );
};

export default ProfileTabs;
