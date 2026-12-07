import React, { useState, useEffect } from 'react';
import { Save, User, Upload } from 'lucide-react';
import { API_ENDPOINTS, getJsonHeaders } from '../../../config/api';
import Modal from '../../../components/ui/Modal';
import StatusBadge from '../../../components/ui/StatusBadge';

const CustomerModal = ({ customer, onClose, onUpdate, onCreate }) => {
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    password: '', // Only for create
    profile_url: '',
    status: 'active'
  });

  const isCreateMode = !customer;

  useEffect(() => {
    if (customer) {
      setFormData({
        first_name: customer.first_name || '',
        last_name: customer.last_name || '',
        email: customer.email || '',
        phone_number: customer.phone_number || '',
        password: '', 
        profile_url: customer.profile_url || '',
        status: customer.status || 'active'
      });
    } else {
      // Reset for create mode
      setFormData({
        first_name: '',
        last_name: '',
        email: '',
        phone_number: '',
        password: '',
        profile_url: '',
        status: 'active'
      });
    }
  }, [customer]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Create preview for both modes
    const previewUrl = URL.createObjectURL(file);
    setAvatarPreview(previewUrl);

    if (isCreateMode) {
      // Store file for upload after customer creation
      setAvatarFile(file);
      return;
    }

    // Edit mode: upload immediately
    if (!customer) return;

    try {
      setUploadingAvatar(true);
      const formDataUpload = new FormData();
      formDataUpload.append('avatar', file);

      const response = await fetch(API_ENDPOINTS.ADMIN.CUSTOMER_AVATAR(customer.id), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: formDataUpload,
      });

      const data = await response.json();
      if (data.success && data.customer) {
        setFormData(prev => ({ ...prev, profile_url: data.customer.profile_url || '' }));
        onUpdate && onUpdate(data.customer);
      } else {
        alert(data.message || 'Failed to upload avatar');
      }
    } catch (err) {
      console.error('Error uploading avatar:', err);
      alert('Error uploading avatar');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  // Upload avatar for newly created customer
  const uploadAvatarForCustomer = async (customerId) => {
    if (!avatarFile) return;

    try {
      const formDataUpload = new FormData();
      formDataUpload.append('avatar', avatarFile);

      const response = await fetch(API_ENDPOINTS.ADMIN.CUSTOMER_AVATAR(customerId), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: formDataUpload,
      });

      const data = await response.json();
      return data.success ? data.customer : null;
    } catch (err) {
      console.error('Error uploading avatar for new customer:', err);
      return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      let url, method, body;

      if (isCreateMode) {
        url = API_ENDPOINTS.ADMIN.ADD_CUSTOMER;
        method = 'POST';
        body = JSON.stringify(formData);
      } else {
        url = API_ENDPOINTS.ADMIN.UPDATE_CUSTOMER(customer.id);
        method = 'PUT';
        // Don't send password on update for now
        const { password, ...updateData } = formData;
        body = JSON.stringify(updateData);
      }

      const response = await fetch(url, {
        method,
        headers: getJsonHeaders(),
        body
      });

      const data = await response.json();

      if (data.success) {
        let finalCustomer = data.customer;
        
        if (isCreateMode && avatarFile) {
          // Upload avatar for newly created customer
          const updatedCustomer = await uploadAvatarForCustomer(data.customer.id);
          if (updatedCustomer) {
            finalCustomer = updatedCustomer;
          }
        }
        
        if (isCreateMode) {
          onCreate(finalCustomer);
        } else {
          onUpdate(finalCustomer);
        }
        onClose();
      } else {
        alert(data.message || 'Failed to save customer');
      }
    } catch (error) {
      console.error('Error saving customer:', error);
      alert('Error saving customer');
    } finally {
      setLoading(false);
    }
  };

  const toggleStatus = async () => {
    if (isCreateMode) {
        setFormData(prev => ({ ...prev, status: prev.status === 'active' ? 'inactive' : 'active' }));
        return;
    }

    const newStatus = formData.status === 'active' ? 'inactive' : 'active';
    // Optimistic update
    setFormData(prev => ({ ...prev, status: newStatus }));

    try {
      const response = await fetch(API_ENDPOINTS.ADMIN.UPDATE_CUSTOMER_STATUS(customer.id), {
        method: 'PATCH',
        headers: getJsonHeaders(),
        body: JSON.stringify({ status: newStatus })
      });

      const data = await response.json();
      if (!data.success) {
        // Revert on failure
        setFormData(prev => ({ ...prev, status: formData.status }));
        alert(data.message || 'Failed to update status');
      } else {
        // Notify parent of update
        onUpdate({ ...customer, ...formData, status: newStatus });
      }
    } catch (error) {
      console.error('Error updating status:', error);
      setFormData(prev => ({ ...prev, status: formData.status }));
      alert('Error updating status');
    }
  };

  // Render logic changes for create mode
  // if (!customer && !isCreateMode) return null; // handled by parent

  const statusControl = (
    <div className="cm-status">
      <StatusBadge status={formData.status} />
      <button
        type="button"
        className="cz-btn cz-btn-secondary cz-btn-sm"
        onClick={toggleStatus}
      >
        {formData.status === 'active' ? 'Deactivate' : 'Activate'}
      </button>
    </div>
  );

  return (
    <Modal
      title={isCreateMode ? 'Add customer' : 'Customer details'}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="customer-form" className="cz-btn cz-btn-primary" disabled={loading}>
            <Save />
            {loading ? 'Saving...' : (isCreateMode ? 'Create customer' : 'Save changes')}
          </button>
        </>
      }
    >
      {!isCreateMode && (
        <div className="cm-head">
          <span className="cz-avatar">
            {customer.profile_url ? (
              <img src={customer.profile_url} alt={customer.first_name} />
            ) : (
              <>{customer.first_name?.[0]}{customer.last_name?.[0]}</>
            )}
          </span>
          <div className="cm-head-main">
            <div className="cz-cell-main">{customer.first_name} {customer.last_name}</div>
            <div className="cz-cell-sub">{customer.email}</div>
          </div>
          {statusControl}
        </div>
      )}

      <form id="customer-form" onSubmit={handleSubmit} className="cz-form-grid">
        <div className="cz-field">
          <label className="cz-label" htmlFor="cm-first-name">First name</label>
          <input
            id="cm-first-name"
            className="cz-input"
            type="text"
            name="first_name"
            value={formData.first_name}
            onChange={handleChange}
            required
          />
        </div>
        <div className="cz-field">
          <label className="cz-label" htmlFor="cm-last-name">Last name</label>
          <input
            id="cm-last-name"
            className="cz-input"
            type="text"
            name="last_name"
            value={formData.last_name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="cm-email">Email</label>
          <input
            id="cm-email"
            className="cz-input"
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            disabled={!isCreateMode}
            required
          />
          {!isCreateMode && <span className="cz-hint">Email cannot be changed.</span>}
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="cm-phone">Phone</label>
          <input
            id="cm-phone"
            className="cz-input"
            type="tel"
            name="phone_number"
            value={formData.phone_number}
            onChange={handleChange}
            placeholder={isCreateMode ? "+1234567890" : "Not provided"}
          />
        </div>

        {isCreateMode && (
          <div className="cz-field">
            <label className="cz-label" htmlFor="cm-password">Password</label>
            <input
              id="cm-password"
              className="cz-input"
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
              placeholder="Min. 6 characters"
              minLength={6}
            />
            <span className="cz-hint">Required for Firebase login.</span>
          </div>
        )}

        {isCreateMode && (
          <div className="cz-field">
            <span className="cz-label">Status</span>
            {statusControl}
          </div>
        )}

        {!isCreateMode && (
          <div className="cz-field span-2">
            <label className="cz-label" htmlFor="cm-fcm">FCM token</label>
            <input
              id="cm-fcm"
              className="cz-input cz-mono"
              type="text"
              value={customer?.fcm_token || ''}
              disabled
              placeholder="No FCM token"
            />
            <span className="cz-hint">Stored from the mobile app for push notifications.</span>
          </div>
        )}

        <div className="cz-field span-2">
          <span className="cz-label">Profile image</span>
          <div className="cm-upload">
            {(avatarPreview || formData.profile_url) ? (
              <img
                src={avatarPreview || (formData.profile_url.startsWith('http') ? formData.profile_url : `${window.location.origin}${formData.profile_url}`)}
                alt="Profile preview"
                className="cz-thumb cz-thumb-lg"
              />
            ) : (
              <span className="cz-thumb cz-thumb-lg">
                <User />
              </span>
            )}
            <label className={`cz-btn cz-btn-secondary cz-btn-sm${uploadingAvatar ? ' is-disabled' : ''}`}>
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                disabled={uploadingAvatar}
                className="cm-file"
              />
              <Upload />
              {uploadingAvatar ? 'Uploading...' : (avatarPreview || formData.profile_url ? 'Change image' : 'Choose image')}
            </label>
            {(avatarPreview || formData.profile_url) && !uploadingAvatar && (
              <button
                type="button"
                className="cz-btn cz-btn-ghost cz-btn-sm"
                onClick={() => {
                  setAvatarPreview(null);
                  setAvatarFile(null);
                  if (!isCreateMode) {
                    setFormData(prev => ({ ...prev, profile_url: '' }));
                  }
                }}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default CustomerModal;
