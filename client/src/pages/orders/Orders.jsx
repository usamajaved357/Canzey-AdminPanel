import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Package, Clock, XCircle, Download, Heart, Shirt, ChevronDown, ChevronLeft, ChevronRight,
  CalendarDays, LayoutList, Loader, Truck, PackageCheck, Wallet, CheckCircle2, RotateCcw,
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

// Icon circle, coloured label and a short line under it. A click opens the native menu to change it.
const StateCell = ({ states, value, sub, onChange, label }) => {
  const s = states[value] || { label: value, sub: '', tone: 'grey', icon: Clock };
  const Icon = s.icon;
  return (
    <span className={`or-state is-${s.tone}`}>
      <span className="or-state-icon"><Icon size={16} /></span>
      <span className="or-state-text">
        <span className="or-state-label">{s.label}<ChevronDown size={12} className="or-caret" /></span>
        <span className="or-state-sub">{sub || s.sub}</span>
      </span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {Object.entries(states).map(([v, o]) => <option key={v} value={v}>{o.label}</option>)}
      </select>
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

  const handleStatusUpdate = async (orderId, newStatus) => {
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

      if (response.ok) {
        setToast({ type: 'success', message: 'Order status updated!' });
        fetchOrders();
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Error updating status' });
    }
  };

  const handlePaymentUpdate = async (orderId, newPaymentStatus) => {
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
        setToast({ type: 'success', message: `Payment marked ${newPaymentStatus}` });
        fetchOrders();
      } else {
        setToast({ type: 'error', message: data.message || 'Could not update payment status' });
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Error updating payment status' });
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
                  placeholder="Order #, name or email"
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
              <span role="columnheader">Status</span>
              <span role="columnheader">Payment</span>
              <span role="columnheader" className="or-c">Total</span>
              <span role="columnheader" className="or-c">Placed</span>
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
                    {order.first_image
                      ? <img src={getImageUrl(order.first_image)} alt="" />
                      : <span className="or-thumb"><Shirt size={18} /></span>}
                    <span className="or-order-text">
                      <span className="or-order-title">{order.first_item || 'Order'}{extra > 0 ? ` + ${extra} more` : ''}</span>
                      <span className="or-order-meta" title={order.order_number}>
                        <span className="or-id">#{order.id}</span>
                        <span>{name}</span>
                        <span>{units} shirt{units === 1 ? '' : 's'}</span>
                        {donated > 0 && <span className="or-don"><Heart size={11} /> {order.is_fully_donated ? 'all donated' : `${donated} donated`}</span>}
                      </span>
                    </span>
                  </span>

                  <span role="cell" onClick={(e) => e.stopPropagation()}>
                    <StateCell states={ORDER_STATES} value={status} sub={statusSub} onChange={(v) => handleStatusUpdate(order.id, v)} label={`Order status for order ${order.id}`} />
                  </span>

                  <span role="cell" onClick={(e) => e.stopPropagation()}>
                    <StateCell states={PAY_STATES} value={pay} onChange={(v) => handlePaymentUpdate(order.id, v)} label={`Payment for order ${order.id}`} />
                  </span>

                  <span role="cell" className="or-c or-total">
                    <span className="or-amount"><small>IQD</small> {formatIQD(order.total_amount).replace('IQD ', '')}</span>
                    {method && <span className="or-cell-sub">{method}</span>}
                  </span>

                  <span role="cell" className="or-c or-placed">
                    <span className="or-day">{dayLabel(order.created_at)}</span>
                    <span className="or-cell-sub">{timeLabel(order.created_at)}</span>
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
