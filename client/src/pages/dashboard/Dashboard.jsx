import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Wallet, ShoppingBag, Users, Clock, Ticket, Truck, Trophy, Shirt, ChevronRight, Plus } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import StatusBadge from '../../components/ui/StatusBadge';
import { useUser } from '../../context/UserContext';
import { API_BASE_URL } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import './Dashboard.css';

const METRICS = [
  { key: 'orders', label: 'Orders' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'tickets', label: 'Tickets' },
];

const compactIQD = (v) => {
  const n = Number(v) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
};

const dayLabel = (iso, opts) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });

const greeting = () => {
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: IRAQ_TZ, hour: '2-digit', hour12: false }));
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
};

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useUser();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState('orders');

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
  const recent = data?.recentOrders || [];
  const prizes = data?.livePrizes || [];
  const needs = data?.needs || {};

  const series = daily.map(d => Number(d[metric]) || 0);
  const total = series.reduce((a, b) => a + b, 0);
  const max = Math.max(...series, 0);
  const top = max <= 0 ? 4 : Math.ceil(max / 4) * 4;
  const fmt = (v) => (metric === 'revenue' ? compactIQD(v) : String(Math.round(v)));
  const pts = series.map((v, i) => [
    series.length > 1 ? (i / (series.length - 1)) * 1000 : 0,
    220 - (v / top) * 210,
  ]);
  const linePath = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const areaPath = pts.length ? `${linePath} L1000 220 L0 220 Z` : '';
  const last = pts[pts.length - 1];
  const lastPct = last ? (last[1] / 220) * 100 : 100;
  const summary = metric === 'orders'
    ? `${total} order${total === 1 ? '' : 's'} in 14 days`
    : metric === 'revenue' ? `${formatIQD(total)} paid in 14 days` : `${total} ticket${total === 1 ? '' : 's'} issued in 14 days`;

  const ordersLast14 = daily.reduce((s, d) => s + d.orders, 0);
  const revenueLast14 = daily.reduce((s, d) => s + d.revenue, 0);
  const firstName = user?.first_name || 'there';
  const today = new Date().toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, weekday: 'long', day: 'numeric', month: 'long' });

  const needItems = [];
  if (needs.toShip) needItems.push({ icon: Truck, tone: 'blue', title: `${needs.toShip} order${needs.toShip === 1 ? '' : 's'} to ship`, sub: 'Book them with ZMC Cargo', to: '/orders' });
  (needs.readyToDraw || []).forEach(p => needItems.push({
    icon: Trophy, tone: 'rose', title: `${p.title} is sold out`,
    sub: p.draw_date ? `Ready to draw · ${new Date(p.draw_date).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Ready to draw a winner',
    to: '/draws',
  }));
  if (needs.unpaid) needItems.push({ icon: Wallet, tone: 'amber', title: `${needs.unpaid} payment${needs.unpaid === 1 ? '' : 's'} pending`, sub: 'Cash on delivery, not confirmed yet', to: '/orders' });
  (needs.lowStock || []).forEach(p => needItems.push({ icon: Shirt, tone: 'grey', title: p.name, sub: p.stock > 0 ? `${p.stock} left in stock` : 'Out of stock', to: '/products' }));

  const headline = needItems.length
    ? `${needItems.length} thing${needItems.length === 1 ? '' : 's'} need you today.`
    : 'Nothing needs you right now.';

  return (
    <Layout>
      <div className="cz-page dash">
        {error && <div className="cz-alert tone-red" style={{ marginBottom: 18 }}>{error}</div>}

        <section className="dash-hero">
          <div className="dash-hero-top">
            <div>
              <div className="dash-hero-date">{today} · Iraq time</div>
              <h1 className="dash-hero-title">{greeting()}, {firstName}</h1>
              <p className="cz-muted">{loading ? 'Reading the business…' : headline}</p>
            </div>
            <div className="cz-head-actions">
              <Link to="/orders" className="cz-btn cz-btn-secondary"><ShoppingBag /> All orders</Link>
              <Link to="/campaigns" className="cz-btn cz-btn-primary"><Plus /> New prize</Link>
            </div>
          </div>
          <div className="dash-strip">
            {[
              { icon: Wallet, label: 'Paid revenue', value: formatIQD(stats.totalRevenue), meta: `${formatIQD(revenueLast14)} in 14 days`, good: true },
              { icon: ShoppingBag, label: 'Orders', value: stats.totalOrders ?? 0, meta: `${ordersLast14} in 14 days` },
              { icon: Clock, label: 'Need action', value: stats.activeOrders ?? 0, meta: 'Pending or processing', warn: true },
              { icon: Ticket, label: 'Tickets issued', value: stats.ticketsIssued ?? 0, meta: `${stats.donationTickets ?? 0} from donated shirts` },
              { icon: Users, label: 'Customers', value: stats.totalCustomers ?? 0, meta: 'With an app account' },
            ].map(s => (
              <div className="dash-strip-item" key={s.label}>
                <span className="dash-tile"><s.icon size={17} /></span>
                <div>
                  <div className="dash-strip-label">{s.label}</div>
                  <div className="dash-strip-value">{loading ? '—' : s.value}</div>
                  <div className={`dash-strip-meta${s.good ? ' is-good' : ''}${s.warn ? ' is-warn' : ''}`}>{s.meta}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="dash-row">
          <section className="cz-card dash-chart-card">
            <div className="dash-card-head">
              <div>
                <h2 className="cz-card-title">The last 14 days</h2>
                <p className="cz-muted dash-card-sub">{summary}</p>
              </div>
              <div className="cz-tabs" role="tablist" aria-label="Chart metric">
                {METRICS.map(m => (
                  <button key={m.key} role="tab" aria-selected={metric === m.key} className={`cz-tab${metric === m.key ? ' is-active' : ''}`} onClick={() => setMetric(m.key)}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="dash-chart">
              <div className="dash-yaxis">
                {[top, top * 0.75, top * 0.5, top * 0.25, 0].map((v, i) => <span key={i}>{fmt(v)}</span>)}
              </div>
              <div className="dash-plot-wrap">
                <div className="dash-plot" role="img" aria-label={summary}>
                  <svg viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0 0H1000M0 55H1000M0 110H1000M0 165H1000M0 220H1000" className="dash-grid" vectorEffect="non-scaling-stroke" />
                    {areaPath && <path d={areaPath} className="dash-area" />}
                    {linePath && <path d={linePath} className="dash-line" vectorEffect="non-scaling-stroke" />}
                  </svg>
                  {last && (
                    <>
                      <span className="dash-dot" style={{ top: `calc(${lastPct}% - 6px)` }} />
                      <span className="dash-dot-label" style={{ top: `calc(${lastPct}% - 34px)` }}>Today {fmt(series[series.length - 1])}</span>
                    </>
                  )}
                </div>
                <div className="dash-xaxis">
                  {daily.map((d, i) => (
                    <span key={d.date}>{i === daily.length - 1 ? 'Today' : (i % 2 === 1 ? dayLabel(d.date, { day: 'numeric' }) : '')}</span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="cz-card dash-needs">
            <div className="dash-card-head">
              <div>
                <h2 className="cz-card-title">Needs you</h2>
                <p className="cz-muted dash-card-sub">Shipping, draws, payments and stock</p>
              </div>
            </div>
            <div className="dash-needs-list">
              {needItems.length === 0 && !loading && (
                <div className="cz-empty"><Clock /><span className="cz-empty-title">All clear</span>Nothing to ship, draw or chase.</div>
              )}
              {needItems.map((n, i) => (
                <Link to={n.to} key={i} className="dash-need">
                  <span className={`dash-need-tile tone-${n.tone}`}><n.icon size={16} /></span>
                  <span className="dash-need-text"><strong>{n.title}</strong><span>{n.sub}</span></span>
                  <ChevronRight size={16} className="dash-need-arrow" />
                </Link>
              ))}
            </div>
          </section>
        </div>

        <div className="dash-row">
          <section className="cz-card">
            <div className="dash-card-head">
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
                  <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th className="num">Total</th></tr></thead>
                  <tbody>
                    {recent.map(order => (
                      <tr key={order.id} className="is-clickable" onClick={() => navigate(`/orders/${order.id}`)}>
                        <td>
                          <div className="cz-cell-main">#{order.id}</div>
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
            <div className="dash-card-head">
              <h2 className="cz-card-title">Prizes selling now</h2>
              <Link to="/campaigns" className="cz-link">All prizes</Link>
            </div>
            {prizes.length === 0 ? (
              <div className="cz-empty"><Trophy /><span className="cz-empty-title">No live prizes</span>Link a T-shirt to an active prize to start selling.</div>
            ) : (
              <div className="dash-prizes">
                {prizes.map(p => {
                  const pct = p.allocated ? Math.min(100, Math.round((p.sold / p.allocated) * 100)) : 0;
                  return (
                    <div className="dash-prize" key={p.campaign_id}>
                      <span className="dash-prize-tile"><Trophy size={20} /></span>
                      <div className="dash-prize-body">
                        <div className="dash-prize-top"><strong>{p.title}</strong><span className="cz-num cz-muted">{p.sold} / {p.allocated}</span></div>
                        <div className={`cz-progress${pct >= 100 ? '' : ' is-rose'}`}><span style={{ width: `${pct}%` }} /></div>
                        <div className="cz-cell-sub">{p.product_name} · {p.remaining > 0 ? `${p.remaining} shirts left` : 'Sold out, ready to draw'}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
