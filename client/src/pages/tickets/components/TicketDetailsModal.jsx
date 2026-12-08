import React, { useEffect, useState } from 'react';
import {
  Trophy, X, Copy, Phone, Mail, ShoppingBag, CalendarDays, CheckCircle2, ArrowRight, Dices,
} from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { getImageUrl } from '../../../config/api';
import { resultOf, sourceOf, fmtDay, fmtTime, relative, initials } from '../ticketUtils';

const Img = ({ src, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" onError={() => setFailed(true)} />;
};

const money = (v) => `IQD ${Number(v || 0).toLocaleString('en-US')}`;

/** One raffle ticket: who has it, where it came from, and how its draw went. */
const TicketDetailsModal = ({ ticket: t, onClose, onWinner, onCopy, onOrder, onCustomer, onDraw, canManage = true }) => {
  const [saving, setSaving] = useState(false);
  const R = resultOf(t);
  const Src = sourceOf(t);
  const won = R.key === 'winner';
  const canWin = canManage && !won && !t.campaign_winner_ticket && t.status === 'active';

  const toggleWinner = async () => {
    setSaving(true);
    await onWinner(!won);
    setSaving(false);
  };

  const pay = { paid: 'Paid', pending: 'Unpaid', refunded: 'Refunded', failed: 'Payment failed' }[t.payment_status] || t.payment_status;
  const orderLine = [t.order_status, pay].filter(Boolean).map(v => v[0].toUpperCase() + v.slice(1)).join(' · ');
  const drawLine = won ? 'Won by this ticket' : t.campaign_winner_ticket ? `Winner: ${t.campaign_winner_ticket}` : 'No winner yet';
  const sourceText = t.source === 'donation'
    ? { title: 'Donated at checkout', sub: 'The customer donated the T-shirt, so this order earned 2 tickets instead of 1.' }
    : t.source === 'direct'
      ? { title: 'Added by hand', sub: 'Created by an admin, not from an order.' }
      : { title: 'Bought with a T-shirt', sub: `Worth ${money(t.total_price)} of the order.` };

  return (
    <Modal
      title="Ticket"
      onClose={onClose}
      size="wide"
      footer={(
        <>
          {won && canManage && (
            <button type="button" className="cz-btn cz-btn-secondary tk-foot-left tk-btn-danger" onClick={toggleWinner} disabled={saving}>
              {saving ? <span className="cz-spinner" /> : <X />}Remove winner
            </button>
          )}
          {canWin && (
            <button type="button" className="cz-btn cz-btn-secondary tk-foot-left" onClick={toggleWinner} disabled={saving}>
              {saving ? <span className="cz-spinner" /> : <Trophy />}Mark as winner
            </button>
          )}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
          {t.campaign_id && <button type="button" className="cz-btn cz-btn-primary" onClick={onDraw}><Dices />Open draw</button>}
        </>
      )}
    >
      <div className={`tk-win is-${R.tone}`}>
        <section className="tk-stub">
          <Img src={t.campaign_image || t.product_image} className="tk-stub-img" fallback={<span className="tk-stub-img is-empty"><Trophy size={26} /></span>} />
          <div className="tk-stub-main">
            <div className="tk-stub-kicker">
              <span className={`cu-status is-${R.tone}`}><i />{R.label}</span>
              <span className={`tk-src-pill is-${Src.tone}`}><Src.icon size={11} />{Src.label}</span>
            </div>
            <div className="tk-stub-number">
              <b className="tk-mono">{t.ticket_number}</b>
              <button type="button" className="tk-icon-btn" onClick={() => onCopy(t.ticket_number)} aria-label="Copy ticket number" title="Copy"><Copy size={13} /></button>
            </div>
            <span className="tk-stub-for">for <b>{t.campaign_title || 'a prize'}</b>{t.product_name ? ` · ${t.product_name}` : ''}</span>
            <span className="tk-stub-meta"><CalendarDays size={12} />Issued {fmtDay(t.created_at)}, {fmtTime(t.created_at)} · {relative(t.created_at)}</span>
          </div>
        </section>

        {won && (
          <div className="tk-banner is-gold">
            <span className="tk-banner-ico"><Trophy size={15} /></span>
            <span><b>This ticket won {t.campaign_title || 'the prize'}</b><small>Marked as the winner {t.won_at ? `on ${fmtDay(t.won_at)}, ${fmtTime(t.won_at)}` : ''}</small></span>
          </div>
        )}
        {!won && t.campaign_winner_ticket && (
          <div className="tk-banner">
            <span className="tk-banner-ico"><CheckCircle2 size={15} /></span>
            <span><b>This draw is finished</b><small>The winning ticket is <span className="tk-mono">{t.campaign_winner_ticket}</span>.</small></span>
          </div>
        )}

        <div className="tk-list">
          <div className="tk-item">
            <span className="cu-avatar tk-item-ava" aria-hidden="true">{initials(t.customer_name)}</span>
            <span className="tk-item-main">
              <small>Customer</small>
              <b>{t.customer_name || 'Customer'}</b>
              <span>{[t.customer_phone, t.customer_email].filter(Boolean).join(' · ') || `Customer #${t.customer_id}`}</span>
            </span>
            <span className="tk-item-actions">
              {t.customer_phone && <a className="tk-icon-btn" href={`tel:${t.customer_phone}`} title={`Call ${t.customer_phone}`} aria-label="Call"><Phone size={13} /></a>}
              {t.customer_email && <a className="tk-icon-btn" href={`mailto:${t.customer_email}`} title={`Email ${t.customer_email}`} aria-label="Email"><Mail size={13} /></a>}
              {t.customer_id && <button type="button" className="tk-go" onClick={onCustomer}>Customer<ArrowRight size={12} /></button>}
            </span>
          </div>

          {(t.order_id || t.order_number) && (
            <div className="tk-item">
              <span className="tk-item-ico is-blue"><ShoppingBag size={15} /></span>
              <span className="tk-item-main">
                <small>Order</small>
                <b className="tk-mono">{t.order_number || `#${t.order_id}`}</b>
                <span>{orderLine || 'Order'}</span>
              </span>
              <span className="tk-item-actions">
                {t.order_id && <button type="button" className="tk-go" onClick={onOrder}>Order<ArrowRight size={12} /></button>}
              </span>
            </div>
          )}

          <div className="tk-item">
            <span className={`tk-item-ico ${won ? 'is-won' : 'is-gold'}`}><Trophy size={15} /></span>
            <span className="tk-item-main">
              <small>Draw</small>
              <b>{t.campaign_title || (t.campaign_id ? `Prize #${t.campaign_id}` : 'No prize')}</b>
              <span>{drawLine}</span>
            </span>
            <span className="tk-item-actions">
              {t.campaign_id && <button type="button" className="tk-go" onClick={onDraw}>Draw<ArrowRight size={12} /></button>}
            </span>
          </div>

          <div className="tk-item">
            <span className={`tk-item-ico is-${Src.tone === 'grey' ? 'gold' : Src.tone}`}><Src.icon size={15} /></span>
            <span className="tk-item-main">
              <small>Source</small>
              <b>{sourceText.title}</b>
              <span>{sourceText.sub}</span>
            </span>
          </div>
        </div>

        {canWin && (
          <p className="tk-hint"><Dices size={13} /><span>Winners are normally picked at random on the Draws page. Use <b>Mark as winner</b> only when the winning ticket is already known.</span></p>
        )}
      </div>
    </Modal>
  );
};

export default TicketDetailsModal;
