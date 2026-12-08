import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Heart, Plug, Truck, Package, Download, CheckCircle2, XCircle, Copy, Check, Ticket, PackageX, Boxes,
  ShieldCheck, FlaskConical, RotateCcw, Info,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import { API_BASE_URL } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import '../orders/Orders.css';
import '../../components/ui/ToggleSwitch.css';
import './Settings.css';

const SAMPLE_BOOKING = {
  client_name: 'Ahmed Erbil Test',
  client_mobile: '07501112233',
  province_id: '',
  city_id: '',
  location: 'Erbil, English Village, Villa 100',
  price: '1500',
  total_weight: '2',
};

const ENVS = [
  { value: 'sandbox', label: 'Sandbox', icon: FlaskConical },
  { value: 'prod', label: 'Live', icon: ShieldCheck },
];

const timeNow = () => new Date().toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: '2-digit', minute: '2-digit' });

const Settings = () => {
  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}` };
  const [toast, setToast] = useState(null);

  // T-shirt donation
  const [donateEnabled, setDonateEnabled] = useState(true);
  const [donateLoading, setDonateLoading] = useState(true);
  const [donateSaving, setDonateSaving] = useState(false);
  const [donateError, setDonateError] = useState('');

  // ZMC connection check
  const [testEnv, setTestEnv] = useState('sandbox');
  const [testingZmc, setTestingZmc] = useState(false);
  const [zmcStatus, setZmcStatus] = useState(null);

  // Sandbox test booking
  const [provinces, setProvinces] = useState([]);
  const [cities, setCities] = useState([]);
  const [listError, setListError] = useState('');
  const [formData, setFormData] = useState(SAMPLE_BOOKING);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingStatus, setBookingStatus] = useState(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const fetchAppSettings = useCallback(async () => {
    try {
      setDonateLoading(true);
      const res = await axios.get(`${API_BASE_URL}/api/admin/settings`, { headers });
      if (res.data?.success) setDonateEnabled(Boolean(res.data.settings?.donate_enabled));
    } catch (err) {
      setDonateError('Could not load the donation setting.');
    } finally {
      setDonateLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Test bookings always go to the ZMC sandbox, so the lists come from there too.
  const fetchProvinces = useCallback(async () => {
    try {
      setListError('');
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/provinces?env=sandbox`, { headers });
      setProvinces(res.data.data || []);
    } catch (err) {
      setProvinces([]);
      setListError(err.response?.data?.message || 'Could not load provinces from the ZMC sandbox.');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchAppSettings();
    fetchProvinces();
  }, [fetchAppSettings, fetchProvinces]);

  const fetchCities = async (provinceId) => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/cities?provinceId=${provinceId}&env=sandbox`, { headers });
      setCities(res.data.data || []);
    } catch (err) {
      setCities([]);
      setListError(err.response?.data?.message || 'Could not load cities from the ZMC sandbox.');
    }
  };

  const handleDonateToggle = async (e) => {
    const next = e.target.checked;
    const previous = donateEnabled;
    setDonateEnabled(next);
    setDonateSaving(true);
    setDonateError('');
    try {
      const res = await axios.put(`${API_BASE_URL}/api/admin/settings`, { donate_enabled: next }, { headers });
      if (!res.data?.success) throw new Error(res.data?.message || 'Save failed');
      const saved = Boolean(res.data.settings?.donate_enabled);
      setDonateEnabled(saved);
      setToast({
        type: 'success',
        message: saved ? 'Donation is on. Customers see the donate option at checkout.' : 'Donation is off. The donate option is hidden in the app.',
      });
    } catch (err) {
      setDonateEnabled(previous);
      setToast({ type: 'error', message: err.response?.data?.message || err.message });
    } finally {
      setDonateSaving(false);
    }
  };

  const testZmcConnection = async () => {
    try {
      setTestingZmc(true);
      setZmcStatus(null);
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/test-connection?env=${testEnv}`, { headers });
      setZmcStatus({ success: Boolean(res.data.success), message: res.data.message, env: testEnv, at: timeNow() });
    } catch (err) {
      setZmcStatus({ success: false, message: err.response?.data?.message || err.message, env: testEnv, at: timeNow() });
    } finally {
      setTestingZmc(false);
    }
  };

  const setField = (key) => (e) => setFormData(prev => ({ ...prev, [key]: e.target.value }));

  const handleProvinceChange = (e) => {
    const provinceId = e.target.value;
    setFormData(prev => ({ ...prev, province_id: provinceId, city_id: '' }));
    setCities([]);
    if (provinceId) fetchCities(provinceId);
  };

  const resetSample = () => {
    setFormData(SAMPLE_BOOKING);
    setCities([]);
    setBookingStatus(null);
  };

  const handleTestBook = async (e) => {
    e.preventDefault();
    if (!formData.province_id || !formData.city_id) {
      setBookingStatus({ success: false, message: 'Choose the province and city first.' });
      return;
    }
    try {
      setIsBooking(true);
      setBookingStatus(null);
      setCopied(false);
      const payload = {
        shippingData: { ...formData, env: 'sandbox', content_type: 'XPS', service_type: 'NCND', items_number: '1' },
      };
      const res = await axios.post(`${API_BASE_URL}/api/admin/shipping/test-book`, payload, { headers });
      setBookingStatus(res.data.success
        ? { success: true, message: res.data.message, trackId: res.data.trackId, at: timeNow() }
        : { success: false, message: res.data.message });
    } catch (err) {
      setBookingStatus({ success: false, message: err.response?.data?.message || err.message });
    } finally {
      setIsBooking(false);
    }
  };

  const copyTrackId = async () => {
    try {
      await navigator.clipboard.writeText(bookingStatus.trackId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setToast({ type: 'error', message: 'Could not copy. Select the tracking ID and copy it by hand.' });
    }
  };

  const handleDownloadLabel = async () => {
    if (!bookingStatus?.trackId) return;
    try {
      setDownloading(true);
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/shipping/label/${encodeURIComponent(bookingStatus.trackId)}?env=sandbox`,
        { headers, responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ZMC-Label-${bookingStatus.trackId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setToast({ type: 'error', message: 'The label is not ready yet. Try again in a minute.' });
    } finally {
      setDownloading(false);
    }
  };

  const donateLabel = donateLoading ? 'Loading' : donateEnabled ? 'On' : 'Off';

  return (
    <Layout fill>
      <div className="orders-page st-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Settings</h1>
              <div className="or-stats">
                <span className="or-stat"><Heart size={13} />T-shirt donation <b>{donateLabel}</b></span>
                <span className="or-stat"><Truck size={13} />Shipping by <b>ZMC Cargo</b></span>
              </div>
            </div>
          </div>
        </div>

        <div className="or-scroll st-scroll">
          <div className="st-wrap">
            {/* ---------- App features ---------- */}
            <div className="st-group-head">
              <h2>App features</h2>
              <p>Switches that change what customers see in the Canzey app. Changes apply right away.</p>
            </div>

            <section className="st-card">
              <div className="st-row">
                <span className="st-ico tone-rose"><Heart size={18} /></span>
                <div className="st-row-text">
                  <b>T-shirt donation</b>
                  <small>Lets customers donate a T-shirt at checkout instead of having it shipped.</small>
                </div>
                <div className="st-row-ctl">
                  <span className={`st-state ${donateEnabled && !donateLoading ? 'is-on' : ''}`}>
                    {donateSaving ? 'Saving' : donateLabel}
                  </span>
                  <label className="toggle-switch" title="Turn T-shirt donation on or off">
                    <input
                      type="checkbox"
                      checked={donateEnabled}
                      onChange={handleDonateToggle}
                      disabled={donateLoading || donateSaving}
                      aria-label="T-shirt donation"
                    />
                    <span className="slider" />
                  </label>
                </div>
              </div>
              <ul className={`st-facts ${donateEnabled ? '' : 'is-off'}`}>
                <li><Ticket size={14} /><span><b>2 tickets</b> per donated T-shirt instead of 1</span></li>
                <li><PackageX size={14} /><span><b>Not shipped</b>, so there is nothing to book with ZMC</span></li>
                <li><Boxes size={14} /><span><b>Stock stays the same</b> for donated T-shirts</span></li>
              </ul>
              {donateError && <div className="st-note tone-red"><XCircle size={14} /> {donateError}</div>}
            </section>

            {/* ---------- Shipping ---------- */}
            <div className="st-group-head">
              <h2>Shipping · ZMC Cargo</h2>
              <p>Checks for the ZMC integration. Nothing here touches a real order.</p>
            </div>

            <section className="st-card">
              <div className="st-row">
                <span className="st-ico tone-blue"><Plug size={18} /></span>
                <div className="st-row-text">
                  <b>Connection check</b>
                  <small>Signs in to ZMC with our credentials and reads the province list. It never books anything.</small>
                </div>
                <div className="st-row-ctl">
                  <div className="st-seg" role="radiogroup" aria-label="ZMC environment">
                    {ENVS.map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={testEnv === value}
                        className={`st-seg-btn ${testEnv === value ? `is-on is-${value}` : ''}`}
                        onClick={() => { setTestEnv(value); setZmcStatus(null); }}
                      >
                        <Icon size={13} /> {label}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="cz-btn cz-btn-secondary" onClick={testZmcConnection} disabled={testingZmc}>
                    {testingZmc ? <span className="cz-spinner st-btn-spinner" /> : <Plug />}
                    {testingZmc ? 'Checking' : 'Check'}
                  </button>
                </div>
              </div>
              {zmcStatus && (
                <div className={`st-result ${zmcStatus.success ? 'is-ok' : 'is-bad'}`}>
                  {zmcStatus.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <span className="st-result-text">
                    <b>{zmcStatus.env === 'prod' ? 'Live' : 'Sandbox'} {zmcStatus.success ? 'is connected' : 'failed'}</b>
                    <small>{zmcStatus.message}</small>
                  </span>
                  <span className="st-result-time">{zmcStatus.at}</span>
                </div>
              )}
            </section>

            <section className="st-card">
              <div className="st-row">
                <span className="st-ico tone-amber"><Truck size={18} /></span>
                <div className="st-row-text">
                  <b>Test shipment booking <span className="st-pill">Sandbox only</span></b>
                  <small>Books a dummy parcel in the ZMC sandbox to check booking and labels end to end. Never a real shipment.</small>
                </div>
                <div className="st-row-ctl">
                  <button type="button" className="st-link-btn" onClick={resetSample}><RotateCcw size={13} /> Reset sample</button>
                </div>
              </div>

              <form className="st-form" onSubmit={handleTestBook}>
                <div className="st-form-grid">
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="st-province">Province</label>
                    <select id="st-province" className="cz-select" value={formData.province_id} onChange={handleProvinceChange}>
                      <option value="">{provinces.length ? 'Choose province' : 'Loading…'}</option>
                      {provinces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="st-city">City / district</label>
                    <select id="st-city" className="cz-select" value={formData.city_id} onChange={setField('city_id')} disabled={!formData.province_id}>
                      <option value="">{formData.province_id && !cities.length ? 'Loading…' : 'Choose city'}</option>
                      {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="cz-field st-span-2">
                    <label className="cz-label" htmlFor="st-location">Address</label>
                    <input id="st-location" type="text" className="cz-input" value={formData.location} onChange={setField('location')} required />
                  </div>
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="st-client-name">Receiver name</label>
                    <input id="st-client-name" type="text" className="cz-input" value={formData.client_name} onChange={setField('client_name')} required />
                  </div>
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="st-client-phone">Receiver phone</label>
                    <input id="st-client-phone" type="tel" className="cz-input" value={formData.client_mobile} onChange={setField('client_mobile')} required />
                  </div>
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="st-price">Parcel value (IQD)</label>
                    <input id="st-price" type="number" min="0" className="cz-input" value={formData.price} onChange={setField('price')} required />
                  </div>
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="st-weight">Weight (kg)</label>
                    <input id="st-weight" type="number" min="0.1" step="0.1" className="cz-input" value={formData.total_weight} onChange={setField('total_weight')} required />
                  </div>
                </div>

                {listError && <div className="st-note tone-red"><XCircle size={14} /> {listError}</div>}

                <div className="st-form-foot">
                  <span className="st-hint"><Info size={13} /> Uses the sandbox account, so ZMC never collects anything.</span>
                  <button type="submit" className="cz-btn cz-btn-primary" disabled={isBooking}>
                    {isBooking ? <span className="cz-spinner st-btn-spinner" /> : <Package />}
                    {isBooking ? 'Booking' : 'Book test shipment'}
                  </button>
                </div>
              </form>

              {bookingStatus && (
                <div className={`st-result ${bookingStatus.success ? 'is-ok' : 'is-bad'}`}>
                  {bookingStatus.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <span className="st-result-text">
                    <b>{bookingStatus.success ? 'Test shipment booked' : 'Booking failed'}</b>
                    <small>{bookingStatus.message}</small>
                    {bookingStatus.trackId && (
                      <span className="st-track">
                        <span className="st-track-id">{bookingStatus.trackId}</span>
                        <button type="button" className="st-icon-btn" onClick={copyTrackId} title="Copy tracking ID" aria-label="Copy tracking ID">
                          {copied ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                        <button type="button" className="cz-btn cz-btn-secondary cz-btn-sm" onClick={handleDownloadLabel} disabled={downloading}>
                          <Download /> {downloading ? 'Downloading' : 'Waybill label'}
                        </button>
                      </span>
                    )}
                  </span>
                  {bookingStatus.at && <span className="st-result-time">{bookingStatus.at}</span>}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Settings;
