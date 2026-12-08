import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Package, User, MapPin, Truck, Heart, FlaskConical, Ticket, StickyNote, Mail, Phone, Ruler, Palette,
  Trophy, ArrowLeft, Copy, Check, CalendarDays, Shirt, Wallet, XCircle, ArrowRight, Undo2, MessageSquare,
  Receipt, Clock,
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
  const StIcon = isFullyDonated && status !== 'cancelled' ? Heart : st.icon;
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
  const addrCopy = addr ? [addr.name, addr.phone, addrLine].filter(Boolean).join('\n') : '';

  const pickStep = (i) => {
    const target = STEP_STATUS[i];
    if (target === status) return;
    const back = step && i + 1 < step;
    setStatus(target, back ? `Move this order back to "${STEPS[i]}"?` : null);
  };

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
              <span className="od-kicker">Order <span className="od-num">{order.order_number || `#${order.id}`}</span>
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
              {status === 'cancelled' ? (
                <button type="button" className="od-btn" disabled={!!busy} onClick={() => setStatus('pending', 'Reopen this order as pending?')}>
                  <Undo2 size={13} /> Reopen order
                </button>
              ) : status !== 'delivered' && (
                <button type="button" className="od-btn od-btn-danger" disabled={!!busy} onClick={() => setStatus('cancelled', 'Cancel this order? The customer is notified.')}>
                  <XCircle size={13} /> Cancel order
                </button>
              )}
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
                      <button
                        key={label}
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
                    );
                  })}
                </div>
              )}
              <p className="od-hint">Click a step to set it. Moving back asks first.</p>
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
                      <Thumb src={item.image || item.product_image} />
                      <div className="od-item-main">
                        <div className="od-item-name">
                          <strong>{item.product_name}</strong>
                          {item.product_sku && <span className="od-sku">{item.product_sku}</span>}
                        </div>
                        <div className="od-item-meta">
                          <span><Ruler size={12} />Size <b>{item.size || '—'}</b></span>
                          <span><Palette size={12} />Colour
                            {item.color_hex && <i className="od-swatch" style={{ background: item.color_hex }} />}
                            <b>{item.color_name || (item.color_hex ? item.color_hex.toUpperCase() : '—')}</b>
                          </span>
                          {item.campaign_title && <span><Trophy size={12} />Prize <b>{item.campaign_title}</b></span>}
                        </div>
                        <div className="od-item-grid">
                          <div><span>Quantity</span><b>{qty}</b></div>
                          <div className="is-blue"><span><Truck size={11} /> To ship</span><b>{ship}</b></div>
                          <div className={donated ? 'is-rose' : ''}><span><Heart size={11} /> Donated</span><b>{donated}</b></div>
                          <div><span>Item price</span><b>{formatIQD(unit)}</b></div>
                          <div><span>Item total</span><b className="od-strong">{formatIQD(unit * qty)}</b></div>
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
              <div className="od-boxes">
                <div className="od-box">
                  <span className="od-box-label"><MapPin size={12} /> Deliver to</span>
                  {addr ? (
                    <>
                      <strong>{addr.name || customerName}</strong>
                      <span>{addr.address || '—'}</span>
                      <span>{[addr.city, addr.postal_code].filter(Boolean).join(', ')}</span>
                      {addr.country && <span>{addr.country}</span>}
                      {addr.phone && (
                        <span className="od-box-line"><Phone size={12} /><a href={`tel:${addr.phone}`}>{addr.phone}</a><CopyBtn text={addr.phone} label="delivery phone" copied={copied} onCopy={copy} /></span>
                      )}
                    </>
                  ) : (
                    <span className="od-muted">{isFullyDonated ? 'Not needed: every shirt was donated.' : 'No delivery address was given.'}</span>
                  )}
                </div>
                <div className="od-box">
                  <span className="od-box-label"><User size={12} /> Customer</span>
                  <strong>{customerName}</strong>
                  <span className="od-muted">Customer #{order.customer_id}</span>
                  <span className="od-box-line"><Mail size={12} />{order.email ? <a href={`mailto:${order.email}`}>{order.email}</a> : '—'}</span>
                  <span className="od-box-line"><Phone size={12} />{customerPhone
                    ? <><a href={`tel:${customerPhone}`}>{customerPhone}</a><CopyBtn text={customerPhone} label="customer phone" copied={copied} onCopy={copy} /></>
                    : <span className="od-muted">No phone on file</span>}</span>
                  <span className="od-box-line"><Wallet size={12} />{method}</span>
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
                <span className="od-head-note"><span><b>{order.campaign_entries?.length || 0}</b> issued</span></span>
              </div>
              {order.campaign_entries?.length ? (
                <ul className="od-tickets">
                  {order.campaign_entries.map((t) => (
                    <li key={t.id || t.ticket_number}>
                      <span className="od-ticket-no"><Ticket size={13} />{t.ticket_number}</span>
                      <span className="od-ticket-prize"><Trophy size={12} />{t.campaign_title || `Prize #${t.campaign_id}`}</span>
                      {t.source === 'donation'
                        ? <span className="od-ticket-src is-rose"><Heart size={12} />Donated shirt</span>
                        : <span className="od-ticket-src"><Shirt size={12} />Purchase</span>}
                      {Number(t.is_winner) === 1 && <span className="od-ticket-src is-green"><Trophy size={12} />Winner</span>}
                    </li>
                  ))}
                </ul>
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
              <div className="od-paybig">
                <div><span>Order total</span><strong>{formatIQD(order.total_amount)}</strong></div>
                <div><span>Pays by</span><strong className="od-paybig-sm">{method}</strong></div>
              </div>
              <div className="od-paycontrol">
                <span className="od-box-label">Set payment</span>
                <div className="cz-tabs od-paytabs" role="group" aria-label="Set payment status">
                  {Object.entries(PAY_STATES).map(([v, o]) => (
                    <button key={v} type="button" className={`cz-tab${pay === v ? ' is-active' : ''}`} aria-pressed={pay === v} disabled={!!busy}
                      onClick={() => v !== pay && setPayment(v, v === 'refunded' ? 'Mark this order as refunded?' : v === 'failed' ? 'Mark this payment as failed?' : null)}>
                      {o.label}
                    </button>
                  ))}
                </div>
                {order.payment_transaction_id && <span className="od-muted od-txn">Transaction {order.payment_transaction_id}</span>}
              </div>
              <dl className="od-totals">
                <div><dt>Subtotal</dt><dd>{formatIQD(subtotal)}</dd></div>
                {parseFloat(order.discount_amount) > 0 && <div><dt>Discount</dt><dd>−{formatIQD(order.discount_amount)}</dd></div>}
                {parseFloat(order.tax_amount) > 0 && <div><dt>Tax</dt><dd>{formatIQD(order.tax_amount)}</dd></div>}
                <div><dt>Delivery</dt><dd>{parseFloat(order.shipping_amount) > 0 ? formatIQD(order.shipping_amount) : 'Free'}</dd></div>
                <div className="is-total"><dt>Total</dt><dd>{formatIQD(order.total_amount)}</dd></div>
              </dl>
            </section>

            <section className="od-card">
              <div className="od-card-head"><h2><Truck size={14} /> Shipping</h2></div>
              <div className="od-card-body">
                <ShippingSection order={order} onUpdate={() => fetchOrderDetails(true)} />
              </div>
            </section>

            <section className="od-card">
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

            <section className="od-card">
              <div className="od-card-head"><h2><Receipt size={14} /> Order record</h2></div>
              <ul className="od-facts od-record">
                <li><CalendarDays size={14} /><span className="od-fact-label">Placed</span><span>{when(order.created_at)}</span></li>
                <li><Clock size={14} /><span className="od-fact-label">Last change</span><span>{when(order.updated_at)}</span></li>
                <li><Receipt size={14} /><span className="od-fact-label">Order ID</span><span>#{order.id}</span></li>
              </ul>
              <p className="od-empty-note">All times are Iraq time (UTC+3).</p>
            </section>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default OrderView;
