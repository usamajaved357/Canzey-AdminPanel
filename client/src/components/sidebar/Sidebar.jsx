import React from 'react';
import {
  LayoutDashboard, ShoppingBag, Users, Trophy, Shirt, Dices, Ticket, Bell, Image, Tag,
  ShieldCheck, UserCircle, FlaskConical, X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { canOpenPath } from '../../utils/roles';
import './Sidebar.css';

const SECTIONS = [
  { title: null, items: [{ icon: LayoutDashboard, label: 'Overview', path: '/home' }] },
  {
    title: 'Sales',
    items: [
      { icon: ShoppingBag, label: 'Orders', path: '/orders' },
      { icon: Users, label: 'Customers', path: '/customers' },
    ],
  },
  {
    title: 'Prizes',
    items: [
      { icon: Trophy, label: 'Prizes', path: '/campaigns' },
      { icon: Shirt, label: 'Products', path: '/products' },
      { icon: Dices, label: 'Draws', path: '/draws' },
      { icon: Ticket, label: 'Tickets', path: '/tickets' },
    ],
  },
  {
    title: 'Marketing',
    items: [
      { icon: Bell, label: 'Notifications', path: '/notifications' },
      { icon: Image, label: 'Banners', path: '/banners' },
      { icon: Tag, label: 'Promos', path: '/promos' },
    ],
  },
  {
    title: 'Admin',
    items: [
      { icon: ShieldCheck, label: 'Admin users', path: '/users' },
      { icon: UserCircle, label: 'My profile', path: '/profile' },
      { icon: FlaskConical, label: 'Testing', path: '/settings' },
    ],
  },
];

const isActive = (pathname, path) =>
  pathname === path || pathname.startsWith(`${path}/`) || (path === '/home' && pathname === '/dashboard');

const Sidebar = ({ sidebarOpen, setSidebarOpen }) => {
  const location = useLocation();

  const sections = SECTIONS
    .map(section => ({ ...section, items: section.items.filter(item => canOpenPath(item.path)) }))
    .filter(section => section.items.length > 0);

  return (
    <aside className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
      <div className="sidebar-content">
        <div className="sidebar-header">
          <Link to="/home" className="sidebar-brand">
            <img src="/favicon.svg" alt="" className="sidebar-brand-mark" />
            <span className="sidebar-brand-name">Canzey</span>
            <span className="sidebar-brand-tag">Admin</span>
          </Link>
          <button className="sidebar-close-btn" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {sections.map((section, i) => (
            <div className="sidebar-section" key={section.title || i}>
              {section.title && <div className="sidebar-section-title">{section.title}</div>}
              {section.items.map(item => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`sidebar-nav-item ${isActive(location.pathname, item.path) ? 'active' : ''}`}
                  onClick={() => { if (window.innerWidth < 1024) setSidebarOpen(false); }}
                >
                  <item.icon size={18} className="sidebar-nav-icon" />
                  <span className="sidebar-nav-text">{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span>v{__APP_VERSION__}</span>
          <span>Build {__BUILD_DATE__}</span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
