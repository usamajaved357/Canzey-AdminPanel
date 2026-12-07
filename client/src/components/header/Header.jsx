import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, LogOut, Users, Shield, Menu, X, Bell, Search } from 'lucide-react';
import './Header.css';
import { getImageUrl } from '../../config/api';
import { hasFullAccess } from '../../utils/roles';

const Header = ({ sidebarOpen, setSidebarOpen, searchTerm, setSearchTerm, user, onLogout }) => {
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Get user initials for avatar placeholder
  const getUserInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map(word => word[0]).join('').toUpperCase().slice(0, 2);
  };

  const handleProfileClick = () => {
    navigate('/profile');
  };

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

  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'Admin';
  const roleLabel = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' }[user?.role] || user?.role || '';

  return (
    <>
      <header className={`admin-header ${sidebarOpen ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
        <div className="header-container">
          {/* Left side - Sidebar Toggle and Logo */}
          <div className="header-left">
            <button 
              className="sidebar-toggle-btn"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Toggle Sidebar"
            >
              <Menu size={24} />
            </button>
            <div className="header-logo-mobile">
              <h1>Canzey</h1>
            </div>
          </div>

          {/* Center - quick jump to an order by its number */}
          <div className="header-center">
            {hasFullAccess(user?.role) && (
            <form className="header-search" onSubmit={handleQuickJump} role="search">
              <Search className="header-search-icon" size={20} />
              <input
                type="text"
                inputMode="numeric"
                placeholder="Go to order # (press Enter)"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Go to order number"
              />
            </form>
            )}
          </div>

          {/* Right side - User info and actions */}
          <div className="header-right">
            <div className="header-actions">
              {/* Notifications */}
              {hasFullAccess(user?.role) && (
              <button
                type="button"
                className="header-notification-btn"
                onClick={() => navigate('/notifications')}
                title="Send notifications"
                aria-label="Send notifications"
              >
                <Bell size={20} />
              </button>
              )}
            </div>

            <div className="user-section">
              <div className="user-info clickable" onClick={handleProfileClick}>
                <div className="user-avatar">
                  {user?.profile_url ? (
                    <img src={getImageUrl(user.profile_url)} alt="User Avatar" />
                  ) : (
                    <div className="avatar-placeholder">
                      {getUserInitials(displayName)}
                    </div>
                  )}
                </div>
                <div className="user-details">
                  <span className="user-name">{displayName}</span>
                  <span className="user-role">{roleLabel}</span>
                </div>
              </div>
              <button
                type="button"
                className="header-notification-btn"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div className="mobile-menu">
            <button className="mobile-menu-item" onClick={handleProfileClick}>
              <User size={20} />
              <span>Profile</span>
            </button>
            
            {user?.role === 'admin' && (
              <>
                <button className="mobile-menu-item">
                  <Users size={20} />
                  <span>User Management</span>
                </button>
                <button className="mobile-menu-item">
                  <Shield size={20} />
                  <span>System Settings</span>
                </button>
              </>
            )}
            
            <button className="mobile-menu-item logout" onClick={handleLogout}>
              <LogOut size={20} />
              <span>Logout</span>
            </button>
          </div>
        )}
      </header>
    </>
  );
};

export default Header;
