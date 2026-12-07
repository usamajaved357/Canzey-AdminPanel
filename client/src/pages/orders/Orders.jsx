import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, Eye, Package, Clock, CheckCircle, XCircle, Truck, DollarSign, ShoppingCart, Users, Calendar, Download, Heart } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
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

  const getStatusIcon = (status) => {
    switch (status) {
      case 'delivered': return <CheckCircle size={20} />;
      case 'pending': return <Clock size={20} />;
      case 'processing': return <Package size={20} />;
      case 'shipped': return <Truck size={20} />;
      case 'cancelled': return <XCircle size={20} />;
      default: return <Clock size={20} />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'delivered': return 'bg-green-100 text-green-700 border-green-200';
      case 'pending': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'processing': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'shipped': return 'bg-rose-100 text-rose-700 border-rose-200';
      case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  // Filtering and search happen on the server.
  const filteredOrders = orders;

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', { timeZone: IRAQ_TZ });
  };

  return (
    <Layout>
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 pb-12">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
            <div>
              <h1 className="text-3xl font-extrabold bg-gradient-to-r from-rose-600 to-rose-600 bg-clip-text text-transparent mb-2">
                Orders Management
              </h1>
              <p className="text-gray-500">Track and manage all customer orders</p>
            </div>
            
            <button
              onClick={handleExportCSV}
              disabled={exporting || orders.length === 0}
              className="flex items-center gap-2 px-6 py-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 shadow-lg transition-all"
            >
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>

          {/* Search/Filter Bar */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 mb-8 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[220px] relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search by name, email or order #..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-11 pr-4 py-3 bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-6 py-3 bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500 font-medium"
            >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="shipped">Shipped</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
            </select>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-500">
              From
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-3 bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-500">
              To
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-3 bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>
            {(startDate || endDate || filterStatus !== 'all' || searchTerm) && (
              <button
                type="button"
                onClick={() => { setStartDate(''); setEndDate(''); setFilterStatus('all'); setSearchTerm(''); }}
                className="px-4 py-3 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-100"
              >
                Clear
              </button>
            )}
          </div>

          {/* Stats for the current filters (all pages, not just this one) */}
          {stats && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              {[
                ['Orders', stats.total_orders, ShoppingCart],
                ['Paid revenue', formatIQD(stats.paid_revenue), DollarSign],
                ['Customers', stats.total_customers, Users],
                ['Pending', stats.pending_orders, Clock],
              ].map(([label, value, Icon]) => (
                <div key={label} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-rose-50 text-rose-600"><Icon size={20} /></div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-gray-400">{label}</div>
                    <div className="text-xl font-black text-gray-900">{value}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Orders Table */}
          <div className="bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="px-6 py-5 font-bold text-gray-700">Order ID</th>
                    <th className="px-6 py-5 font-bold text-gray-700">Customer</th>
                    <th className="px-6 py-5 font-bold text-gray-700">Status</th>
                    <th className="px-6 py-5 font-bold text-gray-700">Date</th>
                    <th className="px-6 py-5 font-bold text-gray-700">Amount</th>
                    <th className="px-6 py-5 font-bold text-gray-700">Payment</th>
                    <th className="px-6 py-5 font-bold text-gray-700 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr><td colSpan="7" className="py-20 text-center text-gray-500">Loading...</td></tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr><td colSpan="7" className="py-20 text-center text-gray-500">No orders match these filters.</td></tr>
                  ) : filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-mono font-bold text-rose-600">{order.order_number}</div>
                        {Number(order.donated_items) > 0 && (
                          <span
                            className="mt-1 inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700"
                            title={`${order.deliverable_items ?? 0} to deliver, ${order.donated_items} donated`}
                          >
                            <Heart size={11} />
                            {order.is_fully_donated
                              ? 'Donated to charity — no shipping'
                              : `${order.donated_items} donated · ${order.deliverable_items ?? 0} to ship`}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-gray-900">{order.first_name} {order.last_name}</div>
                        <div className="text-sm text-gray-500">{order.email}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border font-bold text-sm ${getStatusColor(order.order_status)}`}>
                          {getStatusIcon(order.order_status)}
                          {order.order_status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-600 font-medium">{formatDate(order.created_at)}</td>
                      <td className="px-6 py-4 font-black text-gray-900">{formatIQD(order.total_amount)}</td>
                      <td className="px-6 py-4">
                        <select
                          value={order.payment_status || 'pending'}
                          onChange={(e) => handlePaymentUpdate(order.id, e.target.value)}
                          className={`text-sm font-bold border-none rounded-xl px-3 py-2 outline-none ${
                            order.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700'
                              : order.payment_status === 'failed' ? 'bg-red-50 text-red-700'
                              : order.payment_status === 'refunded' ? 'bg-gray-100 text-gray-600'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                          title="Payment status"
                        >
                          <option value="pending">Pending</option>
                          <option value="paid">Paid</option>
                          <option value="failed">Failed</option>
                          <option value="refunded">Refunded</option>
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleViewOrder(order.id)}
                            className="p-3 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"
                            title="View Full Details"
                          >
                            <Eye size={20} />
                          </button>
                          <select
                            value={order.order_status}
                            onChange={(e) => handleStatusUpdate(order.id, e.target.value)}
                            className="text-sm font-bold border-none bg-gray-100 rounded-xl px-3 py-2 outline-none"
                          >
                            <option value="pending">Pending</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-gray-100 text-sm text-gray-600">
              <span>
                {pagination.total > 0
                  ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, pagination.total)} of ${pagination.total}`
                  : '0 orders'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={loading || page <= 1}
                  className="px-4 py-2 rounded-xl bg-gray-100 font-bold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-bold">Page {page} of {pagination.pages}</span>
                <button
                  type="button"
                  onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
                  disabled={loading || page >= pagination.pages}
                  className="px-4 py-2 rounded-xl bg-gray-100 font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Orders;