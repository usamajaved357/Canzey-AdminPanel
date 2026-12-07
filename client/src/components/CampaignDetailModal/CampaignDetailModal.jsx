import React, { useState, useEffect } from 'react';
import { Pencil, Trash2, Calendar, Image as ImageIcon, Package, Ticket } from 'lucide-react';
import Modal from '../ui/Modal';
import StatusBadge from '../ui/StatusBadge';
import { getImageUrl } from '../../config/api';
import './CampaignDetailModal.css';
import { IRAQ_TZ } from '../../utils/time';

const CampaignDetailModal = ({ campaign, isOpen, onClose, onEdit, onDelete }) => {
  const [imageError, setImageError] = useState(false);
  const [productPrizes, setProductPrizes] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  useEffect(() => {
    setImageError(false);
    if (campaign && isOpen) {
      fetchProductPrizes();
    }
  }, [campaign, isOpen]);

  const fetchProductPrizes = async () => {
    setLoadingProducts(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/product-prizes', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        // Filter products for this specific campaign
        const campaignProducts = data.product_prizes.filter(pp => pp.campaign_id === campaign.id);
        setProductPrizes(campaignProducts);
      }
    } catch (error) {
      console.error('Error fetching product prizes:', error);
    } finally {
      setLoadingProducts(false);
    }
  };

  if (!isOpen || !campaign) return null;

  const formatDate = (dateString) => {
    if (!dateString) return 'No limit';
    return new Date(dateString).toLocaleDateString('en-US', { timeZone: IRAQ_TZ,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusBadge = (status) => {
    const life = campaign.lifecycle;
    if (life === 'ready_to_draw') {
      return <StatusBadge status="ready_to_draw" label="Ready to draw" />;
    }
    if (life === 'ended' || status === 'closed') {
      return <StatusBadge status="ended" label="Ended" />;
    }
    return <StatusBadge status={status} />;
  };

  const handleImageError = () => {
    setImageError(true);
  };

  const activeProducts = productPrizes.filter(pp => Number(pp.tickets_remaining) > 0);
  const soldOutProducts = productPrizes.filter(pp => Number(pp.tickets_remaining) <= 0);

  const renderProduct = (productPrize, soldOut) => {
    const pct = soldOut ? 100 : Math.min((productPrize.tickets_sold / productPrize.tickets_required) * 100, 100);
    return (
      <li key={productPrize.id} className={`prz-dp${soldOut ? ' is-done' : ''}`}>
        <div className="prz-dp-head">
          {productPrize.main_image_url ? (
            <img src={getImageUrl(productPrize.main_image_url)} alt={productPrize.product_name} className="cz-thumb" />
          ) : (
            <span className="cz-thumb prz-dp-noimg"><Package /></span>
          )}
          <div className="prz-dp-info">
            <div className="cz-cell-main">{productPrize.product_name}</div>
            {soldOut ? (
              <StatusBadge status="ready_to_draw" label="Sold out, ready to draw" />
            ) : (
              <StatusBadge status={productPrize.is_active ? 'active' : 'inactive'} />
            )}
          </div>
          <div className="prz-dp-count">
            <span className="cz-num cz-cell-main">{productPrize.tickets_sold} / {productPrize.tickets_required}</span>
            <span className="cz-cell-sub">T-shirts sold</span>
          </div>
        </div>
        <div className={`cz-progress${soldOut ? '' : ' is-rose'}`}><span style={{ width: `${pct}%` }} /></div>
        <div className="prz-dp-meta">
          <span>{soldOut ? 'Waiting for winner' : `${productPrize.tickets_remaining} T-shirts remaining`}</span>
          <span className="prz-dp-date">
            <Calendar />
            {productPrize.draw_date
              ? `Draw date: ${formatDate(productPrize.draw_date)}`
              : soldOut ? 'Set the draw date now' : 'Draw date after sell-out'}
          </span>
        </div>
        {!soldOut && productPrize.countdown_start_tickets > 0 && (
          <div className="cz-hint">Countdown starts after {productPrize.countdown_start_tickets} T-shirts sold</div>
        )}
      </li>
    );
  };

  return (
    <Modal
      title={campaign.title}
      onClose={onClose}
      size="wide"
      footer={(
        <>
          <button type="button" className="cz-btn cz-btn-danger prz-detail-delete" onClick={() => onDelete(campaign.id)}>
            <Trash2 /> Delete prize
          </button>
          <button type="button" className="cz-btn cz-btn-primary" onClick={() => onEdit(campaign)}>
            <Pencil /> Edit prize
          </button>
        </>
      )}
    >
      <div className="prz-detail">
        <div className="prz-detail-top">
          <div>
            {campaign.images && campaign.images.length > 0 ? (
              <div className="prz-detail-gallery">
                {campaign.images.map((img, index) => (
                  <div key={img.id || index} className="cz-media-tile">
                    <img src={getImageUrl(img.image_url)} alt={`${campaign.title} ${index + 1}`} />
                  </div>
                ))}
              </div>
            ) : campaign.image_url && !imageError ? (
              <div className="cz-media-tile">
                <img src={getImageUrl(campaign.image_url)} alt={campaign.title} onError={handleImageError} />
              </div>
            ) : (
              <div className="cz-media-tile prz-detail-noimg">
                <ImageIcon />
                <span>No image</span>
              </div>
            )}
          </div>

          <div className="prz-detail-info">
            <dl className="cz-kv">
              <dt>Status</dt>
              <dd>{getStatusBadge(campaign.status)}</dd>
              <dt>Start date</dt>
              <dd>{formatDate(campaign.start_at)}</dd>
              <dt>T-shirts sold</dt>
              <dd className="cz-num">
                {campaign.shirts_allocated != null
                  ? `${campaign.shirts_sold || 0} / ${campaign.shirts_allocated}`
                  : '—'}
              </dd>
              <dt>Draw date</dt>
              <dd>{campaign.draw_date ? formatDate(campaign.draw_date) : 'After sell-out'}</dd>
              <dt>Created</dt>
              <dd>{formatDate(campaign.created_at)}</dd>
              {campaign.updated_at !== campaign.created_at && (
                <>
                  <dt>Updated</dt>
                  <dd>{formatDate(campaign.updated_at)}</dd>
                </>
              )}
            </dl>

            {campaign.description && (
              <div className="prz-detail-desc">
                <h3 className="prz-detail-heading">Description</h3>
                <p>{campaign.description}</p>
              </div>
            )}
          </div>
        </div>

        <div className="prz-detail-products">
          <h3 className="prz-detail-heading">
            <Ticket /> Linked T-shirts <span className="cz-muted">({productPrizes.length})</span>
          </h3>

          {loadingProducts ? (
            <div className="cz-loading"><span className="cz-spinner" /> Loading products</div>
          ) : productPrizes.length === 0 ? (
            <div className="cz-empty">
              <Package />
              <span className="cz-empty-title">No T-shirt linked</span>
              No products are attached to this prize yet.
            </div>
          ) : (
            <>
              {activeProducts.length > 0 && (
                <div className="prz-detail-group">
                  <div className="prz-detail-subheading">Active T-shirt</div>
                  <ul className="prz-dp-list">{activeProducts.map(pp => renderProduct(pp, false))}</ul>
                </div>
              )}
              {soldOutProducts.length > 0 && (
                <div className="prz-detail-group">
                  <div className="prz-detail-subheading">Ready to draw</div>
                  <ul className="prz-dp-list">{soldOutProducts.map(pp => renderProduct(pp, true))}</ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default CampaignDetailModal;
