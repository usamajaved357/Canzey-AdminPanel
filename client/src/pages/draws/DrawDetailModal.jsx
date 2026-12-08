import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy, Ticket, Users, Heart, Shirt, CalendarDays, CalendarClock, Dices, Download, Search, Phone, Mail,
  ShoppingBag, AlertCircle, RotateCcw, CheckCircle2, Timer, X,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import SalesBar from '../campaigns/SalesBar';
import SearchClear from '../../components/ui/SearchClear';
import {
  DRAW_STAGE, drawImage, fmtDrawDate, fmtShort, relative, randomIndex, ticketsCsv,
} from './drawUtils';

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
const PAGE = 60;

const Img = ({ src, className, fallback = null }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" onError={() => setFailed(true)} />;
};

const sourceOf = (t) => (t.source === 'donation'
  ? { label: 'Donated', tone: 'rose', icon: Heart }
  : t.source === 'direct' ? { label: 'Added', tone: '', icon: Ticket } : { label: 'Bought', tone: '', icon: Ticket });

/** One prize's draw: progress, every ticket in it, and picking (or showing) the winner. */
const DrawDetailModal = ({ draw: d, ask, onClose, onPrize, onShirt, onOrder, onToast, onPicked, canManage = true, canSetDate = true }) => {
  const S = DRAW_STAGE[d.stage];
  const SIcon = S.icon;
  const [tickets, setTickets] = useState(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [pick, setPick] = useState(null); // the ticket about to become the winner
  const [rolling, setRolling] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/draws/pool/${d.product_id}/${d.campaign_id}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load the tickets');
      setTickets(data.tickets || []);
    } catch (err) {
      setTickets([]);
      onToast({ type: 'error', message: err.message });
    }
  }, [d.product_id, d.campaign_id, onToast]);

  useEffect(() => { setTickets(null); setPick(null); loadTickets(); }, [loadTickets]);

  const shown = useMemo(() => {
    const list = tickets || [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(t => [t.ticket_number, t.customer_name, t.customer_email, t.customer_phone, t.order_number]
      .some(v => v && String(v).toLowerCase().includes(q)));
  }, [tickets, query]);

  const winner = tickets?.find(t => Number(t.is_winner) === 1) || null;
  const pool = tickets || [];

  // Short shuffle through real tickets, then land on a fair random one.
  const drawRandom = () => {
    if (!pool.length || rolling) return;
    setRolling(true);
    let n = 0;
    const spin = setInterval(() => {
      setPick(pool[Math.floor(Math.random() * pool.length)]);
      n += 1;
      if (n >= 14) {
        clearInterval(spin);
        setPick(pool[randomIndex(pool.length)]);
        setRolling(false);
      }
    }, 70);
  };

  const confirmWinner = async () => {
    if (!pick || saving) return;
    const name = pick.customer_name?.trim() || 'This customer';
    const ok = await ask({
      title: 'Make this ticket the winner?', tone: 'green', icon: Trophy, confirm: 'Confirm winner', cancel: 'Go back',
      body: `${name} wins ${d.campaign_title}. They get a "You won!" notification, and everyone else with a ticket is told the draw is complete. Only confirm once you are sure.`,
    }, pick.ticket_number);
    if (!ok) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/tickets/admin/mark-winner/${pick.id}`, {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ is_winner: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not save the winner');
      onToast({ type: 'success', message: `${name} is the winner` });
      setPick(null);
      await Promise.all([loadTickets(), onPicked()]);
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const contact = (t) => [t?.customer_phone, t?.customer_email].filter(Boolean);
  const w = d.stage === 'drawn' ? {
    name: d.winner_name || winner?.customer_name, ticket: d.winner_ticket || winner?.ticket_number,
    phone: d.winner_phone || winner?.customer_phone, email: d.winner_email || winner?.customer_email,
    orderId: d.winner_order_id || winner?.order_id, order: d.winner_order_number || winner?.order_number,
    at: d.draw_completed_at || winner?.won_at, donated: (d.winner_source || winner?.source) === 'donation',
  } : null;

  return (
    <Modal
      title="Draw"
      onClose={onClose}
      size="wide"
      footer={(
        <>
          <button type="button" className="cz-btn cz-btn-secondary drw-foot-left" onClick={onPrize}><Trophy />Open prize</button>
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
          {d.stage === 'ready' && (
            pick ? (
              <button type="button" className="cz-btn cz-btn-primary drw-confirm-btn" onClick={confirmWinner} disabled={saving || rolling}>
                {saving ? <span className="cz-spinner" /> : <CheckCircle2 />}Confirm winner
              </button>
            ) : (
              <button type="button" className="cz-btn cz-btn-primary" onClick={drawRandom} disabled={!pool.length || rolling}><Dices />Draw a random ticket</button>
            )
          )}
        </>
      )}
    >
      <div className={`pd drw is-${S.tone}`}>
        <div className="pd-hero drw-hero">
          <div className="pd-main drw-main">
            <Img src={drawImage(d)} className="pd-main-img" fallback={<span className="pd-main-img is-empty"><Trophy size={36} /></span>} />
          </div>
          <div className="pd-info">
            <div className="pd-kicker">
              <span className={`prz-state is-${S.tone}`}><SIcon size={12} />{S.label}</span>
              <span className="pd-id">Prize #{d.campaign_id}</span>
            </div>
            <h3 className="pd-title">{d.campaign_title}</h3>
            <div className="pd-meta">
              <span><Shirt size={13} />{d.product_name}</span>
              {d.stage === 'drawn' && w?.at ? <span><Trophy size={13} />Drawn {fmtShort(w.at)}</span>
                : d.draw_date ? <span><CalendarDays size={13} />Draw {fmtDrawDate(d.draw_date)}</span>
                  : <span><CalendarClock size={13} />{d.stage === 'ready' ? 'No draw date yet' : 'Draw date set after sell-out'}</span>}
            </div>
            <div className="drw-hero-bar">
              <SalesBar sold={d.sold} total={d.total} pct={d.pct}
                leftLabel={(n) => `${n} T-shirt${n === 1 ? '' : 's'} left before the draw`}
                doneLabel={d.stage === 'drawn' ? 'Sold out · winner picked' : 'Sold out · ready for the draw'} />
            </div>
          </div>
        </div>

        <div className="cm-stats">
          <div className="cm-stat is-green"><span className="cm-stat-ico"><Shirt size={15} /></span>
            <span><b>{d.sold}/{d.total}</b><small>T-shirts sold</small></span></div>
          <div className="cm-stat is-amber"><span className="cm-stat-ico"><Ticket size={15} /></span>
            <span><b>{d.tickets_count ?? pool.length}</b><small>Tickets</small></span></div>
          <div className="cm-stat is-gold"><span className="cm-stat-ico"><Users size={15} /></span>
            <span><b>{d.participants ?? 0}</b><small>{Number(d.participants) === 1 ? 'Person' : 'People'} taking part</small></span></div>
          <div className="cm-stat"><span className="cm-stat-ico"><Heart size={15} /></span>
            <span><b>{d.donated_tickets ?? 0}</b><small>From donations</small></span></div>
        </div>

        {/* the draw itself */}
        {d.stage === 'drawn' && w && (
          <section className="drw-winner-card">
            <span className="drw-winner-badge"><Trophy size={22} /></span>
            <span className="drw-winner-main">
              <small>Winner</small>
              <b>{w.name || 'Customer'}</b>
              <span className="drw-mono">{w.ticket}{w.donated ? ' · from a donation' : ''}{w.at ? ` · ${relative(w.at)}` : ''}</span>
            </span>
            <span className="drw-winner-links">
              {w.phone && <a className="cm-chip-btn" href={`tel:${w.phone}`}><Phone size={13} />{w.phone}</a>}
              {w.email && <a className="cm-chip-btn" href={`mailto:${w.email}`}><Mail size={13} />Email</a>}
              {w.orderId && <button type="button" className="cm-chip-btn" onClick={() => onOrder(w.orderId)}><ShoppingBag size={13} />{w.order || 'Order'}</button>}
            </span>
          </section>
        )}

        {d.stage === 'selling' && (
          <p className="prz-note"><Timer size={14} /> The draw opens when all {d.total} T-shirts are sold. {d.total - d.sold} to go. You can look through the tickets in the meantime.</p>
        )}

        {d.stage === 'ready' && !canManage && (
          <p className="prz-note"><Dices size={14} /> Ready for the draw. Someone with Manage access to Draws picks the winner.</p>
        )}

        {d.stage === 'ready' && canManage && (
          <section className={`drw-stage${pick ? ' has-pick' : ''}${rolling ? ' is-rolling' : ''}`}>
            {!d.draw_date && (
              <div className="drw-stage-warn">
                <AlertCircle size={14} />
                <span>No draw date is set, so customers don't know when the draw happens.</span>
                {canSetDate && <button type="button" className="cm-link-btn" onClick={() => onShirt('draw')}>Set draw date</button>}
              </div>
            )}
            {pick ? (
              <div className="drw-pick-card">
                <span className="drw-pick-ico"><Ticket size={20} /></span>
                <span className="drw-pick-main">
                  <small>{rolling ? 'Drawing…' : 'Selected ticket'}</small>
                  <b className="drw-mono">{pick.ticket_number}</b>
                  <span>{pick.customer_name?.trim() || 'Customer'}{pick.order_number ? ` · ${pick.order_number}` : ''}</span>
                  {!rolling && contact(pick).length > 0 && <em>{contact(pick).join(' · ')}</em>}
                </span>
                {!rolling && (
                  <span className="drw-pick-actions">
                    <button type="button" className="cm-chip-btn" onClick={drawRandom}><RotateCcw size={13} />Draw again</button>
                    <button type="button" className="cm-chip-btn" onClick={() => setPick(null)}><X size={13} />Clear</button>
                  </span>
                )}
              </div>
            ) : (
              <div className="drw-stage-intro">
                <span className="drw-stage-ico"><Dices size={20} /></span>
                <span>
                  <b>Pick the winner</b>
                  <small>Draw a random ticket (every ticket has the same chance), or choose one from the list below. Nothing is saved until you confirm.</small>
                </span>
                <button type="button" className="drw-stage-btn" onClick={drawRandom} disabled={!pool.length}><Dices size={15} />Draw a random ticket</button>
              </div>
            )}
          </section>
        )}

        {/* tickets */}
        <section className="cm-section">
          <div className="cm-section-head">
            <h4>Tickets{tickets ? ` (${tickets.length})` : ''}</h4>
            {tickets?.length > 0 && (
              <button type="button" className="cm-link-btn" onClick={() => ticketsCsv(d, tickets)}><Download size={13} />&nbsp;Download CSV</button>
            )}
          </div>
          {tickets === null ? (
            <div className="cm-muted"><span className="cz-spinner" /> Loading tickets</div>
          ) : tickets.length === 0 ? (
            <div className="cm-muted"><Ticket size={14} /> No tickets yet. They appear when the linked T-shirt is bought.</div>
          ) : (
            <>
              {tickets.length > 6 && (
                <div className="or-search drw-tk-search">
                  <Search size={13} />
                  <input type="text" placeholder="Ticket, name, phone or order" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} aria-label="Search tickets" />
                  <SearchClear value={query} onClear={() => { setQuery(''); setLimit(PAGE); }} />
                </div>
              )}
              {shown.length === 0 ? (
                <div className="cm-muted"><Search size={14} /> No tickets match this search.</div>
              ) : (
                <ul className="pd-tickets drw-tickets">
                  {shown.slice(0, limit).map(t => {
                    const won = Number(t.is_winner) === 1;
                    const src = sourceOf(t);
                    const chosen = pick?.id === t.id;
                    return (
                      <li key={t.id} className={`drw-tk-row${won ? ' is-won' : ''}${chosen ? ' is-chosen' : ''}`}>
                        <span className={`pd-ticket-ico${won ? ' is-gold' : src.tone ? ` is-${src.tone}` : ''}`}>{won ? <Trophy size={14} /> : <src.icon size={14} />}</span>
                        <span className="pd-ticket-main">
                          <b>{t.ticket_number}</b>
                          <small>{t.customer_name?.trim() || 'Customer'}{t.order_number ? ` · ${t.order_number}` : ''}</small>
                        </span>
                        <span className="drw-tk-contact">{t.customer_phone || t.customer_email || ''}</span>
                        <span className="pd-ticket-side">
                          {won ? <span className="pd-pill is-gold">Winner</span> : <span className={`pd-pill${src.tone ? ` is-${src.tone}` : ''}`}>{src.label}</span>}
                          <small>{relative(t.created_at)}</small>
                        </span>
                        {d.stage === 'ready' && canManage && (
                          <button type="button" className={`drw-tk-pick${chosen ? ' is-on' : ''}`} onClick={() => setPick(chosen ? null : t)} disabled={rolling || saving}>
                            {chosen ? <><CheckCircle2 size={12} />Selected</> : 'Choose'}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {shown.length > limit && (
                <button type="button" className="drw-more" onClick={() => setLimit(l => l + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit}</button>
              )}
            </>
          )}
        </section>
      </div>
    </Modal>
  );
};

export default DrawDetailModal;
