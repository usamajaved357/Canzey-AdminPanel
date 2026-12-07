import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Search, Tag } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import Tabs from '../../components/ui/Tabs';
import PromoModal from './components/PromoModal';
import Toast from '../../components/ui/Toast';
import { API_BASE_URL } from '../../config/api';
import '../../components/ui/ToggleSwitch.css';
import './Promos.css';
import { toIraqInputValue } from '../../utils/time';

// metadata is JSON; mysql2 may hand it back as an object or a string.
const parseMeta = (raw) => {
  if (!raw) return {};
  if (typeof raw === 'object') return { ...raw };
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

// The app opens metadata.link_url (older keys: link, url).
const promoLink = (raw) => {
  const meta = parseMeta(raw);
  return String(meta.link_url || meta.link || meta.url || '');
};

// Keep the other metadata keys. Write the link back to the key it came from
// (how_it_works reads metadata.url), else to link_url.
const buildPayload = (formData, editingContent) => {
  const { link_url, ...fields } = formData;
  const metadata = parseMeta(editingContent?.metadata);
  const key = ['link_url', 'link', 'url'].find((k) => metadata[k]) || 'link_url';
  const link = (link_url || '').trim();
  if (link) metadata[key] = link;
  else delete metadata[key];
  return { ...fields, metadata: Object.keys(metadata).length ? metadata : null };
};

const Promos = () => {
  const [contents, setContents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editingContent, setEditingContent] = useState(null);
  const [toast, setToast] = useState(null);
  const [formData, setFormData] = useState({
    key_name: '',
    title: '',
    description: '',
    content_type: 'promo',
    status: 'active',
    priority: 0,
    start_date: '',
    end_date: '',
    link_url: ''
  });

  useEffect(() => {
    fetchContents();
  }, []);

  const fetchContents = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/content/admin`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (data.success) {
        setContents(data.content || []);
      }
    } catch (error) {
      console.error('Error fetching contents:', error);
      setToast({ type: 'error', message: 'Failed to fetch contents' });
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      const url = editingContent 
        ? `${API_BASE_URL}/api/content/admin/${editingContent.id}`
        : `${API_BASE_URL}/api/content/admin`;
      
      const method = editingContent ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildPayload(formData, editingContent))
      });

      const data = await response.json();

      if (data.success) {
        setToast({
          type: 'success',
          message: editingContent ? 'Content updated successfully!' : 'Content created successfully!'
        });
        setShowModal(false);
        resetForm();
        fetchContents();
      } else {
        setToast({
          type: 'error',
          message: data.message || 'Failed to save content'
        });
      }
    } catch (error) {
      console.error('Error saving content:', error);
      setToast({ type: 'error', message: 'Error saving content' });
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (content) => {
    setEditingContent(content);
    setFormData({
      key_name: content.key_name || '',
      title: content.title || '',
      description: content.description || '',
      content_type: content.content_type || 'promo',
      status: content.status || 'active',
      priority: content.priority || 0,
      start_date: toIraqInputValue(content.start_date),
      end_date: toIraqInputValue(content.end_date),
      link_url: promoLink(content.metadata)
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this content?')) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/content/admin/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (data.success) {
        setToast({ type: 'success', message: 'Content deleted successfully!' });
        fetchContents();
      } else {
        setToast({ type: 'error', message: data.message || 'Failed to delete content' });
      }
    } catch (error) {
      console.error('Error deleting content:', error);
      setToast({ type: 'error', message: 'Error deleting content' });
    } finally {
      setLoading(false);
    }
  };

  const handleStatusToggle = async (id, currentStatus) => {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    
    setContents(prev => prev.map(c => 
      c.id === id ? { ...c, status: newStatus } : c
    ));

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/content/admin/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
      });

      const data = await response.json();

      if (data.success) {
        setToast({
          type: 'success',
          message: `Content ${newStatus === 'active' ? 'activated' : 'deactivated'} successfully`
        });
      } else {
        setContents(prev => prev.map(c => 
          c.id === id ? { ...c, status: currentStatus } : c
        ));
        setToast({
          type: 'error',
          message: data.message || 'Failed to update status'
        });
      }
    } catch (error) {
      console.error('Error updating status:', error);
      setContents(prev => prev.map(c => 
        c.id === id ? { ...c, status: currentStatus } : c
      ));
      setToast({
        type: 'error',
        message: 'Error updating status'
      });
    }
  };

  const resetForm = () => {
    setFormData({
      key_name: '',
      title: '',
      description: '',
      content_type: 'promo',
      status: 'active',
      priority: 0,
      start_date: '',
      end_date: '',
      link_url: ''
    });
    setEditingContent(null);
  };

  const openCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  const filteredContents = contents.filter(content => {
    const matchesSearch = 
      content.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      content.key_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      content.description?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesType = filterType === 'all' || content.content_type === filterType;
    
    return matchesSearch && matchesType;
  });

  const TYPE_TONES = {
    promo: 'green',
    ad: 'blue',
    notification: 'amber',
    banner: 'rose',
    popup: 'violet',
    other: 'grey'
  };
  const activeCount = contents.filter(c => c.status === 'active').length;

  return (
    <Layout>
      <div className="cz-page pm-page">
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}

        <PageHeader
          title="Promos"
          subtitle={`App texts and promo content the app fetches by key · ${contents.length} item${contents.length !== 1 ? 's' : ''}, ${activeCount} active.`}
          actions={
            <button type="button" className="cz-btn cz-btn-primary" onClick={openCreateModal}>
              <Plus /> Add content
            </button>
          }
        />

        <div className="cz-card">
          <div className="cz-toolbar">
            <Tabs
              label="Filter by type"
              value={filterType}
              onChange={setFilterType}
              items={[{ value: 'all', label: 'All' }, { value: 'promo', label: 'Promos' }, { value: 'ad', label: 'Ads' }, { value: 'notification', label: 'Notifications' }, { value: 'banner', label: 'Banners' }, { value: 'popup', label: 'Popups' }, { value: 'other', label: 'Other' }]}
            />
            <div className="cz-input-icon cz-grow">
              <Search />
              <input
                type="text"
                className="cz-input"
                placeholder="Search by title, key or description"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

          </div>

          {loading && contents.length === 0 ? (
            <div className="cz-loading"><span className="cz-spinner" /> Loading content</div>
          ) : !loading && filteredContents.length === 0 ? (
            <div className="cz-empty">
              <Tag />
              <span className="cz-empty-title">No content found</span>
              Add promo content to get started, or change the search.
            </div>
          ) : (
            <div className="cz-table-wrap">
              <table className="cz-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Title</th>
                    <th>Description</th>
                    <th>Type</th>
                    <th className="num">Priority</th>
                    <th>Status</th>
                    <th className="actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContents.map(content => (
                    <tr key={content.id}>
                      <td><span className="cz-mono pm-key">{content.key_name}</span></td>
                      <td className="cz-cell-main">{content.title}</td>
                      <td className="cz-cell-sub pm-desc">
                        {content.description?.substring(0, 80)}
                        {content.description?.length > 80 ? '...' : ''}
                      </td>
                      <td>
                        <StatusBadge
                          tone={TYPE_TONES[content.content_type] || 'grey'}
                          status={content.content_type}
                          noDot
                        />
                      </td>
                      <td className="num">{content.priority}</td>
                      <td><StatusBadge status={content.status} /></td>
                      <td className="actions">
                        <div className="pm-actions">
                          <button
                            type="button"
                            className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm"
                            onClick={() => handleEdit(content)}
                            title="Edit"
                            aria-label="Edit"
                          >
                            <Pencil />
                          </button>
                          <label className="toggle-switch" title={content.status === 'active' ? 'Deactivate' : 'Activate'}>
                            <input
                              type="checkbox"
                              checked={content.status === 'active'}
                              onChange={() => handleStatusToggle(content.id, content.status)}
                            />
                            <span className="slider"></span>
                          </label>
                          <button
                            type="button"
                            className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm pm-delete"
                            onClick={() => handleDelete(content.id)}
                            title="Delete"
                            aria-label="Delete"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <PromoModal
          show={showModal}
          onClose={() => setShowModal(false)}
          onSubmit={handleSubmit}
          formData={formData}
          onInputChange={handleInputChange}
          loading={loading}
          isEditing={!!editingContent}
        />
      </div>
    </Layout>
  );
};

export default Promos;
