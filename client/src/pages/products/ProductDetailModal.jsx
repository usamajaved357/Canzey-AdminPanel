import React, { useEffect, useState } from 'react';
import {
  Shirt, Pencil, Trash2, Trophy, ShoppingBag, Wallet, Package, Heart, CalendarDays, CalendarClock, Timer,
  Link2, Dices, Tag, Sparkles, Users, AlertCircle, Barcode,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { getImageUrl } from '../../config/api';
import { formatIQD } from '../../utils/money';
import SalesBar from '../campaigns/SalesBar';
import {
  PRODUCT_STATUS, PRIZE_STAGE, stageOf, priceOf, LOW_STOCK, fmtDay, fmtDrawDate, relative,
} from './productUtils';

const Img = ({ src, className, fallback = null }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" onError={() => setFailed(true)} />;
};

/** T-shirt window: photos, shop status, sales, variants and its prize. */
const ProductDetailModal = ({ product: p, prize, onClose, onEdit, onDelete, onStatus, onOrders, onPrize, onDraw, canManage = true }) => {
  const [active, setActive] = useState(0);
  const images = (p.images?.length ? p.images.map(i => i.image_url) : [p.main_image_url]).filter(Boolean);
  useEffect(() => { setActive(0); }, [p.id, images.length]);

  const st = stageOf(p);
  const G = PRIZE_STAGE[st];
  const GIcon = G.icon;
  const stock = Number(p.stock_quantity) || 0;
  const onSale = Number(p.sale_price) > 0 && Number(p.sale_price) < Number(p.price);
  const total = Number(p.tickets_required) || 0;
  const sold = Number(p.tickets_sold) || 0;
  const tags = p.tags ? String(p.tags).split(',').map(t => t.trim()).filter(Boolean) : [];
  const facts = [p.for_gender, p.sub_category || p.category].filter(Boolean);

  return (
    <Modal
      title="T-shirt"
      onClose={onClose}
      size="wide"
      footer={(
        <>
          {canManage && <button type="button" className="cz-btn cz-btn-danger pd-delete" onClick={onDelete}><Trash2 />Delete</button>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
          {canManage && <button type="button" className="cz-btn cz-btn-primary" onClick={() => onEdit()}><Pencil />Edit T-shirt</button>}
        </>
      )}
    >
      <div className={`pd is-${G.tone}`}>
        <div className="pd-hero">
          <div className="pd-gallery">
            <div className="pd-main pdx-main">
              <Img src={images[Math.min(active, images.length - 1)]} className="pd-main-img" fallback={<span className="pd-main-img is-empty"><Shirt size={40} /></span>} />
              {onSale && <span className="pdx-sale">−{Math.round((1 - Number(p.sale_price) / Number(p.price)) * 100)}%</span>}
            </div>
            {images.length > 1 && (
              <div className="pd-thumbs">
                {images.map((u, i) => (
                  <button key={u} type="button" className={`pd-thumb${i === active ? ' is-on' : ''}`} onClick={() => setActive(i)} aria-label={`Photo ${i + 1}`}>
                    <Img src={u} fallback={<span />} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pd-info">
            <div className="pd-kicker">
              {facts.map(f => <span key={f} className="prz-cat">{f}</span>)}
              {Number(p.is_customized) === 1 && <span className="prz-cat pdx-custom"><Sparkles size={10} /> Customisable</span>}
              <span className="pd-id">#{p.id}</span>
            </div>
            <h3 className="pd-title">{p.name}</h3>
            <div className="pdx-price">
              <b>{formatIQD(priceOf(p))}</b>
              {onSale && <s>{formatIQD(p.price)}</s>}
            </div>
            <div className="pd-meta">
              <span><Barcode size={13} />{p.sku || 'No SKU'}</span>
              <span><CalendarDays size={13} />Added {fmtDay(p.created_at)}</span>
            </div>

            <div className="pd-status">
              <span className="pd-label">In the app</span>
              <div className="cm-seg" role="radiogroup" aria-label="T-shirt status">
                {Object.entries(PRODUCT_STATUS).map(([value, s]) => {
                  const Icon = s.icon;
                  const on = p.status === value;
                  return (
                    <button key={value} type="button" role="radio" aria-checked={on}
                      className={`cm-seg-btn${value === 'active' ? ' is-green' : value === 'draft' ? ' is-amber' : ''}${on ? ' is-on' : ''}`}
                      disabled={!canManage && !on}
                      onClick={() => { if (!on && canManage) onStatus(value); }}>
                      <Icon size={13} />{s.label}
                    </button>
                  );
                })}
              </div>
              <span className="cm-status-note">{PRODUCT_STATUS[p.status]?.hint}</span>
            </div>
          </div>
        </div>

        <div className="cm-stats">
          <div className={`cm-stat${stock <= 0 ? ' is-red' : stock <= LOW_STOCK ? ' is-amber' : ''}`}><span className="cm-stat-ico"><Package size={15} /></span>
            <span><b>{stock}</b><small>{stock <= 0 ? 'Out of stock' : stock <= LOW_STOCK ? 'Low stock' : 'In stock'}</small></span></div>
          <div className="cm-stat is-amber"><span className="cm-stat-ico"><ShoppingBag size={15} /></span>
            <span><b>{p.units_ordered || 0}</b><small>{p.units_donated ? `Ordered · ${p.units_donated} donated` : 'Ordered'}</small></span></div>
          <div className="cm-stat is-gold"><span className="cm-stat-ico"><Users size={15} /></span>
            <span><b>{p.orders_count || 0}</b><small>{p.open_orders ? `Orders · ${p.open_orders} open` : 'Orders'}</small></span></div>
          <div className="cm-stat is-green"><span className="cm-stat-ico"><Wallet size={15} /></span>
            <span><b>{formatIQD(p.paid_revenue || 0)}</b><small>{p.units_paid ? `${p.units_paid} paid` : 'Paid sales'}</small></span></div>
        </div>

        <div className="cm-actions">
          <button type="button" className="cm-chip-btn" onClick={onOrders}><ShoppingBag size={13} />View orders</button>
          {st !== 'none' && <button type="button" className="cm-chip-btn" onClick={onPrize}><Trophy size={13} />Open prize</button>}
          {st === 'ready' && canManage && <button type="button" className="cm-chip-btn" onClick={() => onEdit('draw')}><CalendarClock size={13} />{p.draw_date ? 'Change draw date' : 'Set draw date'}</button>}
          {st === 'ready' && <button type="button" className="cm-chip-btn pd-chip-draw" onClick={onDraw}><Dices size={13} />Pick the winner</button>}
        </div>

        {/* prize */}
        <section className="cm-section">
          <h4>Prize</h4>
          {st === 'none' ? (
            <button type="button" className="pdx-empty" onClick={() => onEdit('prize')} disabled={!canManage}>
              <span className="pdx-empty-ico"><Link2 size={16} /></span>
              <span><b>Not linked to a prize</b><small>It sells as a normal T-shirt with no raffle tickets. Link it to a prize to sell it with tickets.</small></span>
              {canManage && <span className="pdx-empty-go">Link a prize →</span>}
            </button>
          ) : (
            <div className="pd-sale">
              <div className="pd-shirt">
                <Img src={prize?.image_url || prize?.images?.[0]?.image_url} className="pd-shirt-img" fallback={<span className="pd-shirt-img is-empty"><Trophy size={18} /></span>} />
                <span className="pd-shirt-text">
                  <b>{prize?.title || `Prize #${p.campaign_id}`}</b>
                  <small>{Number(p.countdown_start_tickets) > 0 ? `Countdown shows from ${p.countdown_start_tickets} sold` : 'Every T-shirt bought gives a ticket'}</small>
                </span>
                <span className={`prz-state pdx-stage is-${G.tone}`}><GIcon size={12} />{G.label}</span>
              </div>
              {total > 0 && (
                <SalesBar sold={sold} total={total} pct={p.sales_progress_percent || 0}
                  leftLabel={(n) => `${n} T-shirt${n === 1 ? '' : 's'} left before the draw`}
                  doneLabel={st === 'drawn' ? 'Sold out · winner picked' : undefined} />
              )}
              <div className="pd-draw">
                <span className={`prz-foot-ico${st === 'ready' ? ' is-amber' : st === 'drawn' ? ' is-gold' : ''}`}>
                  {st === 'drawn' ? <Trophy size={14} /> : st === 'ready' ? <Timer size={14} /> : <CalendarDays size={14} />}
                </span>
                <span>
                  {st === 'drawn' ? (
                    <><b>{p.winner_name || 'Winner picked'}</b><small>{p.winner_ticket}{p.winner_won_at ? ` · ${relative(p.winner_won_at)}` : ''}</small></>
                  ) : p.draw_date ? (
                    <><b>Draw {relative(p.draw_date)}</b><small>{fmtDrawDate(p.draw_date)}, Iraq time</small></>
                  ) : st === 'ready' ? (
                    <><b className="pdx-warn"><AlertCircle size={12} /> No draw date yet</b><small>Sold out. Set the date customers will see.</small></>
                  ) : (
                    <><b>Draw date after sell-out</b><small>You set it once all {total} are sold</small></>
                  )}
                </span>
              </div>
            </div>
          )}
        </section>

        {(p.colors?.length > 0 || p.sizes?.length > 0 || tags.length > 0) && (
          <section className="cm-section">
            <h4>Options</h4>
            <div className="pdx-opts">
              {p.colors?.length > 0 && (
                <div className="pdx-opt-row"><span className="pdx-opt-label">Colours</span>
                  <span className="pdx-chips">{p.colors.map(c => <span key={c.id || c.name} className="pdx-chip"><i style={{ background: c.code }} />{c.name}</span>)}</span></div>
              )}
              {p.sizes?.length > 0 && (
                <div className="pdx-opt-row"><span className="pdx-opt-label">Sizes</span>
                  <span className="pdx-chips">{p.sizes.map(s => <span key={s.id || s.size} className="pdx-chip is-size">{s.size}</span>)}</span></div>
              )}
              {tags.length > 0 && (
                <div className="pdx-opt-row"><span className="pdx-opt-label">Tags</span>
                  <span className="pdx-chips">{tags.map(t => <span key={t} className="pdx-chip is-tag"><Tag size={10} />{t}</span>)}</span></div>
              )}
            </div>
          </section>
        )}

        {p.description && (
          <section className="cm-section">
            <h4>Description</h4>
            <p className="pd-desc">{p.description}</p>
          </section>
        )}
        {p.units_donated > 0 && <p className="prz-note"><Heart size={14} /> {p.units_donated} of these T-shirts were donated at checkout, so they are not shipped.</p>}
      </div>
    </Modal>
  );
};

export default ProductDetailModal;
