import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Truck, RefreshCw, Send, FlaskConical, ExternalLink, MapPin, Package, Heart, Copy, Check, Printer, Radio } from 'lucide-react';
import { IRAQ_TZ } from '../../../utils/time';
import { API_BASE_URL } from '../../../config/api';
import { formatIQD } from '../../../utils/money';
import { hasFullAccess } from '../../../utils/roles';
import '../../../components/ui/ToggleSwitch.css';

// Sandbox vs live is one switch on the Settings page (GET /api/admin/shipping/mode).
// Until it loads, assume sandbox so nothing is ever booked live by accident.

const isTestShipment = (order) =>
  /\(test\)/i.test(order?.shipping_company || '');

const getDonatedCount = (order) =>
  (order?.items || []).reduce((sum, item) => sum + (Number(item.donated_quantity) || 0), 0);

const getDeliverableCount = (order) =>
  (order?.items || []).reduce((sum, item) => {
    const qty = Number(item.quantity) || 0;
    const donated = Math.min(Number(item.donated_quantity) || 0, qty);
    return sum + (qty - donated);
  }, 0);

const getTotalItemCount = (order) => getDeliverableCount(order) || 1;

const buildLocationLine = (addr) => {
  if (!addr) return '';
  const parts = [addr.address, addr.city, addr.postal_code, addr.country].filter(Boolean);
  return parts.join(', ');
};

const norm = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const formatWhen = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', {
    timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  });
};

const ShippingSection = ({ order, onUpdate, canManage = true }) => {
  const isAdmin = hasFullAccess();
  const [loading, setLoading] = useState(false);
  const [provinces, setProvinces] = useState([]);
  const [cities, setCities] = useState([]);
  const [listError, setListError] = useState('');
  const [trackingInfo, setTrackingInfo] = useState(null);
  const [trackingError, setTrackingError] = useState('');
  const [showShipForm, setShowShipForm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const [zmcMode, setZmcMode] = useState(null); // 'sandbox' | 'prod' | null while loading
  const testMode = zmcMode !== 'prod';

  const [formData, setFormData] = useState({
    province_id: '',
    city_id: '',
    total_weight: '1',
    content_type: 'XPS',
    service_type: 'NCND',
    items_number: '1',
    cod_amount: '',
    location: '',
    notes: ''
  });

  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}` };
  const hasShipment = Boolean(order?.shipping_track_id);
  const existingIsTest = isTestShipment(order);
  const listEnv = testMode ? 'sandbox' : 'prod';
  const itemCount = getTotalItemCount(order);
  const donatedCount = getDonatedCount(order);
  const isFullyDonated = (order?.items || []).length > 0 && getDeliverableCount(order) === 0;

  const fetchProvinces = useCallback(async () => {
    try {
      setListError('');
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/provinces?env=${listEnv}`, { headers });
      if (res.data.success) {
        setProvinces(res.data.data || []);
        return res.data.data || [];
      }
    } catch (err) {
      setListError(err.response?.data?.message || 'Could not load the ZMC province list.');
    }
    return [];
  }, [token, listEnv]);

  const fetchCitiesForProvince = useCallback(async (provinceId) => {
    if (!provinceId) return [];
    try {
      const res = await axios.get(
        `${API_BASE_URL}/api/admin/shipping/cities?provinceId=${provinceId}&env=${listEnv}`,
        { headers }
      );
      if (res.data.success) return res.data.data || [];
    } catch (err) {
      setListError(err.response?.data?.message || 'Could not load the ZMC city list.');
    }
    return [];
  }, [token, listEnv]);

  // Match the customer's city against ZMC's provinces, then pick the city of the
  // same name inside that province (e.g. Erbil -> Erbil). Anything else is manual.
  const applyOrderPrefill = useCallback(async (provinceList) => {
    const addr = order?.shipping_address;
    const base = {
      province_id: '',
      city_id: '',
      total_weight: String(Math.max(1, itemCount)),
      items_number: String(itemCount),
      cod_amount: String(Number(order?.total_amount) || 0),
      location: buildLocationLine(addr) || addr?.address || '',
      notes: order?.customer_notes || order?.notes || '',
      content_type: 'XPS',
      service_type: 'NCND',
    };

    const wanted = norm(addr?.city);
    const province = wanted
      ? provinceList.find(p => norm(p.name) === wanted) ||
        provinceList.find(p => norm(p.name).includes(wanted) || wanted.includes(norm(p.name)))
      : null;

    if (!province) {
      setCities([]);
      setFormData(base);
      setPrefilled(true);
      return;
    }

    const cityList = await fetchCitiesForProvince(province.id);
    setCities(cityList);
    const city = cityList.find(c => norm(c.name) === wanted) || cityList.find(c => norm(c.name) === norm(province.name));
    setFormData({ ...base, province_id: String(province.id), city_id: city ? String(city.id) : '' });
    setPrefilled(true);
  }, [order, itemCount, fetchCitiesForProvince]);

  const fetchTrackingInfo = async () => {
    if (!order?.shipping_track_id) return;
    try {
      setLoading(true);
      setTrackingError('');
      const res = await axios.get(
        `${API_BASE_URL}/api/admin/shipping/status/${encodeURIComponent(order.shipping_track_id)}`,
        { headers }
      );
      if (res.data.success) setTrackingInfo(res.data.data);
    } catch (err) {
      setTrackingInfo(null);
      setTrackingError(err.response?.data?.message || 'Could not get the status from ZMC.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setTrackingInfo(null);
    setTrackingError('');
    if (order?.shipping_track_id) fetchTrackingInfo();
    setShowShipForm(false);
    setPrefilled(false);
  }, [order?.id, order?.shipping_track_id]);

  const loadMode = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/mode`, { headers: { Authorization: `Bearer ${token}` } });
      const next = res.data?.mode === 'prod' ? 'prod' : 'sandbox';
      setZmcMode(prev => {
        if (prev && prev !== next) { setProvinces([]); setPrefilled(false); }
        return next;
      });
      return next;
    } catch {
      setZmcMode('sandbox');
      return 'sandbox';
    }
  }, [token]);

  useEffect(() => { loadMode(); }, [loadMode, order?.id]);

  useEffect(() => {
    if (!showShipForm || prefilled) return;
    (async () => {
      const list = provinces.length ? provinces : await fetchProvinces();
      if (list.length) await applyOrderPrefill(list);
    })();
  }, [showShipForm, prefilled, provinces, fetchProvinces, applyOrderPrefill]);

  const downloadLabel = async (trackId) => {
    const response = await axios.get(
      `${API_BASE_URL}/api/admin/shipping/label/${encodeURIComponent(trackId)}?env=${listEnv}&orderId=${order.id}`,
      { headers, responseType: 'blob' }
    );
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ZMC-Label-${trackId}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleOpenShipForm = () => {
    setPrefilled(false);
    setShowShipForm(true);
  };

  const handleProvinceChange = async (e) => {
    const provinceId = e.target.value;
    setFormData(prev => ({ ...prev, province_id: provinceId, city_id: '' }));
    setCities(provinceId ? await fetchCitiesForProvince(provinceId) : []);
  };

  const handleCreateShipment = async (e) => {
    e.preventDefault();
    if (!formData.province_id || !formData.city_id) {
      alert('Please choose the ZMC province and city.');
      return;
    }
    const cod = Number(formData.cod_amount);
    if (formData.cod_amount === '' || !Number.isFinite(cod) || cod < 0) {
      alert('Amount to collect must be 0 or more.');
      return;
    }
    if (!testMode && !window.confirm(
      `Book a REAL ZMC shipment?\n\nThe courier will collect ${formatIQD(cod)} from the customer. ` +
      'The order will be marked shipped and the customer notified.'
    )) {
      return;
    }

    try {
      setLoading(true);
      const payload = {
        orderId: order.id,
        isTest: testMode,
        shippingData: {
          ...formData,
          env: listEnv,
          client_name: order.shipping_address?.name || `${order.first_name || ''} ${order.last_name || ''}`.trim(),
          client_mobile: order.shipping_address?.phone || order.phone_number || '0000000000',
          cod_amount: cod,
          location: formData.location || buildLocationLine(order.shipping_address) || '',
          notes: formData.notes || order.customer_notes || ''
        }
      };

      const res = await axios.post(`${API_BASE_URL}/api/admin/shipping/create`, payload, { headers });
      if (res.data.success) {
        let labelNote = '';
        // (mode is enforced on the server; a 409 below means it changed meanwhile)
        if (res.data.labelAvailable && res.data.trackId) {
          try {
            await downloadLabel(res.data.trackId);
          } catch (downloadErr) {
            labelNote = '\n\nThe label could not be downloaded yet. Use "Print label" later.';
          }
        }
        alert(`${res.data.message}${labelNote}`);
        setShowShipForm(false);
        if (onUpdate) await onUpdate();
      }
    } catch (err) {
      if (err.response?.data?.code === 'zmc_mode_changed') {
        await loadMode();
        alert(err.response.data.message);
        return;
      }
      alert('Failed to create shipment: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleManualLabelDownload = async () => {
    if (!order?.shipping_track_id) return;
    try {
      setLoading(true);
      await downloadLabel(order.shipping_track_id);
      if (!existingIsTest && onUpdate) await onUpdate();
    } catch (err) {
      let message = 'It might not be available yet.';
      try {
        const body = JSON.parse(await err.response?.data?.text());
        if (body?.message) message = body.message;
      } catch { /* ignore */ }
      alert(`Failed to download the label. ${message}`);
    } finally {
      setLoading(false);
    }
  };

  const copyTrack = async () => {
    try {
      await navigator.clipboard.writeText(order.shipping_track_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch { /* ignore */ }
  };

  const renderTestModeRow = () => {
    if (!zmcMode) return null;
    return (
      <div className={`ship-mode ${testMode ? 'is-sandbox' : 'is-live'}`}>
        <span className="ship-mode-ico">{testMode ? <FlaskConical size={14} /> : <Radio size={14} />}</span>
        <div className="ship-mode-text">
          <strong>{testMode ? 'Sandbox mode' : 'Live mode'}</strong>
          <span>{testMode ? 'New bookings are tests, nothing is shipped' : 'New bookings are real ZMC shipments'}</span>
        </div>
        {isAdmin && (
          <Link to="/settings" className="ship-mode-link" title="Change the ZMC mode on Settings">
            Change <ExternalLink size={11} />
          </Link>
        )}
      </div>
    );
  };

  const renderPrefillSummary = () => {
    const addr = order?.shipping_address;
    if (!addr) return null;
    return (
      <div className="ship-prefill-card">
        <div className="ship-prefill-title">
          <MapPin size={14} />
          Order delivery details
        </div>
        <div className="ship-prefill-grid">
          <div><span>Name</span><strong>{addr.name || '—'}</strong></div>
          <div><span>Phone</span><strong>{addr.phone || '—'}</strong></div>
          <div><span>City</span><strong>{addr.city || '—'}</strong></div>
          <div><span>Items to ship</span><strong>{itemCount}</strong></div>
        </div>
        <p className="ship-prefill-address">{buildLocationLine(addr)}</p>
      </div>
    );
  };

  const renderTracking = () => {
    if (trackingError) {
      return <div className="cz-alert tone-red">{trackingError}</div>;
    }
    if (!trackingInfo) {
      return loading ? <p className="ship-muted">Checking ZMC…</p> : null;
    }
    const history = trackingInfo.history || [];
    return (
      <>
        {history.length === 0 && <div className="ship-now">
          <span className="ship-now-dot" />
          <div>
            <span className="ship-now-label">Courier status</span>
            <strong>{trackingInfo.status_name || '—'}</strong>
            {trackingInfo.status_date && <span className="ship-now-date">{formatWhen(trackingInfo.status_date)}</span>}
          </div>
        </div>}
        {trackingInfo.reject_reason && (
          <div className="cz-alert tone-red">Rejected: {trackingInfo.reject_reason}</div>
        )}
        {history.length > 0 && (
          <ol className="ship-timeline" aria-label="Courier history">
            {[...history].reverse().map((h, i) => (
              <li key={`${h.statusCode}-${h.date}-${i}`} className={i === 0 ? 'is-latest' : ''}>
                <span className="ship-tl-dot" />
                <div>
                  <strong>{h.status}</strong>
                  <span>{formatWhen(h.date)}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </>
    );
  };

  const renderForm = () => (
    <form className="ship-form" onSubmit={handleCreateShipment}>
      <div className="form-header">
        <h4>{testMode ? 'Create ZMC Sandbox Test Shipment' : 'Create ZMC Cargo Shipment'}</h4>
        <button type="button" className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm" onClick={() => setShowShipForm(false)} aria-label="Close">×</button>
      </div>

      {renderPrefillSummary()}

      {testMode ? (
        <div className="cz-alert tone-amber">
          Sandbox booking — nothing is shipped, the order status stays as it is and the customer is not notified.
        </div>
      ) : (
        <div className="cz-alert tone-red">
          LIVE booking — ZMC will collect this parcel and the customer will be notified.
        </div>
      )}

      {listError && <div className="cz-alert tone-red">{listError}</div>}

      {prefilled && formData.city_id && (
        <div className="cz-alert tone-green">
          Auto-filled province, city, items ({formData.items_number}) and delivery address. Check them before booking.
        </div>
      )}

      {prefilled && order?.shipping_address?.city && !formData.city_id && (
        <div className="cz-alert tone-red">
          City &quot;{order.shipping_address.city}&quot; did not match the ZMC list — choose the province and city.
        </div>
      )}

      <div className="cz-form-grid">
        <div className="cz-field">
          <label className="cz-label">Province</label>
          <select className="cz-select" value={formData.province_id} onChange={handleProvinceChange} required>
            <option value="">Select province</option>
            {provinces.map(p => (
              <option key={p.id} value={String(p.id)}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="cz-field">
          <label className="cz-label">City / district</label>
          <select className="cz-select"
            value={formData.city_id}
            onChange={(e) => setFormData({ ...formData, city_id: e.target.value })}
            required
            disabled={!formData.province_id}
          >
            <option value="">Select city</option>
            {cities.map(c => (
              <option key={c.id} value={String(c.id)}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="cz-field">
          <label className="cz-label">Total Weight (kg)</label>
          <input className="cz-input"
            type="number"
            value={formData.total_weight}
            onChange={(e) => setFormData({ ...formData, total_weight: e.target.value })}
            min="0.1"
            step="0.1"
          />
        </div>

        <div className="cz-field">
          <label className="cz-label">No. of Items</label>
          <input className="cz-input"
            type="number"
            value={formData.items_number}
            onChange={(e) => setFormData({ ...formData, items_number: e.target.value })}
            min="1"
          />
        </div>

        <div className="cz-field">
          <label className="cz-label">Amount to collect (IQD)</label>
          <input className="cz-input"
            type="number"
            value={formData.cod_amount}
            onChange={(e) => setFormData({ ...formData, cod_amount: e.target.value })}
            min="0"
            step="1"
            required
          />
          <small className="cz-hint">
            Cash the courier collects on delivery. Order total: {formatIQD(order?.total_amount)}.
            Set 0 if the customer already paid.
          </small>
        </div>
      </div>

      <div className="cz-field span-2">
        <label className="cz-label">Delivery Location</label>
        <textarea className="cz-textarea"
          rows={3}
          placeholder="Street, city, postal code..."
          value={formData.location}
          onChange={(e) => setFormData({ ...formData, location: e.target.value })}
        />
      </div>

      <div className="form-actions">
        <button type="button" className="cz-btn cz-btn-secondary" onClick={() => setShowShipForm(false)}>Cancel</button>
        <button type="submit" className="cz-btn cz-btn-primary" disabled={loading}>
          {loading ? 'Processing...' : testMode ? 'Create Test Shipment' : 'Book Live Shipment & Print Label'}
        </button>
      </div>
    </form>
  );

  if (hasShipment) {
    return (
      <div className="shipping-section-container embedded">
        <div className="ship-courier">
          <span className="ship-tile is-blue"><Truck size={16} /></span>
          <div className="ship-courier-text">
            <strong>{(order.shipping_company || 'ZMC Cargo').replace(/\s*\(test\)/i, '')}</strong>
            <span>{existingIsTest ? 'Sandbox booking, nothing ships' : 'Booked with the courier'}</span>
          </div>
          {existingIsTest
            ? <span className="ship-chip is-amber"><FlaskConical size={11} /> Test</span>
            : <span className="ship-chip is-green"><Radio size={11} /> Live</span>}
        </div>

        <div className="ship-track">
          <div>
            <span className="ship-track-label">Tracking number</span>
            <span className="ship-track-no">{order.shipping_track_id}</span>
          </div>
          <button type="button" className="ship-icon-btn" onClick={copyTrack} aria-label="Copy tracking number" title="Copy tracking number">
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          <button type="button" className="ship-icon-btn" onClick={fetchTrackingInfo} disabled={loading} aria-label="Refresh courier status" title="Refresh courier status">
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>

        {renderTracking()}

        {canManage && <div className="ship-actions">
          <button type="button" className="ship-btn ship-btn-primary" onClick={handleManualLabelDownload} disabled={loading}>
            <Printer size={14} />
            {loading ? 'Working…' : 'Print label'}
          </button>
          {existingIsTest && !showShipForm && (
            <button type="button" className="ship-btn" onClick={handleOpenShipForm}>
              <Send size={13} /> Rebook
            </button>
          )}
        </div>}
        {canManage && <p className="ship-muted">
          {existingIsTest
            ? 'Test label only. Printing it does not change the order.'
            : 'Printing the label marks this order as shipped.'}
        </p>}

        {canManage && existingIsTest && showShipForm && renderForm()}
        {canManage && renderTestModeRow()}
      </div>
    );
  }

  if (isFullyDonated) {
    return (
      <div className="shipping-section-container embedded">
        <div className="ship-empty is-rose">
          <span className="ship-tile is-rose"><Heart size={16} /></span>
          <div>
            <strong>Donated, nothing to ship</strong>
            <p>The customer donated all {donatedCount} shirt{donatedCount === 1 ? '' : 's'}. Nothing goes to the courier and no stock was deducted.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shipping-section-container embedded">
      {!showShipForm ? (
        <>
          <div className="ship-empty">
            <span className="ship-tile is-blue"><Package size={16} /></span>
            <div>
              <strong>Not booked yet</strong>
              <p>
                {order?.shipping_address
                  ? <>{itemCount} shirt{itemCount === 1 ? '' : 's'} to {[order.shipping_address.city, order.shipping_address.country].filter(Boolean).join(', ')}</>
                  : 'No delivery address on this order.'}
              </p>
            </div>
          </div>
          {donatedCount > 0 && (
            <div className="ship-donated"><Heart size={13} /> Ship {itemCount} only. {donatedCount} donated shirt{donatedCount === 1 ? '' : 's'} must not be sent.</div>
          )}
          {canManage && (
            <>
              <button type="button" className="ship-btn ship-btn-primary ship-btn-block" onClick={handleOpenShipForm}>
                <Send size={14} /> {testMode ? 'Book test shipment' : 'Book ZMC shipment'}
              </button>
              <p className="ship-muted">Province, city and address fill in from the order.</p>
            </>
          )}
        </>
      ) : renderForm()}
      {canManage && renderTestModeRow()}
    </div>
  );
};

export default ShippingSection;
