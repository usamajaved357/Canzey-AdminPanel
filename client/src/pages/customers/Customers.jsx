import React, { useEffect, useState } from 'react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import { Search, Plus, Users } from 'lucide-react';
import { API_ENDPOINTS, getAuthHeaders, API_BASE_URL } from '../../config/api';
import { IRAQ_TZ } from '../../utils/time';
import CustomerModal from './components/CustomerModal';
import './Customers.css';

const Customers = () => {
  const [customers, setCustomers] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchCustomers();
  }, []);

  useEffect(() => {
    applyFilters(customers, searchTerm, statusFilter);
  }, [customers, searchTerm, statusFilter]);

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const res = await fetch(API_ENDPOINTS.ADMIN.CUSTOMERS, {
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        console.error('Failed to fetch customers');
        setCustomers([]);
        setFiltered([]);
        return;
      }

      const data = await res.json();
      const list = data.customers || [];
      setCustomers(list);
    } catch (err) {
      console.error('Error fetching customers:', err);
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (list, search, status) => {
    let result = list;

    if (status !== 'all') {
      result = result.filter(c => c.status === status);
    }

    if (search) {
      const lower = search.toLowerCase();
      result = result.filter(c =>
        c.first_name?.toLowerCase().includes(lower) ||
        c.last_name?.toLowerCase().includes(lower) ||
        c.email?.toLowerCase().includes(lower)
      );
    }

    setFiltered(result);
  };

  const handleViewDetails = (customer) => {
    setSelectedCustomer(customer);
    setShowModal(true);
  };

  const handleAddCustomer = () => {
    setSelectedCustomer(null); // Null means create mode
    setShowModal(true);
  };

  const handleCreateCustomer = (newCustomer) => {
    setCustomers(prev => [newCustomer, ...prev]);
  };

  const handleUpdateCustomer = (updatedCustomer) => {
    setCustomers(prev => prev.map(c => c.id === updatedCustomer.id ? updatedCustomer : c));
  };

  const isFiltering = Boolean(searchTerm) || statusFilter !== 'all';
  const subtitle = loading
    ? 'Customer accounts from the app.'
    : isFiltering
      ? `${filtered.length} of ${customers.length} customers match.`
      : `${customers.length} customer accounts from the app.`;

  const formatJoined = (value) =>
    value
      ? new Date(value).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric' })
      : '—';

  return (
    <Layout>
      <div className="cz-page customers-page">
        <PageHeader
          title="Customers"
          subtitle={subtitle}
          actions={
            <button type="button" className="cz-btn cz-btn-primary" onClick={handleAddCustomer}>
              <Plus /> Add customer
            </button>
          }
        />

        <section className="cz-card">
          <div className="cz-toolbar">
            <div className="cz-input-icon cz-grow">
              <Search />
              <input
                type="text"
                className="cz-input"
                placeholder="Search by name or email"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search customers"
              />
            </div>
            <select
              className="cz-select customers-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {loading ? (
            <div className="cz-loading"><span className="cz-spinner" /> Loading customers</div>
          ) : filtered.length === 0 ? (
            <div className="cz-empty">
              <Users />
              <span className="cz-empty-title">No customers found</span>
              {isFiltering ? 'Try a different search or status.' : 'Customers who sign up in the app appear here.'}
            </div>
          ) : (
            <div className="cz-table-wrap">
              <table className="cz-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Status</th>
                    <th>Joined</th>
                    <th className="actions"><span className="customers-sr">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((customer) => {
                    const imgUrl = customer.profile_url
                      ? (customer.profile_url.startsWith('http') ? customer.profile_url : `${API_BASE_URL}${customer.profile_url}`)
                      : null;
                    console.log(`[Customer ${customer.id}] profile_url:`, customer.profile_url, '-> Full URL:', imgUrl);
                    return (
                      <tr key={customer.id} className="is-clickable" onClick={() => handleViewDetails(customer)}>
                        <td>
                          <div className="cz-cell-media">
                            <span className="cz-avatar customers-avatar">
                              {customer.first_name?.[0]}{customer.last_name?.[0]}
                              {imgUrl && (
                                <img
                                  src={imgUrl}
                                  alt={customer.first_name}
                                  onError={(e) => console.error(`[Customer ${customer.id}] Image failed to load:`, imgUrl)}
                                />
                              )}
                            </span>
                            <div>
                              <div className="cz-cell-main">{customer.first_name} {customer.last_name}</div>
                              <div className="cz-cell-sub">{customer.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="cz-num">{customer.phone_number || '—'}</td>
                        <td><StatusBadge status={customer.status} /></td>
                        <td className="cz-num">{formatJoined(customer.created_at)}</td>
                        <td className="actions">
                          <button
                            type="button"
                            className="cz-btn cz-btn-secondary cz-btn-sm"
                            onClick={(e) => { e.stopPropagation(); handleViewDetails(customer); }}
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {showModal && (
          <CustomerModal
            customer={selectedCustomer}
            onClose={() => setShowModal(false)}
            onUpdate={handleUpdateCustomer}
            onCreate={handleCreateCustomer}
          />
        )}
      </div>
    </Layout>
  );
};

export default Customers;
