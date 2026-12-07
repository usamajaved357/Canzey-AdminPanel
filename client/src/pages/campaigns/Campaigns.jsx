import React, { useState, useEffect } from 'react';
import Layout from '../../components/layout/Layout';
import CampaignDetailModal from '../../components/CampaignDetailModal/CampaignDetailModal';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import StatusBadge from '../../components/ui/StatusBadge';
import { Plus, Eye, X, Trophy, Calendar, ImagePlus } from 'lucide-react';
import { getImageUrl, API_BASE_URL } from '../../config/api';
import './Campaigns.css';
import { IRAQ_TZ, toIraqInputValue } from '../../utils/time';

const Campaigns = () => {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'featured',
    status: 'active',
    start_at: '',
    end_at: '',
    use_end_date: false
  });
  const [selectedImages, setSelectedImages] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [activeTab, setActiveTab] = useState('active');

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const fetchCampaigns = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/admin/campaigns`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setCampaigns(data.campaigns);
      } else {
        console.error('Failed to fetch campaigns');
      }
    } catch (error) {
      console.error('Error fetching campaigns:', error);
    } finally {
      setLoading(false);
    }
  };

  const campaignLifecycleOf = (c) => {
    if (c.lifecycle) return c.lifecycle;
    if (c.status === 'closed' || Number(c.winner_count) > 0) return 'ended';
    if (c.status === 'inactive') return 'inactive';
    if (c.shirts_remaining != null && Number(c.shirts_remaining) <= 0) return 'ready_to_draw';
    return 'active';
  };

  const filteredCampaigns = campaigns.filter(c => {
    const life = campaignLifecycleOf(c);
    if (activeTab === 'active') return life === 'active';
    if (activeTab === 'ready') return life === 'ready_to_draw';
    if (activeTab === 'ended') return life === 'ended';
    return true;
  });

  const counts = {
    all: campaigns.length,
    active: campaigns.filter(c => campaignLifecycleOf(c) === 'active').length,
    ready: campaigns.filter(c => campaignLifecycleOf(c) === 'ready_to_draw').length,
    ended: campaigns.filter(c => campaignLifecycleOf(c) === 'ended').length,
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    const totalImages = existingImages.length + selectedImages.length + files.length;
    
    if (totalImages > 5) {
      alert('Maximum 5 images allowed');
      return;
    }
    
    // Add new files
    setSelectedImages(prev => [...prev, ...files]);
    
    // Create previews
    const newPreviews = files.map(file => URL.createObjectURL(file));
    setImagePreviews(prev => [...prev, ...newPreviews]);
  };

  const removeNewImage = (index) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const removeExistingImage = (index) => {
    setExistingImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const token = localStorage.getItem('token');
      const url = editingCampaign 
        ? `${API_BASE_URL}/api/admin/campaigns/${editingCampaign.id}`
        : `${API_BASE_URL}/api/admin/campaigns`;
      
      const method = editingCampaign ? 'PUT' : 'POST';
      
      // Create FormData for file upload
      const formDataToSend = new FormData();
      formDataToSend.append('title', formData.title);
      formDataToSend.append('description', formData.description || '');
      formDataToSend.append('category', formData.category);
      formDataToSend.append('status', formData.status);
      formDataToSend.append('start_at', formData.start_at || '');
      formDataToSend.append('end_at', '');
      formDataToSend.append('use_end_date', false);
      
      // Add existing images if editing
      if (editingCampaign && existingImages.length > 0) {
        formDataToSend.append('existing_images', JSON.stringify(existingImages));
      }
      
      // Add new image files
      selectedImages.forEach(file => {
        formDataToSend.append('images', file);
      });
      
      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formDataToSend
      });

      if (response.ok) {
        await fetchCampaigns();
        setShowModal(false);
        setEditingCampaign(null);
        setFormData({
          title: '',
          description: '',
          category: 'featured',
          status: 'active',
          start_at: '',
          end_at: '',
          use_end_date: false
        });
        setSelectedImages([]);
        setImagePreviews([]);
        setExistingImages([]);
      } else {
        const error = await response.json();
        alert(`Error: ${error.message}`);
      }
    } catch (error) {
      console.error('Error saving campaign:', error);
      alert('Error saving campaign');
    }
  };

  const handleEdit = (campaign) => {
    setEditingCampaign(campaign);
    setFormData({
      title: campaign.title,
      description: campaign.description || '',
      category: campaign.category || 'featured',
      status: campaign.status,
      start_at: toIraqInputValue(campaign.start_at),
      end_at: toIraqInputValue(campaign.end_at),
      use_end_date: campaign.use_end_date !== 0 && campaign.use_end_date !== false
    });
    setSelectedImages([]);
    setImagePreviews([]);
    // Set existing images from campaign
    const existingImgUrls = campaign.images?.map(img => img.image_url) || (campaign.image_url ? [campaign.image_url] : []);
    setExistingImages(existingImgUrls);
    setShowModal(true);
  };

  const handleDelete = async (campaignId) => {
    if (!confirm('Are you sure you want to delete this prize?')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const send = (force) => fetch(`/api/admin/campaigns/${campaignId}${force ? '?force=1' : ''}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      let response = await send(false);

      if (response.status === 409) {
        const info = await response.json();
        const ok = confirm(
          `This prize has ${info.ticket_count} customer ticket(s).\n\n` +
          'Deleting it also deletes all of those tickets permanently. This cannot be undone.\n\n' +
          'Delete the prize and its tickets?'
        );
        if (!ok) return;
        response = await send(true);
      }

      if (response.ok) {
        await fetchCampaigns();
      } else {
        const error = await response.json();
        alert(`Error: ${error.message}`);
      }
    } catch (error) {
      console.error('Error deleting campaign:', error);
      alert('Error deleting campaign');
    }
  };

  const openCreateModal = () => {
    setEditingCampaign(null);
    setFormData({
      title: '',
      description: '',
      category: 'featured',
      status: 'active',
      start_at: '',
      end_at: '',
      use_end_date: false
    });
    setSelectedImages([]);
    setImagePreviews([]);
    setExistingImages([]);
    setShowModal(true);
  };

  const prizeStatus = (campaign) => {
    const life = campaignLifecycleOf(campaign);
    if (campaign.status === 'inactive') return { label: 'Inactive', status: 'inactive' };
    if (life === 'ended') return { label: 'Ended', status: 'ended' };
    if (life === 'ready_to_draw') return { label: 'Ready to draw, sold out', status: 'ready_to_draw' };
    return { label: 'Active', status: 'active' };
  };

  const handleViewDetails = (campaign) => {
    setSelectedCampaign(campaign);
    setShowDetailModal(true);
  };

  const handleCloseDetailModal = () => {
    setShowDetailModal(false);
    setSelectedCampaign(null);
  };

  const handleEditFromDetail = (campaign) => {
    setShowDetailModal(false);
    handleEdit(campaign);
  };

  const handleDeleteFromDetail = async (campaignId) => {
    setShowDetailModal(false);
    await handleDelete(campaignId);
  };


  const tabs = [
    { key: 'all', label: 'All prizes', count: counts.all },
    { key: 'active', label: 'Active', count: counts.active },
    { key: 'ready', label: 'Ready to draw', count: counts.ready },
    { key: 'ended', label: 'Ended', count: counts.ended },
  ];

  const header = (
    <PageHeader
      title="Prizes"
      subtitle={loading ? 'Prizes customers win by buying the linked T-shirt.' : `${counts.all} prizes, ${counts.active} active and ${counts.ready} ready to draw.`}
      actions={(
        <button type="button" className="cz-btn cz-btn-primary" onClick={openCreateModal}>
          <Plus /> Create prize
        </button>
      )}
    />
  );

  if (loading) {
    return (
      <Layout>
        <div className="cz-page prz-page">
          {header}
          <div className="cz-card"><div className="cz-loading"><span className="cz-spinner" /> Loading prizes</div></div>
        </div>
      </Layout>
    );
  }

  const imageRemaining = 5 - existingImages.length - selectedImages.length;

  return (
    <Layout>
      <div className="cz-page prz-page">
        {header}

        <div className="prz-tabs-row">
          <div className="cz-tabs" role="tablist">
            {tabs.map(tab => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`cz-tab${activeTab === tab.key ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label} <span className="cz-count">{tab.count}</span>
              </button>
            ))}
          </div>
        </div>

        {campaigns.length === 0 ? (
          <div className="cz-card">
            <div className="cz-empty">
              <Trophy />
              <span className="cz-empty-title">No prizes yet</span>
              Create your first prize, then link a T-shirt to it on the Products page.
            </div>
          </div>
        ) : filteredCampaigns.length === 0 ? (
          <div className="cz-card">
            <div className="cz-empty">
              <Trophy />
              <span className="cz-empty-title">Nothing here</span>
              No prizes match this tab.
            </div>
          </div>
        ) : (
          <div className="cz-card-grid">
            {filteredCampaigns.map((campaign) => {
              const status = prizeStatus(campaign);
              const life = campaignLifecycleOf(campaign);
              const allocated = campaign.shirts_allocated != null ? Number(campaign.shirts_allocated) : null;
              const sold = Number(campaign.shirts_sold || 0);
              const pct = allocated > 0 ? Math.min(100, Math.round((sold / allocated) * 100)) : 0;
              const img = campaign.image_url || (campaign.images && campaign.images.length > 0 ? campaign.images[0].image_url : null);
              return (
                <article key={campaign.id} className="cz-card prz-tile">
                  <button type="button" className="cz-media-tile prz-tile-media" onClick={() => handleViewDetails(campaign)} aria-label={`View ${campaign.title}`}>
                    {img ? (
                      <img src={getImageUrl(img)} alt={campaign.title} />
                    ) : (
                      <span className="prz-no-image"><Trophy /> No image</span>
                    )}
                  </button>
                  <div className="prz-tile-body">
                    <div className="prz-tile-top">
                      <div>
                        <h3 className="prz-tile-title">{campaign.title}</h3>
                        <div className="cz-cell-sub">
                          <span className="prz-category">{campaign.category || 'featured'}</span> · ID {campaign.id}
                        </div>
                      </div>
                      <StatusBadge status={status.status} label={status.label} />
                    </div>

                    <div className="prz-tile-progress">
                      <div className="prz-tile-line">
                        <span className="cz-muted">T-shirts sold</span>
                        <span className="cz-num prz-strong">{allocated != null ? `${sold} / ${allocated}` : '—'}</span>
                      </div>
                      {allocated != null && (
                        <div className={`cz-progress${pct >= 100 ? '' : ' is-rose'}`}><span style={{ width: `${pct}%` }} /></div>
                      )}
                    </div>

                    <div className="prz-tile-line cz-muted">
                      <span className="prz-inline-icon"><Calendar /> Draw</span>
                      <span className="prz-strong">
                        {campaign.draw_date
                          ? new Date(campaign.draw_date).toLocaleDateString('en-US', { timeZone: IRAQ_TZ })
                          : life === 'ready_to_draw'
                            ? 'Set after sell-out'
                            : 'After sell-out'}
                      </span>
                    </div>
                  </div>
                  <div className="cz-card-foot prz-tile-foot">
                    <button type="button" className="cz-btn cz-btn-secondary cz-btn-sm" onClick={() => handleViewDetails(campaign)} title="View details">
                      <Eye /> Details
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {showModal && (
          <Modal
            title={editingCampaign ? 'Edit prize' : 'Create prize'}
            onClose={() => setShowModal(false)}
            closeOnBackdrop={false}
            footer={(
              <>
                <button type="button" className="cz-btn cz-btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" form="prize-form" className="cz-btn cz-btn-primary">
                  {editingCampaign ? 'Save changes' : 'Create prize'}
                </button>
              </>
            )}
          >
            <form id="prize-form" onSubmit={handleSubmit} className="cz-form-grid prz-form">
              <div className="cz-field span-2">
                <label className="cz-label" htmlFor="title">Title<span className="req">*</span></label>
                <input className="cz-input" type="text" id="title" name="title" value={formData.title} onChange={handleInputChange} required />
              </div>

              <div className="cz-field span-2">
                <label className="cz-label" htmlFor="description">Description</label>
                <textarea className="cz-textarea" id="description" name="description" value={formData.description} onChange={handleInputChange} rows="3" />
              </div>

              <div className="cz-field">
                <label className="cz-label" htmlFor="category">Category</label>
                <select className="cz-select" id="category" name="category" value={formData.category} onChange={handleInputChange}>
                  <option value="exclusive">Exclusive</option>
                  <option value="cash">Cash</option>
                  <option value="electronics">Electronics</option>
                  <option value="featured">Featured</option>
                  <option value="new">New</option>
                  <option value="premium">Premium</option>
                </select>
              </div>

              <div className="cz-field">
                <label className="cz-label" htmlFor="status">Status</label>
                <select className="cz-select" id="status" name="status" value={formData.status} onChange={handleInputChange}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div className="cz-field">
                <label className="cz-label" htmlFor="start_at">Start date (Iraq time)</label>
                <input className="cz-input" type="datetime-local" id="start_at" name="start_at" value={formData.start_at} onChange={handleInputChange} />
              </div>

              <div className="cz-field prz-form-note">
                <p className="cz-hint">
                  Sales stay open until the linked T-shirt sells out. There is no sales end date. Set the draw date on the product after sell-out.
                </p>
              </div>

              <div className="cz-field span-2">
                <span className="cz-label">Images <span className="cz-muted">(up to 5)</span></span>

                {(existingImages.length > 0 || imagePreviews.length > 0) && (
                  <div className="prz-image-grid">
                    {existingImages.map((imgUrl, index) => (
                      <div key={`existing-${index}`} className="cz-media-tile prz-image-item">
                        <img src={getImageUrl(imgUrl)} alt={`Prize ${index + 1}`} />
                        <button type="button" className="prz-image-remove" onClick={() => removeExistingImage(index)} aria-label="Remove image" title="Remove image">
                          <X />
                        </button>
                      </div>
                    ))}
                    {imagePreviews.map((preview, index) => (
                      <div key={`new-${index}`} className="cz-media-tile prz-image-item">
                        <img src={preview} alt={`New ${index + 1}`} />
                        <span className="prz-image-tag">New</span>
                        <button type="button" className="prz-image-remove" onClick={() => removeNewImage(index)} aria-label="Remove image" title="Remove image">
                          <X />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {(existingImages.length + selectedImages.length) < 5 && (
                  <div className="prz-file">
                    <input type="file" id="images" name="images" accept="image/*" multiple onChange={handleImageChange} className="prz-file-input" />
                    <label htmlFor="images" className="cz-btn cz-btn-secondary cz-btn-sm">
                      <ImagePlus /> Choose images
                    </label>
                    <span className="cz-hint">{imageRemaining} remaining</span>
                  </div>
                )}
              </div>
            </form>
          </Modal>
        )}

        <CampaignDetailModal
          campaign={selectedCampaign}
          isOpen={showDetailModal}
          onClose={handleCloseDetailModal}
          onEdit={handleEditFromDetail}
          onDelete={handleDeleteFromDetail}
        />
      </div>
    </Layout>
  );
};

export default Campaigns;
