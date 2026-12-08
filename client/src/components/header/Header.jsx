import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, Bell, ChevronRight, Eye, Clock3, Radio, FlaskConical } from 'lucide-react';
import './Header.css';
import { accessLevel, canOpenPath, hasFullAccess, sectionForPath } from '../../utils/roles';
import { pageForPath } from '../sidebar/navConfig';
import { IRAQ_TZ } from '../../utils/time';
import { useZmcMode } from '../../utils/zmcMode';

const iraqTime = () => new Date().toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: '2-digit', minute: '2-digit' });

/** Current Iraq time, refreshed every 20 s. Admin dates are entered in Iraq time. */
const useIraqClock = () => {
  const [now, setNow] = useState(iraqTime);
  useEffect(() => {
    const id = setInterval(() => setNow(iraqTime()), 20000);
    return () => clearInterval(id);
  }, []);
  return now;
};

/** Top bar of the page sheet: menu toggle, where you are, and the state that matters right now. */
const Header = ({ setSidebarOpen, sidebarOpen, user }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const me = user || undefined;
  const [first, second] = pathname.split('/').filter(Boolean);
  const page = pageForPath(pathname);
  const section = sectionForPath(pathname);
  const viewOnly = Boolean(section) && accessLevel(section, me) === 'view';
  const canOrders = canOpenPath('/orders', me);
  const canNotify = canOpenPath('/notifications', me);
  const zmcMode = useZmcMode(canOrders);
  const clock = useIraqClock();
  const PageIcon = page?.icon;

  const detail = second ? (first === 'orders' ? `#${second}` : second) : null;
  const zmcLive = zmcMode === 'prod';

  return (
    <header className="admin-header">
      <div className="header-left">
        <button
          type="button"
          className="header-icon-btn"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label={sidebarOpen ? 'Hide menu' : 'Show menu'}
          title={sidebarOpen ? 'Hide menu' : 'Show menu'}
        >
          {sidebarOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
        </button>
        <span className="header-divider" aria-hidden="true" />
        <nav className="header-crumbs" aria-label="Breadcrumb">
          {page ? (
            <>
              <span className="header-page-ico" aria-hidden="true">{PageIcon && <PageIcon size={15} />}</span>
              <span className="header-group">{page.group}</span>
              <ChevronRight size={13} className="header-crumb-sep" aria-hidden="true" />
              {detail
                ? <Link to={page.path}>{page.label}</Link>
                : <strong aria-current="page">{page.label}</strong>}
              {detail && (
                <>
                  <ChevronRight size={13} className="header-crumb-sep" aria-hidden="true" />
                  <strong className="header-detail" aria-current="page">{detail}</strong>
                </>
              )}
            </>
          ) : (
            <strong aria-current="page">Page not found</strong>
          )}
        </nav>
      </div>

      <div className="header-right">
        {viewOnly && (
          <span className="header-chip is-view" title="Your account can look at this section but not change it">
            <Eye size={13} /> View only
          </span>
        )}
        {zmcMode && (
          hasFullAccess(me) ? (
            <Link
              to="/settings"
              className={`header-chip ${zmcLive ? 'is-live' : 'is-sandbox'}`}
              title={zmcLive ? 'New ZMC bookings are real shipments. Change on Settings.' : 'New ZMC bookings are tests. Change on Settings.'}
            >
              {zmcLive ? <Radio size={13} /> : <FlaskConical size={13} />}
              ZMC {zmcLive ? 'Live' : 'Sandbox'}
            </Link>
          ) : (
            <span className={`header-chip ${zmcLive ? 'is-live' : 'is-sandbox'}`} title={zmcLive ? 'New ZMC bookings are real shipments' : 'New ZMC bookings are tests'}>
              {zmcLive ? <Radio size={13} /> : <FlaskConical size={13} />}
              ZMC {zmcLive ? 'Live' : 'Sandbox'}
            </span>
          )
        )}
        <span className="header-clock" title="Iraq time (UTC+3). Dates you enter in the admin are Iraq time.">
          <Clock3 size={13} /> {clock} <small>Iraq</small>
        </span>
        {canNotify && (
          <>
            <span className="header-divider" aria-hidden="true" />
            <button
              type="button"
              className={`header-icon-btn ${first === 'notifications' ? 'is-on' : ''}`}
              onClick={() => navigate('/notifications')}
              title="Send a notification"
              aria-label="Send a notification"
            >
              <Bell size={16} />
            </button>
          </>
        )}
      </div>
    </header>
  );
};

export default Header;
