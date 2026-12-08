import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Heart, Plug, Truck, Package, Download, CheckCircle2, XCircle, Copy, Check, Ticket, PackageX, Boxes,
  ShieldCheck, FlaskConical, RotateCcw, Info, Radio, AlertTriangle, BellRing, Banknote, Printer, History,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { API_BASE_URL } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import { announceZmcMode } from '../../utils/zmcMode';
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

const LIVE_FACTS = [
  { icon: Truck, strong: 'Real parcels', text: 'ZMC picks them up and delivers' },
  { icon: Banknote, strong: 'Cash is collected', text: 'the courier takes the amount on the order' },
  { icon: BellRing, strong: 'Customers are notified', text: 'the order moves to Shipped' },
];
const SANDBOX_FACTS = [
  { icon: FlaskConical, strong: 'Test bookings only', text: 'nothing is picked up' },
  { icon: ShieldCheck, strong: 'Orders stay as they are', text: 'no status change, no notification' },
  { icon: Printer, strong: 'Test labels', text: 'can still be printed to check the flow' },
];

const changedLabel = (iso) => (iso
  ? new Date(iso).toLocaleString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '');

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

  // ZMC mode for every new booking (sandbox / prod)
  const [zmc, setZmc] = useState({ mode: 'sandbox', changedAt: null, changedBy: null });
  const [zmcSaving, setZmcSaving] = useState(false);
  const [dialog, setDialog] = useState(null);
  const ask = (a) => new Promise(resolve => setDialog({ ask: a, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  // ZMC connection check
  const [testingZmc, setTestingZmc] = useState(false);
  const [zmcStatus, setZmcStatus] = useState(null); // [{ env, success, message }] after a check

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
      if (res.data?.success) {
        const st = res.data.settings || {};
        setDonateEnabled(Boolean(st.donate_enabled));
        setZmc({ mode: st.zmc_mode === 'prod' ? 'prod' : 'sandbox', changedAt: st.zmc_mode_changed_at, changedBy: st.zmc_mode_changed_by });
      }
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

  const handleZmcToggle = async (e) => {
    const goLive = e.target.checked;
    const ok = await ask(goLive ? {
      tone: 'red',
      icon: Radio,
      title: 'Switch ZMC shipping to live?',
      body: 'Every new booking from an order becomes a real ZMC parcel: the courier picks it up and collects the cash, the order moves to Shipped and the customer gets a notification. Shipments already booked keep their mode.',
      confirm: 'Go live',
      cancel: 'Stay in sandbox',
    } : {
      tone: 'amber',
      icon: FlaskConical,
      title: 'Switch ZMC shipping to sandbox?',
      body: 'New bookings will be test bookings only. Real orders booked while in sandbox are NOT sent to customers, so only do this while testing. Live shipments already booked are not affected.',
      confirm: 'Use sandbox',
      cancel: 'Stay live',
    });
    if (!ok) return;
    setZmcSaving(true);
    try {
      const res = await axios.put(
        `${API_BASE_URL}/api/admin/settings`,
        { zmc_mode: goLive ? 'prod' : 'sandbox', confirm_live: goLive },
        { headers }
      );
      if (!res.data?.success) throw new Error(res.data?.message || 'Save failed');
      const st = res.data.settings || {};
      setZmc({ mode: st.zmc_mode, changedAt: st.zmc_mode_changed_at, changedBy: st.zmc_mode_changed_by });
      announceZmcMode(st.zmc_mode);
      setZmcStatus(null);
      setToast({
        type: 'success',
        message: st.zmc_mode === 'prod' ? 'ZMC is live. New bookings are real shipments.' : 'ZMC is in sandbox. New bookings are tests only.',
      });
    } catch (err) {
      setToast({ type: 'error', message: err.response?.data?.message || err.message });
    } finally {
      setZmcSaving(false);
    }
  };

  // Checks both ZMC accounts side by side. Read-only: it never books anything.
  const testZmcConnection = async () => {
    setTestingZmc(true);
    setZmcStatus(null);
    const check = async (env) => {
      try {
        const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/test-connection?env=${env}`, { headers });
        return { env, success: Boolean(res.data.success), message: res.data.message };
      } catch (err) {
        return { env, success: false, message: err.response?.data?.message || err.message };
      }
    };
    const results = await Promise.all(ENVS.map(e => check(e.value)));
    setZmcStatus({ results, at: timeNow() });
    setTestingZmc(false);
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
  const isLive = zmc.mode === 'prod';
  const zmcLabel = donateLoading ? 'Loading' : isLive ? 'Live' : 'Sandbox';

  return (
    <Layout fill>
      <div className="orders-page st-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Settings</h1>
              <div className="or-stats">
                <span className="or-stat"><Heart size={13} />T-shirt donation <b>{donateLabel}</b></span>
                <span className={`or-stat ${donateLoading ? '' : isLive ? 'is-live' : 'is-alert'}`}><Truck size={13} />ZMC shipping <b>{zmcLabel}</b></span>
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
              <p>How orders are booked with ZMC, plus checks for the integration.</p>
            </div>

            <section className={`st-card st-zmc ${donateLoading ? '' : isLive ? 'is-live' : 'is-sandbox'}`}>
              <div className="st-zmc-band">
                {isLive
                  ? <><Radio size={13} /> Live. New bookings are real ZMC shipments.</>
                  : <><AlertTriangle size={13} /> Sandbox. Bookings from orders are tests and nothing reaches customers.</>}
              </div>
              <div className="st-row">
                <span className={`st-ico ${isLive ? 'tone-green' : 'tone-amber'}`}>{isLive ? <Radio size={18} /> : <FlaskConical size={18} />}</span>
                <div className="st-row-text">
                  <b>Live shipping</b>
                  <small>One switch for every new booking from an order. Keep it off while testing, turn it on at launch.</small>
                </div>
                <div className="st-row-ctl">
                  <span className={`st-state ${isLive ? 'is-on' : 'is-warn'}`}>
                    {zmcSaving ? 'Saving' : zmcLabel}
                  </span>
                  <label className="toggle-switch st-toggle-live" title="Book real ZMC shipments from orders">
                    <input
                      type="checkbox"
                      checked={isLive}
                      onChange={handleZmcToggle}
                      disabled={donateLoading || zmcSaving}
                      aria-label="Live ZMC shipping"
                    />
                    <span className="slider" />
                  </label>
                </div>
              </div>
              <ul className="st-facts">
                {(isLive ? LIVE_FACTS : SANDBOX_FACTS).map(({ icon: Icon, strong, text }) => (
                  <li key={strong}><Icon size={14} /><span><b>{strong}</b>, {text}</span></li>
                ))}
              </ul>
              <div className="st-zmc-foot">
                <History size={13} />
                {zmc.changedAt
                  ? <span>Switched to <b>{isLive ? 'Live' : 'Sandbox'}</b> by {zmc.changedBy || 'an admin'} on {changedLabel(zmc.changedAt)} (Iraq time)</span>
                  : <span>Sandbox since setup. Never switched.</span>}
                <span className="st-zmc-foot-note">Existing shipments keep the mode they were booked in.</span>
              </div>
            </section>

            <section className="st-card">
              <div className="st-row">
                <span className="st-ico tone-blue"><Plug size={18} /></span>
                <div className="st-row-text">
                  <b>Connection check {!donateLoading && <span className={`st-pill ${isLive ? 'is-live' : ''}`}>Orders use {isLive ? 'Live' : 'Sandbox'}</span>}</b>
                  <small>Signs in to both ZMC accounts (sandbox and live) and reads the province list. It never books anything, and it doesn't change the mode above.</small>
                </div>
                <div className="st-row-ctl">
                  <button type="button" className="cz-btn cz-btn-secondary" onClick={testZmcConnection} disabled={testingZmc}>
                    {testingZmc ? <span className="cz-spinner st-btn-spinner" /> : <Plug />}
                    {testingZmc ? 'Checking' : zmcStatus ? 'Check again' : 'Check both'}
                  </button>
                </div>
              </div>
              {zmcStatus && (
                <div className="st-conn">
                  {zmcStatus.results.map(r => {
                    const env = ENVS.find(e => e.value === r.env);
                    const inUse = r.env === zmc.mode;
                    return (
                      <div key={r.env} className={`st-conn-row ${r.success ? 'is-ok' : 'is-bad'}`}>
                        {r.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                        <span className="st-result-text">
                          <b>{env.label} account {r.success ? 'connected' : 'failed'}{inUse && <em className="st-in-use">In use</em>}</b>
                          <small>{r.message}</small>
                        </span>
                      </div>
                    );
                  })}
                  <span className="st-conn-time">Checked at {zmcStatus.at}</span>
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

              {!donateLoading && (
                <div className={`st-mode-note ${isLive ? 'is-live' : ''}`}>
                  {isLive ? <Radio size={14} /> : <FlaskConical size={14} />}
                  <span>
                    {isLive
                      ? <><b>Live shipping is on for orders.</b> This test still books in the ZMC sandbox, so it never creates a real parcel or touches an order.</>
                      : <><b>Orders are in sandbox too.</b> Bookings made from orders right now are tests as well, just like this one.</>}
                  </span>
                </div>
              )}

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
