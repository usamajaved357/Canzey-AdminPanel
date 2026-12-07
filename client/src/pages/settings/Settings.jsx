import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Heart, Plug, Truck, Package, Download, CheckCircle, XCircle } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import { API_BASE_URL } from '../../config/api';
import './Settings.css';
import '../../components/ui/ToggleSwitch.css';

const Settings = () => {
  const [testEnv, setTestEnv] = useState('sandbox'); // never book real shipments by default
  const [testingZmc, setTestingZmc] = useState(false);
  const [zmcStatus, setZmcStatus] = useState(null);

  // For the test booking form
  const [provinces, setProvinces] = useState([]);
  const [cities, setCities] = useState([]);
  const [bookingStatus, setBookingStatus] = useState(null);
  const [isBooking, setIsBooking] = useState(false);
  const [formData, setFormData] = useState({
    client_name: 'Ahmed Erbil Test',
    client_mobile: '07501112233',
    province_id: '',
    city_id: '',
    location: 'Erbil, English Village, Villa 100',
    price: '1500',
    total_weight: '2'
  });

  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}` };

  const [donateEnabled, setDonateEnabled] = useState(true);
  const [donateLoading, setDonateLoading] = useState(true);
  const [donateSaving, setDonateSaving] = useState(false);
  const [donateStatus, setDonateStatus] = useState(null);

  useEffect(() => {
    fetchProvinces();
    fetchAppSettings();
  }, []);

  const fetchAppSettings = async () => {
    try {
      setDonateLoading(true);
      const res = await axios.get(`${API_BASE_URL}/api/admin/settings`, { headers });
      if (res.data?.success) {
        setDonateEnabled(Boolean(res.data.settings?.donate_enabled));
      }
    } catch (err) {
      console.error('Error fetching app settings:', err);
      setDonateStatus({ success: false, message: 'Could not load donation setting.' });
    } finally {
      setDonateLoading(false);
    }
  };

  const handleDonateToggle = async (e) => {
    const next = e.target.checked;
    const previous = donateEnabled;
    setDonateEnabled(next);
    setDonateSaving(true);
    setDonateStatus(null);
    try {
      const res = await axios.put(
        `${API_BASE_URL}/api/admin/settings`,
        { donate_enabled: next },
        { headers }
      );
      if (!res.data?.success) throw new Error(res.data?.message || 'Save failed');
      setDonateEnabled(Boolean(res.data.settings?.donate_enabled));
      setDonateStatus({
        success: true,
        message: next
          ? 'Donation is ON — customers can donate T-shirts for 2 tickets each.'
          : 'Donation is OFF — the donate option is hidden in the app.',
      });
    } catch (err) {
      setDonateEnabled(previous);
      setDonateStatus({ success: false, message: err.response?.data?.message || err.message });
    } finally {
      setDonateSaving(false);
    }
  };

  // Test bookings always go to the ZMC sandbox, so the lists come from there too.
  const fetchProvinces = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/provinces?env=sandbox`, { headers });
      setProvinces(res.data.data || []);
    } catch (err) {
      console.error('Error fetching provinces:', err);
      setProvinces([]);
    }
  };

  const fetchCities = async (provinceId) => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/cities?provinceId=${provinceId}&env=sandbox`, { headers });
      setCities(res.data.data || []);
    } catch (err) {
      console.error('Error fetching cities:', err);
      setCities([]);
    }
  };

  const handleProvinceChange = (e) => {
    const provinceId = e.target.value;
    setFormData({ ...formData, province_id: provinceId, city_id: '' });
    if (provinceId) fetchCities(provinceId);
    else setCities([]);
  };

  const testZmcConnection = async () => {
    try {
      setTestingZmc(true);
      setZmcStatus(null);
      const res = await axios.get(`${API_BASE_URL}/api/admin/shipping/test-connection?env=${testEnv}`, { headers });
      if (res.data.success) {
        setZmcStatus({ success: true, message: res.data.message });
      } else {
        setZmcStatus({ success: false, message: res.data.message });
      }
    } catch (err) {
      setZmcStatus({ success: false, message: err.response?.data?.message || err.message });
    } finally {
      setTestingZmc(false);
    }
  };

  const handleTestBook = async (e) => {
    e.preventDefault();
    if (!formData.province_id || !formData.city_id) {
      alert('Please choose the province and city');
      return;
    }
    
    try {
      setIsBooking(true);
      setBookingStatus(null);
      
      const payload = {
        shippingData: {
          ...formData,
          env: 'sandbox',
          content_type: 'XPS',
          service_type: 'NCND',
          items_number: '1'
        }
      };

      const res = await axios.post(`${API_BASE_URL}/api/admin/shipping/test-book`, payload, { headers });
      if (res.data.success) {
        setBookingStatus({ success: true, message: res.data.message, trackId: res.data.trackId });
      } else {
        setBookingStatus({ success: false, message: res.data.message });
      }
    } catch (err) {
      console.error('Booking Error:', err);
      setBookingStatus({ success: false, message: err.response?.data?.message || err.message });
    } finally {
      setIsBooking(false);
    }
  };

  const handleDownloadLabel = async () => {
    if (!bookingStatus?.trackId) return;
    try {
      const response = await axios.get(`${API_BASE_URL}/api/admin/shipping/label/${encodeURIComponent(bookingStatus.trackId)}?env=sandbox`, { 
        headers,
        responseType: 'blob' 
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ZMC-Label-${bookingStatus.trackId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Download error:', error);
      alert('Failed to download label. It might not be available yet.');
    }
  };

  return (
    <Layout>
      <div className="cz-page st-page">
        <PageHeader
          title="Testing"
          subtitle="Feature switches and sandbox checks for the shipping integration."
        />

        <div className="st-grid">
          <section className="cz-card">
            <div className="cz-card-head">
              <h2 className="cz-card-title"><Heart size={16} /> T-shirt donation</h2>
              <StatusBadge
                tone={donateLoading ? 'grey' : donateEnabled ? 'green' : 'grey'}
                label={donateLoading ? '…' : donateEnabled ? 'On' : 'Off'}
              />
            </div>
            <div className="cz-card-body cz-stack st-body">
              <p className="cz-muted st-text">
                When on, customers can mark any T-shirt at checkout as donated. Donated T-shirts give
                2 raffle tickets instead of 1, are not shipped, and do not reduce stock.
              </p>
              <div className="st-toggle-row">
                <label className="toggle-switch" title="Enable or disable T-shirt donation">
                  <input
                    type="checkbox"
                    checked={donateEnabled}
                    onChange={handleDonateToggle}
                    disabled={donateLoading || donateSaving}
                    aria-label="T-shirt donation"
                  />
                  <span className="slider" />
                </label>
                <span className="st-toggle-label">
                  {donateSaving ? 'Saving…' : donateEnabled ? 'Donation enabled' : 'Donation disabled'}
                </span>
              </div>
              {donateStatus && (
                <div className={`cz-alert ${donateStatus.success ? 'tone-green' : 'tone-red'}`}>
                  {donateStatus.success ? <CheckCircle /> : <XCircle />}
                  <span>{donateStatus.message}</span>
                </div>
              )}
            </div>
          </section>

          <section className="cz-card">
            <div className="cz-card-head">
              <h2 className="cz-card-title"><Plug size={16} /> ZMC connection</h2>
              <span className="cz-chip">ZMC Cargo</span>
            </div>
            <div className="cz-card-body cz-stack st-body">
              <p className="cz-muted st-text">Checks that ZMC accepts our credentials for the chosen environment. It only reads data.</p>

              <div className="cz-field">
                <label className="cz-label" htmlFor="st-env">Environment for the connection test</label>
                <select id="st-env" className="cz-select" value={testEnv} onChange={e => setTestEnv(e.target.value)}>
                  <option value="prod">Production (live)</option>
                  <option value="sandbox">Sandbox (testing)</option>
                </select>
              </div>

              <div>
                <button
                  type="button"
                  className="cz-btn cz-btn-secondary"
                  onClick={testZmcConnection}
                  disabled={testingZmc}
                >
                  {testingZmc ? <span className="cz-spinner st-btn-spinner" /> : <Plug />}
                  {testingZmc ? 'Testing...' : 'Test ZMC connection'}
                </button>
              </div>

              {zmcStatus && (
                <div className={`cz-alert ${zmcStatus.success ? 'tone-green' : 'tone-red'}`}>
                  {zmcStatus.success ? <CheckCircle /> : <XCircle />}
                  <span>{zmcStatus.message}</span>
                </div>
              )}
            </div>
          </section>

          <section className="cz-card st-wide">
            <div className="cz-card-head">
              <h2 className="cz-card-title"><Truck size={16} /> Test shipment booking</h2>
              <StatusBadge tone="amber" label="Sandbox only" />
            </div>
            <div className="cz-card-body cz-stack st-body">
              <p className="cz-muted st-text">Books a dummy shipment in the ZMC sandbox (always sandbox, never a real shipment) to check booking and labels end to end.</p>

              <form className="cz-form-grid" onSubmit={handleTestBook}>
                <div className="cz-field">
                  <label className="cz-label" htmlFor="st-province">Province</label>
                  <select id="st-province" className="cz-select" value={formData.province_id} onChange={handleProvinceChange} required>
                    <option value="">Select province</option>
                    {provinces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="cz-field">
                  <label className="cz-label" htmlFor="st-city">City / district</label>
                  <select id="st-city" className="cz-select" value={formData.city_id} onChange={(e) => setFormData({...formData, city_id: e.target.value})} required disabled={!formData.province_id}>
                    <option value="">Select city</option>
                    {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>

                <div className="cz-field span-2">
                  <label className="cz-label" htmlFor="st-location">Address / location</label>
                  <input id="st-location" type="text" className="cz-input" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} required />
                </div>

                <div className="cz-field">
                  <label className="cz-label" htmlFor="st-client-name">Client name</label>
                  <input id="st-client-name" type="text" className="cz-input" value={formData.client_name} onChange={e => setFormData({...formData, client_name: e.target.value})} required />
                </div>
                <div className="cz-field">
                  <label className="cz-label" htmlFor="st-client-phone">Client phone</label>
                  <input id="st-client-phone" type="text" className="cz-input" value={formData.client_mobile} onChange={e => setFormData({...formData, client_mobile: e.target.value})} required />
                </div>

                <div className="span-2">
                  <button type="submit" className="cz-btn cz-btn-primary" disabled={isBooking}>
                    {isBooking ? <span className="cz-spinner st-btn-spinner" /> : <Package />}
                    {isBooking ? 'Booking...' : 'Create test shipment'}
                  </button>
                </div>
              </form>

              {bookingStatus && (
                <div className={`cz-alert ${bookingStatus.success ? 'tone-green' : 'tone-red'}`}>
                  {bookingStatus.success ? <CheckCircle /> : <XCircle />}
                  <div className="st-booking-result">
                    <span>{bookingStatus.message}</span>
                    {bookingStatus.trackId && (
                      <div className="st-track">
                        <span>Tracking ID <span className="cz-mono">{bookingStatus.trackId}</span></span>
                        <button
                          type="button"
                          className="cz-btn cz-btn-secondary cz-btn-sm"
                          onClick={handleDownloadLabel}
                        >
                          <Download /> Download waybill label
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </Layout>
  );
};

export default Settings;
