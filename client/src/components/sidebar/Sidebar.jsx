import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard, ShoppingBag, Users, Trophy, Shirt, Dices, Ticket, Bell, Image, Tag,
  ShieldCheck, SlidersHorizontal, X, Search, LogOut,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { canOpenPath, homePathFor } from '../../utils/roles';
import { getImageUrl } from '../../config/api';
import './Sidebar.css';
import SearchClear from '../ui/SearchClear';

const SECTIONS = [
  {
    title: 'Sales',
    items: [
      { icon: LayoutDashboard, label: 'Overview', path: '/home' },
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
      { icon: SlidersHorizontal, label: 'Settings', path: '/settings' },
    ],
  },
];

const ROLE_LABELS = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };

const isActive = (pathname, path) =>
  pathname === path || pathname.startsWith(`${path}/`) || (path === '/home' && pathname === '/dashboard');

const initials = (name) => (name || 'A').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

const Sidebar = ({ sidebarOpen, setSidebarOpen, user, onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [orderQuery, setOrderQuery] = useState('');
  const searchRef = useRef(null);
  const me = user || undefined;
  const canSearchOrders = canOpenPath('/orders', me); // ⌘K order search

  const sections = SECTIONS
    .map(section => ({ ...section, items: section.items.filter(item => canOpenPath(item.path, me)) }))
    .filter(section => section.items.length > 0);

  // ⌘K / Ctrl+K jumps to the order search.
  useEffect(() => {
    if (!canSearchOrders) return undefined;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarOpen(true);
        setTimeout(() => searchRef.current?.focus(), 0);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [canSearchOrders, setSidebarOpen]);

  const closeOnMobile = () => { if (window.innerWidth < 1024) setSidebarOpen(false); };

  const goToOrder = (e) => {
    e.preventDefault();
    const q = orderQuery.trim().replace(/^#/, '');
    if (!q) return;
    setOrderQuery('');
    closeOnMobile();
    // A short number is the order id; anything else (e.g. ORD-1796644316971-885,
    // as the app shows it) is searched on the Orders page.
    if (/^\d{1,9}$/.test(q)) navigate(`/orders/${q}`);
    else navigate(`/orders?search=${encodeURIComponent(q)}`);
  };

  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'Admin';

  return (
    <aside className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
      <div className="sidebar-content">
        <div className="sidebar-header">
          <Link to={homePathFor(me)} className="sidebar-brand" onClick={closeOnMobile}>
            <img src="/favicon.svg" alt="" className="sidebar-brand-mark" />
            <span className="sidebar-brand-text">
              <strong>Canzey</strong>
              <span>Admin console</span>
            </span>
          </Link>
          <button className="sidebar-close-btn" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        {canSearchOrders && (
          <form className="sidebar-search" onSubmit={goToOrder} role="search">
            <Search size={15} />
            <input
              ref={searchRef}
              type="text"
              inputMode="numeric"
              placeholder="Go to order ID or ORD-…"
              value={orderQuery}
              onChange={(e) => setOrderQuery(e.target.value)}
              aria-label="Go to order number"
            />
            {orderQuery ? <SearchClear inline value={orderQuery} onClear={() => setOrderQuery('')} /> : <kbd>⌘K</kbd>}
          </form>
        )}

        <nav className="sidebar-nav" aria-label="Main">
          {sections.map(section => (
            <div className="sidebar-section" key={section.title}>
              <div className="sidebar-section-title">{section.title}</div>
              {section.items.map(item => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`sidebar-nav-item ${isActive(location.pathname, item.path) ? 'active' : ''}`}
                  aria-current={isActive(location.pathname, item.path) ? 'page' : undefined}
                  onClick={closeOnMobile}
                >
                  <item.icon size={17} className="sidebar-nav-icon" />
                  <span className="sidebar-nav-text">{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-user">
          <Link
            to="/profile"
            className={`sidebar-user-link ${location.pathname.startsWith('/profile') ? 'active' : ''}`}
            onClick={closeOnMobile}
            title="My profile"
          >
            <span className="cz-avatar">
              {user?.profile_url ? <img src={getImageUrl(user.profile_url)} alt="" /> : initials(displayName)}
            </span>
            <span className="sidebar-user-text">
              <strong>{displayName}</strong>
              <span>{ROLE_LABELS[user?.role] || user?.role || ''}</span>
            </span>
          </Link>
          <button type="button" className="sidebar-logout" onClick={onLogout} title="Log out" aria-label="Log out">
            <LogOut size={16} />
          </button>
        </div>
        <div className="sidebar-version">v{__APP_VERSION__} · {__BUILD_DATE__}</div>
      </div>
    </aside>
  );
};

export default Sidebar;
