import React, { useEffect, useState } from 'react';
import {
  Trophy, X, Copy, Phone, Mail, User, ShoppingBag, CalendarDays, CheckCircle2, ArrowRight,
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
const TicketDetailsModal = ({ ticket: t, onClose, onWinner, onCopy, onOrder, onCustomer, onDraw }) => {
  const [saving, setSaving] = useState(false);
  const R = resultOf(t);
  const Src = sourceOf(t);
  const won = R.key === 'winner';
  const canWin = !won && !t.campaign_winner_ticket && t.status === 'active';

  const toggleWinner = async () => {
    setSaving(true);
    await onWinner(!won);
    setSaving(false);
  };

  return (
    <Modal
      title="Ticket"
      onClose={onClose}
      size="wide"
      footer={(
        <>
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
          {won && (
            <button type="button" className="cz-btn cz-btn-danger" onClick={toggleWinner} disabled={saving}>
              {saving ? <span className="cz-spinner" /> : <X />}Remove winner
            </button>
          )}
          {canWin && (
            <button type="button" className="cz-btn cz-btn-primary" onClick={toggleWinner} disabled={saving}>
              {saving ? <span className="cz-spinner" /> : <Trophy />}Mark as winner
            </button>
          )}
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
            <span className="tk-stub-meta"><CalendarDays size={12} />Issued {fmtDay(t.created_at)}, {fmtTime(t.created_at)} · {relative(t.created_at)}</span>
          </div>
        </section>

        {won && (
          <div className="tk-banner is-gold">
            <Trophy size={16} />
            <span><b>This ticket won {t.campaign_title || 'the prize'}</b><small>Marked {t.won_at ? `${fmtDay(t.won_at)}, ${fmtTime(t.won_at)}` : 'as the winner'}</small></span>
          </div>
        )}
        {!won && t.campaign_winner_ticket && (
          <div className="tk-banner">
            <CheckCircle2 size={16} />
            <span><b>The draw is done</b><small>The winning ticket is <span className="tk-mono">{t.campaign_winner_ticket}</span>.</small></span>
          </div>
        )}

        <div className="tk-facts">
          <section className="tk-fact">
            <h4><User size={13} />Customer</h4>
            <span className="tk-fact-who">
              <span className="cu-avatar tk-avatar" aria-hidden="true">{initials(t.customer_name)}</span>
              <b>{t.customer_name || 'Customer'}</b>
            </span>
            <span className="tk-fact-links">
              {t.customer_phone && <a className="cm-chip-btn" href={`tel:${t.customer_phone}`}><Phone size={12} />{t.customer_phone}</a>}
              {t.customer_email && <a className="cm-chip-btn" href={`mailto:${t.customer_email}`}><Mail size={12} />Email</a>}
            </span>
            {t.customer_email && <small className="tk-fact-sub">{t.customer_email}</small>}
            {t.customer_id && <button type="button" className="tk-fact-go" onClick={onCustomer}>Find customer <ArrowRight size={12} /></button>}
          </section>

          <section className="tk-fact">
            <h4><ShoppingBag size={13} />Order</h4>
            {t.order_id || t.order_number ? <b className="tk-mono">{t.order_number || `#${t.order_id}`}</b> : <b className="tk-muted">No order</b>}
            <dl className="tk-kv">
              {t.order_status && <><dt>Status</dt><dd className="tk-cap">{t.order_status}</dd></>}
              {t.payment_status && <><dt>Payment</dt><dd className="tk-cap">{t.payment_status}</dd></>}
              <dt>Ticket value</dt><dd>{money(t.total_price)}</dd>
              <dt>Source</dt><dd>{Src.hint}</dd>
            </dl>
            {t.order_id && <button type="button" className="tk-fact-go" onClick={onOrder}>Open order <ArrowRight size={12} /></button>}
          </section>

          <section className="tk-fact">
            <h4><Trophy size={13} />Prize</h4>
            <b>{t.campaign_title || (t.campaign_id ? `Prize #${t.campaign_id}` : 'No prize')}</b>
            <dl className="tk-kv">
              {t.product_name && <><dt>T-shirt</dt><dd>{t.product_name}</dd></>}
              <dt>Draw</dt>
              <dd>{won ? 'Won by this ticket' : t.campaign_winner_ticket ? 'Winner picked' : 'No winner yet'}</dd>
            </dl>
            {t.campaign_id && <button type="button" className="tk-fact-go" onClick={onDraw}>Open draw <ArrowRight size={12} /></button>}
          </section>
        </div>

        {canWin && (
          <p className="tk-note">To pick a winner fairly, use <b>Open draw</b>: it draws a random ticket from everyone taking part. Use <b>Mark as winner</b> here only when you already know the winning ticket.</p>
        )}
      </div>
    </Modal>
  );
};

export default TicketDetailsModal;
