import React, { useEffect, useRef, useState } from 'react';
import { X, Search, LogOut, CornerDownLeft, ChevronRight } from 'lucide-react';
import { SECTIONS } from './navConfig';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { canOpenPath, homePathFor } from '../../utils/roles';
import { getImageUrl } from '../../config/api';
import './Sidebar.css';
import SearchClear from '../ui/SearchClear';

const ROLE_LABELS = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };
const ROLE_TONES = { super_admin: 'rose', admin: 'violet', manager: 'blue', staff: 'grey' };
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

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
  const q = orderQuery.trim().replace(/^#/, '');
  const hint = !q ? null : /^\d{1,9}$/.test(q) ? `Open order #${q}` : `Search orders for “${q}”`;
  const tone = ROLE_TONES[user?.role] || 'grey';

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
          <form className={`sidebar-search${hint ? ' has-hint' : ''}`} onSubmit={goToOrder} role="search">
            <div className="sidebar-search-field">
              <Search size={15} className="sidebar-search-ico" />
              <input
                ref={searchRef}
                type="text"
                placeholder="Find an order"
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { setOrderQuery(''); e.currentTarget.blur(); } }}
                aria-label="Go to order number"
              />
              {orderQuery
                ? <SearchClear inline value={orderQuery} onClear={() => setOrderQuery('')} />
                : <kbd title="Keyboard shortcut">{IS_MAC ? '⌘' : 'Ctrl'} K</kbd>}
            </div>
            {hint && (
              <button type="submit" className="sidebar-search-hint">
                <CornerDownLeft size={13} />
                <span>{hint}</span>
              </button>
            )}
          </form>
        )}

        <nav className="sidebar-nav" aria-label="Main">
          {sections.map(section => (
            <div className="sidebar-section" key={section.title}>
              <div className="sidebar-section-title">{section.title}</div>
              {section.items.map(item => {
                const active = isActive(location.pathname, item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`sidebar-nav-item ${active ? 'active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={closeOnMobile}
                  >
                    <span className="sidebar-nav-icon"><item.icon size={16} /></span>
                    <span className="sidebar-nav-text">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className={`sidebar-user is-${tone}`}>
            <Link
              to="/profile"
              className={`sidebar-user-link ${location.pathname.startsWith('/profile') ? 'active' : ''}`}
              onClick={closeOnMobile}
              title="My profile"
            >
              <span className="sidebar-avatar">
                {user?.profile_url ? <img src={getImageUrl(user.profile_url)} alt="" /> : initials(displayName)}
                <i className="sidebar-online" aria-hidden="true" />
              </span>
              <span className="sidebar-user-text">
                <strong>{displayName}</strong>
                <span className="sidebar-role">{ROLE_LABELS[user?.role] || user?.role || ''}</span>
              </span>
              <ChevronRight size={14} className="sidebar-user-chev" />
            </Link>
            <button type="button" className="sidebar-logout" onClick={onLogout} title="Log out" aria-label="Log out">
              <LogOut size={15} />
            </button>
          </div>
          <div className="sidebar-version">v{__APP_VERSION__} · {__BUILD_DATE__}</div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
