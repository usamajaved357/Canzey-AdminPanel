import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Wallet, ShoppingBag, Users, Clock, Ticket, ArrowRight } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import { API_BASE_URL } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import './Dashboard.css';

const STATUS_ORDER = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

const dayLabel = (iso, opts) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });

const Dashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/admin/dashboard/stats`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        });
        const json = await response.json();
        if (json.success) setData(json);
        else setError(json.message || 'Could not load the overview.');
      } catch {
        setError('Could not load the overview.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = data?.stats || {};
  const daily = data?.daily || [];
  const statusCounts = data?.statusCounts || {};
  const recent = data?.recentOrders || [];
  const prizes = data?.livePrizes || [];
  const maxOrders = Math.max(1, ...daily.map(d => d.orders));
  const ordersLast14 = daily.reduce((s, d) => s + d.orders, 0);
  const revenueLast14 = daily.reduce((s, d) => s + d.revenue, 0);
  const statusTotal = Math.max(1, STATUS_ORDER.reduce((s, k) => s + (statusCounts[k] || 0), 0));
  const today = new Date().toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Layout>
      <div className="cz-page">
        <PageHeader
          title="Overview"
          subtitle={`${today} · Iraq time`}
          actions={<Link to="/orders" className="cz-btn cz-btn-secondary">All orders <ArrowRight /></Link>}
        />

        {error && <div className="cz-alert tone-red" style={{ marginBottom: 18 }}>{error}</div>}

        <div className="cz-stats">
          <div className="cz-stat is-accent">
            <span className="cz-stat-label"><Wallet /> Paid revenue</span>
            <span className="cz-stat-value">{loading ? '—' : formatIQD(stats.totalRevenue)}</span>
            <span className="cz-stat-meta">{formatIQD(revenueLast14)} in the last 14 days</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><ShoppingBag /> Orders</span>
            <span className="cz-stat-value">{loading ? '—' : stats.totalOrders}</span>
            <span className="cz-stat-meta">{ordersLast14} in the last 14 days</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><Clock /> Need action</span>
            <span className="cz-stat-value">{loading ? '—' : stats.activeOrders}</span>
            <span className="cz-stat-meta">Pending or processing</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><Users /> Customers</span>
            <span className="cz-stat-value">{loading ? '—' : stats.totalCustomers}</span>
            <span className="cz-stat-meta">Registered in the app</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><Ticket /> Tickets issued</span>
            <span className="cz-stat-value">{loading ? '—' : stats.ticketsIssued ?? 0}</span>
            <span className="cz-stat-meta">{stats.donationTickets ?? 0} from donated shirts</span>
          </div>
        </div>

        <div className="dash-grid">
          <section className="cz-card">
            <div className="cz-card-head">
              <h2 className="cz-card-title">Orders, last 14 days</h2>
              <span className="cz-muted">{ordersLast14} orders · {formatIQD(revenueLast14)} paid</span>
            </div>
            <div className="cz-card-body">
              <div className="dash-chart" role="img" aria-label="Orders per day for the last 14 days">
                {daily.map((d, i) => (
                  <div className="dash-bar-col" key={d.date} title={`${dayLabel(d.date, { day: 'numeric', month: 'short' })}: ${d.orders} orders, ${formatIQD(d.revenue)} paid`}>
                    <span className="dash-bar-value">{d.orders > 0 ? d.orders : ''}</span>
                    <div className={`dash-bar${i === daily.length - 1 ? ' is-today' : ''}`} style={{ height: `${(d.orders / maxOrders) * 100}%` }} />
                    <span className="dash-bar-label">{i % 2 === daily.length % 2 ? dayLabel(d.date, { day: 'numeric' }) : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="cz-card">
            <div className="cz-card-head">
              <h2 className="cz-card-title">Orders by status</h2>
            </div>
            <div className="cz-card-body dash-status">
              {STATUS_ORDER.map(key => (
                <button type="button" className="dash-status-row" key={key} onClick={() => navigate('/orders')}>
                  <StatusBadge status={key} />
                  <span className="dash-status-track"><span className={`tone-${({ pending: 'amber', processing: 'blue', shipped: 'violet', delivered: 'green', cancelled: 'red' })[key]}`} style={{ width: `${((statusCounts[key] || 0) / statusTotal) * 100}%` }} /></span>
                  <span className="dash-status-count cz-num">{statusCounts[key] || 0}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="cz-card dash-recent">
            <div className="cz-card-head">
              <h2 className="cz-card-title">Latest orders</h2>
              <Link to="/orders" className="cz-link">View all</Link>
            </div>
            {loading ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading</div>
            ) : recent.length === 0 ? (
              <div className="cz-empty"><ShoppingBag /><span className="cz-empty-title">No orders yet</span>Orders placed in the app appear here.</div>
            ) : (
              <div className="cz-table-wrap">
                <table className="cz-table">
                  <thead>
                    <tr><th>Order</th><th>Customer</th><th>Status</th><th className="num">Total</th></tr>
                  </thead>
                  <tbody>
                    {recent.map(order => (
                      <tr key={order.id} className="is-clickable" onClick={() => navigate(`/orders/${order.id}`)}>
                        <td>
                          <div className="cz-cell-main cz-mono">#{order.id}</div>
                          <div className="cz-cell-sub">{new Date(order.created_at).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                        </td>
                        <td>{order.customer_name || '—'}</td>
                        <td><StatusBadge status={order.order_status} /></td>
                        <td className="num cz-cell-main">{formatIQD(order.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="cz-card">
            <div className="cz-card-head">
              <h2 className="cz-card-title">Prizes selling now</h2>
              <Link to="/campaigns" className="cz-link">Prizes</Link>
            </div>
            {prizes.length === 0 ? (
              <div className="cz-empty"><Ticket /><span className="cz-empty-title">No live prizes</span>Link a T-shirt to an active prize to start selling.</div>
            ) : (
              <ul className="cz-list">
                {prizes.map(p => {
                  const pct = p.allocated ? Math.min(100, Math.round((p.sold / p.allocated) * 100)) : 0;
                  return (
                    <li key={p.campaign_id} className="dash-prize">
                      <div className="dash-prize-top">
                        <span className="cz-cell-main">{p.title}</span>
                        <span className="cz-num cz-muted">{p.sold} / {p.allocated}</span>
                      </div>
                      <div className={`cz-progress${pct >= 100 ? '' : ' is-rose'}`}><span style={{ width: `${pct}%` }} /></div>
                      <div className="cz-cell-sub">{p.product_name} · {p.remaining > 0 ? `${p.remaining} shirts left` : 'Sold out, ready to draw'}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
