import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save, Camera, ShoppingBag, Wallet, Ticket, Clock, Send, MessageCircle, Copy, Check, ChevronRight,
  Bell, BellOff, Trash2, Package, Trophy, Mail, Heart, Shirt,
} from 'lucide-react';
import { API_ENDPOINTS, getJsonHeaders, getAuthHeaders, getImageUrl } from '../../../config/api';
import Modal from '../../../components/ui/Modal';
import { formatIQD } from '../../../utils/money';
import { ORDER_STATES, PAY_STATES, PAY_METHODS, STEP_OF } from '../../orders/orderStates';
import CustomerAvatar from './CustomerAvatar';
import { CUSTOMER_STATES, SIGN_IN, fullName, waLink, agoLabel, datePart } from '../customerUtils';

const GENDERS = [
  { value: '', label: 'Not set' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

// Product photo with a shirt icon when there is none (or it fails to load).
const OrderThumb = ({ src }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="cm-order-img is-empty"><Shirt size={16} /></span>;
  return <img className="cm-order-img" src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

const EMPTY = { first_name: '', last_name: '', email: '', phone_number: '', password: '', date_of_birth: '', gender: '', profile_url: '' };

const fromCustomer = (c) => ({
  first_name: c.first_name || '',
  last_name: c.last_name || '',
  email: c.email || '',
  phone_number: c.phone_number || '',
  password: '',
  date_of_birth: c.date_of_birth ? String(c.date_of_birth).slice(0, 10) : '',
  gender: c.gender || '',
  profile_url: c.profile_url || '',
});

/**
 * Customer details (edit) or Add customer (create).
 * Edit mode loads the customer's totals and latest orders from GET /api/admin/customers/:id.
 */
const CustomerModal = ({ customer, onClose, onUpdate, onCreate, onSaved, onStatus, onCopy, copied, readOnly = false, canNotify = true }) => {
  const navigate = useNavigate();
  const isCreate = !customer;
  const [form, setForm] = useState(customer ? fromCustomer(customer) : EMPTY);
  const [saved, setSaved] = useState(customer ? fromCustomer(customer) : EMPTY);
  const [detail, setDetail] = useState(null);
  const [status, setStatus] = useState(customer?.status || 'active');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (isCreate) return undefined;
    let alive = true;
    fetch(API_ENDPOINTS.ADMIN.UPDATE_CUSTOMER(customer.id), { headers: getAuthHeaders() })
      .then(r => r.json())
      .then((data) => {
        if (!alive || !data.success) return;
        setDetail(data);
        const f = fromCustomer(data.customer);
        setForm(f);
        setSaved(f);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [isCreate, customer?.id]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (e) => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  const dirty = !isCreate && ['first_name', 'last_name', 'phone_number', 'date_of_birth', 'gender', 'profile_url'].some(k => form[k] !== saved[k]);

  const uploadAvatar = async (id, file) => {
    const body = new FormData();
    body.append('avatar', file);
    const res = await fetch(API_ENDPOINTS.ADMIN.CUSTOMER_AVATAR(id), {
      method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }, body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.message || 'Could not upload the photo');
    return data.customer;
  };

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    if (isCreate) { setAvatarFile(file); return; }
    setUploading(true);
    setError('');
    try {
      const updated = await uploadAvatar(customer.id, file);
      setForm(prev => ({ ...prev, profile_url: updated.profile_url || '' }));
      setSaved(prev => ({ ...prev, profile_url: updated.profile_url || '' }));
      onUpdate?.({ id: customer.id, profile_url: updated.profile_url });
    } catch (err) {
      setPreview(null);
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = () => {
    setPreview(null);
    setAvatarFile(null);
    setForm(prev => ({ ...prev, profile_url: '' }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { password, email, ...edit } = form;
      const res = await fetch(isCreate ? API_ENDPOINTS.ADMIN.ADD_CUSTOMER : API_ENDPOINTS.ADMIN.UPDATE_CUSTOMER(customer.id), {
        method: isCreate ? 'POST' : 'PUT',
        headers: getJsonHeaders(),
        body: JSON.stringify(isCreate ? form : edit),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not save the customer');
      let result = data.customer;
      if (isCreate) {
        if (avatarFile) {
          try { result = await uploadAvatar(result.id, avatarFile); } catch { /* the customer exists; the photo can be added later */ }
        }
        onCreate?.(result);
      } else {
        onUpdate?.(result);
        onSaved?.(result);
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const pickStatus = async (to) => {
    if (to === status) return;
    if (await onStatus(customer, to)) setStatus(to);
  };

  const c = detail?.customer ? { ...customer, ...detail.customer } : customer;
  const stats = detail?.stats || (customer && {
    orders_count: customer.orders_count, open_orders: customer.open_orders, paid_total: customer.paid_total,
    last_order_at: customer.last_order_at, tickets_count: customer.tickets_count, wins_count: customer.wins_count,
  });
  const recent = detail?.recent_orders;
  const wa = c && waLink(form.phone_number || c.phone_number);
  const photo = preview || null;
  const hasPhoto = Boolean(preview || form.profile_url);
  const deleted = Boolean(c?.deleted_at);

  const photoInput = (
    <input ref={fileRef} type="file" accept="image/*" className="cm-file" onChange={pickFile} disabled={uploading} />
  );

  const fields = (
    <form id="customer-form" onSubmit={submit} className="cz-form-grid cm-form">
      <div className="cz-field">
        <label className="cz-label" htmlFor="cm-first-name">First name</label>
        <input id="cm-first-name" className="cz-input" name="first_name" value={form.first_name} onChange={set} required />
      </div>
      <div className="cz-field">
        <label className="cz-label" htmlFor="cm-last-name">Last name</label>
        <input id="cm-last-name" className="cz-input" name="last_name" value={form.last_name} onChange={set} required />
      </div>
      <div className="cz-field">
        <label className="cz-label" htmlFor="cm-email">Email</label>
        <input id="cm-email" className="cz-input" type="email" name="email" value={form.email} onChange={set} disabled={!isCreate} required />
        {!isCreate && <span className="cz-hint">It's their sign-in, so it can't be changed here.</span>}
      </div>
      <div className="cz-field">
        <label className="cz-label" htmlFor="cm-phone">Phone</label>
        <input id="cm-phone" className="cz-input" type="tel" name="phone_number" value={form.phone_number} onChange={set} placeholder="07xx xxx xxxx" />
      </div>
      {isCreate && (
        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="cm-password">Password</label>
          <input id="cm-password" className="cz-input" type="password" name="password" value={form.password} onChange={set} required minLength={6} placeholder="At least 6 characters" autoComplete="new-password" />
          <span className="cz-hint">They sign in to the app with this email and password.</span>
        </div>
      )}
      <div className="cz-field">
        <label className="cz-label" htmlFor="cm-dob">Date of birth</label>
        <input id="cm-dob" className="cz-input" type="date" name="date_of_birth" value={form.date_of_birth} onChange={set} max={new Date().toISOString().slice(0, 10)} />
      </div>
      <div className="cz-field">
        <label className="cz-label" htmlFor="cm-gender">Gender</label>
        <select id="cm-gender" className="cz-select" name="gender" value={form.gender} onChange={set}>
          {GENDERS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
      </div>
      {isCreate && (
        <div className="cz-field span-2">
          <span className="cz-label">Profile photo</span>
          <div className="cm-upload">
            <CustomerAvatar customer={{ first_name: form.first_name, last_name: form.last_name }} src={photo || undefined} size="lg" />
            <button type="button" className="cm-chip-btn" onClick={() => fileRef.current?.click()}><Camera size={13} />{hasPhoto ? 'Change photo' : 'Choose photo'}</button>
            {hasPhoto && <button type="button" className="cm-chip-btn is-quiet" onClick={removePhoto}><Trash2 size={13} />Remove</button>}
            {photoInput}
          </div>
        </div>
      )}
    </form>
  );

  return (
    <Modal
      title={isCreate ? 'Add customer' : 'Customer'}
      onClose={onClose}
      closeOnBackdrop={false}
      size={isCreate ? undefined : 'wide'}
      footer={
        <>
          {error && <span className="cm-error" role="alert">{error}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>{dirty ? 'Discard' : isCreate ? 'Cancel' : 'Close'}</button>
          {(isCreate || dirty) && !readOnly && (
            <button type="submit" form="customer-form" className="cz-btn cz-btn-primary" disabled={saving}>
              <Save />{saving ? 'Saving…' : isCreate ? 'Create customer' : 'Save changes'}
            </button>
          )}
        </>
      }
    >
      {isCreate ? fields : (
        <div className="cm">
          {/* profile */}
          <div className="cm-profile">
            <div className="cm-photo">
              <CustomerAvatar customer={{ ...c, profile_url: form.profile_url }} src={photo || undefined} size="xl" />
              {!deleted && !readOnly && (
                <button type="button" className="cm-photo-btn" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Change profile photo" title="Change profile photo">
                  {uploading ? <span className="cz-spinner" /> : <Camera size={13} />}
                </button>
              )}
              {photoInput}
            </div>
            <div className="cm-id">
              <h3>{fullName(c)} <span className="cu-id">#{c.id}</span></h3>
              <span className="cm-email">
                {c.email || 'No email'}
                {c.email && (
                  <button type="button" className="cm-copy" onClick={() => onCopy(c.email, 'email')} aria-label="Copy email">
                    {copied === 'email' ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                )}
              </span>
              <span className="cm-meta">
                <span>Joined {datePart(c.created_at, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span><Mail size={12} />{SIGN_IN[c.auth_method] || 'Email'} sign-in</span>
                <span className={c.has_push ? 'is-on' : ''}>{c.has_push ? <Bell size={12} /> : <BellOff size={12} />}{c.has_push ? 'Push on' : 'Push off'}</span>
              </span>
              {hasPhoto && !deleted && !readOnly && <button type="button" className="cm-link" onClick={removePhoto}>Remove photo</button>}
            </div>
          </div>

          {/* status */}
          {deleted ? (
            <div className="cm-deleted">This customer deleted their account on {datePart(c.deleted_at, { day: 'numeric', month: 'short', year: 'numeric' })}. Their orders and tickets are kept.</div>
          ) : readOnly ? (
            <div className="cm-status-row">
              <span className={`cu-status is-${CUSTOMER_STATES[status]?.tone || 'grey'}`}><i />{CUSTOMER_STATES[status]?.label || status}</span>
              <span className="cm-status-note">{CUSTOMER_STATES[status]?.sub}</span>
            </div>
          ) : (
            <div className="cm-status-row">
              <div className="cm-seg" role="radiogroup" aria-label="Account status">
                {Object.entries(CUSTOMER_STATES).map(([value, s]) => {
                  const Icon = s.icon;
                  return (
                    <button key={value} type="button" role="radio" aria-checked={status === value} className={`cm-seg-btn is-${s.tone}${status === value ? ' is-on' : ''}`} onClick={() => pickStatus(value)}>
                      <Icon size={13} />{s.label}
                    </button>
                  );
                })}
              </div>
              <span className="cm-status-note">{CUSTOMER_STATES[status]?.sub}</span>
            </div>
          )}

          {/* totals */}
          <div className="cm-stats">
            <div className="cm-stat is-blue">
              <span className="cm-stat-ico"><ShoppingBag size={15} /></span>
              <span><b>{stats?.orders_count ?? '—'}</b><small>{stats?.open_orders ? `Orders · ${stats.open_orders} open` : 'Orders'}</small></span>
            </div>
            <div className="cm-stat is-green">
              <span className="cm-stat-ico"><Wallet size={15} /></span>
              <span><b>{formatIQD(stats?.paid_total || 0)}</b><small>Paid</small></span>
            </div>
            <div className="cm-stat is-gold">
              <span className="cm-stat-ico">{stats?.wins_count ? <Trophy size={15} /> : <Ticket size={15} />}</span>
              <span><b>{stats?.tickets_count ?? '—'}</b><small>{stats?.wins_count ? `Tickets · ${stats.wins_count} won` : 'Tickets'}</small></span>
            </div>
            <div className="cm-stat is-amber">
              <span className="cm-stat-ico"><Clock size={15} /></span>
              <span><b>{stats?.last_order_at ? agoLabel(stats.last_order_at) : 'Never'}</b><small>Last order</small></span>
            </div>
          </div>

          {/* quick actions */}
          <div className="cm-actions">
            <button type="button" className="cm-chip-btn" onClick={() => navigate(`/orders?search=${encodeURIComponent(c.email || fullName(c))}`)}><ShoppingBag size={13} />All orders</button>
            {!deleted && canNotify && <button type="button" className="cm-chip-btn" onClick={() => navigate(`/notifications?customer=${c.id}`)}><Send size={13} />Send notification</button>}
            {wa && <a className="cm-chip-btn is-wa" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} />WhatsApp</a>}
          </div>

          {/* details */}
          <section className="cm-section">
            <h4>Details</h4>
            <fieldset className="cm-fieldset" disabled={readOnly}>{fields}</fieldset>
          </section>

          {/* latest orders */}
          <section className="cm-section">
            <div className="cm-section-head">
              <h4>Latest orders</h4>
              {stats?.orders_count > 5 && (
                <button type="button" className="cm-link-btn" onClick={() => navigate(`/orders?search=${encodeURIComponent(c.email || fullName(c))}`)}>
                  See all {stats.orders_count} <ChevronRight size={13} />
                </button>
              )}
            </div>
            {!recent ? (
              <div className="cm-muted"><span className="cz-spinner" /> Loading</div>
            ) : recent.length === 0 ? (
              <div className="cm-muted"><Package size={14} /> No orders yet.</div>
            ) : (
              <ul className="cm-orders">
                {recent.map((o) => {
                  const allDonated = o.total_units > 0 && o.donated_items >= o.total_units && o.order_status !== 'cancelled';
                  const s = allDonated
                    ? { label: 'Donated', tone: 'rose', icon: Heart }
                    : (ORDER_STATES[o.order_status] || { label: o.order_status, tone: 'grey', icon: Clock });
                  const p = PAY_STATES[o.payment_status] || { label: o.payment_status || 'Unpaid', tone: 'grey', icon: Wallet };
                  const SIcon = s.icon;
                  const PIcon = p.icon;
                  const step = allDonated ? 0 : (STEP_OF[o.order_status] || 0);
                  return (
                    <li key={o.id}>
                      <button type="button" className="cm-order" onClick={() => navigate(`/orders/${o.id}`)}>
                        <span className="cm-order-photo">
                          <OrderThumb src={o.first_image} />
                          {o.items_count > 1 && <span className="cm-order-more">+{o.items_count - 1}</span>}
                        </span>
                        <span className="cm-order-main">
                          <b>{o.first_item || 'Order'}{o.items_count > 1 && <em> +{o.items_count - 1} more</em>}</b>
                          <span className="cm-order-num">{o.order_number || `#${o.id}`}</span>
                          <span className="cm-order-facts">
                            <span><Shirt size={12} />{o.total_units} shirt{o.total_units === 1 ? '' : 's'}</span>
                            {o.donated_items > 0 && !allDonated && <span className="is-rose"><Heart size={12} />{o.donated_items} donated</span>}
                          </span>
                        </span>
                        <span className={`cm-order-state is-${s.tone}`}>
                          <span className="cm-order-st"><SIcon size={12} />{s.label}</span>
                          {step > 0 && (
                            <span className="cm-order-track" aria-hidden="true">
                              {[1, 2, 3, 4].map(n => <i key={n} className={n <= step ? 'is-on' : ''} />)}
                            </span>
                          )}
                        </span>
                        <span className={`cm-order-pay is-${p.tone}`}>
                          <PIcon size={12} />{p.label}
                          <small>{PAY_METHODS[o.payment_method] || ''}</small>
                        </span>
                        <span className="cm-order-money">
                          <b>{formatIQD(o.total_amount).replace('IQD ', '')}<small>IQD</small></b>
                          <span>{agoLabel(o.created_at)}</span>
                        </span>
                        <ChevronRight size={15} className="cm-order-go" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
};

export default CustomerModal;
