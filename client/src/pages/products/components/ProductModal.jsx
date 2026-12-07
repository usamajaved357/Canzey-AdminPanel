import React, { useState } from 'react';
import { X, Trash2, Trophy, ChevronDown, Check, Lock, ImagePlus } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import StatusBadge from '../../../components/ui/StatusBadge';
import { getImageUrl } from '../../../config/api';
import './ProductModal.css';
import { toIraqInputValue } from '../../../utils/time';

// Predefined options
const PREDEFINED_COLORS = [
  { name: 'Black', code: '#000000' },
  { name: 'White', code: '#FFFFFF' },
  { name: 'Red', code: '#EF4444' },
  { name: 'Blue', code: '#3B82F6' },
  { name: 'Navy', code: '#1E3A5F' },
  { name: 'Green', code: '#22C55E' },
  { name: 'Yellow', code: '#EAB308' },
  { name: 'Orange', code: '#F97316' },
  { name: 'Pink', code: '#F5D6D1' },
  { name: 'Purple', code: '#EA948A' },
  { name: 'Gray', code: '#6B7280' },
  { name: 'Brown', code: '#92400E' },
  { name: 'Beige', code: '#D4A574' },
  { name: 'Maroon', code: '#7F1D1D' },
  { name: 'Teal', code: '#14B8A6' },
];

const PREDEFINED_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

const PREDEFINED_TAGS = [
  'New Arrival',
  'Summer',
  'Winter',
  'Spring',
  'Fall',
  'Best Seller',
  'Trending',
  'Sale',
  'Limited Edition',
  'Exclusive',
];

const ProductModal = ({
  show,
  onClose,
  onSubmit,
  formData,
  onInputChange,
  existingImages,
  imagePreviews,
  selectedImages,
  onImageChange,
  onRemoveExistingImage,
  onRemoveNewImage,
  loading,
  isEditing,
  isLocked = false,   // ← read-only mode for past/completed draws
  onDelete,
  onAddColor,
  onRemoveColor,
  onAddSize,
  onRemoveSize,
  campaigns = [],
  allProducts = [],       // ← full products list to detect taken prizes
  editingProductId = null // ← id of product being edited (null when creating)
}) => {
  // The backend accepts a draw date only once a saved product's allocation is sold out.
  const remainingRaw = formData.tickets_remaining;
  const drawDateOpen = Boolean(isEditing) && remainingRaw !== '' && remainingRaw !== null &&
    remainingRaw !== undefined && Number(remainingRaw) <= 0;
  const [newColorName, setNewColorName] = useState('');
  const [newColorCode, setNewColorCode] = useState('#000000');
  const [newSize, setNewSize] = useState('');
  const [showPrizeDropdown, setShowPrizeDropdown] = useState(false);

  // Compute set of campaign IDs already linked to OTHER products
  // (exclude the product currently being edited so it can keep/change its own prize)
  const takenCampaignIds = new Set(
    allProducts
      .filter(p => p.campaign_id && p.id !== editingProductId)
      .map(p => p.campaign_id)
  );

  // Filter campaigns: hide taken ones from the dropdown (unless it's the currently selected one)
  const availableCampaigns = campaigns.filter(
    c => c.status === 'active' && !takenCampaignIds.has(c.id)
  );

  // Get selected prize details
  const getSelectedPrize = () => {
    if (!formData.campaign_id) return null;
    return campaigns.find(c => c.id === parseInt(formData.campaign_id));
  };

  const handlePrizeSelect = (campaignId) => {
    onInputChange({ target: { name: 'campaign_id', value: campaignId } });
    setShowPrizeDropdown(false);
  };

  // Check if color is already added
  const isColorAdded = (colorName) => {
    return formData.colors?.some(c => c.name === colorName);
  };

  // Check if size is already added
  const isSizeAdded = (size) => {
    return formData.sizes?.some(s => (typeof s === 'string' ? s : s.size) === size);
  };

  // Get current tags as array
  const getCurrentTags = () => {
    if (!formData.tags) return [];
    if (Array.isArray(formData.tags)) return formData.tags;
    return formData.tags.split(',').map(t => t.trim()).filter(t => t);
  };

  // Check if tag is already added
  const isTagAdded = (tag) => {
    return getCurrentTags().includes(tag);
  };

  // Toggle tag
  const toggleTag = (tag) => {
    const currentTags = getCurrentTags();
    let newTags;
    if (currentTags.includes(tag)) {
      newTags = currentTags.filter(t => t !== tag);
    } else {
      newTags = [...currentTags, tag];
    }
    onInputChange({
      target: { name: 'tags', value: newTags.join(',') }
    });
  };

  // Toggle predefined color (add or remove)
  const togglePredefinedColor = (color) => {
    const index = formData.colors?.findIndex(c => c.name === color.name);
    if (index >= 0) {
      onRemoveColor(index);
    } else {
      onAddColor({ name: color.name, code: color.code, stock_quantity: 0 });
    }
  };

  // Toggle predefined size (add or remove)
  const togglePredefinedSize = (size) => {
    const index = formData.sizes?.findIndex(s => (typeof s === 'string' ? s : s.size) === size);
    if (index >= 0) {
      onRemoveSize(index);
    } else {
      onAddSize({ size: size, stock_quantity: 0 });
    }
  };

  const handleAddColorClick = () => {
    if (newColorName && newColorCode) {
      onAddColor({ name: newColorName, code: newColorCode });
      setNewColorName('');
      setNewColorCode('#000000');
    }
  };

  const handleAddSizeClick = () => {
    if (newSize) {
      onAddSize(newSize);
      setNewSize('');
    }
  };

  if (!show) return null;

  const selectedPrize = getSelectedPrize();
  const imagesLeft = 10 - existingImages.length - selectedImages.length;

  const title = isLocked ? (
    <span className="pm-title">View product <StatusBadge tone="amber" icon={Lock} label="Draw completed, read only" /></span>
  ) : (
    isEditing ? 'Edit product' : 'Create product'
  );

  const footer = (
    <>
      {/* Delete button — hidden when locked */}
      {isEditing && !isLocked && (
        <button type="button" className="cz-btn cz-btn-danger pm-delete" onClick={onDelete}>
          <Trash2 /> Delete product
        </button>
      )}
      <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>
        {isLocked ? 'Close' : 'Cancel'}
      </button>
      {/* Save button — hidden when locked */}
      {!isLocked && (
        <button type="submit" form="product-form" className="cz-btn cz-btn-primary" disabled={loading}>
          {loading ? 'Saving…' : (isEditing ? 'Save changes' : 'Create product')}
        </button>
      )}
    </>
  );

  return (
    <Modal title={title} onClose={onClose} footer={footer} size="wide">
      <form id="product-form" onSubmit={isLocked ? (e) => e.preventDefault() : onSubmit} className="pm-form">
        {isLocked && (
          <div className="cz-alert tone-amber">
            <Lock />
            This draw has been completed or its date has passed. Editing and deletion are disabled.
          </div>
        )}

        {/* ── Details ── */}
        <section className="pm-section">
          <h3 className="pm-section-title">Details</h3>
          <div className="cz-form-grid">
            <div className="cz-field span-2">
              <label className="cz-label" htmlFor="pm-name">Product name<span className="req">*</span></label>
              <input className="cz-input" id="pm-name" type="text" name="name" value={formData.name} onChange={onInputChange} required disabled={isLocked} />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-sku">SKU</label>
              <input className="cz-input" id="pm-sku" type="text" name="sku" value={formData.sku} onChange={onInputChange} disabled={isLocked} />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-slug">Slug</label>
              <input className="cz-input" id="pm-slug" type="text" name="slug" value={formData.slug} onChange={onInputChange} disabled={isLocked} />
            </div>
            <div className="cz-field span-2">
              <label className="cz-label" htmlFor="pm-description">Description</label>
              <textarea className="cz-textarea" id="pm-description" name="description" value={formData.description} onChange={onInputChange} rows="3" disabled={isLocked} />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-category">Category</label>
              <select className="cz-select" id="pm-category" name="category" value={formData.category || ''} onChange={onInputChange} disabled={isLocked}>
                <option value="">Select category</option>
                <option value="Electronics">Electronics</option>
                <option value="Clothing">Clothing</option>
                <option value="Home & Garden">Home & Garden</option>
                <option value="Sports & Outdoors">Sports & Outdoors</option>
                <option value="Books">Books</option>
                <option value="Toys & Games">Toys & Games</option>
                <option value="Health & Beauty">Health & Beauty</option>
                <option value="Food & Beverages">Food & Beverages</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-sub-category">Sub-category</label>
              <select className="cz-select" id="pm-sub-category" name="sub_category" value={formData.sub_category || ''} onChange={onInputChange} disabled={isLocked}>
                <option value="">Select sub-category</option>
                <optgroup label="Clothing">
                  <option value="T-Shirts">T-Shirts</option>
                  <option value="Shirts">Shirts</option>
                  <option value="Jeans">Jeans</option>
                  <option value="Trousers">Trousers</option>
                  <option value="Dresses">Dresses</option>
                  <option value="Skirts">Skirts</option>
                  <option value="Jackets">Jackets</option>
                  <option value="Sweaters">Sweaters</option>
                  <option value="Shoes">Shoes</option>
                  <option value="Accessories">Accessories</option>
                </optgroup>
                <optgroup label="Electronics">
                  <option value="Smartphones">Smartphones</option>
                  <option value="Laptops">Laptops</option>
                  <option value="Tablets">Tablets</option>
                  <option value="Headphones">Headphones</option>
                  <option value="Cameras">Cameras</option>
                  <option value="Smart Watches">Smart Watches</option>
                </optgroup>
                <optgroup label="Home & Garden">
                  <option value="Furniture">Furniture</option>
                  <option value="Decor">Decor</option>
                  <option value="Kitchen">Kitchen</option>
                  <option value="Bedding">Bedding</option>
                  <option value="Garden Tools">Garden Tools</option>
                </optgroup>
                <optgroup label="Sports">
                  <option value="Gym Equipment">Gym Equipment</option>
                  <option value="Outdoor Gear">Outdoor Gear</option>
                  <option value="Sports Apparel">Sports Apparel</option>
                </optgroup>
                <optgroup label="Other">
                  <option value="Books">Books</option>
                  <option value="Toys">Toys</option>
                  <option value="Beauty">Beauty</option>
                  <option value="Food">Food</option>
                  <option value="Other">Other</option>
                </optgroup>
              </select>
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-for">For</label>
              <select className="cz-select" id="pm-for" name="for_gender" value={formData.for_gender || ''} onChange={onInputChange} disabled={isLocked}>
                <option value="">Select</option>
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Kids">Kids</option>
                <option value="Unisex">Unisex</option>
              </select>
            </div>
            <div className="cz-field">
              <span className="cz-label">Customisation</span>
              <div>
                <button
                  type="button"
                  className={`pm-opt${formData.is_customized ? ' is-selected' : ''}`}
                  aria-pressed={!!formData.is_customized}
                  onClick={() => !isLocked && onInputChange({
                    target: {
                      name: 'is_customized',
                      value: !formData.is_customized
                    }
                  })}
                  disabled={isLocked}
                >
                  {formData.is_customized ? <><Check /> Customisable</> : 'Not customisable'}
                </button>
              </div>
            </div>
            <div className="cz-field span-2">
              <span className="cz-label">Tags</span>
              <div className="pm-options">
                {PREDEFINED_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`pm-opt${isTagAdded(tag) ? ' is-selected' : ''}`}
                    aria-pressed={isTagAdded(tag)}
                    onClick={() => !isLocked && toggleTag(tag)}
                    disabled={isLocked}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Pricing & stock ── */}
        <section className="pm-section">
          <h3 className="pm-section-title">Pricing & stock</h3>
          <div className="cz-form-grid">
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-price">Price (IQD)<span className="req">*</span></label>
              <input className="cz-input" id="pm-price" type="number" name="price" value={formData.price} onChange={onInputChange} step="0.01" required disabled={isLocked} />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-sale-price">Sale price (IQD)</label>
              <input className="cz-input" id="pm-sale-price" type="number" name="sale_price" value={formData.sale_price} onChange={onInputChange} step="0.01" disabled={isLocked} />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-stock">Stock quantity</label>
              <input className="cz-input" id="pm-stock" type="number" name="stock_quantity" value={formData.stock_quantity} onChange={onInputChange} disabled={isLocked} />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pm-status">Status</label>
              <select className="cz-select" id="pm-status" name="status" value={formData.status} onChange={onInputChange} disabled={isLocked}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>
        </section>

        {/* ── Colours & sizes ── */}
        <section className="pm-section">
          <h3 className="pm-section-title">Colours & sizes</h3>
          <div className="cz-stack pm-tight">
            <div className="cz-field">
              <span className="cz-label">Colours</span>
              <div className="pm-options">
                {PREDEFINED_COLORS.map((color) => (
                  <button
                    key={color.name}
                    type="button"
                    className={`pm-opt${isColorAdded(color.name) ? ' is-selected' : ''}`}
                    aria-pressed={isColorAdded(color.name)}
                    onClick={() => !isLocked && togglePredefinedColor(color)}
                    title={color.name}
                    disabled={isLocked}
                  >
                    <span className="cz-swatch" style={{ backgroundColor: color.code }} />
                    {color.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="cz-field">
              <span className="cz-label">Sizes</span>
              <div className="pm-options">
                {PREDEFINED_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`pm-opt pm-opt-size${isSizeAdded(size) ? ' is-selected' : ''}`}
                    aria-pressed={isSizeAdded(size)}
                    onClick={() => !isLocked && togglePredefinedSize(size)}
                    disabled={isLocked}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Images ── */}
        <section className="pm-section">
          <h3 className="pm-section-title">Images <span className="cz-muted">(up to 10)</span></h3>
          {(existingImages.length > 0 || imagePreviews.length > 0) && (
            <div className="pm-image-grid">
              {existingImages.map((imageUrl, index) => (
                <div key={`existing-${index}`} className="cz-media-tile pm-image-item">
                  <img src={getImageUrl(imageUrl)} alt={`Existing ${index + 1}`} />
                  {!isLocked && (
                    <button type="button" className="pm-image-remove" onClick={() => onRemoveExistingImage(index)} aria-label="Remove image" title="Remove image">
                      <X />
                    </button>
                  )}
                </div>
              ))}
              {imagePreviews.map((preview, index) => (
                <div key={`new-${index}`} className="cz-media-tile pm-image-item">
                  <img src={preview} alt={`Preview ${index + 1}`} />
                  <span className="pm-image-tag">New</span>
                  {!isLocked && (
                    <button type="button" className="pm-image-remove" onClick={() => onRemoveNewImage(index)} aria-label="Remove image" title="Remove image">
                      <X />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="pm-file">
            <input
              type="file"
              id="image-upload"
              accept="image/*"
              multiple
              onChange={onImageChange}
              className="pm-file-input"
              disabled={isLocked}
            />
            <label htmlFor="image-upload" className={`cz-btn cz-btn-secondary cz-btn-sm${isLocked ? ' is-disabled' : ''}`}>
              <ImagePlus /> Choose images
            </label>
            <span className="cz-hint">You can select up to {imagesLeft} more images</span>
          </div>
        </section>

        {/* ── Prize link ── */}
        <section className="pm-section">
          <h3 className="pm-section-title">Prize link</h3>
          <div className="cz-field">
            <span className="cz-label">Linked prize</span>
            <div className="pm-prize">
              <button
                type="button"
                className="cz-input pm-prize-trigger"
                onClick={() => !isLocked && setShowPrizeDropdown(!showPrizeDropdown)}
                disabled={isLocked}
                aria-expanded={showPrizeDropdown}
              >
                {selectedPrize ? (
                  <span className="pm-prize-row">
                    {selectedPrize.image_url ? (
                      <img src={getImageUrl(selectedPrize.image_url)} alt={selectedPrize.title} className="pm-prize-thumb" />
                    ) : (
                      <span className="pm-prize-thumb"><Trophy /></span>
                    )}
                    <span className="pm-prize-name">{selectedPrize.title}</span>
                  </span>
                ) : (
                  <span className="pm-prize-row cz-muted">
                    <Trophy className="pm-prize-icon" />
                    <span>Select a prize (optional)</span>
                  </span>
                )}
                <ChevronDown className={`pm-prize-chevron${showPrizeDropdown ? ' is-open' : ''}`} />
              </button>

              {showPrizeDropdown && (
                <div className="pm-prize-list" role="listbox">
                  <button
                    type="button"
                    role="option"
                    aria-selected={!formData.campaign_id}
                    className={`pm-prize-option${!formData.campaign_id ? ' is-selected' : ''}`}
                    onClick={() => handlePrizeSelect('')}
                  >
                    <span className="pm-prize-thumb"><X /></span>
                    <span className="pm-prize-name">No prize (not linked)</span>
                  </button>

                  {/* All active prizes — taken ones are shown but disabled with a badge */}
                  {campaigns.filter(c => c.status === 'active').map((campaign) => {
                    const isTaken = takenCampaignIds.has(campaign.id);
                    return (
                      <button
                        type="button"
                        role="option"
                        key={campaign.id}
                        aria-selected={formData.campaign_id == campaign.id}
                        aria-disabled={isTaken}
                        className={`pm-prize-option${formData.campaign_id == campaign.id ? ' is-selected' : ''}${isTaken ? ' is-taken' : ''}`}
                        onClick={() => !isTaken && handlePrizeSelect(campaign.id)}
                        title={isTaken ? 'This prize is already linked to another product' : ''}
                      >
                        {campaign.image_url ? (
                          <img src={getImageUrl(campaign.image_url)} alt={campaign.title} className="pm-prize-thumb" />
                        ) : (
                          <span className="pm-prize-thumb"><Trophy /></span>
                        )}
                        <span className="pm-prize-name">{campaign.title}</span>
                        {isTaken && <StatusBadge tone="grey" label="Already linked" noDot />}
                      </button>
                    );
                  })}

                  {campaigns.filter(c => c.status === 'active').length === 0 && (
                    <div className="pm-prize-none">No active prizes available</div>
                  )}
                </div>
              )}
            </div>
            <p className="cz-hint">Link this product to a prize. One product can only be linked to one prize.</p>
          </div>

          {formData.campaign_id && (
            <div className="pm-allocation">
              <div className="pm-grid-3">
                <div className="cz-field">
                  <label className="cz-label" htmlFor="tickets_required">T-shirts allocated</label>
                  <input
                    className="cz-input"
                    type="number"
                    id="tickets_required"
                    name="tickets_required"
                    value={formData.tickets_required || ''}
                    onChange={onInputChange}
                    placeholder="e.g. 100"
                    min="1"
                    disabled={isLocked}
                  />
                  <span className="cz-hint">One campaign = one T-shirt. Sales stop when this number is sold.</span>
                </div>
                <div className="cz-field">
                  <label className="cz-label" htmlFor="countdown_start_tickets">Countdown starts after</label>
                  <input
                    className="cz-input"
                    type="number"
                    id="countdown_start_tickets"
                    name="countdown_start_tickets"
                    value={formData.countdown_start_tickets || ''}
                    onChange={onInputChange}
                    placeholder="e.g. 80"
                    min="0"
                    disabled={isLocked}
                  />
                  <span className="cz-hint">Show the countdown after this many T-shirts are sold.</span>
                </div>
                <div className="cz-field">
                  <label className="cz-label" htmlFor="draw_date">Draw date and time (Iraq time)</label>
                  <input
                    className="cz-input"
                    type="datetime-local"
                    id="draw_date"
                    name="draw_date"
                    value={toIraqInputValue(formData.draw_date)}
                    onChange={onInputChange}
                    disabled={isLocked || !drawDateOpen}
                  />
                  <span className="cz-hint">
                    {!isEditing
                      ? 'Set after the product is saved and its allocation sells out.'
                      : drawDateOpen
                        ? 'Set the draw date now that the allocation is sold out.'
                        : 'Available after this campaign sells out.'}
                  </span>
                </div>
              </div>
              <div className="pm-preview">
                <span className="cz-muted">Preview:</span>{' '}
                <strong>
                  {formData.tickets_required ?
                    `${formData.tickets_required} T-shirts allocated` :
                    'Set the T-shirt allocation above'
                  }
                </strong>
              </div>
            </div>
          )}
        </section>
      </form>
    </Modal>
  );
};

export default ProductModal;
