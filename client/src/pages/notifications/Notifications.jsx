import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import { Bell, Send, Users, Globe, CheckCircle, XCircle, AlertCircle, AlertTriangle, Loader2, Search, X, Smartphone } from 'lucide-react';
import { API_ENDPOINTS, getAuthHeaders } from '../../config/api';
import './Notifications.css';

// App routes a notification can open (values are what the app expects).
const ROUTE_OPTIONS = [
  { value: '', label: 'Default (notifications inbox)' },
  { value: '/notifications', label: 'Notifications' },
  { value: '/bottom-ecom', label: 'Home / shop' },
  { value: '/bottom-prize', label: 'Prize' },
  { value: '/draws-past', label: 'Past results' },
  { value: '/tickets', label: 'My tickets' },
  { value: '/prize-draw', label: 'Draws' },
  { value: '/shop', label: 'Shop page' },
  { value: '/product-detail', label: 'Product details' },
  { value: '/ecom-cart', label: 'Shopping cart' },
  { value: '/ecom-favorites', label: 'Favorites' },
  { value: '/orders', label: 'Orders list' },
  { value: '/order-details', label: 'Order details' },
  { value: '/account', label: 'Profile / account' },
  { value: '/settings', label: 'Settings' },
];

const Notifications = () => {
  const [activeTab, setActiveTab] = useState('topic');
  const [loading, setLoading] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const handleCustomerSelect = (customerId) => {
    setSelectedCustomers(prev => {
      if (prev.includes(customerId)) {
        return prev.filter(id => id !== customerId);
      } else {
        return [...prev, customerId];
      }
    });
  };

  const handleSelectAllCustomers = () => {
    // Every customer can be chosen: the in-app inbox always gets the message,
    // the phone push only goes to customers with a device token.
    const visible = getFilteredCustomers();
    if (selectedCustomers.length === visible.length) {
      setSelectedCustomers([]);
    } else {
      setSelectedCustomers(visible.map(c => c.id));
    }
  };

  const getFilteredCustomers = () => {
    if (!searchTerm) return customers;
    
    const lower = searchTerm.toLowerCase();
    return customers.filter(customer =>
      customer.first_name?.toLowerCase().includes(lower) ||
      customer.last_name?.toLowerCase().includes(lower) ||
      customer.email?.toLowerCase().includes(lower) ||
      customer.phone_number?.includes(searchTerm)
    );
  };

  const [formData, setFormData] = useState({
    title: '',
    body: '',
    data: '',
    image: '',
    topic: 'canzey-topic',
    route: '',
    product_id: '',
    order_id: ''
  });
  const [result, setResult] = useState(null);

  // The Customers page links here as ?customer=<id> to message one customer.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = Number(searchParams.get('customer'));
    if (id) {
      setActiveTab('customers');
      setSelectedCustomers([id]);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (activeTab === 'customers') {
      fetchCustomers();
    }
  }, [activeTab]);

  const fetchCustomers = async () => {
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.NOTIFICATIONS_CUSTOMERS, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setCustomers(data.customers);
      }
    } catch (error) {
      console.error('Error fetching customers:', error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const buildNotificationData = () => {
    const data = {};
    
    // Add route if selected
    if (formData.route) {
      data.route = formData.route;
    }
    
    // Add product_id if product detail route
    if (formData.route === '/product-detail' && formData.product_id) {
      data.product_id = formData.product_id;
    }
    
    // Add order_id if order detail route
    if (formData.route === '/order-details' && formData.order_id) {
      data.order_id = formData.order_id;
    }
    
    // Add custom JSON data if provided
    if (formData.data && formData.data.trim()) {
      let customData;
      try {
        customData = JSON.parse(formData.data);
      } catch {
        throw new Error('Custom data is not valid JSON. Fix it or clear the field.');
      }
      if (!customData || typeof customData !== 'object' || Array.isArray(customData)) {
        throw new Error('Custom data must be a JSON object, for example {"key": "value"}.');
      }
      Object.assign(data, customData);
    }
    
    return Object.keys(data).length > 0 ? data : undefined;
  };

  const handleSendNotification = async (type) => {
    let notificationData;
    try {
      notificationData = buildNotificationData();
    } catch (err) {
      setResult({ success: false, message: err.message });
      return;
    }
    if (type === 'topic' && !window.confirm(
      `Send "${formData.title}" to ALL customers?\n\nEvery phone subscribed to the app gets a push and every active customer gets it in their inbox. This cannot be undone.`
    )) {
      return;
    }
    if (type === 'customers' && !window.confirm(
      `Send "${formData.title}" to ${selectedCustomers.length} selected customer(s)?`
    )) {
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      let url, body;

      switch (type) {
        case 'topic':
          url = API_ENDPOINTS.ADMIN.NOTIFICATIONS_TOPIC;
          body = {
            topic: formData.topic,
            title: formData.title,
            body: formData.body,
            data: notificationData,
            image: formData.image || undefined
          };
          break;

        case 'customers':
          if (selectedCustomers.length === 0) {
            setResult({
              success: false,
              message: 'Please select at least one customer'
            });
            setLoading(false);
            return;
          }
          
          url = API_ENDPOINTS.ADMIN.NOTIFICATIONS_CUSTOMER;
          body = {
            customerIds: selectedCustomers,
            title: formData.title,
            body: formData.body,
            data: notificationData,
            image: formData.image || undefined
          };
          break;

        default:
          return;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (data.success) {
        const noPush = type === 'customers' && Number(data.result?.pushDelivered) === 0;
        setResult({
          success: true,
          warning: noPush,
          message: data.message,
          details: data.result
        });
        // Reset form
        setFormData({
          title: '',
          body: '',
          data: '',
          image: '',
          topic: 'canzey-topic',
          route: '',
          product_id: '',
          order_id: ''
        });
        setSelectedCustomers([]);
      } else {
        setResult({
          success: false,
          message: data.message,
          error: data.error
        });
      }
    } catch (error) {
      console.error('Error sending notification:', error);
      setResult({
        success: false,
        message: 'Failed to send notification',
        error: error.message
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTestNotification = async () => {
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch(API_ENDPOINTS.ADMIN.NOTIFICATIONS_TEST, {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: activeTab === 'topic' ? 'topic' : 'customer_id',
          target: activeTab === 'topic' ? formData.topic : (selectedCustomers[0] || null),
          title: 'Test Notification',
          body: 'This is a test notification from Canzey Admin Panel'
        })
      });

      const data = await response.json();
      setResult({
        success: data.success,
        message: data.message,
        details: data.result
      });
    } catch (error) {
      console.error('Error sending test notification:', error);
      setResult({
        success: false,
        message: 'Failed to send test notification',
        error: error.message
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredCustomers = getFilteredCustomers();
  const routeLabel = (ROUTE_OPTIONS.find(o => o.value === (formData.route || '')) || ROUTE_OPTIONS[0]).label;
  const resultTone = !result ? '' : !result.success ? 'red' : result.warning ? 'amber' : 'green';

  return (
    <Layout>
      <div className="cz-page nt-page">
        <PageHeader
          title="Notifications"
          subtitle="Send a push and inbox message to every customer, or to the customers you pick."
        />

        <div className="nt-tabs-row">
          <div className="cz-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'topic'}
              className={`cz-tab${activeTab === 'topic' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('topic')}
            >
              <Globe size={15} />
              All customers
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'customers'}
              className={`cz-tab${activeTab === 'customers' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('customers')}
            >
              <Users size={15} />
              Selected customers
              {selectedCustomers.length > 0 && <span className="cz-count">{selectedCustomers.length}</span>}
            </button>
          </div>
        </div>

        <div className="cz-split nt-compose">
          <section className="cz-card">
            <div className="cz-card-head">
              <h2 className="cz-card-title">
                <Bell size={16} />
                {activeTab === 'topic' && 'Broadcast to all customers'}
                {activeTab === 'customers' && 'Send to selected customers'}
              </h2>
            </div>

            <div className="cz-card-body cz-stack">
              {activeTab === 'topic' && (
                <div className="cz-field">
                  <label className="cz-label" htmlFor="nt-topic">Topic</label>
                  <input
                    id="nt-topic"
                    type="text"
                    name="topic"
                    className="cz-input cz-mono"
                    value={formData.topic}
                    onChange={handleInputChange}
                    placeholder="canzey-topic"
                    readOnly
                  />
                  <span className="cz-hint">Default topic every app install subscribes to.</span>
                </div>
              )}

              {activeTab === 'customers' && (
                <div className="cz-field">
                  <label className="cz-label" htmlFor="nt-search">Recipients</label>
                  <div className="cz-input-icon">
                    <Search />
                    <input
                      id="nt-search"
                      type="text"
                      className="cz-input"
                      placeholder="Search by name, email or phone"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>

                  {searchTerm && filteredCustomers.length > 0 && (
                    <ul className="cz-list nt-results">
                      {filteredCustomers.filter(customer => !selectedCustomers.includes(customer.id)).map(customer => (
                        <li key={customer.id}>
                          <button
                            type="button"
                            className="nt-result"
                            onClick={() => handleCustomerSelect(customer.id)}
                          >
                            <span className="nt-result-text">
                              <span className="cz-cell-main">{customer.first_name} {customer.last_name}</span>
                              <span className="cz-cell-sub">
                                {customer.email}
                                {customer.phone_number && <> · {customer.phone_number}</>}
                              </span>
                            </span>
                            <StatusBadge
                              tone={customer.fcm_token ? 'green' : 'grey'}
                              label={customer.fcm_token ? 'Push + inbox' : 'Inbox only'}
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {searchTerm && filteredCustomers.length === 0 && (
                    <div className="nt-results nt-results-empty">No customers found</div>
                  )}

                  {selectedCustomers.length > 0 && (
                    <div className="nt-recipients">
                      <div className="nt-recipients-head">
                        <span className="cz-label">Selected ({selectedCustomers.length})</span>
                        <button
                          type="button"
                          className="cz-btn cz-btn-ghost cz-btn-sm"
                          onClick={() => setSelectedCustomers([])}
                        >
                          Clear all
                        </button>
                      </div>
                      <ul className="cz-list">
                        {selectedCustomers.map(customerId => {
                          const customer = customers.find(c => c.id === customerId);
                          return customer ? (
                            <li key={customerId}>
                              <span className="nt-result-text">
                                <span className="cz-cell-main">{customer.first_name} {customer.last_name}</span>
                                <span className="cz-cell-sub">
                                  {customer.email}
                                  {customer.phone_number && <> · {customer.phone_number}</>}
                                </span>
                              </span>
                              <button
                                type="button"
                                className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm"
                                onClick={() => handleCustomerSelect(customerId)}
                                title="Remove from recipients"
                                aria-label="Remove from recipients"
                              >
                                <X />
                              </button>
                            </li>
                          ) : null;
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="cz-form-grid">
                <div className="cz-field span-2">
                  <label className="cz-label" htmlFor="nt-title">Title<span className="req">*</span></label>
                  <input
                    id="nt-title"
                    type="text"
                    name="title"
                    className="cz-input"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="Notification title"
                    required
                  />
                </div>

                <div className="cz-field span-2">
                  <label className="cz-label" htmlFor="nt-body">Message<span className="req">*</span></label>
                  <textarea
                    id="nt-body"
                    name="body"
                    className="cz-textarea"
                    value={formData.body}
                    onChange={handleInputChange}
                    placeholder="Notification message"
                    rows={4}
                    required
                  />
                </div>

                <div className="cz-field span-2">
                  <label className="cz-label" htmlFor="nt-image">Image URL</label>
                  <input
                    id="nt-image"
                    type="url"
                    name="image"
                    className="cz-input"
                    value={formData.image}
                    onChange={handleInputChange}
                    placeholder="https://example.com/image.jpg"
                  />
                  <span className="cz-hint">Optional.</span>
                </div>

                <div className={`cz-field${formData.route === '/product-detail' || formData.route === '/order-details' ? '' : ' span-2'}`}>
                  <label className="cz-label" htmlFor="nt-route">Opens</label>
                  <select
                    id="nt-route"
                    name="route"
                    className="cz-select"
                    value={formData.route || ''}
                    onChange={handleInputChange}
                  >
                    {ROUTE_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  <span className="cz-hint">Where the customer goes when they tap it.</span>
                </div>

                {formData.route === '/product-detail' && (
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="nt-product">Product ID</label>
                    <input
                      id="nt-product"
                      type="text"
                      name="product_id"
                      className="cz-input"
                      value={formData.product_id || ''}
                      onChange={handleInputChange}
                      placeholder="Product ID"
                    />
                    <span className="cz-hint">Required for product details.</span>
                  </div>
                )}

                {formData.route === '/order-details' && (
                  <div className="cz-field">
                    <label className="cz-label" htmlFor="nt-order">Order ID</label>
                    <input
                      id="nt-order"
                      type="text"
                      name="order_id"
                      className="cz-input"
                      value={formData.order_id || ''}
                      onChange={handleInputChange}
                      placeholder="Order ID"
                    />
                    <span className="cz-hint">Required for order details.</span>
                  </div>
                )}

                <div className="cz-field span-2">
                  <label className="cz-label" htmlFor="nt-data">Custom data (JSON)</label>
                  <textarea
                    id="nt-data"
                    name="data"
                    className="cz-textarea cz-mono nt-json"
                    value={formData.data}
                    onChange={handleInputChange}
                    placeholder='{"key": "value"}'
                    rows="3"
                  />
                  <span className="cz-hint">Optional. A JSON object merged into the notification data.</span>
                </div>
              </div>
            </div>

            <div className="cz-card-foot">
              <span>
                {activeTab === 'topic'
                  ? 'Goes to every customer.'
                  : `${selectedCustomers.length} customer${selectedCustomers.length !== 1 ? 's' : ''} selected.`}
              </span>
              <div className="cz-row">
                <button
                  type="button"
                  className="cz-btn cz-btn-secondary"
                  onClick={handleTestNotification}
                  disabled={loading || (activeTab === 'customers' && selectedCustomers.length === 0)}
                >
                  {loading ? <Loader2 className="nt-spin" /> : <AlertCircle />}
                  Test send
                </button>
                <button
                  type="button"
                  className="cz-btn cz-btn-primary"
                  onClick={() => handleSendNotification(activeTab)}
                  disabled={loading || !formData.title || !formData.body || (activeTab === 'customers' && selectedCustomers.length === 0)}
                >
                  {loading ? <Loader2 className="nt-spin" /> : <Send />}
                  {loading
                    ? 'Sending...'
                    : activeTab === 'topic'
                      ? 'Send to all customers'
                      : `Send to ${selectedCustomers.length} customer${selectedCustomers.length !== 1 ? 's' : ''}`}
                </button>
              </div>
            </div>
          </section>

          <aside className="cz-stack nt-side">
            <section className="cz-card">
              <div className="cz-card-head">
                <h2 className="cz-card-title"><Smartphone size={16} /> Preview</h2>
              </div>
              <div className="cz-card-body">
                <div className="nt-phone" aria-label="Notification preview">
                  <div className="nt-notif">
                    <div className="nt-notif-top">
                      <span className="nt-app-icon">C</span>
                      <span className="nt-app-name">Canzey</span>
                      <span className="nt-notif-time">now</span>
                    </div>
                    <div className="nt-notif-title">{formData.title || 'Notification title'}</div>
                    <div className={`nt-notif-body${formData.body ? '' : ' is-placeholder'}`}>
                      {formData.body || 'Your message shows here.'}
                    </div>
                    {formData.image && (
                      <img
                        key={formData.image}
                        className="nt-notif-image"
                        src={formData.image}
                        alt=""
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    )}
                  </div>
                </div>
                <dl className="cz-kv nt-preview-kv">
                  <dt>To</dt>
                  <dd>
                    {activeTab === 'topic'
                      ? 'All customers'
                      : `${selectedCustomers.length} selected customer${selectedCustomers.length !== 1 ? 's' : ''}`}
                  </dd>
                  <dt>Opens</dt>
                  <dd>{routeLabel}</dd>
                </dl>
              </div>
            </section>

            {result && (
              <section className="cz-card nt-result-card" role="status">
                <div className={`cz-alert tone-${resultTone} nt-result-alert`}>
                  {!result.success ? <XCircle /> : result.warning ? <AlertTriangle /> : <CheckCircle />}
                  <div>
                    <div>
                      {result.success
                        ? (result.warning ? 'Saved to inbox — no push delivered' : 'Notification sent')
                        : 'Failed to send notification'}
                    </div>
                    {result.message && <div className="nt-result-msg">{result.message}</div>}
                  </div>
                </div>

                {result.success && result.details && (
                  <dl className="cz-kv nt-result-kv">
                    <dt>Recipients</dt>
                    <dd>{result.details.requestedCustomers || result.details.recipients || 'All subscribers'}</dd>
                    {result.details.savedToInbox !== undefined && (
                      <>
                        <dt>Saved to inbox</dt>
                        <dd className="cz-num">{result.details.savedToInbox}</dd>
                      </>
                    )}
                    {result.details.pushDelivered !== undefined && (
                      <>
                        <dt>Push delivered</dt>
                        <dd className="cz-num">{result.details.pushDelivered}</dd>
                      </>
                    )}
                    {Number(result.details.expiredTokensRemoved) > 0 && (
                      <>
                        <dt>Expired tokens removed</dt>
                        <dd className="cz-num">{result.details.expiredTokensRemoved}</dd>
                      </>
                    )}
                    {result.details.messageId && (
                      <>
                        <dt>Message ID</dt>
                        <dd className="cz-mono">{result.details.messageId}</dd>
                      </>
                    )}
                  </dl>
                )}

                {!result.success && result.error && (
                  <dl className="cz-kv nt-result-kv">
                    <dt>Error details</dt>
                    <dd className="cz-mono">{result.error}</dd>
                  </dl>
                )}
              </section>
            )}
          </aside>
        </div>
      </div>
    </Layout>
  );
};

export default Notifications;
