import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Package, Clock, XCircle, Download, Heart, Shirt, ChevronDown, ChevronLeft, ChevronRight,
  CalendarDays, Wallet, Check, Copy, User, Ruler, Palette, ShoppingBag, AlertCircle, Globe2,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import Tabs from '../../components/ui/Tabs';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import './Orders.css';
import { ORDER_STATES, PAY_STATES, PAY_METHODS, STEPS, STEP_OF } from './orderStates';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import { downloadOrdersCsv } from './ordersCsv';
import SearchClear from '../../components/ui/SearchClear';

const PAGE_SIZES = [25, 50, 100, 200];

// Where the order is: headline + the app's 4-step track + a short note.
const Progress = ({ order }) => {
  const status = order.order_status || 'pending';
  const donatedAll = order.is_fully_donated && status !== 'cancelled';
  const s = ORDER_STATES[status] || { label: status, sub: '', tone: 'grey', icon: Clock };
  const tone = donatedAll ? 'rose' : s.tone;
  const Icon = donatedAll ? Heart : s.icon;
  const step = donatedAll ? 0 : (STEP_OF[status] || 0);
  return (
    <span className={`or-prog is-${tone}`}>
      <span className="or-prog-head"><Icon size={14} />{donatedAll ? 'Donated' : s.label}</span>
      {step > 0 && (
        <span className="or-track" role="img" aria-label={`Step ${step} of 4: ${STEPS[step - 1]}`}>
          {STEPS.map((label, i) => <i key={label} title={label} className={i < step ? 'is-on' : ''} />)}
        </span>
      )}
      <span className="or-cell-sub">{donatedAll ? 'Nothing to ship' : s.sub}</span>
    </span>
  );
};

// Payment: tinted icon tile, state and method.
const PaymentCell = ({ order, method }) => {
  const pay = order.payment_status || 'pending';
  const p = PAY_STATES[pay] || { label: pay, sub: '', tone: 'grey', icon: Wallet };
  const Icon = p.icon;
  return (
    <span className={`or-pay is-${p.tone}`}>
      <span className="or-pay-icon"><Icon size={15} /></span>
      <span className="or-pay-text">
        <b>{p.label}</b>
        <span className="or-cell-sub">{method || p.sub}</span>
      </span>
    </span>
  );
};

// Product photo with a shirt icon when there is none (or it fails to load).
const Thumb = ({ src, size = 14, className = '' }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className={`or-thumb ${className}`}><Shirt size={size} /></span>;
  return <img className={className} src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

// A short summary of the order: customer, sizes, colours, shirt count.
// The full per-item breakdown is on the order page.
const Facts = ({ lines, name, units }) => {
  const sizes = [...new Set(lines.map(l => l.size).filter(Boolean))];
  const colors = [];
  lines.forEach((l) => {
    const key = l.color || l.color_code;
    if (key && !colors.some(c => c.key === key)) colors.push({ key, name: l.color, code: l.color_code });
  });
  return (
    <span className="or-facts">
      <span className="or-fact" title="Customer"><User size={13} />{name}</span>
      {sizes.length > 0 && (
        <span className="or-fact" title="Size"><Ruler size={13} />{sizes.slice(0, 3).join(', ')}{sizes.length > 3 ? '…' : ''}</span>
      )}
      {colors.length > 0 && (
        <span className="or-fact" title={`Colour: ${colors.map(c => c.name || c.code).join(', ')}`}>
          <Palette size={13} />
          <span className="or-swatches">{colors.slice(0, 3).map(c => <i key={c.key} style={c.code ? { background: c.code } : undefined} />)}</span>
          {colors.length === 1 ? (colors[0].name || 'Colour') : `${colors.length} colours`}
        </span>
      )}
      <span className="or-fact" title="Shirts in this order"><Shirt size={13} />{units} {units === 1 ? 'shirt' : 'shirts'}</span>
    </span>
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

  const handleViewOrder = (orderId) => {
    navigate(`/orders/${orderId}`);
  };

  const today = iraqDay(new Date());
  // How long ago, in Iraq days: Today, Yesterday, 3 days ago, 2 weeks ago, 5 months ago.
  const agoLabel = (iso) => {
    const days = Math.round((Date.parse(today) - Date.parse(iraqDay(new Date(iso)))) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    if (days < 30) { const w = Math.floor(days / 7); return `${w} week${w === 1 ? '' : 's'} ago`; }
    if (days < 365) { const m = Math.floor(days / 30); return `${m} month${m === 1 ? '' : 's'} ago`; }
    const y = Math.floor(days / 365); return `${y} year${y === 1 ? '' : 's'} ago`;
  };
  const datePart = (iso, opts) => new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, ...opts });
  const timeLabel = (iso) =>
    new Date(iso).toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();

  const STATUS_TABS = [
    { value: 'all', label: 'All orders', count: stats?.total_orders },
    { value: 'pending', label: 'Pending', count: stats?.pending_orders },
    { value: 'processing', label: 'Processing', count: stats?.processing_orders },
    { value: 'shipped', label: 'Shipped', count: stats?.shipped_orders },
    { value: 'delivered', label: 'Delivered', count: stats?.delivered_orders },
    { value: 'cancelled', label: 'Cancelled', count: stats?.cancelled_orders },
  ].map(t => ({ ...t, count: t.count !== undefined ? Number(t.count) : undefined }));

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
            <div className="or-head-text">
              <h1 className="or-title">Orders</h1>
              {stats ? (
                <div className="or-stats">
                  <span className="or-stat"><ShoppingBag size={13} /><b>{stats.total_orders}</b> order{Number(stats.total_orders) === 1 ? '' : 's'}</span>
                  {needAction > 0 && (
                    <span className="or-stat is-alert"><AlertCircle size={13} /><b>{needAction}</b> need action</span>
                  )}
                  <span className="or-stat"><Wallet size={13} /><b>{formatIQD(stats.paid_revenue)}</b> paid</span>
                </div>
              ) : (
                <p className="or-sub">Every order from the app.</p>
              )}
            </div>
            <button type="button" onClick={handleExportCSV} disabled={exporting || orders.length === 0} className="or-cta">
              {exporting ? <span className="cz-spinner" /> : <Download size={13} />} {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>

          <div className="or-bar">
            <Tabs label="Filter by status" value={filterStatus} onChange={setFilterStatus} items={STATUS_TABS} />
            <div className="or-bar-right">
              <div className="or-search">
                <Search size={13} />
                <input
                  type="text"
                  placeholder="Order no., name or email"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search orders"
                />
                <SearchClear value={searchTerm} onClear={() => setSearchTerm('')} />
              </div>
              <button
                type="button"
                className={`or-filter-btn${showDates || datesSet ? ' is-on' : ''}`}
                onClick={() => setShowDates(v => !v)}
                aria-expanded={showDates}
              >
                <CalendarDays size={12} /> {datesSet ? `Dates · ${datesSet}` : 'Any date'} <ChevronDown size={12} />
              </button>
            </div>
          </div>

          {showDates && (
            <div className="or-dates">
              <span className="or-dates-note"><Globe2 size={12} /> Iraq time (UTC+3)</span>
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
              <span role="columnheader">Progress</span>
              <span role="columnheader">Payment</span>
              <span role="columnheader" className="or-r">Total</span>
              <span role="columnheader" className="or-placed-col">Placed</span>
            </div>

            {loading && orders.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading orders</div>
            ) : orders.length === 0 ? (
              <div className="cz-empty"><Package /><span className="cz-empty-title">No orders match these filters</span>Try another status or date range.</div>
            ) : orders.map((order) => {
              const name = `${order.first_name || ''} ${order.last_name || ''}`.trim() || 'Guest';
              const units = Number(order.total_units) || 0;
              const donated = Number(order.donated_items) || 0;
              const lines = Array.isArray(order.lines) ? order.lines : [];
              const extra = (lines.length || Number(order.items_count)) - 1;
              const method = PAY_METHODS[order.payment_method] || (order.payment_method ? String(order.payment_method) : null);
              return (
                <div
                  key={order.id}
                  role="row"
                  tabIndex={0}
                  className={`or-row or-item${loading ? ' is-stale' : ''}`}
                  onClick={() => handleViewOrder(order.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) handleViewOrder(order.id); }}
                >
                  <span role="cell" className="or-order">
                    <span className="or-photo">
                      <Thumb src={lines[0]?.image || order.first_image} size={18} />
                      {lines.length > 1 && <span className="or-photo-more">+{lines.length - 1}</span>}
                    </span>
                    <span className="or-order-text">
                      <span className="or-order-line">
                        <span className="or-order-title">{order.first_item || 'Order'}</span>
                        {extra > 0 && <span className="or-extra">+{extra} more</span>}
                        {donated > 0 && <span className="or-don"><Heart size={11} /> {order.is_fully_donated ? 'All donated' : `${donated} donated`}</span>}
                      </span>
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
                      <Facts lines={lines} name={name} units={units} />
                    </span>
                  </span>

                  <span role="cell" className="or-prog-cell">
                    <Progress order={order} />
                  </span>

                  <span role="cell" className="or-pay-cell">
                    <PaymentCell order={order} method={method} />
                  </span>

                  <span role="cell" className="or-total">
                    <span className={`or-amount${order.payment_status === 'refunded' ? ' is-refunded' : ''}`}>
                      {formatIQD(order.total_amount).replace('IQD ', '')}<small>IQD</small>
                    </span>
                  </span>

                  <span role="cell" className="or-placed or-placed-col" title={`${datePart(order.created_at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${timeLabel(order.created_at)} (Iraq time)`}>
                    <span className={`or-cal${iraqDay(new Date(order.created_at)) === today ? ' is-today' : ''}`} aria-hidden="true">
                      <small>{datePart(order.created_at, { month: 'short' })}</small>
                      <b>{datePart(order.created_at, { day: 'numeric' })}</b>
                    </span>
                    <span className="or-when">
                      <span className="or-day">{agoLabel(order.created_at)}</span>
                      <span className="or-cell-sub">{timeLabel(order.created_at)}</span>
                    </span>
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
      </div>
    </Layout>
  );
};

export default Orders;
