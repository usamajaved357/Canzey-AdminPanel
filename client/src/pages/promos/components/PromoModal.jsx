import React from 'react';
import { Info } from 'lucide-react';
import Modal from '../../../components/ui/Modal';

const PromoModal = ({
  show,
  onClose,
  onSubmit,
  formData,
  onInputChange,
  loading,
  isEditing
}) => {
  if (!show) return null;

  return (
    <Modal
      title={isEditing ? 'Edit content' : 'Add content'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="pm-form" className="cz-btn cz-btn-primary" disabled={loading}>
            {loading ? 'Saving...' : (isEditing ? 'Save content' : 'Create content')}
          </button>
        </>
      }
    >
      <form id="pm-form" onSubmit={onSubmit} className="cz-form-grid">
        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="pm-key">Key name<span className="req">*</span></label>
          <input
            id="pm-key"
            type="text"
            name="key_name"
            className="cz-input cz-mono"
            value={formData.key_name}
            onChange={onInputChange}
            placeholder="e.g. home_welcome_banner"
            required
            disabled={isEditing}
          />
          <span className="cz-hint">
            Unique identifier for this content. Use lowercase with underscores.
            {isEditing && ' (Cannot be changed after creation)'}
          </span>
        </div>

        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="pm-title">Title<span className="req">*</span></label>
          <input
            id="pm-title"
            type="text"
            name="title"
            className="cz-input"
            value={formData.title}
            onChange={onInputChange}
            placeholder="e.g. Welcome offer"
            required
          />
        </div>

        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="pm-desc">Description</label>
          <textarea
            id="pm-desc"
            name="description"
            className="cz-textarea"
            value={formData.description}
            onChange={onInputChange}
            rows="4"
            placeholder="The promo text or content shown in the app"
          />
        </div>

        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="pm-link">Link</label>
          <input
            id="pm-link"
            type="text"
            name="link_url"
            className="cz-input cz-mono"
            value={formData.link_url}
            onChange={onInputChange}
            placeholder="/product/12 or https://canzey.com/..."
          />
          <span className="cz-hint">
            Where a tap goes: an app page (starts with /) or a web address. The app hides promo cards without a link.
          </span>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="pm-type">Content type<span className="req">*</span></label>
          <select
            id="pm-type"
            name="content_type"
            className="cz-select"
            value={formData.content_type}
            onChange={onInputChange}
            required
          >
            <option value="promo">Promo</option>
            <option value="ad">Ad</option>
            <option value="notification">Notification</option>
            <option value="banner">Banner</option>
            <option value="popup">Popup</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="pm-status">Status<span className="req">*</span></label>
          <select
            id="pm-status"
            name="status"
            className="cz-select"
            value={formData.status}
            onChange={onInputChange}
            required
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="pm-priority">Priority</label>
          <input
            id="pm-priority"
            type="number"
            name="priority"
            className="cz-input"
            value={formData.priority}
            onChange={onInputChange}
            min="0"
            placeholder="0"
          />
          <span className="cz-hint">Higher priority content appears first (0 = lowest).</span>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="pm-start">Start date</label>
          <input
            id="pm-start"
            type="datetime-local"
            name="start_date"
            className="cz-input"
            value={formData.start_date}
            onChange={onInputChange}
          />
          <span className="cz-hint">Optional. Iraq time.</span>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="pm-end">End date</label>
          <input
            id="pm-end"
            type="datetime-local"
            name="end_date"
            className="cz-input"
            value={formData.end_date}
            onChange={onInputChange}
          />
          <span className="cz-hint">Optional. Iraq time.</span>
        </div>

        <div className="cz-alert tone-blue span-2 pm-usage">
          <Info />
          <div>
            <div>How the app reads it</div>
            <code className="cz-mono">GET /api/content/key/{formData.key_name || 'your_key_name'}</code>
            <div className="pm-usage-sub">Or fetch all active content of this type:</div>
            <code className="cz-mono">GET /api/content/type/{formData.content_type}</code>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default PromoModal;
