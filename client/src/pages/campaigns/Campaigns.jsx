import React, { useState, useEffect } from 'react';
import Layout from '../../components/layout/Layout';
import CampaignDetailModal from '../../components/CampaignDetailModal/CampaignDetailModal';
import { Plus, Eye, X } from 'lucide-react';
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
    if (campaign.status === 'inactive') return { label: 'Inactive', className: 'status-inactive' };
    if (life === 'ended') return { label: 'Ended', className: 'status-closed' };
    if (life === 'ready_to_draw') return { label: 'Ready to Draw — Sold Out', className: 'status-inactive' };
    return { label: 'Active', className: 'status-active' };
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

  if (loading) {
    return (
      <Layout>
        <div className="campaigns-container">Loading...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="campaigns-container">
      <div className="campaigns-header">
        <h1>Prize Management</h1>
        <button className="btn-primary" onClick={openCreateModal}>
          <Plus size={16} />
          Create New Prize
        </button>
      </div>

      <div className="campaigns-tabs">
        <button 
          className={`campaigns-tab ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          All Prizes <span className="tab-count">{counts.all}</span>
        </button>
        <button 
          className={`campaigns-tab ${activeTab === 'active' ? 'active' : ''}`}
          onClick={() => setActiveTab('active')}
        >
          Active <span className="tab-count">{counts.active}</span>
        </button>
        <button 
          className={`campaigns-tab ${activeTab === 'ready' ? 'active' : ''}`}
          onClick={() => setActiveTab('ready')}
        >
          Ready to Draw <span className="tab-count">{counts.ready}</span>
        </button>
        <button 
          className={`campaigns-tab ${activeTab === 'ended' ? 'active' : ''}`}
          onClick={() => setActiveTab('ended')}
        >
          Ended <span className="tab-count">{counts.ended}</span>
        </button>
      </div>

      <div className="campaigns-table-container">
        <table className="campaigns-table">
          <thead>
            <tr>
              <th>Image</th>
              <th>Title</th>
              <th>Category</th>
              <th>T-shirts sold</th>
              <th>Draw date</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCampaigns.map((campaign) => (
              <tr key={campaign.id}>
                <td>
                  <div className="campaign-image-cell">
                    {campaign.image_url || (campaign.images && campaign.images.length > 0) ? (
                      <img 
                        src={getImageUrl(campaign.image_url || campaign.images[0].image_url)} 
                        alt={campaign.title} 
                        className="campaign-thumbnail" 
                      />
                    ) : (
                      <div className="campaign-no-image">No Image</div>
                    )}
                  </div>
                </td>
                <td>
                  <div className="campaign-title-cell">
                    <strong>{campaign.title}</strong>
                    <div className="campaign-subtitle">ID: {campaign.id}</div>
                  </div>
                </td>
                <td>
                  <span className={`category-badge category-${campaign.category || 'featured'}`}>
                    {campaign.category || 'featured'}
                  </span>
                </td>
                <td>
                  {campaign.shirts_allocated != null
                    ? `${campaign.shirts_sold || 0} / ${campaign.shirts_allocated}`
                    : '—'}
                </td>
                <td>
                  {campaign.draw_date
                    ? new Date(campaign.draw_date).toLocaleDateString('en-US', { timeZone: IRAQ_TZ })
                    : campaignLifecycleOf(campaign) === 'ready_to_draw'
                      ? 'Set after sell-out'
                      : 'After sell-out'}
                </td>
                <td>
                  <span className={`status-badge ${prizeStatus(campaign).className}`}>
                    {prizeStatus(campaign).label}
                  </span>
                </td>
                <td>
                  <div className="action-buttons">
                    <button 
                      className="btn-view" 
                      onClick={() => handleViewDetails(campaign)}
                      title="View Details"
                    >
                      <Eye size={14} />
                      Details
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        
        {campaigns.length === 0 && (
          <div className="no-campaigns">
            <p>No prizes found. Create your first prize!</p>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>{editingCampaign ? 'Edit Prize' : 'Create New Prize'}</h2>
              <button 
                className="modal-close" 
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="campaign-form">
              <div className="form-group">
                <label htmlFor="title">Title *</label>
                <input
                  type="text"
                  id="title"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows="3"
                />
              </div>

              <div className="form-group">
                <label htmlFor="category">Category</label>
                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                >
                  <option value="exclusive">Exclusive</option>
                  <option value="cash">Cash</option>
                  <option value="electronics">Electronics</option>
                  <option value="featured">Featured</option>
                  <option value="new">New</option>
                  <option value="premium">Premium</option>
                </select>
              </div>

              <div className="form-group">
                <label>Prize Images (Max 5)</label>
                
                {/* Existing Images */}
                {existingImages.length > 0 && (
                  <div className="images-grid">
                    <p className="images-label">Current Images:</p>
                    <div className="image-previews">
                      {existingImages.map((imgUrl, index) => (
                        <div key={`existing-${index}`} className="image-preview-item">
                          <img src={getImageUrl(imgUrl)} alt={`Prize ${index + 1}`} />
                          <button
                            type="button"
                            className="remove-image-btn"
                            onClick={() => removeExistingImage(index)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* New Image Previews */}
                {imagePreviews.length > 0 && (
                  <div className="images-grid">
                    <p className="images-label">New Images:</p>
                    <div className="image-previews">
                      {imagePreviews.map((preview, index) => (
                        <div key={`new-${index}`} className="image-preview-item">
                          <img src={preview} alt={`New ${index + 1}`} />
                          <button
                            type="button"
                            className="remove-image-btn"
                            onClick={() => removeNewImage(index)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* File Input */}
                {(existingImages.length + selectedImages.length) < 5 && (
                  <div className="file-input-wrapper">
                    <input
                      type="file"
                      id="images"
                      name="images"
                      accept="image/*"
                      multiple
                      onChange={handleImageChange}
                      className="file-input"
                    />
                    <label htmlFor="images" className="file-input-label">
                      Choose Images ({5 - existingImages.length - selectedImages.length} remaining)
                    </label>
                  </div>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="status">Status</label>
                  <select
                    id="status"
                    name="status"
                    value={formData.status}
                    onChange={handleInputChange}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="start_at">Start Date</label>
                  <input
                    type="datetime-local"
                    id="start_at"
                    name="start_at"
                    value={formData.start_at}
                    onChange={handleInputChange}
                  />
                </div>

                <div className="form-group">
                  <p className="form-hint" style={{ marginTop: 28 }}>
                    Sales stay open until the linked T-shirt sells out. There is no sales end date. Set the draw date on the product after sell-out.
                  </p>
                </div>
              </div>

              <div className="form-actions">
                <button type="button" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingCampaign ? 'Update Prize' : 'Create Prize'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Campaign Detail Modal */}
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
