import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Plus, Users, Download, ChevronDown, ChevronLeft, ChevronRight, ShoppingBag, Wallet, Sparkles,
  Ticket, Trophy, Phone, Bell, BellOff, MoreHorizontal, Eye, Send, Copy, MessageCircle, Check, ArrowDownUp,
  Mail, UserX,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import Tabs from '../../components/ui/Tabs';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { API_ENDPOINTS, getAuthHeaders, getJsonHeaders } from '../../config/api';
import { formatIQD } from '../../utils/money';
import CustomerModal from './components/CustomerModal';
import Avatar from './components/CustomerAvatar';
import {
  CUSTOMER_STATES, SIGN_IN, fullName, waLink, iraqDay, agoLabel, datePart, statusAsk,
  downloadCustomersCsv,
} from './customerUtils';
import '../orders/Orders.css';
import './Customers.css';

const PAGE_SIZES = [25, 50, 100, 200];

const SORTS = [
  { value: 'newest', label: 'Newest first', fn: (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id },
  { value: 'oldest', label: 'Oldest first', fn: (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id },
  { value: 'orders', label: 'Most orders', fn: (a, b) => b.orders_count - a.orders_count || b.paid_total - a.paid_total },
  { value: 'spent', label: 'Top spenders', fn: (a, b) => b.paid_total - a.paid_total || b.orders_count - a.orders_count },
  { value: 'recent', label: 'Last ordered', fn: (a, b) => (Date.parse(b.last_order_at) || 0) - (Date.parse(a.last_order_at) || 0) },
  { value: 'name', label: 'Name A–Z', fn: (a, b) => fullName(a).localeCompare(fullName(b)) },
];

// 1 … 4 5 [6] 7 8 … 20
const pageList = (page, pages) => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const nums = [...new Set([1, pages, page - 1, page, page + 1])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) out.push('…' + n); out.push(n); });
  return out;
};


// Small dropdown used for the sort button and each row's ⋯ menu. The menu floats in
// document.body so the list card never clips it, and opens upward near the bottom.
const Dropdown = ({ button, children, label }) => {
  const [pos, setPos] = useState(null);
  const wrap = useRef(null);
  const menu = useRef(null);
  const open = Boolean(pos);
  const close = () => setPos(null);
  const toggle = () => {
    if (open) { close(); return; }
    const r = wrap.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    setPos({
      right: Math.max(8, window.innerWidth - r.right),
      ...(below < 320 && r.top > below ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
  };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrap.current?.contains(e.target) && !menu.current?.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { close(); wrap.current?.querySelector('button')?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = [...(menu.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])];
      if (!list.length) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement);
      list[e.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length].focus();
    };
    const onMove = (e) => { if (!menu.current?.contains(e.target)) close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <span className="cu-dd" ref={wrap} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {button({ open, toggle })}
      {open && createPortal(
        <div ref={menu} className="cu-menu" role="menu" aria-label={label} style={pos} onClick={(e) => e.stopPropagation()}>
          {children(close)}
        </div>,
        document.body,
      )}
    </span>
  );
};

const MenuItem = ({ icon: Icon, tone = 'grey', label, current, onClick, close }) => (
  <button
    type="button"
    role="menuitem"
    className={`cu-menu-item is-${tone}${current ? ' is-current' : ''}`}
    onClick={() => { close(); if (!current) onClick(); }}
  >
    <span className="cu-menu-ico"><Icon size={14} /></span>
    <span className="cu-menu-label">{label}</span>
    {current && <span className="cu-menu-check"><Check size={11} strokeWidth={3} /></span>}
  </button>
);

const StatusPill = ({ customer }) => {
  if (customer.deleted_at) {
    return <span className="cu-status is-deleted"><UserX size={12} />Deleted account</span>;
  }
  const s = CUSTOMER_STATES[customer.status] || { label: customer.status || 'Unknown', tone: 'grey' };
  return <span className={`cu-status is-${s.tone}`}><i />{s.label}</span>;
};

const Customers = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [modal, setModal] = useState(null); // { customer } | { create: true }
  const [toast, setToast] = useState(null);
  const [copied, setCopied] = useState(null);
  const [dialog, setDialog] = useState(null);

  useEffect(() => { fetchCustomers(); }, []);

  // The order page links here as ?search=<email>.
  useEffect(() => {
    const q = searchParams.get('search');
    if (q) {
      setSearchTerm(q);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => { setPage(1); }, [searchTerm, statusFilter, sort, perPage]);

  const fetchCustomers = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.CUSTOMERS, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load customers');
      setCustomers(data.customers || []);
    } catch (err) {
      setLoadError(true);
      setToast({ type: 'error', message: err.message || 'Could not load customers' });
    } finally {
      setLoading(false);
    }
  };

  const copy = async (text, label) => {
    try {
      if (navigator.clipboard && document.hasFocus()) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy'); ta.remove();
        if (!ok) throw new Error('copy failed');
      }
      setCopied(label);
      setToast({ type: 'success', message: `Copied ${label}` });
      setTimeout(() => setCopied(c => (c === label ? null : c)), 1500);
    } catch {
      setToast({ type: 'error', message: `Could not copy the ${label}` });
    }
  };

  const confirmAsk = (ask, subject) => new Promise(resolve => setDialog({ ask, subject, resolve }));
  const closeDialog = useCallback((answer) => {
    setDialog(d => { d?.resolve(answer); return null; });
  }, []);

  const mergeCustomer = (updated) => {
    setCustomers(prev => prev.map(c => (c.id === updated.id ? { ...c, ...updated } : c)));
  };

  const changeStatus = async (customer, to) => {
    if (!(await confirmAsk(statusAsk(to), fullName(customer)))) return false;
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.UPDATE_CUSTOMER_STATUS(customer.id), {
        method: 'PATCH', headers: getJsonHeaders(), body: JSON.stringify({ status: to }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change the status');
      mergeCustomer({ id: customer.id, status: to });
      setToast({ type: 'success', message: `${fullName(customer)} is now ${CUSTOMER_STATES[to].label.toLowerCase()}` });
      return true;
    } catch (err) {
      setToast({ type: 'error', message: err.message });
      return false;
    }
  };

  // Counts for the tabs and the header.
  const counts = useMemo(() => {
    const live = customers.filter(c => !c.deleted_at);
    const monthAgo = Date.now() - 30 * 86400000;
    return {
      all: customers.length,
      active: live.filter(c => c.status === 'active').length,
      inactive: live.filter(c => c.status === 'inactive').length,
      suspended: live.filter(c => c.status === 'suspended').length,
      deleted: customers.length - live.length,
      buyers: customers.filter(c => c.orders_count > 0).length,
      newMonth: customers.filter(c => Date.parse(c.created_at) >= monthAgo).length,
      paid: customers.reduce((sum, c) => sum + (Number(c.paid_total) || 0), 0),
    };
  }, [customers]);

  const filtered = useMemo(() => {
    let list = customers;
    if (statusFilter === 'deleted') list = list.filter(c => c.deleted_at);
    else if (statusFilter !== 'all') list = list.filter(c => !c.deleted_at && c.status === statusFilter);
    const q = searchTerm.trim().toLowerCase();
    if (q) {
      const digits = q.replace(/\D/g, '');
      list = list.filter(c =>
        fullName(c).toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        String(c.id) === q.replace(/^#/, '') ||
        (digits.length >= 3 && String(c.phone_number || '').replace(/\D/g, '').includes(digits)));
    }
    const s = SORTS.find(x => x.value === sort) || SORTS[0];
    return [...list].sort(s.fn);
  }, [customers, statusFilter, searchTerm, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const pageRows = filtered.slice((page - 1) * perPage, page * perPage);
  const from = filtered.length ? (page - 1) * perPage + 1 : 0;
  const to = Math.min(page * perPage, filtered.length);
  const today = iraqDay(new Date());
  const isFiltering = Boolean(searchTerm.trim()) || statusFilter !== 'all';

  const TABS = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'active', label: 'Active', count: counts.active },
    { value: 'inactive', label: 'Inactive', count: counts.inactive },
    { value: 'suspended', label: 'Suspended', count: counts.suspended },
    ...(counts.deleted ? [{ value: 'deleted', label: 'Deleted', count: counts.deleted }] : []),
  ];

  const exportCsv = () => {
    if (!filtered.length) return;
    downloadCustomersCsv(filtered);
    setToast({ type: 'success', message: `Exported ${filtered.length} customer${filtered.length === 1 ? '' : 's'}` });
  };

  const ordersLink = (c) => `/orders?search=${encodeURIComponent(c.email || fullName(c))}`;

  return (
    <Layout fill>
      <div className="orders-page cu-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Customers</h1>
              {customers.length > 0 ? (
                <div className="or-stats">
                  <span className="or-stat"><Users size={13} /><b>{counts.all}</b> customer{counts.all === 1 ? '' : 's'}</span>
                  <span className="or-stat"><Sparkles size={13} /><b>{counts.newMonth}</b> new in 30 days</span>
                  <span className="or-stat"><ShoppingBag size={13} /><b>{counts.buyers}</b> ordered</span>
                  <span className="or-stat"><Wallet size={13} /><b>{formatIQD(counts.paid)}</b> paid</span>
                </div>
              ) : (
                <p className="or-sub">Customer accounts from the app.</p>
              )}
            </div>
            <div className="cu-head-actions">
              <button type="button" className="or-cta" onClick={exportCsv} disabled={!filtered.length}>
                <Download size={13} /> Export CSV
              </button>
              <button type="button" className="cu-add" onClick={() => setModal({ create: true })}>
                <Plus size={14} /> Add customer
              </button>
            </div>
          </div>

          <div className="or-bar">
            <Tabs label="Filter by status" value={statusFilter} onChange={setStatusFilter} items={TABS} />
            <div className="or-bar-right">
              <div className="or-search cu-search">
                <Search size={13} />
                <input
                  type="text"
                  placeholder="Name, email, phone or ID"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search customers"
                />
              </div>
              <Dropdown
                label="Sort customers"
                button={({ open, toggle }) => (
                  <button type="button" className={`or-filter-btn${open || sort !== 'newest' ? ' is-on' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
                    <ArrowDownUp size={12} /> {SORTS.find(s => s.value === sort)?.label} <ChevronDown size={12} />
                  </button>
                )}
              >
                {(close) => SORTS.map(s => (
                  <button key={s.value} type="button" role="menuitem" className={`cu-menu-item is-plain${sort === s.value ? ' is-current' : ''}`} onClick={() => { setSort(s.value); close(); }}>
                    <span className="cu-menu-label">{s.label}</span>
                    {sort === s.value && <span className="cu-menu-check"><Check size={11} strokeWidth={3} /></span>}
                  </button>
                ))}
              </Dropdown>
            </div>
          </div>
        </div>

        <div className="or-scroll">
          <div className="or-card" role="table" aria-label="Customers">
            <div className="or-row cu-row or-head" role="row">
              <span role="columnheader">Customer</span>
              <span role="columnheader">Orders</span>
              <span role="columnheader">Paid</span>
              <span role="columnheader" className="cu-tix-col">Tickets</span>
              <span role="columnheader">Status</span>
              <span role="columnheader" className="cu-joined-col">Joined</span>
              <span role="columnheader"><span className="customers-sr">Actions</span></span>
            </div>

            {loading && customers.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading customers</div>
            ) : loadError && customers.length === 0 ? (
              <div className="cz-empty">
                <Users /><span className="cz-empty-title">Could not load customers</span>
                <button type="button" className="or-cta" onClick={fetchCustomers}>Try again</button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="cz-empty">
                <Users />
                <span className="cz-empty-title">No customers found</span>
                {isFiltering ? 'Try a different search or status.' : 'Customers who sign up in the app appear here.'}
              </div>
            ) : pageRows.map((c) => {
              const name = fullName(c);
              const wa = waLink(c.phone_number);
              const st = c.status || 'active';
              return (
                <div
                  key={c.id}
                  role="row"
                  tabIndex={0}
                  className={`or-row cu-row or-item${c.deleted_at ? ' is-deleted' : ''}`}
                  onClick={() => setModal({ customer: c })}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setModal({ customer: c }); }}
                >
                  <span role="cell" className="cu-who">
                    <Avatar customer={c} />
                    <span className="cu-who-text">
                      <span className="cu-name-line">
                        <span className="cu-name">{name}</span>
                        <span className="cu-id">#{c.id}</span>
                      </span>
                      <span className="cu-email">{c.email || 'No email'}</span>
                      <span className="or-facts cu-facts">
                        <span className="or-fact" title="Phone"><Phone size={12} />{c.phone_number || 'No phone'}</span>
                        <span className="or-fact" title="How they sign in"><Mail size={12} />{SIGN_IN[c.auth_method] || 'Email'}</span>
                        <span className={`or-fact${c.has_push ? ' cu-push-on' : ''}`} title={c.has_push ? 'Gets phone notifications' : 'No phone notifications (inbox only)'}>
                          {c.has_push ? <Bell size={12} /> : <BellOff size={12} />}{c.has_push ? 'Push on' : 'Push off'}
                        </span>
                      </span>
                    </span>
                  </span>

                  <span role="cell" className="cu-orders">
                    {c.orders_count > 0 ? (
                      <>
                        <span className="cu-big"><b>{c.orders_count}</b> order{c.orders_count === 1 ? '' : 's'}</span>
                        <span className="or-cell-sub">
                          {c.open_orders > 0 ? <span className="cu-open">{c.open_orders} open · </span> : null}
                          last {agoLabel(c.last_order_at).toLowerCase()}
                        </span>
                      </>
                    ) : (
                      <span className="cu-none">No orders yet</span>
                    )}
                  </span>

                  <span role="cell" className="cu-money">
                    {c.paid_total > 0 ? (
                      <>
                        <span className="cu-amount">{formatIQD(c.paid_total).replace('IQD ', '')}<small>IQD</small></span>
                        <span className="or-cell-sub">from {c.paid_orders} paid order{c.paid_orders === 1 ? '' : 's'}</span>
                      </>
                    ) : (
                      <span className="cu-none">{c.orders_count > 0 ? 'Nothing paid yet' : '—'}</span>
                    )}
                  </span>

                  <span role="cell" className="cu-tix-col">
                    <span className={`cu-tix${c.tickets_count ? (c.wins_count ? ' is-won' : '') : ' is-empty'}`}>
                      <span className="cu-tix-ico">{c.wins_count > 0 ? <Trophy size={14} /> : <Ticket size={14} />}</span>
                      <span className="cu-tix-text">
                        {c.tickets_count > 0 ? (
                          <>
                            <b>{c.tickets_count} ticket{c.tickets_count === 1 ? '' : 's'}</b>
                            {c.wins_count > 0
                              ? <span className="cu-win">{c.wins_count} win{c.wins_count === 1 ? '' : 's'}</span>
                              : <span className="or-cell-sub">No wins yet</span>}
                          </>
                        ) : <span className="cu-none">No tickets</span>}
                      </span>
                    </span>
                  </span>

                  <span role="cell"><StatusPill customer={c} /></span>

                  <span role="cell" className="or-placed cu-joined-col" title={`${datePart(c.created_at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} (Iraq time)`}>
                    <span className={`or-cal${iraqDay(new Date(c.created_at)) === today ? ' is-today' : ''}`} aria-hidden="true">
                      <small>{datePart(c.created_at, { month: 'short' })}</small>
                      <b>{datePart(c.created_at, { day: 'numeric' })}</b>
                    </span>
                    <span className="or-when">
                      <span className="or-day">{agoLabel(c.created_at)}</span>
                      <span className="or-cell-sub">{datePart(c.created_at, { year: 'numeric' })}</span>
                    </span>
                  </span>

                  <span role="cell" className="cu-actions">
                    <Dropdown
                      label={`Actions for ${name}`}
                      button={({ open, toggle }) => (
                        <button type="button" className={`cu-kebab${open ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${name}`}>
                          <MoreHorizontal size={16} />
                        </button>
                      )}
                    >
                      {(close) => (
                        <>
                          <div className="cu-menu-group">
                            <MenuItem close={close} icon={Eye} tone="rose" label="Open details" onClick={() => setModal({ customer: c })} />
                            <MenuItem close={close} icon={ShoppingBag} tone="blue" label={c.orders_count ? `View ${c.orders_count} order${c.orders_count === 1 ? '' : 's'}` : 'View orders'} onClick={() => navigate(ordersLink(c))} />
                            {!c.deleted_at && <MenuItem close={close} icon={Send} tone="amber" label="Send notification" onClick={() => navigate(`/notifications?customer=${c.id}`)} />}
                          </div>
                          <div className="cu-menu-group">
                            {c.email && <MenuItem close={close} icon={copied === 'email' ? Check : Copy} label="Copy email" onClick={() => copy(c.email, 'email')} />}
                            {c.phone_number && <MenuItem close={close} icon={Copy} label="Copy phone" onClick={() => copy(c.phone_number, 'phone number')} />}
                            {wa && <MenuItem close={close} icon={MessageCircle} tone="green" label="WhatsApp" onClick={() => window.open(wa, '_blank', 'noopener,noreferrer')} />}
                          </div>
                          {!c.deleted_at && (
                            <div className="cu-menu-group">
                              <span className="cu-menu-title">Status</span>
                              {Object.entries(CUSTOMER_STATES).map(([value, s]) => (
                                <MenuItem key={value} close={close} icon={s.icon} tone={value === 'suspended' ? 'danger' : s.tone} label={s.label} current={st === value} onClick={() => changeStatus(c, value)} />
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </Dropdown>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="or-foot">
          <span className="or-showing">
            {filtered.length > 0 ? <>Showing <b>{from}</b> to <b>{to}</b> of <b>{filtered.length}</b></> : 'No customers'}
          </span>
          <span className="or-perpage">
            <span className="cz-tabs or-sizes" role="group" aria-label="Customers per page">
              {PAGE_SIZES.map(n => (
                <button key={n} type="button" className={`cz-tab${perPage === n ? ' is-active' : ''}`} aria-pressed={perPage === n} onClick={() => setPerPage(n)}>{n}</button>
              ))}
            </span>
            per page
          </span>
          <nav className="or-pages" aria-label="Pages">
            <button type="button" className="or-page-arrow" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Previous page"><ChevronLeft size={16} /></button>
            {pageList(page, pages).map(n => (typeof n === 'string'
              ? <span key={n} className="or-gap">…</span>
              : <button key={n} type="button" className={`or-page${n === page ? ' is-active' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button type="button" className="or-page-arrow" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page >= pages} aria-label="Next page"><ChevronRight size={16} /></button>
          </nav>
        </div>

        {modal && (
          <CustomerModal
            customer={modal.customer || null}
            onClose={() => setModal(null)}
            onUpdate={mergeCustomer}
            onSaved={(u) => setToast({ type: 'success', message: `Saved ${fullName(u)}` })}
            onCreate={(created) => { setCustomers(prev => [{ orders_count: 0, open_orders: 0, paid_total: 0, tickets_count: 0, wins_count: 0, ...created }, ...prev]); setToast({ type: 'success', message: 'Customer created' }); }}
            onStatus={changeStatus}
            onCopy={copy}
            copied={copied}
          />
        )}
      </div>
    </Layout>
  );
};

export default Customers;
