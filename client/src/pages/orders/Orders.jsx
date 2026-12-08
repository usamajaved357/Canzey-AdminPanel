import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Package, Clock, XCircle, Download, Heart, Shirt, ChevronDown, ChevronLeft, ChevronRight,
  CalendarDays, LayoutList, Loader, Truck, PackageCheck, Wallet, CheckCircle2, RotateCcw,
  MoreHorizontal, Check, ArrowUpRight, PackageOpen, Copy,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import Tabs from '../../components/ui/Tabs';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import './Orders.css';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import { downloadOrdersCsv } from './ordersCsv';

const PAGE_SIZES = [25, 50, 100, 200];

const ORDER_STATES = {
  pending: { label: 'Pending', sub: 'Not packed yet', tone: 'amber', icon: Clock },
  processing: { label: 'Processing', sub: 'Being packed', tone: 'blue', icon: Loader },
  shipped: { label: 'Shipped', sub: 'With the courier', tone: 'rose', icon: Truck },
  delivered: { label: 'Delivered', sub: 'Reached the customer', tone: 'green', icon: PackageCheck },
  cancelled: { label: 'Cancelled', sub: 'Order stopped', tone: 'red', icon: XCircle },
};
const PAY_STATES = {
  pending: { label: 'Unpaid', sub: 'Not confirmed yet', tone: 'amber', icon: Wallet },
  paid: { label: 'Paid', sub: 'Money received', tone: 'green', icon: CheckCircle2 },
  failed: { label: 'Failed', sub: 'Payment did not go through', tone: 'red', icon: XCircle },
  refunded: { label: 'Refunded', sub: 'Money returned', tone: 'grey', icon: RotateCcw },
};
const PAY_METHODS = { cod: 'Cash on delivery', demo: 'Test payment', card: 'Card' };

// Read-only state: coloured dot + label, a short line under it.
const StateBadge = ({ states, value, sub }) => {
  const s = states[value] || { label: value, sub: '', tone: 'grey' };
  return (
    <span className="or-stack">
      <span className={`or-badge is-${s.tone}`}><i />{s.label}</span>
      <span className="or-cell-sub">{sub ?? s.sub}</span>
    </span>
  );
};

// The one obvious next step for an order, shown as a button on the row.
const nextStep = (order) => {
  const status = order.order_status || 'pending';
  const pay = order.payment_status || 'pending';
  if (order.is_fully_donated && status !== 'cancelled') {
    return pay === 'pending' ? { pay: 'paid', label: 'Mark paid', icon: Wallet } : null;
  }
  if (status === 'pending') return { status: 'processing', label: 'Start packing', icon: PackageOpen };
  if (status === 'processing') return { status: 'shipped', label: 'Mark shipped', icon: Truck };
  if (status === 'shipped') return { status: 'delivered', label: 'Mark delivered', icon: PackageCheck };
  if (status === 'delivered' && pay === 'pending') return { pay: 'paid', label: 'Mark paid', icon: Wallet };
  return null;
};

// Changes that need a second look before they go out (the customer gets a push).
const CONFIRM = {
  'status:cancelled': 'Cancel this order? The customer is notified.',
  'pay:refunded': 'Mark this order as refunded?',
  'pay:failed': 'Mark this payment as failed?',
};

// "More" menu: every order and payment state, the current one ticked.
const RowMenu = ({ order, anchor, onPick, onOpen, onClose }) => {
  const ref = React.useRef(null);
  const [pos, setPos] = useState(null);

  React.useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const h = ref.current?.offsetHeight || 420;
    const w = ref.current?.offsetWidth || 264;
    const below = window.innerHeight - r.bottom - 8;
    const top = below >= h ? r.bottom + 6 : Math.max(8, r.top - h - 6);
    setPos({ top, left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) });
  }, [anchor]);

  useEffect(() => {
    const away = (e) => { if (!ref.current?.contains(e.target) && !anchor.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === 'Escape') { onClose(); anchor.focus(); } };
    const scroll = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', onClose);
    ref.current?.querySelector('button:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  const status = order.order_status || 'pending';
  const pay = order.payment_status || 'pending';
  const group = (title, states, current, kind) => (
    <div className="or-menu-group" role="group" aria-label={title}>
      <div className="or-menu-title">{title}</div>
      {Object.entries(states).map(([v, o]) => {
        const Icon = o.icon;
        const on = v === current;
        return (
          <button key={v} type="button" role="menuitemradio" aria-checked={on} disabled={on}
            className={`or-menu-item is-${o.tone}${on ? ' is-on' : ''}`} onClick={() => onPick(kind, v)}>
            <span className="or-menu-icon"><Icon size={14} /></span>
            <span className="or-menu-text"><b>{o.label}</b><small>{o.sub}</small></span>
            {on && <Check size={15} className="or-menu-check" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={ref} className="or-menu" role="menu" aria-label={`Change order ${order.order_number || order.id}`}
      style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden', top: 0, left: 0 }}
      onClick={(e) => e.stopPropagation()}>
      {group('Order status', ORDER_STATES, status, 'status')}
      {group('Payment', PAY_STATES, pay, 'pay')}
      <button type="button" role="menuitem" className="or-menu-item or-menu-open" onClick={onOpen}>
        <span className="or-menu-icon"><ArrowUpRight size={14} /></span>
        <span className="or-menu-text"><b>Open order</b><small>Items, address, shipping, tickets</small></span>
      </button>
    </div>
  );
};

// 1 … 4 5 [6] 7 8 … 20
const pageList = (page, pages) => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1]);
  const nums = [...set].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) out.push('…' + n);
    out.push(n);
  });
  return out;
};

const iraqDay = (d) => d.toLocaleDateString('en-CA', { timeZone: IRAQ_TZ });

const Orders = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showDates, setShowDates] = useState(false);
  const [toast, setToast] = useState(null);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [appliedSearch, setAppliedSearch] = useState('');
  const [stats, setStats] = useState(null);
  const [menu, setMenu] = useState(null); // { order, anchor }
  const [busyId, setBusyId] = useState(null);
  const closeMenu = React.useCallback(() => setMenu(null), []);
  const [copied, setCopied] = useState(null);
  const copyNumber = async (num) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopied(num);
      setTimeout(() => setCopied(c => (c === num ? null : c)), 1500);
    } catch {
      setToast({ type: 'error', message: 'Could not copy the order number' });
    }
  };
  const orderRef = (o) => o.order_number || `#${o.id}`;

  // The sidebar's "Go to order" sends order numbers here as ?search=.
  useEffect(() => {
    const q = searchParams.get('search');
    if (q) {
      setSearchTerm(q);
      setAppliedSearch(q);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Search runs on the server across all orders; wait for typing to pause.
  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchTerm.trim()), 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [filterStatus, startDate, endDate, appliedSearch, perPage]);

  useEffect(() => {
    fetchOrders();
  }, [filterStatus, startDate, endDate, appliedSearch, page, perPage]);

  const buildFilterQuery = () => {
    const params = new URLSearchParams();
    if (filterStatus !== 'all') params.set('status', filterStatus);
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
    if (appliedSearch) params.set('search', appliedSearch);
    return params;
  };

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const params = buildFilterQuery();
      params.set('page', String(page));
      params.set('limit', String(perPage));

      const response = await fetch(`${API_BASE_URL}/api/orders/admin/all?${params}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();

      if (data.success) {
        setOrders(data.orders || []);
        setPagination({
          total: data.pagination?.total ?? (data.orders || []).length,
          pages: data.pagination?.pages ?? 1,
        });
        setStats(data.stats || null);
      } else {
        setToast({ type: 'error', message: data.message || 'Error loading orders' });
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Error loading orders' });
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const token = localStorage.getItem('token');
      const params = buildFilterQuery();
      params.set('include_items', 'true');
      params.set('limit', '5000');
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/all?${params}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();

      if (!data.success) {
        setToast({ type: 'error', message: data.message || 'Failed to export' });
        return;
      }
      if (!data.orders?.length) {
        setToast({ type: 'error', message: 'No orders match these filters.' });
        return;
      }

      downloadOrdersCsv(data.orders);
      const orderCount = new Set(data.orders.map(o => o.id)).size;
      setToast({ type: 'success', message: `Exported ${orderCount} order(s), ${data.orders.length} item row(s).` });
    } catch (error) {
      setToast({ type: 'error', message: 'Failed to export' });
    } finally {
      setExporting(false);
    }
  };

  const handleStatusUpdate = async (orderId, newStatus, ref = `#${orderId}`) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success !== false) {
        setToast({ type: 'success', message: `${ref} is now ${ORDER_STATES[newStatus]?.label.toLowerCase() || newStatus}` });
        await fetchOrders();
      } else {
        setToast({ type: 'error', message: data.message || 'Could not update the order status' });
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Error updating status' });
    }
  };

  const handlePaymentUpdate = async (orderId, newPaymentStatus, ref = `#${orderId}`) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/${orderId}/payment`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ payment_status: newPaymentStatus })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success !== false) {
        setToast({ type: 'success', message: `${ref} payment: ${PAY_STATES[newPaymentStatus]?.label.toLowerCase() || newPaymentStatus}` });
        await fetchOrders();
      } else {
        setToast({ type: 'error', message: data.message || 'Could not update payment status' });
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Error updating payment status' });
    }
  };

  const applyChange = async (order, kind, value) => {
    setMenu(null);
    const ask = CONFIRM[`${kind}:${value}`];
    if (ask && !window.confirm(`${orderRef(order)}\n\n${ask}`)) return;
    setBusyId(order.id);
    try {
      if (kind === 'status') await handleStatusUpdate(order.id, value, orderRef(order));
      else await handlePaymentUpdate(order.id, value, orderRef(order));
    } finally {
      setBusyId(null);
    }
  };

  const handleViewOrder = (orderId) => {
    navigate(`/orders/${orderId}`);
  };

  const today = iraqDay(new Date());
  const yesterday = iraqDay(new Date(Date.now() - 86400000));
  const dayLabel = (iso) => {
    const d = new Date(iso);
    const key = iraqDay(d);
    if (key === today) return 'Today';
    if (key === yesterday) return 'Yesterday';
    const sameYear = key.slice(0, 4) === today.slice(0, 4);
    return d.toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
  };
  const timeLabel = (iso) =>
    new Date(iso).toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();

  const STATUS_TABS = [
    { value: 'all', label: 'All orders', count: stats?.total_orders, icon: LayoutList },
    { value: 'pending', label: 'Pending', count: stats?.pending_orders },
    { value: 'processing', label: 'Processing', count: stats?.processing_orders },
    { value: 'shipped', label: 'Shipped', count: stats?.shipped_orders },
    { value: 'delivered', label: 'Delivered', count: stats?.delivered_orders },
    { value: 'cancelled', label: 'Cancelled', count: stats?.cancelled_orders },
  ].map(t => ({ ...t, count: filterStatus === 'all' && t.count !== undefined ? Number(t.count) : undefined }));

  const hasFilters = Boolean(startDate || endDate || filterStatus !== 'all' || searchTerm);
  const datesSet = [startDate, endDate].filter(Boolean).length;
  const needAction = stats ? Number(stats.pending_orders || 0) + Number(stats.processing_orders || 0) : 0;
  const from = pagination.total ? (page - 1) * perPage + 1 : 0;
  const to = Math.min(page * perPage, pagination.total);

  return (
    <Layout fill>
      <div className="orders-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <div className="or-top">
          <div className="or-head-row">
            <div>
              <h1 className="or-title">Orders</h1>
              <p className="or-sub">
                {stats
                  ? <>{stats.total_orders} order{Number(stats.total_orders) === 1 ? '' : 's'}{needAction > 0 && <> · <strong>{needAction} need action</strong></>} · {formatIQD(stats.paid_revenue)} paid · Dates are Iraq time</>
                  : 'Every order from the app. Dates are Iraq time.'}
              </p>
            </div>
            <button type="button" onClick={handleExportCSV} disabled={exporting || orders.length === 0} className="or-cta">
              <span><Download size={14} /></span> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>

          <div className="or-bar">
            <Tabs label="Filter by status" value={filterStatus} onChange={setFilterStatus} items={STATUS_TABS} />
            <div className="or-bar-right">
              <div className="or-search">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Order no., name or email"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search orders"
                />
              </div>
              <button
                type="button"
                className={`or-filter-btn${showDates || datesSet ? ' is-on' : ''}`}
                onClick={() => setShowDates(v => !v)}
                aria-expanded={showDates}
              >
                <CalendarDays size={14} /> {datesSet ? `Dates · ${datesSet}` : 'Any date'} <ChevronDown size={13} />
              </button>
            </div>
          </div>

          {showDates && (
            <div className="or-dates">
              <label>
                From
                <input type="date" className="cz-input" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              <label>
                To
                <input type="date" className="cz-input" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
              </label>
              {hasFilters && (
                <button
                  type="button"
                  className="cz-btn cz-btn-ghost cz-btn-sm"
                  onClick={() => { setStartDate(''); setEndDate(''); setFilterStatus('all'); setSearchTerm(''); }}
                >
                  <XCircle /> Clear filters
                </button>
              )}
            </div>
          )}
        </div>

        <div className="or-scroll">
          <div className="or-card" role="table" aria-label="Orders">
            <div className="or-row or-head" role="row">
              <span role="columnheader">Order</span>
              <span role="columnheader" className="or-c">Status</span>
              <span role="columnheader" className="or-c">Payment</span>
              <span role="columnheader" className="or-c">Total</span>
              <span role="columnheader" className="or-c or-placed-col">Placed</span>
              <span role="columnheader" className="or-r">Actions</span>
            </div>

            {loading && orders.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading orders</div>
            ) : orders.length === 0 ? (
              <div className="cz-empty"><Package /><span className="cz-empty-title">No orders match these filters</span>Try another status or date range.</div>
            ) : orders.map((order) => {
              const name = `${order.first_name || ''} ${order.last_name || ''}`.trim() || 'Guest';
              const units = Number(order.total_units) || 0;
              const donated = Number(order.donated_items) || 0;
              const extra = Number(order.items_count) - 1;
              const status = order.order_status || 'pending';
              const pay = order.payment_status || 'pending';
              const statusSub = order.is_fully_donated && status !== 'cancelled' ? 'Donated, nothing to ship' : null;
              const method = PAY_METHODS[order.payment_method] || (order.payment_method ? String(order.payment_method) : null);
              const next = nextStep(order);
              const busy = busyId === order.id;
              const menuOpen = menu?.order.id === order.id;
              return (
                <div
                  key={order.id}
                  role="row"
                  tabIndex={0}
                  className={`or-row or-item${loading && !busy ? ' is-stale' : ''}${menuOpen ? ' is-menu' : ''}`}
                  onClick={() => handleViewOrder(order.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) handleViewOrder(order.id); }}
                >
                  <span role="cell" className="or-order">
                    {order.first_image
                      ? <img src={getImageUrl(order.first_image)} alt="" />
                      : <span className="or-thumb"><Shirt size={18} /></span>}
                    <span className="or-order-text">
                      <span className="or-order-line">
                        <span className="or-order-title">{order.first_item || 'Order'}{extra > 0 ? ` + ${extra} more` : ''}</span>
                        {donated > 0 && <span className="or-don"><Heart size={11} /> {order.is_fully_donated ? 'All donated' : `${donated} donated`}</span>}
                      </span>
                      <span className="or-order-meta">
                        <span className="or-num" title="Order number the customer sees in the app">
                          {order.order_number || `#${order.id}`}
                          {order.order_number && (
                            <button type="button" className="or-copy" aria-label={`Copy order number ${order.order_number}`}
                              onClick={(e) => { e.stopPropagation(); copyNumber(order.order_number); }}
                              onKeyDown={(e) => e.stopPropagation()}>
                              {copied === order.order_number ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          )}
                        </span>
                        <span>{name}</span>
                        <span>{units} shirt{units === 1 ? '' : 's'}</span>
                      </span>
                    </span>
                  </span>

                  <span role="cell" className="or-c">
                    <StateBadge states={ORDER_STATES} value={status} sub={statusSub} />
                  </span>

                  <span role="cell" className="or-c">
                    <StateBadge states={PAY_STATES} value={pay} sub={method || PAY_STATES[pay]?.sub} />
                  </span>

                  <span role="cell" className="or-c or-total">
                    <span className="or-amount"><small>IQD</small> {formatIQD(order.total_amount).replace('IQD ', '')}</span>
                  </span>

                  <span role="cell" className="or-c or-placed or-placed-col">
                    <span className="or-day">{dayLabel(order.created_at)}</span>
                    <span className="or-cell-sub">{timeLabel(order.created_at)}</span>
                  </span>

                  <span role="cell" className="or-actions" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    {next ? (
                      <button type="button" className="or-next" disabled={busy}
                        onClick={() => applyChange(order, next.status ? 'status' : 'pay', next.status || next.pay)}>
                        {busy ? <span className="cz-spinner" /> : <next.icon size={14} />} {next.label}
                      </button>
                    ) : (
                      <span className="or-done">{status === 'cancelled' ? 'Stopped' : 'All done'}</span>
                    )}
                    <button type="button" className={`or-more${menuOpen ? ' is-open' : ''}`} disabled={busy}
                      aria-label={`More actions for order ${order.order_number || order.id}`} aria-haspopup="menu" aria-expanded={menuOpen}
                      onClick={(e) => { const a = e.currentTarget; setMenu(m => (m?.order.id === order.id ? null : { order, anchor: a })); }}>
                      <MoreHorizontal size={16} />
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="or-foot">
          <span className="or-showing">
            {pagination.total > 0 ? <>Showing <b>{from}</b> to <b>{to}</b> of <b>{pagination.total}</b></> : 'No orders'}
          </span>
          <span className="or-perpage">
            <span className="cz-tabs or-sizes" role="group" aria-label="Orders per page">
              {PAGE_SIZES.map(n => (
                <button key={n} type="button" className={`cz-tab${perPage === n ? ' is-active' : ''}`} aria-pressed={perPage === n} onClick={() => setPerPage(n)}>{n}</button>
              ))}
            </span>
            per page
          </span>
          <nav className="or-pages" aria-label="Pages">
            <button type="button" className="or-page-arrow" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={loading || page <= 1} aria-label="Previous page"><ChevronLeft size={16} /></button>
            {pageList(page, pagination.pages).map(n => (typeof n === 'string'
              ? <span key={n} className="or-gap">…</span>
              : <button key={n} type="button" className={`or-page${n === page ? ' is-active' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button type="button" className="or-page-arrow" onClick={() => setPage(p => Math.min(pagination.pages, p + 1))} disabled={loading || page >= pagination.pages} aria-label="Next page"><ChevronRight size={16} /></button>
          </nav>
        </div>
        {menu && (
          <RowMenu
            order={menu.order}
            anchor={menu.anchor}
            onClose={closeMenu}
            onOpen={() => { setMenu(null); handleViewOrder(menu.order.id); }}
            onPick={(kind, value) => applyChange(menu.order, kind, value)}
          />
        )}
      </div>
    </Layout>
  );
};

export default Orders;
