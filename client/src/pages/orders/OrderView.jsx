import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Package, User, MapPin, Truck, Heart, FlaskConical, Ticket, StickyNote } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import ShippingSection from './components/ShippingSection';
import { API_BASE_URL } from '../../config/api';
import './OrderView.css';
import './components/ShippingSection.css';
import { IRAQ_TZ } from '../../utils/time';
import { formatIQD } from '../../utils/money';

const OrderView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    fetchOrderDetails();
  }, [id]);

  useEffect(() => {
    setNotesDraft(order?.admin_notes || '');
  }, [order?.id, order?.admin_notes]);

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/orders/admin/${id}/notes`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ admin_notes: notesDraft })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success) {
        setOrder(prev => ({ ...prev, admin_notes: data.admin_notes || '' }));
        setToast({ type: 'success', message: 'Notes saved' });
      } else {
        setToast({ type: 'error', message: data.message || 'Could not save notes' });
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Could not save notes' });
    } finally {
      setSavingNotes(false);
    }
  };

  const fetchOrderDetails = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/orders/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      
      if (data.success) {
        setOrder(data.order);
      } else {
        setToast({ type: 'error', message: 'Failed to load order' });
      }
    } catch (error) {
      setToast({ type: 'error', message: 'Error loading order details' });
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'delivered': return 'bg-green-100 text-green-700';
      case 'pending': return 'bg-amber-100 text-amber-700';
      case 'processing': return 'bg-blue-100 text-blue-700';
      case 'shipped': return 'bg-rose-100 text-rose-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-US', { timeZone: IRAQ_TZ,
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <Layout>
        <div className="cz-page"><div className="cz-loading"><span className="cz-spinner" /> Loading order</div></div>
      </Layout>
    );
  }

  if (!order) {
    return (
      <Layout>
        <div className="cz-page">
          <PageHeader title="Order not found" backTo="/orders" backLabel="Orders" />
          <div className="cz-card"><div className="cz-empty"><Package /><span className="cz-empty-title">This order does not exist</span>Check the order number and try again.</div></div>
        </div>
      </Layout>
    );
  }

  const computedSubtotal = (order.items || []).reduce(
    (sum, item) => sum + (parseFloat(item.unit_price) || 0) * (Number(item.quantity) || 0),
    0
  );
  const displaySubtotal = computedSubtotal > 0 ? computedSubtotal : parseFloat(order.subtotal) || 0;

  const donatedOf = (item) => Math.min(Number(item.donated_quantity) || 0, Number(item.quantity) || 0);
  const totalDonated = (order.items || []).reduce((sum, item) => sum + donatedOf(item), 0);
  const totalDeliverable = (order.items || []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) - donatedOf(item),
    0
  );
  const isFullyDonated = (order.items || []).length > 0 && totalDeliverable === 0;
  const addr = order.shipping_address;
  const customerName = `${order.first_name || ''} ${order.last_name || ''}`.trim() || '—';

  return (
    <Layout>
      <div className="cz-page order-view">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <PageHeader
          backTo="/orders"
          backLabel="Orders"
          title={`Order #${order.id}`}
          subtitle={`${order.order_number} · placed ${formatDate(order.created_at)}`}
          actions={(
            <div className="cz-row">
              <StatusBadge status={order.order_status} />
              <StatusBadge status={order.payment_status || 'pending'} label={`Payment ${order.payment_status || 'pending'}`} />
              {totalDonated > 0 && (
                <StatusBadge tone="rose" icon={Heart} label={isFullyDonated ? 'Donated to charity' : `${totalDonated} donated`} />
              )}
              {order.shipping_company?.includes('(Test)') && (
                <StatusBadge tone="amber" icon={FlaskConical} label="Test shipment" outline />
              )}
            </div>
          )}
        />

        <div className="cz-split">
          <div className="cz-stack">
            <section className="cz-card">
              <div className="cz-card-head">
                <h2 className="cz-card-title"><Package size={16} /> Items</h2>
                <span className="cz-muted">{order.items?.length || 0} line(s)</span>
              </div>
              {totalDonated > 0 && (
                <div className="ov-split-note">
                  <span><Truck size={14} /> <strong>{totalDeliverable}</strong> to deliver</span>
                  <span><Heart size={14} /> <strong>{totalDonated}</strong> donated to charity, do not ship</span>
                </div>
              )}
              <div className="cz-table-wrap">
                <table className="cz-table">
                  <thead>
                    <tr><th>Product</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Line total</th></tr>
                  </thead>
                  <tbody>
                    {(order.items || []).map((item, idx) => {
                      const donated = donatedOf(item);
                      const deliverable = (Number(item.quantity) || 0) - donated;
                      return (
                        <tr key={idx}>
                          <td>
                            <div className="cz-cell-media">
                              {item.product_image
                                ? <img className="cz-thumb cz-thumb-lg" src={item.product_image} alt="" />
                                : <span className="cz-thumb cz-thumb-lg ov-thumb-empty"><Package size={18} /></span>}
                              <div>
                                <div className="cz-cell-main">{item.product_name}</div>
                                <div className="cz-cell-sub">
                                  {[item.color && `Colour ${item.color}`, item.size && `Size ${item.size}`, item.campaign_title && `Prize: ${item.campaign_title}`].filter(Boolean).join(' · ') || '—'}
                                </div>
                                {donated > 0 && (
                                  <div className="cz-row ov-item-tags">
                                    <StatusBadge tone="rose" icon={Heart} label={`Donated ×${donated}`} />
                                    {deliverable > 0 && <StatusBadge tone="grey" icon={Truck} label={`Deliver ×${deliverable}`} />}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="num">×{item.quantity}</td>
                          <td className="num">{formatIQD(item.unit_price)}</td>
                          <td className="num cz-cell-main">{formatIQD(parseFloat(item.unit_price) * item.quantity)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <dl className="ov-totals">
                <div><dt>Subtotal</dt><dd className="cz-num">{formatIQD(displaySubtotal)}</dd></div>
                {parseFloat(order.tax_amount) > 0 && <div><dt>Tax</dt><dd className="cz-num">{formatIQD(order.tax_amount)}</dd></div>}
                {parseFloat(order.shipping_amount) > 0 && <div><dt>Shipping</dt><dd className="cz-num">{formatIQD(order.shipping_amount)}</dd></div>}
                <div className="is-total"><dt>Total</dt><dd className="cz-num">{formatIQD(order.total_amount)}</dd></div>
              </dl>
            </section>

            <div className="ov-two">
              <section className="cz-card">
                <div className="cz-card-head"><h2 className="cz-card-title"><User size={16} /> Customer</h2></div>
                <div className="cz-card-body">
                  <dl className="cz-kv">
                    <dt>Name</dt><dd>{customerName}</dd>
                    <dt>Email</dt><dd>{order.email || '—'}</dd>
                    {order.phone_number && (<><dt>Phone</dt><dd>{order.phone_number}</dd></>)}
                    <dt>Payment</dt><dd className="ov-cap">{order.payment_method || '—'}</dd>
                  </dl>
                </div>
              </section>
              <section className="cz-card">
                <div className="cz-card-head"><h2 className="cz-card-title"><MapPin size={16} /> Delivery address</h2></div>
                <div className="cz-card-body">
                  {addr ? (
                    <dl className="cz-kv">
                      <dt>Name</dt><dd>{addr.name || '—'}</dd>
                      <dt>Phone</dt><dd>{addr.phone || '—'}</dd>
                      <dt>Address</dt><dd>{addr.address || '—'}</dd>
                      <dt>City</dt><dd>{[addr.city, addr.postal_code].filter(Boolean).join(', ') || '—'}</dd>
                      <dt>Country</dt><dd>{addr.country || '—'}</dd>
                    </dl>
                  ) : (
                    <p className="cz-muted">
                      {isFullyDonated ? 'Not needed: every item in this order was donated to charity.' : 'No delivery address provided.'}
                    </p>
                  )}
                </div>
              </section>
            </div>

            <section className="cz-card">
              <div className="cz-card-head">
                <h2 className="cz-card-title"><Ticket size={16} /> Raffle tickets</h2>
                <span className="cz-muted">{order.campaign_entries?.length || 0} issued</span>
              </div>
              {order.campaign_entries?.length ? (
                <ul className="cz-list">
                  {order.campaign_entries.map((t) => (
                    <li key={t.id || t.ticket_number}>
                      <span className="cz-cell-main cz-mono">{t.ticket_number}</span>
                      <span className="cz-muted ov-grow">{t.campaign_title || `Prize #${t.campaign_id}`}</span>
                      {t.source === 'donation' && <StatusBadge status="donation" label="Donated shirt" />}
                      {Number(t.is_winner) === 1 && <StatusBadge status="winner" label="Winner" />}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="cz-empty"><Ticket /><span className="cz-empty-title">No tickets</span>This order has no prize-linked T-shirts.</div>
              )}
            </section>
          </div>

          <div className="cz-stack">
            <section className="cz-card">
              <div className="cz-card-head"><h2 className="cz-card-title"><Truck size={16} /> Shipping · ZMC Cargo</h2></div>
              <div className="cz-card-body">
                <ShippingSection order={order} onUpdate={fetchOrderDetails} />
              </div>
            </section>

            <section className="cz-card">
              <div className="cz-card-head"><h2 className="cz-card-title"><StickyNote size={16} /> Admin notes</h2></div>
              <div className="cz-card-body">
                <textarea
                  className="cz-textarea"
                  placeholder="Private notes about this order. Only the admin team sees these."
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  maxLength={5000}
                />
                <div className="ov-notes-actions">
                  <button
                    type="button"
                    className="cz-btn cz-btn-primary cz-btn-sm"
                    onClick={saveNotes}
                    disabled={savingNotes || notesDraft === (order.admin_notes || '')}
                  >
                    {savingNotes ? 'Saving…' : 'Save notes'}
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
