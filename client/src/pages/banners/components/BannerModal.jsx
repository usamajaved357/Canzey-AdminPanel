import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import Modal from '../../../components/ui/Modal';

const BannerModal = ({ banner, formData, setFormData, onSave, onClose }) => {
  const [errors, setErrors] = useState({});

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData({
          ...formData,
          image: file,
          imagePreview: reader.result
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.title.trim()) newErrors.title = 'Title is required';
    if (!banner && !formData.image) newErrors.image = 'Image is required';
    if (!(Number(formData.width) >= 100)) newErrors.width = 'Width must be at least 100px';
    if (!(Number(formData.height) >= 100)) newErrors.height = 'Height must be at least 100px';
    if (!(Number(formData.priority) >= 0)) newErrors.priority = 'Priority must be 0 or higher';
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validateForm()) {
      onSave(formData);
    }
  };

  const inputClass = (field) => `cz-input${errors[field] ? ' bn-invalid' : ''}`;

  return (
    <Modal
      title={banner ? 'Edit banner' : 'Add banner'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="bn-form" className="cz-btn cz-btn-primary">
            {banner ? 'Save banner' : 'Create banner'}
          </button>
        </>
      }
    >
      <form id="bn-form" onSubmit={handleSubmit} className="cz-form-grid">
        {/* Title */}
        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="title">Title<span className="req">*</span></label>
          <input
            type="text"
            id="title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g. Big sale, New arrival"
            className={inputClass('title')}
          />
          {errors.title && <span className="cz-error-text">{errors.title}</span>}
        </div>

        {/* Image Upload */}
        <div className="cz-field span-2">
          <span className="cz-label">Image<span className="req">*</span></span>
          {formData.imagePreview ? (
            <div className="bn-preview">
              <img src={formData.imagePreview} alt="Preview" />
              <button
                type="button"
                className="cz-btn cz-btn-secondary cz-btn-sm"
                onClick={() => document.getElementById('imageInput').click()}
              >
                <Upload /> Change image
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`bn-upload${errors.image ? ' has-error' : ''}`}
              onClick={() => document.getElementById('imageInput').click()}
            >
              <Upload />
              Click to upload the banner image
              <span className="cz-hint">Recommended {formData.width}×{formData.height}px</span>
            </button>
          )}
          <input
            type="file"
            id="imageInput"
            accept="image/*"
            onChange={handleImageChange}
            style={{ display: 'none' }}
          />
          {errors.image && <span className="cz-error-text">{errors.image}</span>}
        </div>

        {/* Resolution Settings */}
        <div className="cz-field">
          <label className="cz-label" htmlFor="width">Width (px)<span className="req">*</span></label>
          <input
            type="number"
            id="width"
            value={formData.width}
            onChange={(e) => setFormData({ ...formData, width: parseInt(e.target.value) })}
            min="100"
            className={inputClass('width')}
          />
          {errors.width && <span className="cz-error-text">{errors.width}</span>}
        </div>
        <div className="cz-field">
          <label className="cz-label" htmlFor="height">Height (px)<span className="req">*</span></label>
          <input
            type="number"
            id="height"
            value={formData.height}
            onChange={(e) => setFormData({ ...formData, height: parseInt(e.target.value) })}
            min="100"
            className={inputClass('height')}
          />
          {errors.height && <span className="cz-error-text">{errors.height}</span>}
        </div>

        {/* Priority */}
        <div className="cz-field">
          <label className="cz-label" htmlFor="priority">Priority</label>
          <input
            type="number"
            id="priority"
            value={formData.priority}
            onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
            min="0"
            className={inputClass('priority')}
          />
          <span className="cz-hint">Higher number shows first.</span>
          {errors.priority && <span className="cz-error-text">{errors.priority}</span>}
        </div>

        {/* Active Status */}
        <div className="cz-field">
          <span className="cz-label">Status</span>
          <label className="cz-check" htmlFor="isActive" style={{ height: 40 }}>
            <input
              type="checkbox"
              id="isActive"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
            />
            {formData.is_active ? 'Active' : 'Inactive'}
          </label>
          <span className="cz-hint">Inactive banners are hidden in the app.</span>
        </div>

        {/* Link URL */}
        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="linkUrl">Link URL</label>
          <input
            type="url"
            id="linkUrl"
            value={formData.link_url}
            onChange={(e) => setFormData({ ...formData, link_url: e.target.value })}
            placeholder="https://example.com/promo"
            className="cz-input"
          />
          <span className="cz-hint">Optional. Where customers go when they tap the banner.</span>
        </div>
      </form>
    </Modal>
  );
};

export default BannerModal;
