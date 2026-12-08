import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bell, BellRing, BellOff, Send, Users, Globe2, Search, X, Check, Smartphone, Megaphone, Sparkles, Image as ImageIcon,
  Store, Trophy, Dices, History, Ticket, ShoppingBag, Shirt, ShoppingCart, Heart, Package, FileText, User, Settings,
  ChevronDown, Braces, AlertTriangle, CheckCircle2, XCircle, Eye, Clock, Truck,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import Dropdown from '../../components/ui/Dropdown';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { API_ENDPOINTS, API_BASE_URL, getAuthHeaders } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import '../orders/Orders.css';
import '../customers/Customers.css';
import './Notifications.css';

// Where a tap takes the customer (values are the routes the app understands).
const ROUTES = [
  { value: '', label: 'Notifications', icon: Bell },
  { value: '/bottom-ecom', label: 'Home / shop', icon: Store },
  { value: '/bottom-prize', label: 'Prizes', icon: Trophy },
  { value: '/prize-draw', label: 'Draws', icon: Dices },
  { value: '/draws-past', label: 'Past results', icon: History },
  { value: '/tickets', label: 'My tickets', icon: Ticket },
  { value: '/shop', label: 'Shop page', icon: ShoppingBag },
  { value: '/product-detail', label: 'A product', icon: Shirt, needs: 'product_id' },
  { value: '/ecom-cart', label: 'Cart', icon: ShoppingCart },
  { value: '/ecom-favorites', label: 'Favourites', icon: Heart },
  { value: '/orders', label: 'Orders', icon: Package },
  { value: '/order-details', label: 'An order', icon: FileText, needs: 'order_id' },
  { value: '/account', label: 'Account', icon: User },
  { value: '/settings', label: 'Settings', icon: Settings },
];
const routeOf = (v) => ROUTES.find(r => r.value === (v || '')) || ROUTES[0];

const STARTERS = [
  { label: 'New prize', icon: Trophy, title: 'A new prize is live', body: 'Buy a T-shirt to get your tickets for the new prize. Donate the shirt and your tickets count double.', route: '/bottom-prize' },
  { label: 'Draw reminder', icon: Dices, title: 'The draw is coming up', body: 'There is still time to get your tickets before the draw. Good luck!', route: '/prize-draw' },
  { label: 'New in the shop', icon: Shirt, title: 'New T-shirts just landed', body: 'Fresh designs are in the shop now. Take a look before they sell out.', route: '/bottom-ecom' },
];

const AUTO = {
  orders: { label: 'Order updates', sub: 'Confirmed, packing, shipped, delivered, cancelled', icon: Truck, tone: 'blue' },
  winner: { label: 'Winner announcements', sub: '"You won!" to the winning customer', icon: Trophy, tone: 'gold' },
  draw_complete: { label: 'Draw results', sub: 'Everyone else in a finished draw', icon: Dices, tone: 'rose' },
};

const TITLE_MAX = 65;
const BODY_MAX = 180;
const EMPTY = { title: '', body: '', image: '', route: '', product_id: '', order_id: '', data: '' };

const nameOf = (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.email || `Customer #${c.id}`;
const initials = (c) => nameOf(c).split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const iraqDay = (d) => d.toLocaleDateString('en-CA', { timeZone: IRAQ_TZ });
const datePart = (iso, opts) => new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, ...opts });
const timeLabel = (iso) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
const agoLabel = (iso) => {
  const days = Math.round((Date.parse(iraqDay(new Date())) - Date.parse(iraqDay(new Date(iso)))) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) { const w = Math.floor(days / 7); return `${w} week${w === 1 ? '' : 's'} ago`; }
  const m = Math.floor(days / 30); return `${m} month${m === 1 ? '' : 's'} ago`;
};
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

const Notifications = () => {
  const [audience, setAudience] = useState('all'); // all | pick
  const [form, setForm] = useState(EMPTY);
  const [customers, setCustomers] = useState([]);
  const [picked, setPicked] = useState([]);
  const [find, setFind] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [imgOk, setImgOk] = useState(true);
  const findRef = useRef(null);

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  // The Customers page links here as ?customer=<id> to message one customer.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = Number(searchParams.get('customer'));
    if (id) {
      setAudience('pick');
      setPicked([id]);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadCustomers = useCallback(async () => {
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.NOTIFICATIONS_CUSTOMERS, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        const list = (data.customers || []).filter(c => c.status !== 'deleted');
        setCustomers(list);
        // drop a ?customer= id that is not a real customer
        setPicked(p => p.filter(id => list.some(c => c.id === id)));
      }
    } catch { /* the picker just stays empty */ }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/notifications/history`, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load history');
      setHistory(data);
    } catch {
      setHistory({ sent: [], automatic: [], reach: null, failed: true });
    }
  }, []);

  useEffect(() => { loadCustomers(); loadHistory(); }, [loadCustomers, loadHistory]);
  useEffect(() => { setImgOk(true); }, [form.image]);

  // Close the customer search list on an outside click.
  useEffect(() => {
    if (!findOpen) return undefined;
    const onDown = (e) => { if (!findRef.current?.contains(e.target)) setFindOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [findOpen]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const byId = useMemo(() => new Map(customers.map(c => [c.id, c])), [customers]);
  const active = customers.filter(c => c.status === 'active');
  const reach = history?.reach || { customers: active.length, with_push: active.filter(c => c.has_push).length };
  const pickedList = picked.map(id => byId.get(id)).filter(Boolean);
  const pickedPush = pickedList.filter(c => c.has_push).length;

  const matches = useMemo(() => {
    const q = find.trim().toLowerCase();
    const list = customers.filter(c => !picked.includes(c.id));
    if (!q) return list.slice(0, 8);
    return list.filter(c => [nameOf(c), c.email, c.phone_number, String(c.id)].some(v => v && String(v).toLowerCase().includes(q))).slice(0, 8);
  }, [customers, picked, find]);

  const route = routeOf(form.route);
  const needsId = route.needs && !String(form[route.needs] || '').trim();

  const buildData = () => {
    const data = {};
    if (form.route) data.route = form.route;
    if (form.route === '/product-detail' && form.product_id) data.product_id = String(form.product_id).trim();
    if (form.route === '/order-details' && form.order_id) data.order_id = String(form.order_id).trim();
    if (form.data.trim()) {
      let extra;
      try { extra = JSON.parse(form.data); } catch { throw new Error('Custom data is not valid JSON. Fix it or clear the field.'); }
      if (!extra || typeof extra !== 'object' || Array.isArray(extra)) throw new Error('Custom data must be a JSON object, for example {"key": "value"}.');
      Object.assign(data, extra);
    }
    return Object.keys(data).length ? data : undefined;
  };

  const problems = [
    !form.title.trim() && 'Add a title',
    !form.body.trim() && 'Write the message',
    audience === 'pick' && picked.length === 0 && 'Pick at least one customer',
    needsId && `Add the ${route.needs === 'product_id' ? 'product' : 'order'} ID`,
  ].filter(Boolean);

  const send = async () => {
    if (problems.length || sending) return;
    let data;
    try { data = buildData(); } catch (err) { setToast({ type: 'error', message: err.message }); return; }
    const everyone = audience === 'all';
    const ok = await ask({
      title: everyone ? 'Send to every customer?' : `Send to ${picked.length} customer${picked.length === 1 ? '' : 's'}?`,
      tone: everyone ? 'amber' : 'blue', icon: Send, confirm: 'Send now', cancel: 'Go back',
      body: everyone
        ? `Every phone with the app gets a push, and all ${reach.customers} active customers see it under the bell in the app. A sent notification cannot be taken back.`
        : `${pickedPush} of them get a push on their phone; everyone picked sees it under the bell in the app. A sent notification cannot be taken back.`,
    }, `“${form.title.trim()}”`);
    if (!ok) return;

    setSending(true);
    setResult(null);
    try {
      const res = await fetch(everyone ? API_ENDPOINTS.ADMIN.NOTIFICATIONS_TOPIC : API_ENDPOINTS.ADMIN.NOTIFICATIONS_CUSTOMER, {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(everyone ? { topic: 'canzey-topic' } : { customerIds: picked }),
          title: form.title.trim(), body: form.body.trim(), data, image: form.image.trim() || undefined,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.success) throw new Error(out.error || out.message || 'The notification was not sent');
      const r = out.result || {};
      setResult(everyone
        ? { tone: 'green', title: 'Sent to every customer', lines: ['Push sent to every phone with the app.', `Added to the app's notifications for ${reach.customers} customers.`] }
        : {
          tone: Number(r.pushDelivered) === 0 ? 'amber' : 'green',
          title: Number(r.pushDelivered) === 0 ? 'In the app, but no push delivered' : `Sent to ${r.savedToInbox} customer${r.savedToInbox === 1 ? '' : 's'}`,
          lines: [
            `Added to the app's notifications for ${r.savedToInbox} customer${r.savedToInbox === 1 ? '' : 's'}.`,
            `Push delivered to ${r.pushDelivered} phone${r.pushDelivered === 1 ? '' : 's'}.`,
            Number(r.expiredTokensRemoved) > 0 ? `${r.expiredTokensRemoved} expired device token(s) removed.` : null,
          ].filter(Boolean),
        });
      setToast({ type: 'success', message: 'Notification sent' });
      setForm(EMPTY);
      setPicked([]);
      setTimeout(loadHistory, 1200); // broadcast rows are saved just after the reply
    } catch (err) {
      setResult({ tone: 'red', title: 'Not sent', lines: [err.message] });
    } finally {
      setSending(false);
    }
  };

  const sendTest = async (testTo) => {
    if (!testTo || testing || !form.title.trim() || !form.body.trim()) return;
    let data;
    try { data = buildData(); } catch (err) { setToast({ type: 'error', message: err.message }); return; }
    const who = byId.get(Number(testTo));
    setTesting(true);
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.NOTIFICATIONS_TEST, {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'customer_id', target: Number(testTo), title: form.title.trim(), body: form.body.trim(), image: form.image.trim() || undefined, data }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.success) throw new Error(out.error || out.message || 'The test was not delivered');
      setToast({ type: 'success', message: `Test sent to ${who ? nameOf(who) : 'the phone'}` });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setTesting(false);
    }
  };

  const useAgain = (h) => {
    setForm({ ...EMPTY, title: h.title, body: h.body, route: ROUTES.some(r => r.value === (h.route || '')) && h.route !== '/notifications' ? (h.route || '') : '' });
    document.querySelector('.nt-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    setToast({ type: 'success', message: 'Copied into the composer' });
  };

  const sent = history?.sent || [];
  const monthSent = sent.filter(h => Date.now() - Date.parse(h.sent_at) < 30 * 86400000);
  const pushOnly = customers.filter(c => c.has_push);
  const today = iraqDay(new Date());

  return (
    <Layout fill>
      <div className="orders-page nt-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Notifications</h1>
              <div className="or-stats">
                <span className="or-stat"><Users size={13} /><b>{reach.customers}</b> customers</span>
                <span className="or-stat"><BellRing size={13} /><b>{reach.with_push}</b> with push on</span>
                <span className="or-stat"><Send size={13} /><b>{monthSent.length}</b> sent in 30 days</span>
              </div>
            </div>
          </div>
        </div>

        <div className="or-scroll nt-scroll">
        <div className="nt-grid">
          {/* ───────── composer ───────── */}
          <div className="nt-main">
          <section className="nt-card nt-compose">
            <div className="nt-step">
              <div className="nt-step-head"><span className="nt-step-n">1</span><h2>Who gets it</h2></div>
              <div className="nt-aud" role="radiogroup" aria-label="Audience">
                <button type="button" role="radio" aria-checked={audience === 'all'} className={`nt-aud-opt${audience === 'all' ? ' is-on' : ''}`} onClick={() => setAudience('all')}>
                  <span className="nt-aud-ico"><Globe2 size={18} /></span>
                  <span className="nt-aud-text"><b>Everyone</b><small>{reach.customers} customers · push to every phone with the app</small></span>
                  <span className="nt-aud-check"><Check size={12} strokeWidth={3} /></span>
                </button>
                <button type="button" role="radio" aria-checked={audience === 'pick'} className={`nt-aud-opt${audience === 'pick' ? ' is-on' : ''}`} onClick={() => setAudience('pick')}>
                  <span className="nt-aud-ico"><Users size={18} /></span>
                  <span className="nt-aud-text"><b>Pick customers</b><small>{picked.length ? `${picked.length} picked · ${pickedPush} with push` : 'Search by name, email or phone'}</small></span>
                  <span className="nt-aud-check"><Check size={12} strokeWidth={3} /></span>
                </button>
              </div>

              {audience === 'pick' && (
                <div className="nt-picker">
                  <div className="nt-find" ref={findRef}>
                    <Search size={14} />
                    <input
                      type="text"
                      value={find}
                      placeholder="Search customers to add"
                      onChange={(e) => { setFind(e.target.value); setFindOpen(true); }}
                      onFocus={() => setFindOpen(true)}
                      onKeyDown={(e) => { if (e.key === 'Escape') setFindOpen(false); if (e.key === 'Enter' && matches[0]) { e.preventDefault(); setPicked(p => [...p, matches[0].id]); setFind(''); } }}
                      aria-label="Search customers"
                    />
                    {findOpen && (
                      <ul className="nt-find-list" role="listbox">
                        {matches.length === 0 ? (
                          <li className="nt-find-empty">{customers.length ? 'No customers match' : 'Loading customers…'}</li>
                        ) : matches.map(c => (
                          <li key={c.id}>
                            <button type="button" role="option" aria-selected="false" className="nt-find-row" onMouseDown={(e) => e.preventDefault()} onClick={() => { setPicked(p => [...p, c.id]); setFind(''); }}>
                              <span className="cu-avatar nt-ava">{initials(c)}</span>
                              <span className="nt-find-text"><b>{nameOf(c)}</b><small>{[c.phone_number, c.email].filter(Boolean).join(' · ')}</small></span>
                              <span className={`nt-push${c.has_push ? ' is-on' : ''}`}>{c.has_push ? <><BellRing size={11} />Push</> : <><BellOff size={11} />Push off</>}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {pickedList.length > 0 ? (
                    <div className="nt-chips">
                      {pickedList.map(c => (
                        <span key={c.id} className={`nt-chip${c.has_push ? '' : ' is-quiet'}`} title={c.has_push ? 'Gets a push on their phone' : 'Push is off on their phone; they see it under the bell in the app'}>
                          <span className="cu-avatar nt-chip-ava">{initials(c)}</span>
                          {nameOf(c)}
                          {!c.has_push && <BellOff size={11} />}
                          <button type="button" onClick={() => setPicked(p => p.filter(id => id !== c.id))} aria-label={`Remove ${nameOf(c)}`}><X size={11} /></button>
                        </span>
                      ))}
                      <button type="button" className="nt-chip-clear" onClick={() => setPicked([])}>Clear</button>
                    </div>
                  ) : (
                    <p className="nt-muted">Nobody picked yet. Customers with push off still see the message under the bell in the app.</p>
                  )}
                </div>
              )}
            </div>

            <div className="nt-step">
              <div className="nt-step-head">
                <span className="nt-step-n">2</span><h2>Message</h2>
                <div className="nt-starters">
                  <Sparkles size={12} /><span>Start from</span>
                  {STARTERS.map(s => (
                    <button key={s.label} type="button" onClick={() => setForm(f => ({ ...f, title: s.title, body: s.body, route: s.route }))}><s.icon size={11} />{s.label}</button>
                  ))}
                </div>
              </div>
              <label className="nt-field">
                <span className="nt-label">Title<em className={form.title.length > TITLE_MAX ? 'is-over' : ''}>{form.title.length}/{TITLE_MAX}</em></span>
                <input className="nt-input" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="A short headline" maxLength={120} />
              </label>
              <label className="nt-field">
                <span className="nt-label">Message<em className={form.body.length > BODY_MAX ? 'is-over' : ''}>{form.body.length}/{BODY_MAX}</em></span>
                <textarea className="nt-input nt-area" value={form.body} onChange={(e) => set('body', e.target.value)} placeholder="What do you want to tell customers?" rows={3} />
              </label>
              {(form.title.length > TITLE_MAX || form.body.length > BODY_MAX) && (
                <p className="nt-warn"><AlertTriangle size={12} /> Phones cut long text short. Keep the title under {TITLE_MAX} and the message under {BODY_MAX} characters.</p>
              )}
              <label className="nt-field">
                <span className="nt-label">Image link <small>optional, shown in the push</small></span>
                <div className="nt-img-row">
                  <span className="nt-img-thumb">
                    {form.image && imgOk ? <img src={form.image} alt="" onError={() => setImgOk(false)} /> : <ImageIcon size={15} />}
                  </span>
                  <input className="nt-input" type="url" value={form.image} onChange={(e) => set('image', e.target.value)} placeholder="https://…/image.jpg" />
                </div>
                {form.image && !imgOk && <span className="nt-warn"><AlertTriangle size={12} /> This image link does not load.</span>}
              </label>
            </div>

            <div className="nt-step">
              <div className="nt-step-head"><span className="nt-step-n">3</span><h2>When they tap it</h2></div>
              <div className="nt-routes" role="radiogroup" aria-label="Opens">
                {ROUTES.map(r => (
                  <button key={r.value || 'notifications'} type="button" role="radio" aria-checked={(form.route || '') === r.value} className={`nt-route${(form.route || '') === r.value ? ' is-on' : ''}`} onClick={() => set('route', r.value)}>
                    <r.icon size={14} />{r.label}
                  </button>
                ))}
              </div>
              {route.needs && (
                <label className="nt-field nt-id-field">
                  <span className="nt-label">{route.needs === 'product_id' ? 'Product ID' : 'Order ID'}<span className="nt-req">required</span></span>
                  <input className="nt-input" value={form[route.needs]} onChange={(e) => set(route.needs, e.target.value)} placeholder={route.needs === 'product_id' ? 'e.g. 601' : 'e.g. 4'} inputMode="numeric" />
                </label>
              )}

              <button type="button" className={`nt-adv-btn${showAdvanced ? ' is-open' : ''}`} onClick={() => setShowAdvanced(v => !v)} aria-expanded={showAdvanced}>
                <Braces size={13} /> Advanced <ChevronDown size={13} />
              </button>
              {showAdvanced && (
                <div className="nt-adv">
                  <label className="nt-field">
                    <span className="nt-label">Custom data <small>JSON object, sent along with the notification</small></span>
                    <textarea className="nt-input nt-area nt-mono" value={form.data} onChange={(e) => set('data', e.target.value)} placeholder='{"key": "value"}' rows={3} />
                  </label>
                  <p className="nt-muted">Broadcasts go to the <code>canzey-topic</code> topic, which every app install subscribes to.</p>
                </div>
              )}
            </div>

            <div className="nt-foot">
              <Dropdown
                label="Send a test"
                button={({ open, toggle }) => (
                  <button type="button" className={`nt-test-btn${open ? ' is-open' : ''}`} onClick={toggle} disabled={testing || !form.title.trim() || !form.body.trim()} title={!form.title.trim() || !form.body.trim() ? 'Write a title and message first' : 'Send this to one phone to check it'} aria-haspopup="menu" aria-expanded={open}>
                    <span className="nt-test-ico">{testing ? <span className="cz-spinner" /> : <Smartphone size={15} />}</span>
                    <span className="nt-test-text"><b>{testing ? 'Sending test…' : 'Test on a phone'}</b><small>Only the customer you pick gets it</small></span>
                    <ChevronDown size={14} className="nt-test-caret" />
                  </button>
                )}
              >
                {(close) => (
                  <div className="nt-test-menu">
                    <span className="cz-menu-title">Send a test to</span>
                    {pushOnly.length === 0 ? (
                      <div className="nt-test-empty"><BellOff size={16} /><span>No customer has push on yet. It turns on when they allow notifications in the app.</span></div>
                    ) : pushOnly.map(c => (
                      <button key={c.id} type="button" role="menuitem" className="nt-test-row" onClick={() => { close(); sendTest(c.id); }}>
                        <span className="cu-avatar nt-ava">{initials(c)}</span>
                        <span className="nt-find-text"><b>{nameOf(c)}</b><small>{c.phone_number || c.email}</small></span>
                        <Send size={13} className="nt-test-go" />
                      </button>
                    ))}
                  </div>
                )}
              </Dropdown>
              <div className="nt-send">
                {problems.length > 0 && <span className="nt-todo">{problems[0]}</span>}
                <button type="button" className="cz-btn cz-btn-primary nt-send-btn" onClick={send} disabled={problems.length > 0 || sending}>
                  {sending ? <span className="cz-spinner" /> : <Send />}
                  {sending ? 'Sending…' : audience === 'all' ? 'Send to everyone' : `Send to ${picked.length || ''} customer${picked.length === 1 ? '' : 's'}`.replace('  ', ' ')}
                </button>
              </div>
            </div>
          </section>


          {/* ───────── history ───────── */}
          <div className="nt-lower">
          <section className="nt-card nt-history">
            <div className="nt-card-head">
              <h2><Megaphone size={15} />Sent from here</h2>
              <span className="nt-muted">{sent.length ? `Last ${sent.length}` : ''}</span>
            </div>
            {history === null ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading</div>
            ) : sent.length === 0 ? (
              <div className="nt-empty">
                <span className="nt-empty-ico"><Bell size={20} /></span>
                <b>Nothing sent yet</b>
                <small>{history.failed ? 'The history could not be loaded.' : 'Messages you send appear here with how many customers opened them.'}</small>
              </div>
            ) : (
              <ul className="nt-sent">
                {sent.map((h, i) => {
                  const everyone = h.type === 'broadcast';
                  const open = pct(h.opened, h.recipients);
                  const R = routeOf(h.route === '/notifications' ? '' : h.route);
                  return (
                    <li key={`${h.sent_at}-${i}`} className="nt-sent-row">
                      <span className={`or-cal${iraqDay(new Date(h.sent_at)) === today ? ' is-today' : ''}`} aria-hidden="true">
                        <small>{datePart(h.sent_at, { month: 'short' })}</small>
                        <b>{datePart(h.sent_at, { day: 'numeric' })}</b>
                      </span>
                      <span className="nt-sent-main">
                        <b>{h.title}</b>
                        <span>{h.body}</span>
                        <small>
                          <span className={`nt-tag${everyone ? ' is-all' : ''}`}>{everyone ? <><Globe2 size={10} />Everyone</> : <><Users size={10} />{h.recipients} picked</>}</span>
                          <span><R.icon size={11} />{R.label}</span>
                          <span><Clock size={11} />{agoLabel(h.sent_at)}, {timeLabel(h.sent_at)}</span>
                        </small>
                      </span>
                      <span className="nt-sent-stat" title={`${h.opened} of ${h.recipients} opened it in the app`}>
                        <span className="nt-open-bar"><i style={{ width: `${open}%` }} /></span>
                        <small><Eye size={11} /><b>{open}%</b> opened · {h.recipients}</small>
                      </span>
                      <button type="button" className="nt-again" onClick={() => useAgain(h)}>Use again</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="nt-card nt-auto">
            <div className="nt-card-head">
              <h2><Sparkles size={15} />Sent automatically</h2>
              <span className="nt-muted">Last 30 days</span>
            </div>
            <ul className="nt-auto-list">
              {Object.entries(AUTO).map(([kind, A]) => {
                const row = history?.automatic?.find(a => a.kind === kind);
                return (
                  <li key={kind} className="nt-auto-row">
                    <span className={`nt-auto-ico is-${A.tone}`}><A.icon size={15} /></span>
                    <span className="nt-auto-text"><b>{A.label}</b><small>{A.sub}</small></span>
                    <span className="nt-auto-num"><b>{row?.sent ?? 0}</b><small>{row ? `${pct(row.opened, row.sent)}% opened` : 'none yet'}</small></span>
                  </li>
                );
              })}
            </ul>
            <p className="nt-muted nt-auto-note">These go out on their own when an order changes or a draw ends. Each one shows under the bell in the app and is pushed to their phone.</p>
          </section>
          </div>
          </div>

          {/* ───────── preview ───────── */}
          <aside className="nt-side">
            <div className="nt-preview">
              <div className="nt-preview-head"><Smartphone size={13} />How it looks on a phone</div>
              <div className="nt-preview-wall">
                <span className="nt-preview-clock">
                  <small>{new Date().toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, weekday: 'long', day: 'numeric', month: 'long' })}</small>
                  <b>9:41</b>
                </span>
                <div className="nt-push-card">
                  <img className="nt-app-icon" src="/icon-192.png" alt="" />
                  <div className="nt-push-text">
                    <span className="nt-push-top"><span className="nt-app-name">Canzey</span><span className="nt-push-time">now</span></span>
                    <b className={form.title ? '' : 'is-ph'}>{form.title || 'Your title'}</b>
                    <span className={form.body ? '' : 'is-ph'}>{form.body || 'Your message shows here, the way customers see it.'}</span>
                  </div>
                  {form.image && imgOk && <img className="nt-push-img" src={form.image} alt="" onError={() => setImgOk(false)} />}
                </div>
              </div>
            </div>

            <dl className="nt-summary">
              <div><dt><Users size={13} />To</dt><dd>{audience === 'all' ? `Everyone (${reach.customers})` : `${picked.length} customer${picked.length === 1 ? '' : 's'}`}</dd></div>
              <div><dt><BellRing size={13} />Push</dt><dd>{audience === 'all' ? `${reach.with_push} phones` : `${pickedPush} of ${picked.length}`}</dd></div>
              <div><dt><Bell size={13} />In the app</dt><dd>Under the bell</dd></div>
              <div><dt><route.icon size={13} />Opens</dt><dd>{route.label}{route.needs && form[route.needs] ? ` #${form[route.needs]}` : ''}</dd></div>
            </dl>

            {result && (
              <div className={`nt-result is-${result.tone}`} role="status">
                <span className="nt-result-ico">{result.tone === 'red' ? <XCircle size={16} /> : result.tone === 'amber' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}</span>
                <span className="nt-result-text"><b>{result.title}</b>{result.lines.map(l => <small key={l}>{l}</small>)}</span>
                <button type="button" className="nt-result-x" onClick={() => setResult(null)} aria-label="Dismiss"><X size={13} /></button>
              </div>
            )}
          </aside>
        </div>
        </div>
      </div>
    </Layout>
  );
};

export default Notifications;
