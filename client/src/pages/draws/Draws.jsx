import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, MoreHorizontal, Eye, Trophy, Ticket, Users, Dices, Shirt, CalendarClock, Download, AlertCircle,
  Timer, CheckCircle2, Heart,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Tabs from '../../components/ui/Tabs';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Pager from '../../components/ui/Pager';
import usePaged from '../../hooks/usePaged';
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import DrawDetailModal from './DrawDetailModal';
import {
  DRAW_STAGE, flattenDraws, drawImage, fmtShort, relative, ticketsCsv,
} from './drawUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import '../campaigns/Campaigns.css';
import './Draws.css';
import SearchClear from '../../components/ui/SearchClear';
import useAccess from '../../utils/useAccess';

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
const STAGE_ORDER = { ready: 0, selling: 1, drawn: 2 };

const Img = ({ src, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

const Draws = () => {
  const { canManage } = useAccess('draws');
  const { canManage: canSetDate } = useAccess('products');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [draws, setDraws] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [openKey, setOpenKey] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);

  const fetchDraws = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/draws`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load draws');
      setDraws(flattenDraws(data));
      return flattenDraws(data);
    } catch (err) {
      setLoadError(true);
      setToast({ type: 'error', message: err.message });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchDraws(); }, [fetchDraws]);

  // /draws?prize=<campaign id> opens that prize's draw (links from Prizes and Products).
  useEffect(() => {
    const id = searchParams.get('prize');
    if (!id || loading) return;
    const hit = draws.find(d => String(d.campaign_id) === id);
    if (hit) setOpenKey(hit.key);
    else if (draws.length) setToast({ type: 'error', message: 'That prize has no draw yet. Link a T-shirt to it first.' });
    setSearchParams({}, { replace: true });
  }, [searchParams, draws, loading, setSearchParams]);

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  const open = openKey ? draws.find(d => d.key === openKey) || null : null;

  const counts = useMemo(() => {
    const by = { all: draws.length, selling: 0, ready: 0, drawn: 0 };
    draws.forEach(d => { by[d.stage] += 1; });
    const live = draws.filter(d => d.stage !== 'drawn');
    return {
      ...by,
      tickets: live.reduce((n, d) => n + (Number(d.tickets_in_pool) || 0), 0),
      people: live.reduce((n, d) => n + (Number(d.participants) || 0), 0),
      noDate: draws.filter(d => d.stage === 'ready' && !d.draw_date).length,
    };
  }, [draws]);

  const shown = useMemo(() => {
    let list = tab === 'all' ? draws : draws.filter(d => d.stage === tab);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(d => [d.campaign_title, d.product_name, d.winner_name, d.winner_ticket]
        .some(v => v && String(v).toLowerCase().includes(q)));
    }
    return [...list].sort((a, b) => STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage]
      || (a.stage === 'drawn' ? Date.parse(b.draw_completed_at || 0) - Date.parse(a.draw_completed_at || 0)
        : a.stage === 'ready' ? (Date.parse(a.draw_date || '9999') - Date.parse(b.draw_date || '9999'))
          : b.pct - a.pct));
  }, [draws, tab, search]);
  const { rows, pager } = usePaged(shown, `${tab}|${search}`);

  const TABS = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'ready', label: 'Ready to draw', count: counts.ready },
    { value: 'selling', label: 'Selling', count: counts.selling },
    { value: 'drawn', label: 'Drawn', count: counts.drawn },
  ];

  const downloadCsv = async (d) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/draws/pool/${d.product_id}/${d.campaign_id}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load the tickets');
      if (!data.tickets?.length) { setToast({ type: 'error', message: 'No tickets to download yet' }); return; }
      ticketsCsv(d, data.tickets);
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const goPrize = (d) => navigate(`/campaigns?prize=${d.campaign_id}`);
  const goShirt = (d, focus) => navigate(`/products?product=${d.product_id}${focus ? `&focus=${focus}` : ''}`);

  const menu = (d, close) => (
    <>
      <div className="cz-menu-group">
        <MenuItem close={close} icon={d.stage === 'ready' && canManage ? Dices : Eye} tone={d.stage === 'ready' && canManage ? 'green' : 'rose'}
          label={d.stage === 'ready' && canManage ? 'Pick the winner' : d.stage === 'drawn' ? 'See the winner' : 'Open draw'} onClick={() => setOpenKey(d.key)} />
        <MenuItem close={close} icon={Download} tone="blue" label="Download tickets (CSV)" onClick={() => downloadCsv(d)} />
      </div>
      <div className="cz-menu-group">
        <MenuItem close={close} icon={Trophy} tone="amber" label="Open prize" onClick={() => goPrize(d)} />
        <MenuItem close={close} icon={Shirt} tone="rose" label="Open T-shirt" onClick={() => goShirt(d)} />
        {d.stage === 'ready' && canSetDate && <MenuItem close={close} icon={CalendarClock} tone="blue" label={d.draw_date ? 'Change draw date' : 'Set draw date'} onClick={() => goShirt(d, 'draw')} />}
      </div>
    </>
  );

  const ready = draws.filter(d => d.stage === 'ready')
    .sort((a, b) => Date.parse(a.draw_date || '9999') - Date.parse(b.draw_date || '9999'));
  const next = ready[0];

  return (
    <Layout fill>
      <div className="orders-page drw-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Draws</h1>
              {draws.length > 0 ? (
                <div className="or-stats">
                  <span className="or-stat"><CheckCircle2 size={13} /><b>{counts.selling}</b> selling</span>
                  {counts.ready > 0 && <span className="or-stat is-alert"><Timer size={13} /><b>{counts.ready}</b> ready to draw</span>}
                  <span className="or-stat"><Trophy size={13} /><b>{counts.drawn}</b> drawn</span>
                  <span className="or-stat"><Ticket size={13} /><b>{counts.tickets}</b> tickets in play</span>
                  <span className="or-stat"><Users size={13} /><b>{counts.people}</b> taking part</span>
                </div>
              ) : (
                <p className="or-sub">Prizes that are selling, ready to draw, and already drawn. Times are Iraq time.</p>
              )}
            </div>
          </div>

          {next && (
            <section className="drw-spot">
              <Img src={drawImage(next)} className="drw-spot-img" fallback={<span className="drw-spot-img is-empty"><Trophy size={22} /></span>} />
              <div className="drw-spot-text">
                <span className="drw-spot-tag"><Timer size={12} /> Ready to draw{ready.length > 1 ? ` · ${ready.length} prizes waiting` : ''}</span>
                <b>{next.campaign_title}</b>
                <small>
                  All {next.total} {next.product_name} sold · {next.tickets_in_pool} tickets from {next.participants} {Number(next.participants) === 1 ? 'person' : 'people'}
                  {next.draw_date ? ` · draw ${relative(next.draw_date)}` : ''}
                </small>
                {!next.draw_date && <span className="drw-spot-warn"><AlertCircle size={12} /> No draw date yet. Customers see one once you set it.</span>}
              </div>
              <div className="drw-spot-actions">
                {!next.draw_date && canSetDate && (
                  <button type="button" className="drw-spot-ghost" onClick={() => goShirt(next, 'draw')}><CalendarClock size={14} /> Set draw date</button>
                )}
                <button type="button" className="drw-spot-btn" onClick={() => setOpenKey(next.key)}>{canManage ? <><Dices size={15} /> Pick the winner</> : <><Eye size={15} /> Open draw</>}</button>
              </div>
            </section>
          )}

          <div className="or-bar">
            <Tabs label="Filter draws" value={tab} onChange={setTab} items={TABS} />
            <div className="or-bar-right">
              <div className="or-search">
                <Search size={13} />
                <input type="text" placeholder="Prize, T-shirt, winner or ticket" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search draws" />
                <SearchClear value={search} onClear={() => setSearch('')} />
              </div>
            </div>
          </div>
        </div>

        <div className="or-scroll">
          <div className="or-card" role="table" aria-label="Draws">
            <div className="or-row drw-row or-head" role="row">
              <span role="columnheader">Prize</span>
              <span role="columnheader">Sales</span>
              <span role="columnheader" className="drw-tk-col">Tickets</span>
              <span role="columnheader">Draw</span>
              <span role="columnheader">Status</span>
              <span role="columnheader"><span className="customers-sr">Actions</span></span>
            </div>

            {loading && draws.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading draws</div>
            ) : loadError && draws.length === 0 ? (
              <div className="cz-empty"><Dices /><span className="cz-empty-title">Could not load draws</span>
                <button type="button" className="or-cta" onClick={fetchDraws}>Try again</button></div>
            ) : shown.length === 0 ? (
              <div className="cz-empty"><Dices />
                <span className="cz-empty-title">{draws.length === 0 ? 'No draws yet' : 'Nothing here'}</span>
                {draws.length === 0 ? 'A draw starts when you link a T-shirt to a prize on the Products page.'
                  : search ? 'No draws match this search.'
                    : { ready: 'Prizes appear here once all their T-shirts are sold.', selling: 'Prizes still selling T-shirts appear here.', drawn: 'Drawn prizes and their winners appear here.' }[tab]}
              </div>
            ) : rows.map((d) => {
              const S = DRAW_STAGE[d.stage];
              return (
                <div
                  key={d.key}
                  role="row"
                  tabIndex={0}
                  className={`or-row drw-row or-item is-${d.stage}`}
                  onClick={() => setOpenKey(d.key)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setOpenKey(d.key); }}
                >
                  <span role="cell" className="drw-who">
                    <Img src={drawImage(d)} className="drw-photo" fallback={<span className="drw-photo is-empty"><Trophy size={17} /></span>} />
                    <span className="drw-who-text">
                      <span className="drw-name">{d.campaign_title}</span>
                      <span className="drw-shirt"><Shirt size={11} />{d.product_name}</span>
                    </span>
                  </span>

                  <span role="cell" className={`drw-sales is-${S.tone}`}>
                    <span className="drw-ring" title={`${d.pct}% sold`}>
                      <svg className="drw-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
                        <circle cx="18" cy="18" r="15.5" className="drw-ring-track" />
                        <circle cx="18" cy="18" r="15.5" className="drw-ring-fill" strokeDasharray={`${(Math.min(100, d.pct) * 97.4) / 100} 97.4`} transform="rotate(-90 18 18)" />
                      </svg>
                      {d.stage === 'drawn' ? <Trophy size={13} /> : <b>{Math.min(100, d.pct)}%</b>}
                    </span>
                    <span className="drw-sales-text">
                      <b>{d.sold} <span>of {d.total} sold</span></b>
                      <small>{d.stage === 'selling' ? `${d.total - d.sold} ticket${d.total - d.sold === 1 ? '' : 's'} left` : d.stage === 'ready' ? 'Sold out · ready' : 'Sold out · closed'}</small>
                    </span>
                  </span>

                  <span role="cell" className="drw-tk drw-tk-col">
                    <b>{d.stage === 'drawn' ? d.tickets_count : d.tickets_in_pool}</b>
                    <small>{d.participants} {Number(d.participants) === 1 ? 'person' : 'people'}{Number(d.donated_tickets) > 0 ? <> · <Heart size={10} /> {d.donated_tickets}</> : null}</small>
                  </span>

                  <span role="cell" className={`drw-when is-${d.stage}`}>
                    {d.stage === 'drawn' ? (
                      <>
                        <span className="drw-winner"><Trophy size={12} />{d.winner_name || 'Winner'}</span>
                        <small className="drw-mono">{d.winner_ticket}{d.draw_completed_at ? ` · ${relative(d.draw_completed_at)}` : ''}</small>
                      </>
                    ) : d.draw_date ? (
                      <>
                        <b>{fmtShort(d.draw_date)}</b>
                        <small>{relative(d.draw_date)}</small>
                      </>
                    ) : d.stage === 'ready' ? (
                      <>
                        <b className="drw-warn"><AlertCircle size={12} /> No date set</b>
                        <small>Sold out</small>
                      </>
                    ) : (
                      <>
                        <b className="drw-muted">After sell-out</b>
                        <small>{d.total - d.sold} left to sell</small>
                      </>
                    )}
                  </span>

                  <span role="cell">
                    <span className={`cu-status is-${S.tone}`}><i />{S.label}</span>
                  </span>

                  <span role="cell" className="drw-act">
                    {d.stage === 'ready' && canManage && (
                      <button type="button" className="drw-pick" onClick={(e) => { e.stopPropagation(); setOpenKey(d.key); }}><Dices size={13} /> Pick</button>
                    )}
                    <span className="cu-actions" onClick={(e) => e.stopPropagation()}>
                      <Dropdown
                        label={`Actions for ${d.campaign_title}`}
                        button={({ open: isOpen, toggle }) => (
                          <button type="button" className={`cu-kebab${isOpen ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen} aria-label={`Actions for ${d.campaign_title}`}>
                            <MoreHorizontal size={16} />
                          </button>
                        )}
                      >
                        {(close) => menu(d, close)}
                      </Dropdown>
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <Pager {...pager} noun="draws" />

        {open && (
          <DrawDetailModal
            draw={open}
            ask={ask}
            onClose={() => setOpenKey(null)}
            onPrize={() => goPrize(open)}
            onShirt={(focus) => goShirt(open, focus)}
            onOrder={(id) => navigate(`/orders/${id}`)}
            onToast={setToast}
            canManage={canManage}
            canSetDate={canSetDate}
            onPicked={async () => {
              const list = await fetchDraws();
              if (list && !list.some(d => d.key === open.key)) setOpenKey(null);
            }}
          />
        )}
      </div>
    </Layout>
  );
};

export default Draws;
