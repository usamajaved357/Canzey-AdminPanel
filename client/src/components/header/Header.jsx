import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Menu, Bell, Search } from 'lucide-react';
import './Header.css';
import { getImageUrl } from '../../config/api';
import { hasFullAccess } from '../../utils/roles';

const ROLE_LABELS = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };

const initials = (name) => (name || 'A').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

const Header = ({ sidebarOpen, setSidebarOpen, searchTerm, setSearchTerm, user, onLogout }) => {
  const navigate = useNavigate();
  const fullAccess = hasFullAccess(user?.role);
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'Admin';
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || '';

  const handleQuickJump = (e) => {
    e.preventDefault();
    const id = String(searchTerm || '').replace(/\D/g, '');
    if (!id) return;
    setSearchTerm('');
    navigate(`/orders/${id}`);
  };

  const handleLogout = () => {
    onLogout();
    navigate('/login');
  };

  return (
    <header className={`admin-header ${sidebarOpen ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
      <div className="header-container">
        <div className="header-left">
          <button className="header-icon-btn" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle menu">
            <Menu size={18} />
          </button>
          {fullAccess && (
            <form className="header-search" onSubmit={handleQuickJump} role="search">
              <Search size={16} />
              <input
                type="text"
                inputMode="numeric"
                placeholder="Go to order #"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Go to order number"
              />
              <kbd>Enter</kbd>
            </form>
          )}
        </div>

        <div className="header-right">
          {fullAccess && (
            <button
              type="button"
              className="header-icon-btn"
              onClick={() => navigate('/notifications')}
              title="Send notifications"
              aria-label="Send notifications"
            >
              <Bell size={18} />
            </button>
          )}
          <button type="button" className="header-user" onClick={() => navigate('/profile')} title="My profile">
            <span className="cz-avatar">
              {user?.profile_url ? <img src={getImageUrl(user.profile_url)} alt="" /> : initials(displayName)}
            </span>
            <span className="header-user-text">
              <span className="header-user-name">{displayName}</span>
              <span className="header-user-role">{roleLabel}</span>
            </span>
          </button>
          <button type="button" className="header-icon-btn" onClick={handleLogout} title="Log out" aria-label="Log out">
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
