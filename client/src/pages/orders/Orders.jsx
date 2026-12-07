import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Package, Clock, XCircle, Wallet, ShoppingBag, Users, Download, Heart, Shirt, ChevronDown, CalendarDays, LayoutList, Loader, Truck, PackageCheck } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import Tabs from '../../components/ui/Tabs';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import './Orders.css';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import { downloadOrdersCsv } from './ordersCsv';

const PAGE_SIZE = 25;

const ORDER_TONES = { pending: 'amber', processing: 'blue', shipped: 'rose', delivered: 'green', cancelled: 'red' };
const PAY_TONES = { pending: 'amber', paid: 'green', failed: 'red', refunded: 'grey' };
const PAY_OPTIONS = [['pending', 'Unpaid'], ['paid', 'Paid'], ['failed', 'Failed'], ['refunded', 'Refunded']];
const STATUS_OPTIONS = [['pending', 'Pending'], ['processing', 'Processing'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];

// Looks like a status badge; a click opens the native menu to change it.
const BadgeSelect = ({ value, options, tone, onChange, label }) => {
  const current = options.find(([v]) => v === value);
  return (
    <span className={`or-badge tone-${tone}`}>
      <span className="or-badge-dot" />
      {current ? current[1] : value}
      <ChevronDown size={12} className="or-badge-caret" />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </span>
  );
};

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
  }, [filterStatus, startDate, endDate, appliedSearch]);

  useEffect(() => {
    fetchOrders();
  }, [filterStatus, startDate, endDate, appliedSearch, page]);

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
      params.set('limit', String(PAGE_SIZE));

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

  // Filtering and search happen on the server.
  const filteredOrders = orders;

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric' });
  const formatTime = (dateString) =>
    new Date(dateString).toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: '2-digit', minute: '2-digit' });

  const STATUS_TABS = [
    ['all', 'All', stats?.total_orders, LayoutList],
    ['pending', 'Pending', stats?.pending_orders, Clock],
    ['processing', 'Processing', stats?.processing_orders, Loader],
    ['shipped', 'Shipped', stats?.shipped_orders, Truck],
    ['delivered', 'Delivered', stats?.delivered_orders, PackageCheck],
    ['cancelled', 'Cancelled', stats?.cancelled_orders, XCircle],
  ];
  const hasFilters = Boolean(startDate || endDate || filterStatus !== 'all' || searchTerm);

  const needAction = stats ? Number(stats.pending_orders || 0) + Number(stats.processing_orders || 0) : 0;
  const strip = stats ? [
    { icon: Wallet, label: 'Paid revenue', value: formatIQD(stats.paid_revenue), meta: `${formatIQD(stats.order_value)} total order value`, tone: 'is-up' },
    { icon: ShoppingBag, label: 'Orders', value: stats.total_orders, meta: hasFilters ? 'Matching these filters' : 'All time' },
    { icon: Clock, label: 'Need action', value: needAction, meta: `${stats.pending_orders} pending · ${stats.processing_orders} processing` },
    { icon: Users, label: 'Customers', value: stats.total_customers, meta: 'Who placed these orders' },
  ] : [];
  const datesSet = [startDate, endDate].filter(Boolean).length;

  return (
    <Layout>
      <div className="cz-page orders-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <section className="or-hero">
          <div className="or-hero-top">
            <div>
              <div className="or-kicker">Sales</div>
              <h1 className="or-title">Orders</h1>
              <p className="or-lede">
                {stats && needAction > 0
                  ? <><strong>{needAction} order{needAction === 1 ? '' : 's'} need{needAction === 1 ? 's' : ''} action.</strong> Dates are Iraq time.</>
                  : <>Every order from the app. Dates are Iraq time.</>}
              </p>
            </div>
            <button type="button" onClick={handleExportCSV} disabled={exporting || orders.length === 0} className="or-cta">
              <span><Download size={14} /></span> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>
          {stats && (
            <div className="or-strip">
              {strip.map(s => (
                <div className="or-strip-item" key={s.label}>
                  <span className="or-tile"><s.icon size={16} /></span>
                  <div className="or-strip-text">
                    <div className="or-strip-label">{s.label}</div>
                    <div className="or-strip-value">{s.value}</div>
                    <div className={`or-strip-meta ${s.tone || ''}`}>{s.meta}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="or-card">
          <div className="or-bar">
            <Tabs
              label="Filter by status"
              value={filterStatus}
              onChange={setFilterStatus}
              items={STATUS_TABS.map(([value, label, count, icon]) => ({ value, label, icon, count: filterStatus === 'all' ? count : undefined }))}
            />
            <div className="or-bar-right">
              <button
                type="button"
                className={`or-filter-btn${showDates || datesSet ? ' is-on' : ''}`}
                onClick={() => setShowDates(v => !v)}
                aria-expanded={showDates}
              >
                <CalendarDays size={14} /> Dates{datesSet ? ` · ${datesSet}` : ''} <ChevronDown size={13} />
              </button>
              <div className="or-search">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Search name, email or order #"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search orders"
                />
              </div>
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

          <div className="or-list" role="table" aria-label="Orders">
            <div className="or-row or-head" role="row">
              <span role="columnheader">Order</span>
              <span role="columnheader">Customer</span>
              <span role="columnheader" className="or-c">Shirts</span>
              <span role="columnheader" className="or-c">Total</span>
              <span role="columnheader" className="or-c">Payment</span>
              <span role="columnheader" className="or-c">Status</span>
              <span role="columnheader" className="or-c">Placed</span>
            </div>

            {loading ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading orders</div>
            ) : filteredOrders.length === 0 ? (
              <div className="cz-empty"><Package /><span className="cz-empty-title">No orders match these filters</span>Try another status or date range.</div>
            ) : filteredOrders.map((order) => {
              const name = `${order.first_name || ''} ${order.last_name || ''}`.trim() || 'Guest';
              const units = Number(order.total_units) || 0;
              const donated = Number(order.donated_items) || 0;
              const status = order.order_status || 'pending';
              const pay = order.payment_status || 'pending';
              return (
                <div
                  key={order.id}
                  role="row"
                  tabIndex={0}
                  className="or-row or-item"
                  onClick={() => handleViewOrder(order.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) handleViewOrder(order.id); }}
                >
                  <span role="cell" className="or-order" title={order.order_number}>
                    {order.first_image
                      ? <img src={getImageUrl(order.first_image)} alt="" />
                      : <span className="or-thumb"><Shirt size={17} /></span>}
                    <span className="or-stack">
                      <span className="or-line">
                        <strong>Order #{order.id}</strong>
                        {donated > 0 && (
                          <span className="or-chip"><Heart size={11} /> {order.is_fully_donated ? 'All donated' : `${donated} donated`}</span>
                        )}
                      </span>
                      <small>{order.first_item || 'Order'}{Number(order.items_count) > 1 ? ` + ${order.items_count - 1} more` : ''}</small>
                    </span>
                  </span>

                  <span role="cell" className="or-stack">
                    <span className="or-name">{name}</span>
                    <small>{order.email || order.phone_number || '—'}</small>
                  </span>

                  <span role="cell" className="or-c or-units" data-label="Shirts">
                    <strong>{units}</strong>
                    {donated > 0 && <span className="or-faint">/{units - donated} to ship</span>}
                  </span>

                  <span role="cell" className="or-c or-total" data-label="Total">{formatIQD(order.total_amount)}</span>

                  <span role="cell" className="or-c" data-label="Payment" onClick={(e) => e.stopPropagation()}>
                    <BadgeSelect
                      value={pay}
                      options={PAY_OPTIONS}
                      tone={PAY_TONES[pay] || 'grey'}
                      onChange={(v) => handlePaymentUpdate(order.id, v)}
                      label={`Payment for order ${order.id}`}
                    />
                  </span>

                  <span role="cell" className="or-c" data-label="Status" onClick={(e) => e.stopPropagation()}>
                    <BadgeSelect
                      value={status}
                      options={STATUS_OPTIONS}
                      tone={ORDER_TONES[status] || 'grey'}
                      onChange={(v) => handleStatusUpdate(order.id, v)}
                      label={`Order status for order ${order.id}`}
                    />
                  </span>

                  <span role="cell" className="or-c or-placed" data-label="Placed">
                    <span>{formatDate(order.created_at)}</span>
                    <small>{formatTime(order.created_at)}</small>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="cz-pager">
            <span>
              {pagination.total > 0
                ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, pagination.total)} of ${pagination.total}`
                : '0 orders'}
            </span>
            <div className="cz-pager-controls">
              <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={loading || page <= 1} className="cz-btn cz-btn-secondary cz-btn-sm">Previous</button>
              <span>Page {page} of {pagination.pages}</span>
              <button type="button" onClick={() => setPage(p => Math.min(pagination.pages, p + 1))} disabled={loading || page >= pagination.pages} className="cz-btn cz-btn-secondary cz-btn-sm">Next</button>
            </div>
          </div>
        </section>
      </div>
    </Layout>
  );
};

export default Orders;
