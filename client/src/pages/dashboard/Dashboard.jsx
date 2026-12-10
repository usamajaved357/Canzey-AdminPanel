import React, { useState, useEffect, useId } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Wallet, ShoppingBag, Users, Ticket, Trophy, Truck, Shirt, Activity, Flag, ChevronRight, Plus,
  Heart, ChevronLeft, CalendarClock, CalendarDays, AlertCircle, CheckCircle2, User, ArrowRight,
  TrendingUp, TrendingDown, Minus,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import { ORDER_STATES } from '../orders/orderStates';
import LineChart from '../../components/charts/LineChart';
import Tabs from '../../components/ui/Tabs';
import { useUser } from '../../context/UserContext';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import useAccess from '../../utils/useAccess';
import { canOpenPath } from '../../utils/roles';
import '../orders/Orders.css';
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
  if (!before && !now) return { text: 'No change', short: '0%', tone: '' };
  if (!before) return { text: 'New this month', short: 'New', tone: 'is-up' };
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: 'Same as the 30 days before', short: '0%', tone: '' };
  return { text: `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct)}% on the 30 days before`, short: `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`, tone: pct > 0 ? 'is-up' : 'is-down' };
};

// Sum the 30 daily values into 10 three-day buckets so the card line reads as a trend, not spikes.
const bucket = (values, n = 10) => {
  if (values.length <= n) return values;
  const size = values.length / n;
  return Array.from({ length: n }, (_, i) => values.slice(Math.round(i * size), Math.round((i + 1) * size)).reduce((a, b) => a + b, 0));
};

/** Smooth trend line for a KPI card: soft fill, dot on the latest point, no axes. */
const Spark = ({ values }) => {
  const id = useId().replace(/:/g, '');
  const W = 200; const H = 44; const TOP = 6; const BOT = 40;
  const pts = bucket(values);
  if (!pts.length) return <div className="ov-spark" aria-hidden="true" />;
  const max = Math.max(...pts, 1);
  const step = pts.length > 1 ? W / (pts.length - 1) : W;
  const xy = pts.map((v, i) => [i * step, BOT - (v / max) * (BOT - TOP)]);
  // Cubic segments with flat handles: smooth, and never dips below zero.
  const line = xy.reduce((d, [x, y], i) => {
    if (!i) return `M${x},${y.toFixed(1)}`;
    const [px, py] = xy[i - 1];
    const mx = (px + x) / 2;
    return `${d} C${mx},${py.toFixed(1)} ${mx},${y.toFixed(1)} ${x},${y.toFixed(1)}`;
  }, '');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <div className="ov-spark" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`sp${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--k)', stopOpacity: 0.22 }} />
            <stop offset="100%" style={{ stopColor: 'var(--k)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#sp${id})`} />
        <path d={line} className="ov-spark-line" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="ov-spark-dot" style={{ left: `${(lx / W) * 100}%`, top: `${(ly / H) * 100}%` }} />
    </div>
  );
};

const TrendIcon = ({ tone }) => (tone === 'is-up' ? <TrendingUp size={12} /> : tone === 'is-down' ? <TrendingDown size={12} /> : <Minus size={12} />);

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
  const canAddPrize = useAccess('prizes').canManage;
  const canOrders = canOpenPath('/orders', user || undefined);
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
  const changes = Object.fromEntries(METRICS.map(x => [x.key, change(totals[x.key], prev[x.key])]));
  const series = (k) => daily.map(d => Number(d[k]) || 0);

  const best = (k) => {
    let top = null;
    daily.forEach(d => { const v = Number(d[k]) || 0; if (v > 0 && (!top || v > top.v)) top = { v, date: d.date }; });
    return top;
  };
  const dayLabel = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const bestText = (k, fmt = String) => { const b = best(k); return b ? `${fmt(b.v)} · ${dayLabel(b.date)}` : '—'; };
  const perDay = (k) => { const v = totals[k] / 30; return v >= 10 || v === 0 ? Math.round(v) : v.toFixed(1); };
  const sc = data?.statusCounts || {};
  const shirtsLeft = prizes.reduce((s2, p) => s2 + p.remaining, 0);
  const shirtsSold = prizes.reduce((s2, p) => s2 + p.sold, 0);
  const shirtsAll = prizes.reduce((s2, p) => s2 + p.allocated, 0);

  const cards = [
    {
      metric: 'revenue', icon: Wallet, color: 'green', label: 'Paid revenue', sub: 'Paid orders only', unit: 'IQD',
      value: totals.revenue >= 10_000_000 ? compactIQD(totals.revenue) : Math.round(totals.revenue).toLocaleString('en-US'),
      rows: [
        ['Best day', bestText('revenue', formatIQD)],
        ['Per day', formatIQD(Math.round(totals.revenue / 30))],
        ['All time', formatIQD(stats.totalRevenue || 0)],
        ['Awaiting payment', needs.unpaid || 0, needs.unpaid ? 'is-warn' : ''],
      ],
    },
    {
      metric: 'orders', icon: ShoppingBag, color: 'blue', label: 'Orders', sub: 'Placed in the app', value: totals.orders,
      rows: [
        ['To ship', needs.toShip || 0, needs.toShip ? 'is-warn' : ''],
        ['In transit', sc.shipped || 0],
        ['Delivered', sc.delivered || 0],
        ['Cancelled this month', health.cancelledThisMonth || 0],
      ],
    },
    {
      metric: 'tickets', icon: Ticket, color: 'rose', label: 'Tickets issued', sub: 'Raffle entries earned', value: totals.tickets,
      rows: [
        ['All time', stats.ticketsIssued || 0],
        ['From donations', stats.donationTickets || 0],
        ['Shirts donated', health.donatedShirts || 0],
        ['Winners this month', health.drawnThisMonth || 0],
      ],
    },
    {
      metric: 'customers', icon: Users, color: 'amber', label: 'New customers', sub: 'App sign-ups', value: totals.customers,
      rows: [
        ['All customers', stats.totalCustomers || 0],
        ['Best day', bestText('customers')],
        ['Per day', perDay('customers')],
      ],
    },
  ];
  const mChange = changes[metric];


  return (
    <Layout fill>
      <div className="orders-page ov">
        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">{greeting()}, {firstName}</h1>
              <div className="or-stats">
                <span className="or-stat"><CalendarDays size={13} />{today}</span>
                {loading ? (
                  <span className="or-stat">Reading the business…</span>
                ) : needItems.length ? (
                  <span className="or-stat is-alert"><AlertCircle size={13} /><b>{needItems.length}</b> thing{needItems.length === 1 ? '' : 's'} need{needItems.length === 1 ? 's' : ''} you</span>
                ) : (
                  <span className="or-stat ov-ok"><CheckCircle2 size={13} />All clear today</span>
                )}
                <span className="or-stat">Last 30 days vs the 30 before, Iraq time</span>
              </div>
            </div>
            {canAddPrize && <Link to="/campaigns?new=1" className="or-cta"><Plus size={14} /> New prize</Link>}
          </div>
        </div>

        <div className="or-scroll ov-scroll">
        {error && <div className="cz-alert tone-red">{error}</div>}

        <div className="ov-kpis">
          {cards.map(c => {
            const ch = changes[c.metric];
            return (
              <section className={`ov-kpi is-${c.color}`} key={c.metric}>
                <div className="ov-kpi-head">
                  <span className="ov-kpi-ico"><c.icon size={16} /></span>
                  {!loading && <span className={`ov-kpi-trend ${ch.tone}`} title={ch.text}><TrendIcon tone={ch.tone} />{ch.short}</span>}
                </div>
                <span className="ov-kpi-titles">
                  <strong>{c.label}</strong>
                  <span>{c.sub}</span>
                </span>
                <div className="ov-kpi-num">
                  <span className="ov-kpi-value" title={c.unit ? formatIQD(totals[c.metric]) : undefined}>
                    {loading ? '—' : c.value}
                    {!loading && c.unit && <small>{c.unit}</small>}
                  </span>
                </div>
                <Spark values={series(c.metric)} />
                <dl className="ov-kpi-rows">
                  {c.rows.map(([k, v, tone]) => (
                    <div key={k} className={tone || ''}><dt>{k}</dt><dd>{loading ? '—' : v}</dd></div>
                  ))}
                </dl>
              </section>
            );
          })}
          <section className="ov-kpi is-grey">
            <div className="ov-kpi-head">
              <span className="ov-kpi-ico"><Trophy size={16} /></span>
            </div>
            <span className="ov-kpi-titles">
              <strong>Prizes selling</strong>
              <span>Live prize draws</span>
            </span>
            <div className="ov-kpi-num">
              <span className="ov-kpi-value">{loading ? '—' : (health.prizesSelling ?? 0)}</span>
            </div>
            <div className="ov-kpi-bar" title={`${shirtsSold} of ${shirtsAll} prize shirts sold`}>
              <span style={{ width: `${shirtsAll ? Math.round((shirtsSold / shirtsAll) * 100) : 0}%` }} />
            </div>
            <dl className="ov-kpi-rows">
              <div><dt>Shirts sold</dt><dd>{loading ? '—' : `${shirtsSold} of ${shirtsAll}`}</dd></div>
              <div><dt>Shirts left</dt><dd>{loading ? '—' : shirtsLeft}</dd></div>
              <div className={(health.prizesReady ?? 0) > 0 ? 'is-hot' : ''}><dt>Ready to draw</dt><dd>{loading ? '—' : (health.prizesReady ?? 0)}</dd></div>
            </dl>
            <Link to="/campaigns" className="ov-kpi-link">Open prizes <ArrowRight size={13} /></Link>
          </section>
        </div>

        <div className="ov-row">
          <section className="ov-card">
            <div className="ov-card-head">
              <span className="ov-head-ico"><Activity size={15} /></span>
              <div className="ov-card-titles">
                <h2>{m.label}, last 30 days</h2>
                <p>Day by day in Iraq time</p>
              </div>
              <Tabs
                label="Chart metric"
                value={metric}
                onChange={setMetric}
                items={METRICS.map(x => ({ value: x.key, label: x.label }))}
              />
            </div>
            <div className="ov-big">
              <strong>{m.big ? m.big(totals[metric]) : totals[metric]}</strong>
              <span>{m.noun(totals[metric])}</span>
              {!loading && <span className={`ov-delta is-lg ${mChange.tone}`}><TrendIcon tone={mChange.tone} />{mChange.text}</span>}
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
              <span className="ov-head-ico"><ShoppingBag size={15} /></span>
              <div className="ov-card-titles">
                <h2>Latest orders</h2>
                <p>The newest orders from the app</p>
              </div>
              {canOrders && <Link to="/orders" className="ov-link">All orders <ArrowRight size={13} /></Link>}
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
                      <button type="button" className="ov-feed-row" onClick={() => navigate(`/orders/${o.id}`)} disabled={!canOrders}>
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
              <span className={`ov-head-ico ${needItems.length ? 'is-alert' : 'is-ok'}`}><Flag size={15} /></span>
              <div className="ov-card-titles">
                <h2>Needs you {!loading && needItems.length > 0 && <span className="ov-count">{needItems.length}</span>}</h2>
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
      </div>
    </Layout>
  );
};

export default Dashboard;
