import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Package, Search, Ticket, Lock, Calendar } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import ProductModal from './components/ProductModal';
import Toast from '../../components/ui/Toast';
import { API_ENDPOINTS, getAuthHeaders, getImageUrl, API_BASE_URL } from '../../config/api';
import '../../components/ui/ToggleSwitch.css';
import './Products.css';
import { IRAQ_TZ, toIraqInputValue } from '../../utils/time';
import { formatIQD } from '../../utils/money';

const Products = () => {
  const [products, setProducts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [drawTab, setDrawTab] = useState('all');
  const [isLocked, setIsLocked] = useState(false); // true when viewing a past-draw product
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [selectedImages, setSelectedImages] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [toast, setToast] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    sku: '',
    price: '',
    sale_price: '',
    stock_quantity: '',
    status: 'active',
    category: '',
    sub_category: '',
    for_gender: '',
    is_customized: false,
    tags: '',
    campaign_id: '',
    tickets_required: '',
    countdown_start_tickets: '',
    tickets_remaining: '',
    draw_date: '',
    prize_end_date: '',
    colors: [],
    sizes: []
  });

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(API_ENDPOINTS.PRODUCTS.LIST, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (data.success) {
        console.log('📦 [DEBUG] Products fetched:', data.products?.length);
        if (data.products?.length > 0) {
          console.log('📦 [DEBUG] Sample product prize info:', {
            id: data.products[0].id,
            name: data.products[0].name,
            tickets: data.products[0].tickets_required,
            countdown: data.products[0].countdown_start_tickets
          });
        }
        setProducts(data.products || []);
      } else {
        setToast({ type: 'error', message: 'Failed to fetch products' });
      }
    } catch (error) {
      console.error('Error fetching products:', error);
      setToast({ type: 'error', message: 'Error fetching products' });
    } finally {
      setLoading(false);
    }
  };

  const fetchCampaigns = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/campaigns', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        setCampaigns(data.campaigns || []);
      }
    } catch (error) {
      console.error('Error fetching campaigns:', error);
    }
  };

  useEffect(() => {
    console.log('🚀 [VERSION] Canzey Admin Dashboard v' + __APP_VERSION__ + ' - Build: ' + __BUILD_DATE__);
    fetchProducts();
    fetchCampaigns();
  }, []);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleAddColor = (color) => {
    setFormData(prev => ({
      ...prev,
      colors: [...prev.colors, color]
    }));
  };

  const handleRemoveColor = (index) => {
    setFormData(prev => ({
      ...prev,
      colors: prev.colors.filter((_, i) => i !== index)
    }));
  };

  const handleAddSize = (sizeData) => {
    // Accept either string or object { size, stock_quantity }
    const sizeObj = typeof sizeData === 'string' 
      ? { size: sizeData, stock_quantity: 0 } 
      : sizeData;
    setFormData(prev => ({
      ...prev,
      sizes: [...prev.sizes, sizeObj]
    }));
  };

  const handleRemoveSize = (index) => {
    setFormData(prev => ({
      ...prev,
      sizes: prev.sizes.filter((_, i) => i !== index)
    }));
  };

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    setSelectedImages(prev => [...prev, ...files]);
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

  const handleStatusToggle = async (id, currentStatus) => {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    setProducts(prev => prev.map(p => 
      p.id === id ? { ...p, status: newStatus } : p
    ));

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(API_ENDPOINTS.PRODUCTS.UPDATE(id), {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
      });
      
      const data = await response.json();
      if (!data.success) {
        setProducts(prev => prev.map(p => 
          p.id === id ? { ...p, status: currentStatus } : p
        ));
        setToast({ type: 'error', message: 'Failed to update status' });
      }
    } catch (error) {
      console.error('Error updating status:', error);
      setProducts(prev => prev.map(p => 
        p.id === id ? { ...p, status: currentStatus } : p
      ));
      setToast({ type: 'error', message: 'Error updating status' });
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(API_ENDPOINTS.PRODUCTS.DELETE(id), {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();
      if (data.success) {
        setToast({ type: 'success', message: 'Product deleted successfully' });
        if (showModal) setShowModal(false);
        fetchProducts();
      } else {
        setToast({ type: 'error', message: data.error || 'Failed to delete product' });
      }
    } catch (error) {
      console.error('Error deleting product:', error);
      setToast({ type: 'error', message: 'Error deleting product' });
    }
  };

  const saveProductPrize = async (productId) => {
    try {
      const token = localStorage.getItem('token');
      const prizeData = {
        product_id: productId,
        campaign_id: formData.campaign_id,
        tickets_required: parseInt(formData.tickets_required),
        countdown_start_tickets: parseInt(formData.countdown_start_tickets) || 0
      };

      const response = await fetch(`${API_BASE_URL}/api/admin/product-prizes`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(prizeData)
      });

      const result = await response.json();
      if (!result.success) {
        console.error('Failed to save product prize:', result.message);
      }
    } catch (error) {
      console.error('Error saving product prize:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      const url = editingProduct 
        ? API_ENDPOINTS.PRODUCTS.UPDATE(editingProduct.id)
        : API_ENDPOINTS.PRODUCTS.CREATE;
      
      const method = editingProduct ? 'PUT' : 'POST';

      // Create FormData for file upload
      const formDataToSend = new FormData();
      
      // Add all form fields
      formDataToSend.append('name', formData.name);
      formDataToSend.append('slug', formData.slug || '');
      formDataToSend.append('description', formData.description || '');
      formDataToSend.append('sku', formData.sku || '');
      formDataToSend.append('price', formData.price);
      formDataToSend.append('sale_price', formData.sale_price || '');
      formDataToSend.append('stock_quantity', formData.stock_quantity || 0);
      formDataToSend.append('status', formData.status);
      formDataToSend.append('category', formData.category || '');
      formDataToSend.append('sub_category', formData.sub_category || '');
      formDataToSend.append('for_gender', formData.for_gender || '');
      formDataToSend.append('is_customized', formData.is_customized ? '1' : '0');
      formDataToSend.append('tags', formData.tags || '');
      formDataToSend.append('campaign_id', formData.campaign_id || '');
      formDataToSend.append('tickets_required', formData.tickets_required || '');
      formDataToSend.append('countdown_start_tickets', formData.countdown_start_tickets || '');
      formDataToSend.append('draw_date', formData.draw_date || '');
      formDataToSend.append('prize_end_date', formData.prize_end_date || '');
      formDataToSend.append('colors', JSON.stringify(formData.colors || []));
      formDataToSend.append('sizes', JSON.stringify(formData.sizes || []));
      
      // Add existing images if editing
      if (editingProduct && existingImages.length > 0) {
        formDataToSend.append('existing_images', JSON.stringify(existingImages));
      }
      
      // Add new image files
      selectedImages.forEach(file => {
        formDataToSend.append('images', file);
      });

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formDataToSend
      });

      const data = await response.json();

      if (data.success) {
        setToast({
          type: 'success',
          message: editingProduct ? 'Product updated successfully!' : 'Product created successfully!'
        });
        setShowModal(false);
        resetForm();
        fetchProducts();
      } else {
        setToast({
          type: 'error',
          message: data.error || data.message || 'Failed to save product'
        });
      }
    } catch (error) {
      console.error('Error saving product:', error);
      setToast({ type: 'error', message: 'Error saving product' });
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (product) => {
    console.log('📝 [DEBUG] Editing product:', product.id, product.name);
    
    let tickets = product.tickets_required || '';
    let countdown = product.countdown_start_tickets || '';
    let drawDate = product.draw_date || '';
    let prizeEndDate = product.prize_end_date || '';

    // If prize info is missing from list view, try fetching individually
    if (!tickets && product.campaign_id) {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/api/admin/product-prizes?product_id=${product.id}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success) {
          const prizeInfo = data.product_prizes.find(pp => pp.product_id === product.id);
          if (prizeInfo) {
            tickets = prizeInfo.tickets_required;
            countdown = prizeInfo.countdown_start_tickets;
            drawDate = prizeInfo.draw_date;
            prizeEndDate = prizeInfo.end_date;
            console.log('🎯 [DEBUG] Found prize info via secondary fetch:', { tickets, countdown, drawDate, prizeEndDate });
          }
        }
      } catch (err) {
        console.error('Error fetching secondary prize info:', err);
      }
    }

    setEditingProduct(product);
    setFormData({
      name: product.name || '',
      slug: product.slug || '',
      description: product.description || '',
      sku: product.sku || '',
      price: product.price || '',
      sale_price: product.sale_price || '',
      stock_quantity: product.stock_quantity || 0,
      status: product.status || 'active',
      category: product.category || '',
      sub_category: product.sub_category || '',
      for_gender: product.for_gender || '',
      is_customized: product.is_customized === 1 || product.is_customized === true,
      tags: product.tags || '',
      campaign_id: product.campaign_id || '',
      tickets_required: tickets || '',
      countdown_start_tickets: countdown || '',
      tickets_remaining: product.tickets_remaining ?? '',
      draw_date: toIraqInputValue(drawDate),
      prize_end_date: prizeEndDate || '',
      colors: product.colors || [],
      sizes: product.sizes || []
    });
    
    // Set existing images
    const existingImageUrls = product.images?.map(img => img.image_url) || [];
    setExistingImages(existingImageUrls);
    
    // Clear new images
    setSelectedImages([]);
    setImagePreviews([]);
    
    setShowModal(true);
  };

  const resetForm = () => {
    setFormData({
      name: '',
      slug: '',
      description: '',
      sku: '',
      price: '',
      sale_price: '',
      stock_quantity: '',
      status: 'active',
      category: '',
      sub_category: '',
      for_gender: '',
      is_customized: false,
      tags: '',
      campaign_id: '',
      tickets_required: '',
      countdown_start_tickets: '',
      tickets_remaining: '',
      draw_date: '',
      prize_end_date: '',
      colors: [],
      sizes: []
    });
    setEditingProduct(null);
    setSelectedImages([]);
    setImagePreviews([]);
    setExistingImages([]);
  };

  const openCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  // Open modal in VIEW-ONLY mode for past/locked draws
  const handleView = (product) => {
    handleEdit(product);
    setIsLocked(true);
  };


  const productLifecycle = (p) => p.lifecycle || (
    p.has_winner === 1 || p.has_winner === true
      ? 'ended'
      : (p.tickets_remaining !== null && p.tickets_remaining !== undefined && Number(p.tickets_remaining) <= 0)
        ? 'ready_to_draw'
        : 'active'
  );

  const isPastDraw = (p) => p.campaign_id && productLifecycle(p) === 'ended';
  const isReadyForDraw = (p) => p.campaign_id && productLifecycle(p) === 'ready_to_draw';
  const isActiveDraw = (p) => p.campaign_id && productLifecycle(p) === 'active';


  const tabCounts = {
    all:      products.length,
    active:   products.filter(isActiveDraw).length,
    upcoming: products.filter(isReadyForDraw).length,
    past:     products.filter(isPastDraw).length,
  };

  const filteredProducts = products
    .filter(product => {
      if (drawTab === 'active')   return isActiveDraw(product);
      if (drawTab === 'upcoming') return isReadyForDraw(product);
      if (drawTab === 'past')     return isPastDraw(product);
      return true; // 'all'
    })
    .filter(product =>
      product.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.sku?.toLowerCase().includes(searchTerm.toLowerCase())
    );

  const tabs = [
    { key: 'all', label: 'All products', count: tabCounts.all },
    { key: 'active', label: 'Active draw', count: tabCounts.active },
    { key: 'upcoming', label: 'Ready for draw', count: tabCounts.upcoming },
    { key: 'past', label: 'Past draws', count: tabCounts.past },
  ];
  const colCount = drawTab === 'past' ? 4 : 6;

  return (
    <Layout>
      <div className="cz-page prd-page">
        {toast && (
          <Toast 
            message={toast.message} 
            type={toast.type} 
            onClose={() => setToast(null)} 
          />
        )}

        <PageHeader
          title="Products"
          subtitle={`${products.length} T-shirts in the catalogue. Link one to a prize to sell it with raffle tickets.`}
          actions={(
            <button type="button" className="cz-btn cz-btn-primary" onClick={openCreateModal}>
              <Plus /> Add product
            </button>
          )}
        />

        <div className="cz-card">
          <div className="cz-toolbar">
            <div className="cz-tabs" role="tablist">
              {tabs.map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={drawTab === tab.key}
                  className={`cz-tab${drawTab === tab.key ? ' is-active' : ''}`}
                  onClick={() => setDrawTab(tab.key)}
                >
                  {tab.label} <span className="cz-count">{tab.count}</span>
                </button>
              ))}
            </div>
            <div className="cz-input-icon cz-grow prd-search">
              <Search />
              <input
                type="text"
                className="cz-input"
                placeholder="Search by name or SKU"
                aria-label="Search products"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {loading && products.length === 0 ? (
            <div className="cz-loading"><span className="cz-spinner" /> Loading products</div>
          ) : (
            <div className="cz-table-wrap">
              <table className="cz-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Price</th>
                    {drawTab === 'past' ? (
                      <th>Winner</th>
                    ) : (
                      <>
                        <th className={drawTab === 'active' ? '' : 'num'}>{drawTab === 'active' ? 'Tickets' : 'Stock'}</th>
                        <th>Status</th>
                        <th>Draw</th>
                      </>
                    )}
                    <th className="actions"><span className="prd-sr">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={colCount} className="prd-empty-cell">
                        <div className="cz-empty">
                          <Package />
                          <span className="cz-empty-title">{products.length === 0 ? 'No products yet' : 'No products found'}</span>
                          {products.length === 0 ? 'Add your first T-shirt to start selling.' : 'Try another tab or search term.'}
                        </div>
                      </td>
                    </tr>
                  )}
                  {filteredProducts.map(product => {
                    const sold = (product.tickets_required ?? 0) - (product.tickets_remaining ?? 0);
                    const pct  = product.tickets_required > 0
                      ? Math.min(100, Math.round((sold / product.tickets_required) * 100))
                      : 0;
                    const wonDate = product.winner_won_at
                      ? new Date(product.winner_won_at).toLocaleDateString('en-US', { timeZone: IRAQ_TZ, month: 'short', day: 'numeric', year: 'numeric' })
                      : null;

                    return (
                      <tr key={product.id} className={product.has_winner === 1 ? 'prd-row-past' : ''}>
                        <td className="prd-product">
                          <div className="cz-cell-media">
                            {product.main_image_url ? (
                              <img src={getImageUrl(product.main_image_url)} alt={product.name} className="cz-thumb" />
                            ) : (
                              <span className="cz-thumb prd-noimg"><Package /></span>
                            )}
                            <div>
                              <div className="cz-cell-main">{product.name}</div>
                              <div className="cz-cell-sub cz-mono">{product.sku || 'No SKU'}</div>
                            </div>
                          </div>
                        </td>

                        <td className="num">
                          {product.sale_price ? (
                            <div className="prd-price">
                              <span className="cz-cell-main">{formatIQD(product.sale_price)}</span>
                              <s className="cz-cell-sub">{formatIQD(product.price)}</s>
                            </div>
                          ) : (
                            <span className="cz-cell-main">{formatIQD(product.price)}</span>
                          )}
                        </td>

                        {drawTab === 'past' ? (
                          <td>
                            {product.winner_name ? (
                              <div className="cz-cell-media">
                                <span className="cz-avatar">{product.winner_name[0]?.toUpperCase()}</span>
                                <div>
                                  <div className="cz-cell-main">{product.winner_name}</div>
                                  <div className="cz-cell-sub prd-winner-sub">
                                    <span className="prd-inline"><Ticket /> <span className="cz-mono">{product.winner_ticket}</span></span>
                                    {wonDate && <span>Won {wonDate}</span>}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <span className="cz-muted">—</span>
                            )}
                          </td>
                        ) : (
                          <>
                            {drawTab === 'active' ? (
                              <td className="prd-tickets">
                                <div className="prd-tickets-line">
                                  <span className="cz-num">{sold}/{product.tickets_required}</span>
                                  <span className="cz-muted cz-num">{pct}%</span>
                                </div>
                                <div className={`cz-progress${pct >= 100 ? '' : ' is-rose'}`}><span style={{ width: `${pct}%` }} /></div>
                              </td>
                            ) : (
                              <td className={`num${product.stock_quantity > 0 ? '' : ' prd-out'}`}>
                                {product.stock_quantity}
                              </td>
                            )}
                            <td><StatusBadge status={product.status} /></td>
                            <td>
                              {product.campaign_id ? (
                                <div className="prd-draw">
                                  {productLifecycle(product) === 'ready_to_draw' && (
                                    <StatusBadge status="ready_to_draw" label="Sold out, ready to draw" />
                                  )}
                                  {product.draw_date ? (
                                    <StatusBadge
                                      tone="blue"
                                      icon={Calendar}
                                      label={`Draw ${new Date(product.draw_date).toLocaleDateString('en-US', { timeZone: IRAQ_TZ, month: 'short', day: 'numeric' })}`}
                                    />
                                  ) : (
                                    <span className="cz-cell-sub">Draw date after sell-out</span>
                                  )}
                                </div>
                              ) : (
                                <span className="cz-cell-sub">No prize linked</span>
                              )}
                            </td>
                          </>
                        )}

                        <td className="actions">
                          {isPastDraw(product) ? (
                            <button
                              type="button"
                              className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm"
                              onClick={() => handleView(product)}
                              title="Draw completed — view only"
                              aria-label="View product (read only)"
                            >
                              <Lock />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm"
                              onClick={() => { setIsLocked(false); handleEdit(product); }}
                              title={isReadyForDraw(product) ? 'Sold out — set the draw date' : 'Edit product'}
                              aria-label="Edit product"
                            >
                              <Pencil />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Product Modal */}
        <ProductModal
          show={showModal}
          onClose={() => { setShowModal(false); setIsLocked(false); }}
          onSubmit={handleSubmit}
          formData={formData}
          onInputChange={handleInputChange}
          existingImages={existingImages}
          imagePreviews={imagePreviews}
          selectedImages={selectedImages}
          onImageChange={handleImageChange}
          onRemoveExistingImage={removeExistingImage}
          onRemoveNewImage={removeNewImage}
          loading={loading}
          isEditing={!!editingProduct}
          isLocked={isLocked}
          onDelete={() => handleDelete(editingProduct?.id)}
          onAddColor={handleAddColor}
          onRemoveColor={handleRemoveColor}
          onAddSize={handleAddSize}
          onRemoveSize={handleRemoveSize}
          campaigns={campaigns}
          allProducts={products}
          editingProductId={editingProduct?.id || null}
        />
      </div>
    </Layout>
  );
};

export default Products;
