import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Package, User, MapPin, Truck, Heart, FlaskConical, Ticket, StickyNote, Mail, Phone, Ruler, Palette,
  Trophy, ArrowLeft, Copy, Check, CalendarDays, Shirt, Wallet, XCircle, ArrowRight, Undo2, MessageSquare,
  Receipt, Clock, ChevronDown, ClipboardCopy, ClipboardList,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import ShippingSection from './components/ShippingSection';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import { ORDER_STATES, PAY_STATES, PAY_METHODS, STEPS, STEP_OF, nextStep } from './orderStates';
import './OrderView.css';
import './components/ShippingSection.css';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';

const STEP_STATUS = ['pending', 'processing', 'shipped', 'delivered'];

const when = (iso, opts = {}) => (iso
  ? new Date(iso).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, ...opts })
  : '—');

// Product photo with a shirt icon when there is none (or it fails to load).
const Thumb = ({ src }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="od-thumb"><Shirt size={20} /></span>;
  return <img className="od-thumb" src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

// Small copy button used for the order number, phone and address.
const CopyBtn = ({ text, label, copied, onCopy }) => (
  <button type="button" className="od-copy" aria-label={`Copy ${label}`} title={`Copy ${label}`} onClick={() => onCopy(text, label)}>
    {copied === label ? <Check size={12} /> : <Copy size={12} />}
  </button>
);

// "More" menu in the order header: every status and payment option, plus quick copies.
const MoreMenu = ({ disabled, groups }) => {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = [...wrap.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];
      if (!list.length) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement);
      const to = e.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
      list[to].focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="od-more" ref={wrap}>
      <button ref={btn} type="button" className="od-btn od-more-btn" aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen(o => !o)}>
        More actions <ChevronDown size={14} className="od-more-chev" />
      </button>
      {open && (
        <div className="od-menu" role="menu" aria-label="Order actions">
          {groups.map(g => (
            <div className="od-menu-group" key={g.title} role="group" aria-label={g.title}>
              <span className="od-menu-title">{g.title}</span>
              {g.items.map(it => {
                const Icon = it.icon;
                return (
                  <button key={it.key} type="button" role="menuitem" className={`od-menu-item${it.tone ? ` is-${it.tone}` : ''}${it.current ? ' is-current' : ''}`}
                    disabled={it.current} onClick={() => { setOpen(false); it.onClick(); }}>
                    <span className="od-menu-ico">{Icon && <Icon size={14} />}</span>
                    <span className="od-menu-label">{it.label}</span>
                    {it.current && <span className="od-menu-check" aria-label="Current"><Check size={11} strokeWidth={3} /></span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const OrderView = () => {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(null); // 'status' | 'pay'
  const [copied, setCopied] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const token = localStorage.getItem('token');

  const fetchOrderDetails = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      const data = await response.json();
      if (data.success) setOrder(data.order);
      else setToast({ type: 'error', message: 'Failed to load order' });
    } catch {
      setToast({ type: 'error', message: 'Error loading order details' });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchOrderDetails(); }, [fetchOrderDetails]);
  useEffect(() => { setNotesDraft(order?.admin_notes || ''); }, [order?.id, order?.admin_notes]);

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(c => (c === label ? null : c)), 1500);
    } catch {
      setToast({ type: 'error', message: `Could not copy the ${label}` });
    }
  };

  const ref = order?.order_number || `#${id}`;

  const setStatus = async (value, ask) => {
    if (ask && !window.confirm(`${ref}\n\n${ask}`)) return;
    setBusy('status');
    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/${id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: value }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success !== false) {
        setToast({ type: 'success', message: `Order is now ${ORDER_STATES[value]?.label.toLowerCase() || value}` });
        await fetchOrderDetails(true);
      } else {
        setToast({ type: 'error', message: data.message || 'Could not update the order status' });
      }
    } catch {
      setToast({ type: 'error', message: 'Error updating status' });
    } finally {
      setBusy(null);
    }
  };

  const setPayment = async (value, ask) => {
    if (ask && !window.confirm(`${ref}\n\n${ask}`)) return;
    setBusy('pay');
    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/${id}/payment`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_status: value }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success !== false) {
        setToast({ type: 'success', message: `Payment: ${PAY_STATES[value]?.label.toLowerCase() || value}` });
        await fetchOrderDetails(true);
      } else {
        setToast({ type: 'error', message: data.message || 'Could not update payment status' });
      }
    } catch {
      setToast({ type: 'error', message: 'Error updating payment status' });
    } finally {
      setBusy(null);
    }
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/${id}/notes`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ admin_notes: notesDraft }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success) {
        setOrder(prev => ({ ...prev, admin_notes: data.admin_notes || '' }));
        setToast({ type: 'success', message: 'Notes saved' });
      } else {
        setToast({ type: 'error', message: data.message || 'Could not save notes' });
      }
    } catch {
      setToast({ type: 'error', message: 'Could not save notes' });
    } finally {
      setSavingNotes(false);
    }
  };

  if (loading) {
    return <Layout><div className="cz-page"><div className="cz-loading"><span className="cz-spinner" /> Loading order</div></div></Layout>;
  }

  if (!order) {
    return (
      <Layout>
        <div className="cz-page od">
          <Link to="/orders" className="od-back"><ArrowLeft size={13} /> Orders</Link>
          <div className="od-card"><div className="cz-empty"><Package /><span className="cz-empty-title">This order does not exist</span>Check the order number and try again.</div></div>
        </div>
      </Layout>
    );
  }

  const items = order.items || [];
  const donatedOf = (item) => Math.min(Number(item.donated_quantity) || 0, Number(item.quantity) || 0);
  const totalUnits = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const totalDonated = items.reduce((s, i) => s + donatedOf(i), 0);
  const totalShip = totalUnits - totalDonated;
  const isFullyDonated = items.length > 0 && totalShip === 0;
  const subtotal = items.reduce((s, i) => s + (parseFloat(i.unit_price) || 0) * (Number(i.quantity) || 0), 0) || parseFloat(order.subtotal) || 0;

  const status = order.order_status || 'pending';
  const pay = order.payment_status || 'pending';
  const st = ORDER_STATES[status] || ORDER_STATES.pending;
  // The heading keeps its own icon; the step dots below show each status icon.
  const StIcon = status === 'cancelled' ? XCircle : isFullyDonated ? Heart : ClipboardList;
  const stTone = isFullyDonated && status !== 'cancelled' ? 'rose' : st.tone;
  const step = STEP_OF[status] || 0;
  const next = nextStep({ ...order, is_fully_donated: isFullyDonated });
  const p = PAY_STATES[pay] || PAY_STATES.pending;
  const PayIcon = p.icon;
  const method = PAY_METHODS[order.payment_method] || order.payment_method || '—';
  const isTest = /\(test\)/i.test(order.shipping_company || '');

  const addr = order.shipping_address;
  const customerName = `${order.first_name || ''} ${order.last_name || ''}`.trim() || 'Customer';
  const customerPhone = order.customer_phone || order.phone_number || '';
  const addrLine = addr ? [addr.address, addr.city, addr.postal_code, addr.country].filter(Boolean).join(', ') : '';
  const tickets = order.campaign_entries || [];
  const ticketsDonated = tickets.filter(t => t.source === 'donation').length;
  const ticketGroups = Object.values(tickets.reduce((acc, t) => {
    const key = t.campaign_id ?? t.campaign_title ?? 'prize';
    acc[key] = acc[key] || { key, title: t.campaign_title || `Prize #${t.campaign_id}`, tickets: [], donated: 0 };
    acc[key].tickets.push(t);
    if (t.source === 'donation') acc[key].donated += 1;
    return acc;
  }, {}));
  const addrCopy = addr ? [addr.name, addr.phone, addrLine].filter(Boolean).join('\n') : '';

  const pickStep = (i) => {
    const target = STEP_STATUS[i];
    if (target === status) return;
    const back = step && i + 1 < step;
    setStatus(target, back ? `Move this order back to "${STEPS[i]}"?` : null);
  };

  const PAY_ASK = { refunded: 'Mark this order as refunded?', failed: 'Mark this payment as failed?' };
  const menuGroups = [
    {
      title: 'Order status',
      items: [
        ...STEP_STATUS.map((v, i) => ({
          key: v, label: ORDER_STATES[v].label, icon: ORDER_STATES[v].icon, tone: ORDER_STATES[v].tone, current: status === v,
          onClick: () => (status === 'cancelled' ? setStatus(v, `Reopen this order as "${ORDER_STATES[v].label}"?`) : pickStep(i)),
        })),
        status === 'cancelled'
          ? { key: 'reopen', label: 'Reopen order', icon: Undo2, onClick: () => setStatus('pending', 'Reopen this order as pending?') }
          : { key: 'cancel', label: 'Cancel order', icon: XCircle, tone: 'danger', onClick: () => setStatus('cancelled', 'Cancel this order? The customer is notified.') },
      ],
    },
    {
      title: 'Payment',
      items: Object.entries(PAY_STATES).map(([v, o]) => ({
        key: `pay-${v}`, label: o.label, icon: o.icon, tone: o.tone, current: pay === v,
        onClick: () => setPayment(v, PAY_ASK[v] || null),
      })),
    },
    {
      title: 'Copy',
      items: [
        { key: 'copy-no', label: 'Order number', icon: ClipboardCopy, onClick: () => copy(order.order_number || `#${order.id}`, 'order number') },
        ...(addrCopy ? [{ key: 'copy-addr', label: 'Delivery address', icon: MapPin, onClick: () => copy(addrCopy, 'address') }] : []),
      ],
    },
  ];

  return (
    <Layout>
      <div className="cz-page od">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <Link to="/orders" className="od-back"><ArrowLeft size={13} /> All orders</Link>

        {/* hero: what, who, where it is, and the next step */}
        <section className={`od-card od-hero is-${stTone}`}>
          <div className="od-hero-top">
            <span className="od-hero-photo">
              <Thumb src={items[0]?.image || items[0]?.product_image} />
              {items.length > 1 && <span className="od-photo-more">+{items.length - 1}</span>}
            </span>
            <div className="od-hero-text">
              <span className="od-kicker"><span className="od-hash">#</span><span className="od-num">{order.order_number || order.id}</span>
                {order.order_number && <CopyBtn text={order.order_number} label="order number" copied={copied} onCopy={copy} />}
              </span>
              <h1 className="od-title">{items[0]?.product_name || 'Order'}{items.length > 1 && <span className="od-title-more"> + {items.length - 1} more</span>}</h1>
              <div className="od-stats">
                <span className={`od-stat od-dot is-${stTone}`}><i />{isFullyDonated && status !== 'cancelled' ? 'Donated' : st.label}</span>
                <span className={`od-stat od-dot is-${p.tone}`}><i />{p.label}</span>
                <span className="od-stat"><CalendarDays size={13} />Placed {when(order.created_at)}</span>
                {totalDonated > 0 && <span className="od-stat is-rose"><Heart size={13} /><b>{totalDonated}</b> donated</span>}
                {isTest && <span className="od-stat is-amber"><FlaskConical size={13} />Test shipment</span>}
              </div>
            </div>
            <div className="od-status-actions">
              {next?.status && (
                <button type="button" className="od-btn od-btn-primary" disabled={!!busy} onClick={() => setStatus(next.status)}>
                  {busy === 'status' ? <span className="cz-spinner" /> : <next.icon size={14} />} {next.label} <ArrowRight size={13} />
                </button>
              )}
              {!next?.status && next?.pay && (
                <button type="button" className="od-btn od-btn-primary" disabled={!!busy} onClick={() => setPayment(next.pay)}>
                  {busy === 'pay' ? <span className="cz-spinner" /> : <next.icon size={14} />} {next.label} <ArrowRight size={13} />
                </button>
              )}
              {status === 'cancelled' && (
                <button type="button" className="od-btn od-btn-primary" disabled={!!busy} onClick={() => setStatus('pending', 'Reopen this order as pending?')}>
                  <Undo2 size={13} /> Reopen order
                </button>
              )}
              <MoreMenu disabled={!!busy} groups={menuGroups} />
            </div>
          </div>

          <div className="od-hero-body">
            <div className="od-hero-status">
              <div className="od-status-top">
                <span className="od-ico-lg"><StIcon size={20} /></span>
                <div className="od-status-text">
                  <strong>{isFullyDonated && status !== 'cancelled' ? 'Donated, nothing to ship' : st.label}</strong>
                  <span>{status === 'cancelled' ? 'This order was stopped.' : isFullyDonated ? 'Every shirt was donated to charity.' : st.sub}</span>
                </div>
              </div>

              {status !== 'cancelled' && (
                <div className="od-steps" role="group" aria-label="Set order status">
                  {STEPS.map((label, i) => {
                    const done = i + 1 < step || step === 4;
                    const now = i + 1 === step;
                    const S = ORDER_STATES[STEP_STATUS[i]];
                    return (
                      <React.Fragment key={label}>
                      {i > 0 && <span className={`od-step-line${i + 1 <= step ? ' is-done' : ''}`} aria-hidden="true" />}
                      <button
                        type="button"
                        className={`od-step${done ? ' is-done' : ''}${now ? ' is-now' : ''}`}
                        aria-pressed={now}
                        disabled={!!busy}
                        onClick={() => pickStep(i)}
                        title={now ? `Current: ${label}` : `Set to ${label}`}
                      >
                        <span className="od-step-dot">{done ? <Check size={12} /> : <S.icon size={12} />}</span>
                        <span className="od-step-label">{label}</span>
                        <span className="od-step-sub">{i === 0 ? when(order.created_at, { year: undefined, hour: undefined, minute: undefined }) : now ? 'Now' : done ? 'Done' : 'Next'}</span>
                      </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
              <div className="od-hero-foot">
                <ul className="od-meta" aria-label="Order record">
                  <li><Clock size={12} />Last change <b>{when(order.updated_at)}</b></li>
                  <li><Receipt size={12} />Order ID <b>#{order.id}</b></li>
                  <li title="All times are Iraq time (UTC+3)">Iraq time</li>
                </ul>
              </div>
            </div>

            <ul className="od-summary">
              <li><span className="od-ico is-green"><Receipt size={14} /></span><div><strong>{formatIQD(order.total_amount)}</strong><span>Order total · {method}</span></div></li>
              <li><span className="od-ico is-blue"><Truck size={14} /></span><div><strong>{totalShip} to ship</strong><span>{totalUnits} {totalUnits === 1 ? 'shirt' : 'shirts'}{totalDonated ? ` · ${totalDonated} donated` : ''}</span></div></li>
              <li><span className="od-ico is-rose"><User size={14} /></span><div><strong>{customerName}</strong><span>{customerPhone || order.email || 'Customer'}</span></div></li>
            </ul>
          </div>
        </section>

        <div className="od-grid">
          <div className="od-col">
            {/* items */}
            <section className="od-card">
              <div className="od-card-head">
                <h2><Package size={14} /> Items to pack</h2>
                <span className="od-head-note">
                  <span><Truck size={12} /><b>{totalShip}</b> to ship</span>
                  {totalDonated > 0 && <span className="is-rose"><Heart size={12} /><b>{totalDonated}</b> donated, do not ship</span>}
                </span>
              </div>
              <ul className="od-items">
                {items.map((item) => {
                  const qty = Number(item.quantity) || 0;
                  const donated = donatedOf(item);
                  const ship = qty - donated;
                  const unit = parseFloat(item.unit_price) || 0;
                  return (
                    <li key={item.id} className={`od-item${ship === 0 ? ' is-donated' : ''}`}>
                      <span className="od-item-photo">
                        <Thumb src={item.image || item.product_image} />
                        {qty > 1 && <span className="od-qty">×{qty}</span>}
                      </span>
                      <div className="od-item-main">
                        <div className="od-item-top">
                          <div className="od-item-name">
                            <strong>{item.product_name}</strong>
                            {item.product_sku && <span className="od-sku">{item.product_sku}</span>}
                          </div>
                          <div className="od-item-money">
                            <strong>{formatIQD(unit * qty)}</strong>
                            <span>{qty} × {formatIQD(unit)}</span>
                          </div>
                        </div>
                        <div className="od-tags">
                          <span className="od-tag"><Ruler size={12} /><em>Size</em><b>{item.size || '—'}</b></span>
                          <span className="od-tag">
                            {item.color_hex ? <i className="od-swatch" style={{ background: item.color_hex }} /> : <Palette size={12} />}
                            <em>Colour</em><b>{item.color_name || (item.color_hex ? item.color_hex.toUpperCase() : '—')}</b>
                          </span>
                          {item.campaign_title && <span className="od-tag is-prize"><Trophy size={12} /><em>Prize</em><b>{item.campaign_title}</b></span>}
                        </div>
                        <div className="od-pack">
                          <span className="od-pack-bar" aria-hidden="true">
                            {ship > 0 && <i className="is-ship" style={{ flexGrow: ship }} />}
                            {donated > 0 && <i className="is-don" style={{ flexGrow: donated }} />}
                          </span>
                          <span className="od-pack-chip is-blue"><Truck size={12} />{ship > 0 ? <>Pack <b>{ship}</b></> : 'Nothing to pack'}</span>
                          {donated > 0 && <span className="od-pack-chip is-rose"><Heart size={12} /><b>{donated}</b> donated</span>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* delivery + customer */}
            <section className="od-card">
              <div className="od-card-head">
                <h2><MapPin size={14} /> Delivery</h2>
                {addr && <button type="button" className="od-btn od-btn-sm" onClick={() => copy(addrCopy, 'address')}>{copied === 'address' ? <Check size={12} /> : <Copy size={12} />} Copy address</button>}
              </div>
              <div className="od-panels">
                <div className="od-panel">
                  <div className="od-panel-head">
                    <span className="od-ico is-rose"><MapPin size={15} /></span>
                    <div>
                      <span className="od-panel-kicker">Deliver to</span>
                      <strong>{addr ? (addr.name || customerName) : 'No address'}</strong>
                    </div>
                  </div>
                  {addr ? (
                    <>
                      <address className="od-address">
                        {addr.address && <span>{addr.address}</span>}
                        {(addr.city || addr.postal_code) && <span>{[addr.city, addr.postal_code].filter(Boolean).join(', ')}</span>}
                        {addr.country && <span className="od-muted">{addr.country}</span>}
                      </address>
                      {addr.phone && (
                        <div className="od-panel-foot">
                          <a className="od-pill" href={`tel:${addr.phone}`}><Phone size={13} />{addr.phone}</a>
                          <CopyBtn text={addr.phone} label="delivery phone" copied={copied} onCopy={copy} />
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="od-panel-empty">{isFullyDonated ? 'Not needed: every shirt was donated.' : 'No delivery address was given.'}</p>
                  )}
                </div>

                <div className="od-panel">
                  <div className="od-panel-head">
                    <span className="od-avatar-sm" aria-hidden="true">{customerName.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
                    <div>
                      <span className="od-panel-kicker">Customer</span>
                      <strong>{customerName}</strong>
                    </div>
                    {order.customer_id && <span className="od-idchip">#{order.customer_id}</span>}
                  </div>
                  <ul className="od-contacts">
                    <li>
                      <span className="od-ico is-blue"><Mail size={13} /></span>
                      <div><span>Email</span>{order.email ? <a href={`mailto:${order.email}`}>{order.email}</a> : <em>Not given</em>}</div>
                      {order.email && <CopyBtn text={order.email} label="email" copied={copied} onCopy={copy} />}
                    </li>
                    <li>
                      <span className="od-ico is-green"><Phone size={13} /></span>
                      <div><span>Phone</span>{customerPhone ? <a href={`tel:${customerPhone}`}>{customerPhone}</a> : <em>Not on file</em>}</div>
                      {customerPhone && <CopyBtn text={customerPhone} label="customer phone" copied={copied} onCopy={copy} />}
                    </li>
                    <li>
                      <span className="od-ico is-amber"><Wallet size={13} /></span>
                      <div><span>Pays by</span><b>{method}</b></div>
                    </li>
                  </ul>
                </div>
              </div>
              {order.customer_notes && (
                <div className="od-cnote"><MessageSquare size={13} /><div><span className="od-box-label">Note from the customer</span><p>{order.customer_notes}</p></div></div>
              )}
            </section>

            {/* tickets */}
            <section className="od-card">
              <div className="od-card-head">
                <h2><Ticket size={14} /> Raffle tickets</h2>
                <span className="od-head-note"><span><b>{tickets.length}</b> issued</span>{ticketsDonated > 0 && <span className="is-rose"><Heart size={12} /><b>{ticketsDonated}</b> from donations</span>}</span>
              </div>
              {ticketGroups.length ? (
                <div className="od-tgroups">
                  {ticketGroups.map((g) => (
                    <div className="od-tgroup" key={g.key}>
                      <div className="od-tgroup-head">
                        <span className="od-ico is-gold"><Trophy size={14} /></span>
                        <div>
                          <strong>{g.title}</strong>
                          <span>{g.tickets.length} {g.tickets.length === 1 ? 'ticket' : 'tickets'}{g.donated ? ` · ${g.donated} from donated shirts` : ''}</span>
                        </div>
                      </div>
                      <ul className="od-stubs">
                        {g.tickets.map((t) => {
                          const won = Number(t.is_winner) === 1;
                          const don = t.source === 'donation';
                          return (
                            <li key={t.id || t.ticket_number} className={`od-stub${don ? ' is-don' : ''}${won ? ' is-won' : ''}`}>
                              <span className="od-stub-ico">{won ? <Trophy size={14} /> : <Ticket size={14} />}</span>
                              <div className="od-stub-main">
                                <b>{t.ticket_number}</b>
                                <span>{won ? 'Winning ticket' : don ? <><Heart size={11} /> Donated shirt</> : <><Shirt size={11} /> Purchase</>}</span>
                              </div>
                              <CopyBtn text={t.ticket_number} label={`ticket ${t.ticket_number}`} copied={copied} onCopy={copy} />
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="od-empty-note">No tickets. This order has no prize-linked shirts.</p>
              )}
            </section>
          </div>

          <div className="od-col">
            <section className={`od-card od-paycard is-${p.tone}`}>
              <div className="od-card-head">
                <h2><Wallet size={14} /> Payment</h2>
                <span className={`od-stat od-dot is-${p.tone}`}><i />{p.label}</span>
              </div>
              <div className={`od-payhero is-${p.tone}`}>
                <span className={`od-ico-lg is-${p.tone}`}><PayIcon size={20} /></span>
                <div>
                  <span className="od-payhero-label">Order total</span>
                  <strong className="od-payhero-amount">{formatIQD(order.total_amount)}</strong>
                  <span className="od-payhero-method"><Wallet size={12} />{method}</span>
                </div>
              </div>
              <dl className="od-totals">
                <div><dt>Subtotal <span>· {totalUnits} {totalUnits === 1 ? 'shirt' : 'shirts'}</span></dt><dd>{formatIQD(subtotal)}</dd></div>
                {parseFloat(order.discount_amount) > 0 && <div><dt>Discount</dt><dd className="is-green">−{formatIQD(order.discount_amount)}</dd></div>}
                {parseFloat(order.tax_amount) > 0 && <div><dt>Tax</dt><dd>{formatIQD(order.tax_amount)}</dd></div>}
                <div><dt>Delivery</dt><dd>{parseFloat(order.shipping_amount) > 0 ? formatIQD(order.shipping_amount) : <span className="od-free">Free</span>}</dd></div>
                <div className="is-total"><dt>Total</dt><dd>{formatIQD(order.total_amount)}</dd></div>
              </dl>
              <div className={`od-paydue is-${p.tone}`}>
                <PayIcon size={14} />
                <span>{pay === 'paid' ? <>Paid in full, <b>{formatIQD(order.total_amount)}</b> received</>
                  : pay === 'refunded' ? <><b>{formatIQD(order.total_amount)}</b> returned to the customer</>
                  : pay === 'failed' ? 'Payment failed. Nothing was received.'
                  : order.payment_method === 'cod' ? <>Courier collects <b>{formatIQD(order.total_amount)}</b> on delivery</>
                  : <><b>{formatIQD(order.total_amount)}</b> not received yet</>}</span>
              </div>
              {order.payment_transaction_id && <p className="od-txn-line">Transaction <span>{order.payment_transaction_id}</span></p>}
            </section>

            <section className="od-card">
              <div className="od-card-head"><h2><Truck size={14} /> Shipping</h2></div>
              <div className="od-card-body">
                <ShippingSection order={order} onUpdate={() => fetchOrderDetails(true)} />
              </div>
            </section>

            <section className="od-card od-notes">
              <div className="od-card-head"><h2><StickyNote size={14} /> Admin notes</h2><span className="od-head-note"><span>Only the team sees these</span></span></div>
              <div className="od-card-body">
                <textarea
                  className="od-textarea"
                  placeholder="Private notes about this order"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  maxLength={5000}
                />
                <div className="od-notes-actions">
                  <button type="button" className="od-btn od-btn-primary" onClick={saveNotes} disabled={savingNotes || notesDraft === (order.admin_notes || '')}>
                    {savingNotes ? <span className="cz-spinner" /> : <Check size={13} />} {savingNotes ? 'Saving…' : 'Save notes'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default OrderView;
