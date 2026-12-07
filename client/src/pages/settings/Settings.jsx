import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../../components/layout/Layout';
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
      <div className="settings-page">
        <div className="settings-container">
          <div className="settings-header">
            <h1 className="settings-title">Testing & Settings</h1>
            <p className="settings-subtitle">Manage application configuration and integrations.</p>
            <div className="settings-env-row">
              <label>ZMC environment for the connection test:</label>
              <select value={testEnv} onChange={e => setTestEnv(e.target.value)}>
                <option value="prod">Production (Live)</option>
                <option value="sandbox">Sandbox (Testing)</option>
              </select>
            </div>
          </div>
          
          <div className="settings-grid">
            <div className="settings-card">
              <div className="settings-card-header">
                <h2>Donate T-shirt to Charity</h2>
                <span className={`badge ${donateEnabled ? 'active' : ''}`}>
                  {donateLoading ? '…' : donateEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="settings-card-text">
                When ON, customers can mark any T-shirt at checkout as donated. Donated T-shirts give
                2 raffle tickets instead of 1, are not shipped, and do not reduce stock.
              </p>
              <div className="donate-toggle-row">
                <label className="toggle-switch" title="Enable or disable T-shirt donation">
                  <input
                    type="checkbox"
                    checked={donateEnabled}
                    onChange={handleDonateToggle}
                    disabled={donateLoading || donateSaving}
                  />
                  <span className="slider" />
                </label>
                <span className="donate-toggle-label">
                  {donateSaving ? 'Saving…' : donateEnabled ? 'Donation enabled' : 'Donation disabled'}
                </span>
              </div>
              {donateStatus && (
                <div className={`zmc-status-message ${donateStatus.success ? 'success' : 'error'}`}>
                  {donateStatus.message}
                </div>
              )}
            </div>

            <div className="settings-card">
              <div className="settings-card-header">
                <h2>Shipping Integration</h2>
                <span className="badge active">ZMC Cargo</span>
              </div>
              <p className="settings-card-text">Checks that ZMC accepts our credentials for the environment chosen above. It only reads data.</p>
              
              <button 
                className="zmc-test-btn"
                onClick={testZmcConnection}
                disabled={testingZmc}
              >
                {testingZmc ? 'Testing...' : 'Test ZMC Connection'}
              </button>
              
              {zmcStatus && (
                <div className={`zmc-status-message ${zmcStatus.success ? 'success' : 'error'}`}>
                  {zmcStatus.message}
                </div>
              )}
            </div>

            <div className="settings-card" style={{ gridColumn: '1 / -1' }}>
              <div className="settings-card-header">
                <h2>Test Shipment Booking</h2>
              </div>
              <p className="settings-card-text">Books a dummy shipment in the ZMC sandbox (always sandbox, never a real shipment) to check booking and labels end to end.</p>
              
              <form className="settings-form" onSubmit={handleTestBook}>
                <div className="form-group-row">
                  <div className="form-group">
                    <label>Province</label>
                    <select value={formData.province_id} onChange={handleProvinceChange} required>
                      <option value="">Select province</option>
                      {provinces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>City / district</label>
                    <select value={formData.city_id} onChange={(e) => setFormData({...formData, city_id: e.target.value})} required disabled={!formData.province_id}>
                      <option value="">Select city</option>
                      {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
                
                <div className="form-group">
                  <label>Specific Address / Location</label>
                  <input type="text" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} required />
                </div>
                
                <div className="form-group-row">
                  <div className="form-group">
                    <label>Client Name</label>
                    <input type="text" value={formData.client_name} onChange={e => setFormData({...formData, client_name: e.target.value})} required />
                  </div>
                  <div className="form-group">
                    <label>Client Phone</label>
                    <input type="text" value={formData.client_mobile} onChange={e => setFormData({...formData, client_mobile: e.target.value})} required />
                  </div>
                </div>
                
                <button type="submit" className="action-btn" disabled={isBooking}>
                  {isBooking ? 'Booking...' : 'Create Test Shipment'}
                </button>
              </form>

              {bookingStatus && (
                <div className={`booking-status-message ${bookingStatus.success ? 'success' : 'error'}`}>
                  {bookingStatus.message}
                  {bookingStatus.trackId && (
                    <div style={{ marginTop: '15px' }}>
                      <p><strong>Tracking ID:</strong> {bookingStatus.trackId}</p>
                      <button 
                        type="button" 
                        className="action-btn" 
                        style={{ marginTop: '10px', backgroundColor: '#28a745' }}
                        onClick={handleDownloadLabel}
                      >
                        Download Waybill Label
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Settings;
