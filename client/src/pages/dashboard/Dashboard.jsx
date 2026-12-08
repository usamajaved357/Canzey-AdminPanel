import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Wallet, ShoppingBag, Users, Ticket, Trophy, Truck, Shirt, Activity, Flag, ChevronRight, Plus,
  Heart, ChevronLeft, CalendarClock, CalendarDays, AlertCircle, CheckCircle2, User, ArrowRight,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Tabs from '../../components/ui/Tabs';
import { ORDER_STATES } from '../orders/orderStates';
import LineChart from '../../components/charts/LineChart';
import { useUser } from '../../context/UserContext';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import './Dashboard.css';

const compactIQD = (v) => {
  const n = Number(v) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
};

const METRICS = [
  { key: 'orders', label: 'Orders', noun: (n) => `order${n === 1 ? '' : 's'} in 30 days`, format: (v) => String(Math.round(v)) },
  { key: 'revenue', label: 'Revenue', noun: () => 'paid in 30 days', format: (v, axis) => (axis ? compactIQD(v) : formatIQD(v)), big: (v) => formatIQD(v) },
  { key: 'tickets', label: 'Tickets', noun: (n) => `ticket${n === 1 ? '' : 's'} issued in 30 days`, format: (v) => String(Math.round(v)) },
  { key: 'customers', label: 'Customers', noun: (n) => `new customer${n === 1 ? '' : 's'} in 30 days`, format: (v) => String(Math.round(v)) },
];

const change = (now, before) => {
  if (!before && !now) return { text: 'Same as the 30 days before', tone: '' };
  if (!before) return { text: 'New this month', tone: 'is-up' };
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: 'Same as the 30 days before', tone: '' };
  return { text: `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct)}% on the 30 days before`, tone: pct > 0 ? 'is-up' : 'is-down' };
};

const ago = (iso) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} d ago`;
};

// Product photo with a shirt icon when there is none (or it fails to load).
const Thumb = ({ src }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="ov-thumb"><Shirt size={15} /></span>;
  return <img src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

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
  const [prizeIdx, setPrizeIdx] = useState(0);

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
  const prev = data?.previous || {};
  const health = data?.health || {};
  const needs = data?.needs || {};
  const recent = data?.recentOrders || [];
  const prizes = data?.livePrizes || [];

  const sum = (k) => daily.reduce((s, d) => s + (Number(d[k]) || 0), 0);
  const totals = { orders: sum('orders'), revenue: sum('revenue'), tickets: sum('tickets'), customers: sum('customers') };
  const m = METRICS.find(x => x.key === metric);
  const chartData = daily.map(d => ({ date: d.date, value: Number(d[metric]) || 0 }));

  const needItems = [];
  if (needs.toShip) needItems.push({ icon: Truck, tone: 'blue', title: `${needs.toShip} order${needs.toShip === 1 ? '' : 's'} to ship`, sub: 'Book them with ZMC Cargo', to: '/orders' });
  (needs.readyToDraw || []).forEach(p => needItems.push({
    icon: Trophy, tone: 'rose', title: `${p.title} is sold out`,
    sub: p.draw_date ? `Draw on ${new Date(p.draw_date).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Ready to draw a winner',
    to: '/draws',
  }));
  if (needs.unpaid) needItems.push({ icon: Wallet, tone: 'amber', title: `${needs.unpaid} payment${needs.unpaid === 1 ? '' : 's'} pending`, sub: 'Cash on delivery, not confirmed yet', to: '/orders' });
  (needs.lowStock || []).forEach(p => needItems.push({ icon: Shirt, tone: 'red', title: p.name, sub: p.stock > 0 ? `Only ${p.stock} left in stock` : 'Out of stock', to: '/products' }));

  const firstName = user?.first_name || 'there';
  const today = new Date().toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, weekday: 'long', day: 'numeric', month: 'long' });
  const revChange = change(totals.revenue, prev.revenue);
  const custChange = change(totals.customers, prev.customers);

  const strip = [
    { icon: Wallet, color: 'green', label: 'Paid revenue', value: formatIQD(totals.revenue), meta: revChange.text, tone: revChange.tone },
    { icon: ShoppingBag, color: 'blue', label: 'Orders', value: totals.orders, meta: `${stats.activeOrders ?? 0} need action` },
    { icon: Ticket, color: 'rose', label: 'Tickets issued', value: totals.tickets, meta: `${stats.donationTickets ?? 0} from donated shirts` },
    { icon: Users, color: 'amber', label: 'New customers', value: totals.customers, meta: custChange.text, tone: custChange.tone },
    { icon: Trophy, color: 'grey', label: 'Prizes selling', value: health.prizesSelling ?? 0, meta: `${health.prizesReady ?? 0} ready to draw` },
  ];


  return (
    <Layout>
      <div className="cz-page ov">
        {error && <div className="cz-alert tone-red">{error}</div>}

        <header className="ov-head">
          <div className="ov-head-text">
            <h1 className="ov-title">{greeting()}, {firstName}</h1>
            <div className="ov-stats">
              <span className="ov-stat"><CalendarDays size={13} />{today}</span>
              {loading ? (
                <span className="ov-stat">Reading the business…</span>
              ) : needItems.length ? (
                <span className="ov-stat is-alert"><AlertCircle size={13} /><b>{needItems.length}</b> thing{needItems.length === 1 ? '' : 's'} need{needItems.length === 1 ? 's' : ''} you</span>
              ) : (
                <span className="ov-stat is-ok"><CheckCircle2 size={13} />All clear today</span>
              )}
              <span className="ov-stat">Last 30 days, Iraq time</span>
            </div>
          </div>
          <Link to="/campaigns" className="ov-cta"><Plus size={13} /> New prize</Link>
        </header>

        <div className="ov-kpis">
          {strip.map(s => (
            <div className="ov-kpi" key={s.label}>
              <div className="ov-kpi-top">
                <span className={`ov-ico is-${s.color}`}><s.icon size={14} /></span>
                <span className="ov-kpi-label">{s.label}</span>
              </div>
              <div className="ov-kpi-value">{loading ? '—' : s.value}</div>
              <div className={`ov-kpi-meta ${s.tone || ''}`}>{s.meta}</div>
            </div>
          ))}
        </div>

        <div className="ov-row">
          <section className="ov-card">
            <div className="ov-card-head">
              <div className="ov-card-titles">
                <h2><Activity size={14} /> The last 30 days</h2>
                <p>Day by day, Iraq time</p>
              </div>
              <Tabs label="Chart metric" value={metric} onChange={setMetric} items={METRICS.map(x => ({ value: x.key, label: x.label }))} />
            </div>
            <div className="ov-big">
              <strong>{m.big ? m.big(totals[metric]) : totals[metric]}</strong>
              <span>{m.noun(totals[metric])}</span>
            </div>
            <div className="ov-chart">
              {chartData.length > 0 && (
                <LineChart data={chartData} color="#D97A70" seriesLabel={m.label} format={m.format} />
              )}
            </div>
          </section>

          {(() => {
            const count = prizes.length;
            const p = count ? prizes[((prizeIdx % count) + count) % count] : null;
            const pct = p && p.allocated ? Math.min(100, Math.round((p.sold / p.allocated) * 100)) : 0;
            const R = 34; const C = 2 * Math.PI * R;
            const img = p ? (p.prize_image || p.product_image) : null;
            return (
              <section className="ov-card ov-spot">
                {!p ? (
                  <div className="ov-spot-empty">
                    <span className="ov-spot-empty-icon"><Trophy size={22} /></span>
                    <strong>No prize is selling right now</strong>
                    <span>Link a T-shirt to an active prize and it shows up here.</span>
                    <Link to="/campaigns" className="cz-btn cz-btn-primary cz-btn-sm">Open prizes</Link>
                  </div>
                ) : (
                  <>
                    <div className="ov-spot-media">
                      {img ? <img src={getImageUrl(img)} alt="" /> : <span className="ov-spot-noimg"><Trophy size={36} /></span>}
                      <span className="ov-spot-tag"><span className="ov-live-dot" /> Selling now</span>
                      {count > 1 && (
                        <span className="ov-spot-nav">
                          <button type="button" aria-label="Previous prize" onClick={() => setPrizeIdx(i => i - 1)}><ChevronLeft size={15} /></button>
                          <span>{(((prizeIdx % count) + count) % count) + 1} / {count}</span>
                          <button type="button" aria-label="Next prize" onClick={() => setPrizeIdx(i => i + 1)}><ChevronRight size={15} /></button>
                        </span>
                      )}
                    </div>
                    <div className="ov-spot-body">
                      <div className="ov-spot-title">
                        <span className="ov-spot-kicker">Prize</span>
                        <strong>{p.title}</strong>
                        <span className="ov-spot-shirt"><Shirt size={13} /> {p.product_name}</span>
                      </div>
                      <div className="ov-spot-stats">
                        <svg viewBox="0 0 84 84" className="ov-ring" role="img" aria-label={`${pct}% of shirts sold`}>
                          <circle cx="42" cy="42" r={R} className="ov-ring-bg" />
                          <circle cx="42" cy="42" r={R} className="ov-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
                          <text x="42" y="40" textAnchor="middle" className="ov-ring-pct">{pct}%</text>
                          <text x="42" y="55" textAnchor="middle" className="ov-ring-sub">sold</text>
                        </svg>
                        <dl className="ov-spot-facts">
                          <div><dt>Shirts sold</dt><dd>{p.sold} of {p.allocated}</dd></div>
                          <div><dt>Left</dt><dd>{p.remaining > 0 ? `${p.remaining} shirts` : 'Sold out'}</dd></div>
                          <div><dt><CalendarClock size={12} /> Draw</dt><dd>{p.draw_date ? new Date(p.draw_date).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'After sell-out'}</dd></div>
                        </dl>
                      </div>
                      <Link to="/campaigns" className="ov-spot-btn">Open prize <ArrowRight size={13} /></Link>
                    </div>
                  </>
                )}
              </section>
            );
          })()}
        </div>

        <div className="ov-row">
          <section className="ov-card ov-feed-card">
            <div className="ov-card-head">
              <div className="ov-card-titles">
                <h2><ShoppingBag size={14} /> Latest orders</h2>
                <p>The newest orders from the app</p>
              </div>
              <Link to="/orders" className="ov-link">All orders <ArrowRight size={13} /></Link>
            </div>
            {recent.length === 0 ? (
              <div className="ov-clear">{loading ? 'Loading…' : 'No orders yet. Orders placed in the app appear here.'}</div>
            ) : (
              <ul className="ov-feed">
                {recent.map((o) => {
                  const st = ORDER_STATES[o.order_status] || ORDER_STATES.pending;
                  const StIcon = st.icon;
                  const extra = Number(o.items_count) - 1;
                  const units = Number(o.units) || 0;
                  return (
                    <li key={o.id}>
                      <button type="button" className="ov-feed-row" onClick={() => navigate(`/orders/${o.id}`)}>
                        <span className="ov-photo">
                          <Thumb src={o.first_image} />
                          {extra > 0 && <span className="ov-photo-more">+{extra}</span>}
                        </span>
                        <span className="ov-feed-main">
                          <span className="ov-feed-title">
                            <strong>{o.first_item || 'Order'}</strong>
                            {Number(o.donated) > 0 && <span className="ov-don"><Heart size={10} /> {o.donated} donated</span>}
                          </span>
                          <span className="ov-feed-num">{o.order_number || `#${o.id}`}</span>
                          <span className="ov-feed-facts">
                            <span><User size={12} />{o.customer_name || 'Customer'}</span>
                            <span><Shirt size={12} />{units} {units === 1 ? 'shirt' : 'shirts'}</span>
                          </span>
                        </span>
                        <span className="ov-feed-side">
                          <span className="ov-amount">{formatIQD(o.total_amount).replace('IQD ', '')}<small>IQD</small></span>
                          <span className={`ov-state is-${st.tone}`}><StIcon size={12} />{st.label}</span>
                          <span className="ov-ago">{ago(o.created_at)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="ov-card">
            <div className="ov-card-head">
              <div className="ov-card-titles">
                <h2><Flag size={14} /> Needs you</h2>
                <p>Shipping, draws, payments and stock</p>
              </div>
            </div>
            <div className="ov-needs">
              {!loading && needItems.length === 0 && (
                <div className="ov-clear"><CheckCircle2 size={16} /> All clear. Nothing to ship, draw or chase.</div>
              )}
              {needItems.map((n, i) => (
                <Link to={n.to} key={i} className="ov-need">
                  <span className={`ov-ico is-${n.tone}`}><n.icon size={14} /></span>
                  <span className="ov-need-text">
                    <strong>{n.title}</strong>
                    <span className="ov-need-sub">{n.sub}</span>
                  </span>
                  <ChevronRight size={15} className="ov-need-arrow" />
                </Link>
              ))}
            </div>
          </section>
        </div>

      </div>
    </Layout>
  );
};

export default Dashboard;
