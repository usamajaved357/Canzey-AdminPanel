import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trophy, Pencil, Trash2, Ticket, Heart, Users, Wallet, Shirt, Dices, CalendarDays, Timer, Link2,
  CheckCircle2, EyeOff, Flag, AlertCircle, ChevronRight, ShoppingBag, CalendarClock,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { getImageUrl, API_BASE_URL } from '../../config/api';
import { formatIQD } from '../../utils/money';
import SalesBar from './SalesBar';
import { PRIZE_STATES, stateOf, categoryLabel, fmtDate, fmtDrawDate, relative } from './prizeUtils';

const STATUSES = [
  { value: 'active', label: 'Show in app', icon: CheckCircle2, tone: 'is-green' },
  { value: 'inactive', label: 'Hidden', icon: EyeOff, tone: '' },
  { value: 'closed', label: 'Closed', icon: Flag, tone: 'is-red' },
];
const STATUS_NOTE = {
  active: 'Customers see it and can buy its T-shirt.',
  inactive: 'Not in the app. Its T-shirt cannot be bought.',
  closed: 'Ended without a draw. Sales are stopped.',
};

const Img = ({ src, className, fallback = null }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" onError={() => setFailed(true)} />;
};

/** Prize window: gallery, status, numbers, sales and draw, latest tickets. */
const PrizeDetailModal = ({ campaign: c, onClose, onEdit, onDelete, onStatus, onTickets, onDraw, canManage = true }) => {
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  const [tickets, setTickets] = useState(null);

  const images = (c.images?.length ? c.images.map(i => i.image_url) : [c.image_url]).filter(Boolean);
  const st = stateOf(c);
  const S = PRIZE_STATES[st];
  const SIcon = S.icon;
  const total = c.shirts_allocated != null ? Number(c.shirts_allocated) : null;
  const sold = Number(c.shirts_sold || 0);
  const pct = c.sales_progress_percent || 0;

  // Back to the cover when another prize opens or the photo list changes after an edit
  useEffect(() => { setActive(0); }, [c.id, images.length]);

  useEffect(() => {
    let live = true;
    setTickets(null);
    fetch(`${API_BASE_URL}/api/tickets/admin/all?campaign_id=${c.id}&limit=6`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    })
      .then(r => r.json())
      .then(d => { if (live) setTickets(d.success ? d.tickets || [] : []); })
      .catch(() => { if (live) setTickets([]); });
    return () => { live = false; };
  }, [c.id, c.tickets_count]);

  const go = (path) => { onClose(); navigate(path); };

  return (
    <Modal
      title="Prize"
      onClose={onClose}
      size="wide"
      footer={(
        <>
          {canManage && <button type="button" className="cz-btn cz-btn-danger pd-delete" onClick={onDelete}><Trash2 />Delete</button>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
          {canManage && <button type="button" className="cz-btn cz-btn-primary" onClick={() => onEdit(c)}><Pencil />Edit prize</button>}
        </>
      )}
    >
      <div className={`pd is-${S.tone}`}>
        {/* hero */}
        <div className="pd-hero">
          <div className="pd-gallery">
            <div className="pd-main">
              <Img src={images[Math.min(active, images.length - 1)]} className="pd-main-img" fallback={<span className="pd-main-img is-empty"><Trophy size={40} /></span>} />
              <span className={`prz-state is-${S.tone}`}><SIcon size={12} />{S.label}</span>
            </div>
            {images.length > 1 && (
              <div className="pd-thumbs">
                {images.map((u, i) => (
                  <button key={u} type="button" className={`pd-thumb${i === active ? ' is-on' : ''}`} onClick={() => setActive(i)} aria-label={`Image ${i + 1}`}>
                    <Img src={u} fallback={<span />} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pd-info">
            <div className="pd-kicker">
              <span className="prz-cat">{categoryLabel(c.category)}</span>
              <span className="pd-id">#{c.id}</span>
            </div>
            <h3 className="pd-title">{c.title}</h3>
            {c.description && <p className="pd-desc">{c.description}</p>}
            <div className="pd-meta">
              <span><CalendarDays size={13} />Created {fmtDate(c.created_at, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              {c.start_at && (
                <span><CalendarClock size={13} />{Date.parse(c.start_at) > Date.now() ? 'Starts' : 'Started'} {fmtDate(c.start_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}</span>
              )}
            </div>

            {st !== 'won' ? (
              <div className="pd-status">
                <span className="pd-label">In the app</span>
                <div className="cm-seg" role="radiogroup" aria-label="Prize status">
                  {STATUSES.map(s => {
                    const Icon = s.icon;
                    const on = c.status === s.value;
                    return (
                      <button key={s.value} type="button" role="radio" aria-checked={on}
                        className={`cm-seg-btn ${s.tone}${on ? ' is-on' : ''}`}
                        disabled={!canManage && !on}
                        onClick={() => { if (!on && canManage) onStatus(s.value); }}>
                        <Icon size={13} />{s.label}
                      </button>
                    );
                  })}
                </div>
                <span className="cm-status-note">{STATUS_NOTE[c.status]}</span>
              </div>
            ) : (
              <div className="pd-winner">
                <span className="pd-winner-ico"><Trophy size={18} /></span>
                <span>
                  <small>Winner</small>
                  <b>{c.winner_name || 'Customer'}</b>
                  <em>{c.winner_ticket} · picked {relative(c.winner_at)}</em>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* numbers */}
        <div className="cm-stats">
          <div className="cm-stat"><span className="cm-stat-ico"><Shirt size={15} /></span>
            <span><b>{total != null ? `${sold} / ${total}` : sold}</b><small>Shirts sold</small></span></div>
          <div className="cm-stat is-amber"><span className="cm-stat-ico"><Ticket size={15} /></span>
            <span><b>{c.tickets_count}</b><small>{c.donated_tickets ? `${c.donated_tickets} from donations` : 'Tickets issued'}</small></span></div>
          <div className="cm-stat is-gold"><span className="cm-stat-ico"><Users size={15} /></span>
            <span><b>{c.participants}</b><small>Customers in</small></span></div>
          <div className="cm-stat is-green"><span className="cm-stat-ico"><Wallet size={15} /></span>
            <span><b>{formatIQD(c.paid_revenue)}</b><small>Paid sales</small></span></div>
        </div>

        {/* quick actions */}
        <div className="cm-actions">
          <button type="button" className="cm-chip-btn" onClick={onTickets}><Ticket size={13} />View tickets</button>
          {st === 'ready' && <button type="button" className="cm-chip-btn pd-chip-draw" onClick={onDraw}><Dices size={13} />Pick the winner</button>}
          <button type="button" className="cm-chip-btn" onClick={() => go('/products')}>{c.product_id ? <><Shirt size={13} />Open T-shirt</> : <><Link2 size={13} />Link a T-shirt</>}</button>
          <button type="button" className="cm-chip-btn" onClick={() => go(`/orders?search=${encodeURIComponent(c.product_name || c.title)}`)}><ShoppingBag size={13} />Orders</button>
        </div>

        {/* sales and draw */}
        <section className="cm-section">
          <h4>Sales and draw</h4>
          {c.product_id ? (
            <div className="pd-sale">
              <div className="pd-shirt">
                <Img src={c.product_image} className="pd-shirt-img" fallback={<span className="pd-shirt-img is-empty"><Shirt size={18} /></span>} />
                <span className="pd-shirt-text">
                  <b>{c.product_name || 'Linked T-shirt'}</b>
                  <small>{c.countdown_start_tickets ? `Countdown shows from ${c.countdown_start_tickets} tickets` : 'Linked T-shirt'}</small>
                </span>
                {c.product_status && c.product_status !== 'active' && <span className="prz-warn">T-shirt {c.product_status}</span>}
              </div>
              {total != null && (
                <SalesBar sold={sold} total={total} pct={pct} leftLabel={(n) => `${n} shirt${n === 1 ? '' : 's'} left before the draw`} doneLabel={st === 'won' ? 'Sold out · winner picked' : undefined} />
              )}
              <div className="pd-draw">
                <span className={`prz-foot-ico${st === 'ready' ? ' is-amber' : st === 'won' ? ' is-gold' : ''}`}>{st === 'ready' ? <Timer size={14} /> : st === 'won' ? <Trophy size={14} /> : <CalendarDays size={14} />}</span>
                <span>
                  {st === 'won' ? (
                    <><b>Drawn {relative(c.winner_at)}</b><small>{c.winner_at ? `${fmtDrawDate(c.winner_at)}, Iraq time` : 'Winner picked'}</small></>
                  ) : c.draw_date ? (
                    <><b>Draw {relative(c.draw_date)}</b><small>{fmtDrawDate(c.draw_date)}, Iraq time</small></>
                  ) : (
                    <><b>No draw date yet</b><small>Set it on the T-shirt in Products</small></>
                  )}
                </span>
              </div>
            </div>
          ) : (
            <button type="button" className="prz-shirt is-missing" onClick={() => go('/products')}>
              <AlertCircle size={14} /> No T-shirt linked. Customers can't buy into this prize yet. <span>Link one →</span>
            </button>
          )}
        </section>

        {/* latest tickets */}
        <section className="cm-section">
          <div className="cm-section-head">
            <h4>Latest tickets</h4>
            {c.tickets_count > 0 && (
              <button type="button" className="cm-link-btn" onClick={onTickets}>See all {c.tickets_count}<ChevronRight size={13} /></button>
            )}
          </div>
          {tickets === null ? (
            <div className="cm-muted"><span className="cz-spinner" /> Loading tickets</div>
          ) : tickets.length === 0 ? (
            <div className="cm-muted"><Ticket size={14} /> No tickets yet. They appear when the linked T-shirt is bought.</div>
          ) : (
            <ul className="pd-tickets">
              {tickets.map(t => {
                const donated = t.source === 'donation';
                const won = Number(t.is_winner) === 1;
                return (
                  <li key={t.id}>
                    <button type="button" className="pd-ticket" onClick={() => t.order_id && go(`/orders/${t.order_id}`)} disabled={!t.order_id}>
                      <span className={`pd-ticket-ico${won ? ' is-gold' : donated ? ' is-rose' : ''}`}>{won ? <Trophy size={14} /> : donated ? <Heart size={14} /> : <Ticket size={14} />}</span>
                      <span className="pd-ticket-main">
                        <b>{t.ticket_number}</b>
                        <small>{t.customer_name?.trim() || 'Customer'}{t.order_number ? ` · ${t.order_number}` : ''}</small>
                      </span>
                      <span className="pd-ticket-side">
                        {won ? <span className="pd-pill is-gold">Winner</span> : donated ? <span className="pd-pill is-rose">Donated</span> : <span className="pd-pill">{t.source === 'direct' ? 'Added' : 'Bought'}</span>}
                        <small>{relative(t.created_at)}</small>
                      </span>
                      {t.order_id && <ChevronRight size={14} className="pd-ticket-go" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
};

export default PrizeDetailModal;
