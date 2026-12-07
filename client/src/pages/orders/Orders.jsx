import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Eye, Package, Clock, XCircle, DollarSign, ShoppingCart, Users, Download, Heart } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import { API_BASE_URL } from '../../config/api';
import './Orders.css';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import { downloadOrdersCsv } from './ordersCsv';

const PAGE_SIZE = 25;

const Orders = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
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
    ['all', 'All', stats?.total_orders],
    ['pending', 'Pending', stats?.pending_orders],
    ['processing', 'Processing', stats?.processing_orders],
    ['shipped', 'Shipped', stats?.shipped_orders],
    ['delivered', 'Delivered', stats?.delivered_orders],
    ['cancelled', 'Cancelled', stats?.cancelled_orders],
  ];
  const hasFilters = Boolean(startDate || endDate || filterStatus !== 'all' || searchTerm);

  return (
    <Layout>
      <div className="cz-page orders-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <PageHeader
          title="Orders"
          subtitle="Every order from the app. Dates are Iraq time."
          actions={(
            <button onClick={handleExportCSV} disabled={exporting || orders.length === 0} className="cz-btn cz-btn-secondary">
              <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          )}
        />

        {stats && (
          <div className="cz-stats">
            <div className="cz-stat is-accent">
              <span className="cz-stat-label"><DollarSign /> Paid revenue</span>
              <span className="cz-stat-value">{formatIQD(stats.paid_revenue)}</span>
              <span className="cz-stat-meta">{formatIQD(stats.order_value)} total order value</span>
            </div>
            <div className="cz-stat">
              <span className="cz-stat-label"><ShoppingCart /> Orders</span>
              <span className="cz-stat-value">{stats.total_orders}</span>
              <span className="cz-stat-meta">{hasFilters ? 'Matching these filters' : 'All time'}</span>
            </div>
            <div className="cz-stat">
              <span className="cz-stat-label"><Clock /> Need action</span>
              <span className="cz-stat-value">{stats.pending_orders + stats.processing_orders}</span>
              <span className="cz-stat-meta">{stats.pending_orders} pending · {stats.processing_orders} processing</span>
            </div>
            <div className="cz-stat">
              <span className="cz-stat-label"><Users /> Customers</span>
              <span className="cz-stat-value">{stats.total_customers}</span>
              <span className="cz-stat-meta">Who placed these orders</span>
            </div>
          </div>
        )}

        <div className="cz-card">
          <div className="cz-toolbar">
            <div className="cz-tabs" role="tablist" aria-label="Filter by status">
              {STATUS_TABS.map(([value, label, count]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filterStatus === value}
                  className={`cz-tab${filterStatus === value ? ' is-active' : ''}`}
                  onClick={() => setFilterStatus(value)}
                >
                  {label}
                  {filterStatus === 'all' && count !== undefined && <span className="cz-count">{count}</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="cz-toolbar">
            <div className="cz-input-icon cz-grow">
              <Search />
              <input
                type="text"
                className="cz-input"
                placeholder="Search name, email or order #"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <label className="cz-toolbar-label">
              From
              <input type="date" className="cz-input" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label className="cz-toolbar-label">
              To
              <input type="date" className="cz-input" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
            </label>
            {hasFilters && (
              <button
                type="button"
                className="cz-btn cz-btn-ghost cz-btn-sm"
                onClick={() => { setStartDate(''); setEndDate(''); setFilterStatus('all'); setSearchTerm(''); }}
              >
                <XCircle /> Clear
              </button>
            )}
          </div>

          <div className="cz-table-wrap">
            <table className="cz-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Placed</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th className="num">Total</th>
                  <th className="actions">Update</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="7"><div className="cz-loading"><span className="cz-spinner" /> Loading orders</div></td></tr>
                ) : filteredOrders.length === 0 ? (
                  <tr><td colSpan="7"><div className="cz-empty"><Package /><span className="cz-empty-title">No orders match these filters</span>Try another status or date range.</div></td></tr>
                ) : filteredOrders.map((order) => (
                  <tr key={order.id} className="is-clickable" onClick={() => handleViewOrder(order.id)}>
                    <td>
                      <div className="cz-cell-main cz-mono">#{order.id}</div>
                      <div className="cz-cell-sub cz-mono">{order.order_number}</div>
                      {Number(order.donated_items) > 0 && (
                        <div className="orders-donation">
                          <StatusBadge
                            tone="rose"
                            icon={Heart}
                            label={order.is_fully_donated ? 'Fully donated' : `${order.donated_items} donated · ${order.deliverable_items ?? 0} to ship`}
                            title={`${order.deliverable_items ?? 0} to deliver, ${order.donated_items} donated`}
                          />
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="cz-cell-main">{`${order.first_name || ''} ${order.last_name || ''}`.trim() || '—'}</div>
                      <div className="cz-cell-sub">{order.email}</div>
                    </td>
                    <td className="cz-num">
                      <div>{formatDate(order.created_at)}</div>
                      <div className="cz-cell-sub">{formatTime(order.created_at)}</div>
                    </td>
                    <td><StatusBadge status={order.order_status} /></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        value={order.payment_status || 'pending'}
                        onChange={(e) => handlePaymentUpdate(order.id, e.target.value)}
                        className={`cz-select orders-pay tone-${({ paid: 'green', failed: 'red', refunded: 'grey' })[order.payment_status] || 'amber'}`}
                        title="Payment status"
                        aria-label={`Payment status for order ${order.id}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="failed">Failed</option>
                        <option value="refunded">Refunded</option>
                      </select>
                    </td>
                    <td className="num cz-cell-main">{formatIQD(order.total_amount)}</td>
                    <td className="actions" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={order.order_status}
                        onChange={(e) => handleStatusUpdate(order.id, e.target.value)}
                        className="cz-select orders-status-select"
                        aria-label={`Order status for order ${order.id}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="processing">Processing</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <button
                        onClick={() => handleViewOrder(order.id)}
                        className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm"
                        title="Open order"
                        aria-label={`Open order ${order.id}`}
                      >
                        <Eye />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
        </div>
      </div>
    </Layout>
  );
};

export default Orders;
