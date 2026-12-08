import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Bell, ChevronRight, Eye } from 'lucide-react';
import './Header.css';
import { accessLevel, canOpenPath, homePathFor, sectionForPath } from '../../utils/roles';

// Breadcrumb names for each top-level route.
const PAGE_NAMES = {
  home: 'Overview', dashboard: 'Overview', orders: 'Orders', customers: 'Customers',
  campaigns: 'Prizes', products: 'Products', draws: 'Draws', tickets: 'Tickets',
  notifications: 'Notifications', banners: 'Banners', promos: 'Promos',
  users: 'Admin users', profile: 'My profile', settings: 'Settings',
};

/** Breadcrumb bar at the top of the page sheet. */
const Header = ({ setSidebarOpen, sidebarOpen, user }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [first, second] = pathname.split('/').filter(Boolean);
  const page = PAGE_NAMES[first] || 'Page not found';
  const crumbs = [{ label: 'Admin console', to: homePathFor(user || undefined) }];
  const section = sectionForPath(pathname);
  const viewOnly = Boolean(section) && accessLevel(section, user || undefined) === 'view';
  if (second) {
    crumbs.push({ label: page, to: `/${first}` });
    crumbs.push({ label: first === 'orders' ? `#${second}` : second });
  } else {
    crumbs.push({ label: page });
  }

  return (
    <header className="admin-header">
      <div className="header-left">
        <button className="header-icon-btn header-menu-btn" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle menu">
          <Menu size={17} />
        </button>
        <nav className="header-crumbs" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <React.Fragment key={i}>
              {i > 0 && <ChevronRight size={14} className="header-crumb-sep" aria-hidden="true" />}
              {c.to && i < crumbs.length - 1
                ? <Link to={c.to}>{c.label}</Link>
                : <strong aria-current="page">{c.label}</strong>}
            </React.Fragment>
          ))}
        </nav>
      </div>
      <div className="header-right">
      {viewOnly && (
        <span className="header-viewonly" title="Your account can look at this section but not change it">
          <Eye size={13} /> View only
        </span>
      )}
      {canOpenPath('/notifications', user || undefined) && (
        <button
          type="button"
          className="header-icon-btn"
          onClick={() => navigate('/notifications')}
          title="Send notifications"
          aria-label="Send notifications"
        >
          <Bell size={16} />
        </button>
      )}
      </div>
    </header>
  );
};

export default Header;
