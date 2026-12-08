import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus, Trophy, Search, ChevronDown, Check, ArrowDownUp, MoreHorizontal, Eye, Pencil, Ticket, Trash2,
  Shirt, Link2, Users, Wallet, Heart, AlertCircle, CalendarDays, Dices, Timer,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Tabs from '../../components/ui/Tabs';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Pager from '../../components/ui/Pager';
import usePaged from '../../hooks/usePaged';

const PRIZE_PAGE_SIZES = [12, 24, 48, 96];
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import { getImageUrl, API_BASE_URL } from '../../config/api';
import { formatIQD } from '../../utils/money';
import PrizeFormModal from './PrizeFormModal';
import SalesBar from './SalesBar';
import PrizeDetailModal from './PrizeDetailModal';
import { PRIZE_STATES, stateOf, imageOf, categoryLabel, fmtDrawDate, relative, statusAsk } from './prizeUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import './Campaigns.css';
import SearchClear from '../../components/ui/SearchClear';
import useAccess from '../../utils/useAccess';
import { useUser } from '../../context/UserContext';

const SORTS = [
  { value: 'newest', label: 'Newest first', fn: (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id },
  { value: 'draw', label: 'Draw date', fn: (a, b) => (Date.parse(a.draw_date) || Infinity) - (Date.parse(b.draw_date) || Infinity) },
  { value: 'sold', label: 'Most sold', fn: (a, b) => (b.sales_progress_percent || 0) - (a.sales_progress_percent || 0) },
  { value: 'tickets', label: 'Most tickets', fn: (a, b) => b.tickets_count - a.tickets_count },
  { value: 'name', label: 'Name A–Z', fn: (a, b) => a.title.localeCompare(b.title) },
];

const Img = ({ src, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const Campaigns = () => {
  const { canManage } = useAccess('prizes');
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [form, setForm] = useState(null); // { prize } | { create: true }
  const [detail, setDetail] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);

  const fetchCampaigns = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/campaigns`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load prizes');
      setCampaigns(data.campaigns || []);
      return data.campaigns || [];
    } catch (err) {
      setLoadError(true);
      setToast({ type: 'error', message: err.message });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCampaigns(); }, [fetchCampaigns]);

  // ?prize=<id> opens that prize's window (Products links here).
  // ?new=1 opens Create prize (the Overview "New prize" button links here).
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: me } = useUser();
  useEffect(() => {
    if (searchParams.get('new') !== '1' || !me) return; // wait for the account so access is known
    if (canManage) setForm({ create: true });
    setSearchParams({}, { replace: true });
  }, [searchParams, me, canManage, setSearchParams]);
  useEffect(() => {
    const id = Number(searchParams.get('prize'));
    if (!id || loading) return;
    const found = campaigns.find(c => c.id === id);
    if (found) setDetail(found);
    setSearchParams({}, { replace: true });
  }, [searchParams, loading, campaigns, setSearchParams]);

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  const changeStatus = async (prize, to) => {
    if (!(await ask(statusAsk(to), prize.title))) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/campaigns/${prize.id}/status`, {
        method: 'PATCH', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ status: to }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change the status');
      const list = await fetchCampaigns();
      if (detail) setDetail(list?.find(c => c.id === prize.id) || null);
      setToast({ type: 'success', message: { active: 'Prize is showing in the app', inactive: 'Prize hidden from the app', closed: 'Prize closed' }[to] });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const deletePrize = async (prize) => {
    const first = await ask({
      title: 'Delete this prize?', tone: 'red', icon: Trash2, confirm: 'Delete prize', cancel: 'Keep it',
      body: 'The prize and its images are removed. This cannot be undone.',
    }, prize.title);
    if (!first) return;
    const send = (force) => fetch(`${API_BASE_URL}/api/admin/campaigns/${prize.id}${force ? '?force=1' : ''}`, { method: 'DELETE', headers: authHeaders() });
    try {
      let res = await send(false);
      if (res.status === 409) {
        const info = await res.json();
        const again = await ask({
          title: `Also delete ${info.ticket_count} ticket${info.ticket_count === 1 ? '' : 's'}?`, tone: 'red', icon: Ticket,
          confirm: 'Delete prize and tickets', cancel: 'Keep it',
          body: `Customers hold ${info.ticket_count} ticket${info.ticket_count === 1 ? '' : 's'} for this prize. Deleting it deletes those tickets for good, and customers will no longer see them in the app. Hiding or closing the prize keeps them.`,
        }, prize.title);
        if (!again) return;
        res = await send(true);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not delete the prize');
      setDetail(null);
      await fetchCampaigns();
      setToast({ type: 'success', message: 'Prize deleted' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const counts = useMemo(() => {
    const by = { all: campaigns.length, active: 0, ready: 0, hidden: 0, ended: 0 };
    campaigns.forEach(c => { by[PRIZE_STATES[stateOf(c)].tab] += 1; });
    return {
      ...by,
      tickets: campaigns.reduce((n, c) => n + (c.tickets_count || 0), 0),
      revenue: campaigns.reduce((n, c) => n + (c.paid_revenue || 0), 0),
      selling: campaigns.filter(c => stateOf(c) === 'live').length,
    };
  }, [campaigns]);

  const shown = useMemo(() => {
    let list = tab === 'all' ? campaigns : campaigns.filter(c => PRIZE_STATES[stateOf(c)].tab === tab);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(c => c.title?.toLowerCase().includes(q) || c.product_name?.toLowerCase().includes(q) || String(c.id) === q.replace(/^#/, ''));
    }
    return [...list].sort((SORTS.find(s => s.value === sort) || SORTS[0]).fn);
  }, [campaigns, tab, search, sort]);
  const { rows, pager } = usePaged(shown, `${tab}|${search}|${sort}`, 12);

  const TABS = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'active', label: 'Active', count: counts.active },
    { value: 'ready', label: 'Ready to draw', count: counts.ready },
    { value: 'hidden', label: 'Hidden', count: counts.hidden },
    { value: 'ended', label: 'Ended', count: counts.ended },
  ];

  const ticketsLink = (c) => navigate(`/tickets?prize=${c.id}`);

  const menu = (c, close) => {
    const st = stateOf(c);
    return (
      <>
        <div className="cz-menu-group">
          <MenuItem close={close} icon={Eye} tone="rose" label="Open details" onClick={() => setDetail(c)} />
          {canManage && <MenuItem close={close} icon={Pencil} tone="blue" label="Edit prize" onClick={() => setForm({ prize: c })} />}
          <MenuItem close={close} icon={Ticket} tone="amber" label={c.tickets_count ? `View ${c.tickets_count} ticket${c.tickets_count === 1 ? '' : 's'}` : 'View tickets'} onClick={() => ticketsLink(c)} />
          {st === 'ready' && <MenuItem close={close} icon={Dices} tone="green" label="Pick the winner" onClick={() => navigate(`/draws?prize=${c.id}`)} />}
          {!c.product_id && <MenuItem close={close} icon={Link2} tone="blue" label="Link a T-shirt" onClick={() => navigate('/products')} />}
        </div>
        {st !== 'won' && canManage && (
          <div className="cz-menu-group">
            <span className="cz-menu-title">In the app</span>
            <MenuItem close={close} icon={PRIZE_STATES.live.icon} tone="green" label="Show in app" current={c.status === 'active'} onClick={() => changeStatus(c, 'active')} />
            <MenuItem close={close} icon={PRIZE_STATES.hidden.icon} label="Hide from app" current={c.status === 'inactive'} onClick={() => changeStatus(c, 'inactive')} />
            <MenuItem close={close} icon={PRIZE_STATES.closed.icon} tone="amber" label="Close prize" current={c.status === 'closed'} onClick={() => changeStatus(c, 'closed')} />
          </div>
        )}
        {canManage && (
          <div className="cz-menu-group">
            <MenuItem close={close} icon={Trash2} tone="danger" label="Delete prize" onClick={() => deletePrize(c)} />
          </div>
        )}
      </>
    );
  };

  return (
    <Layout fill>
      <div className="orders-page prz-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Prizes</h1>
              {campaigns.length > 0 ? (
                <div className="or-stats">
                  <span className="or-stat"><Trophy size={13} /><b>{counts.all}</b> prize{counts.all === 1 ? '' : 's'}</span>
                  <span className="or-stat"><Shirt size={13} /><b>{counts.selling}</b> selling now</span>
                  {counts.ready > 0 && <span className="or-stat is-alert"><AlertCircle size={13} /><b>{counts.ready}</b> ready to draw</span>}
                  <span className="or-stat"><Ticket size={13} /><b>{counts.tickets}</b> tickets issued</span>
                  <span className="or-stat"><Wallet size={13} /><b>{formatIQD(counts.revenue)}</b> paid</span>
                </div>
              ) : (
                <p className="or-sub">Prizes customers win by buying the linked T-shirt.</p>
              )}
            </div>
            {canManage && (
              <button type="button" className="cu-add prz-add" onClick={() => setForm({ create: true })}>
                <Plus size={14} /> Create prize
              </button>
            )}
          </div>

          <div className="or-bar">
            <Tabs label="Filter prizes" value={tab} onChange={setTab} items={TABS} />
            <div className="or-bar-right">
              <div className="or-search">
                <Search size={13} />
                <input type="text" placeholder="Prize, T-shirt or ID" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search prizes" />
                <SearchClear value={search} onClear={() => setSearch('')} />
              </div>
              <Dropdown
                label="Sort prizes"
                button={({ open, toggle }) => (
                  <button type="button" className={`or-filter-btn${open || sort !== 'newest' ? ' is-on' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
                    <ArrowDownUp size={12} /> {SORTS.find(s => s.value === sort)?.label} <ChevronDown size={12} />
                  </button>
                )}
              >
                {(close) => SORTS.map(s => (
                  <button key={s.value} type="button" role="menuitem" className={`cz-menu-item is-plain${sort === s.value ? ' is-current' : ''}`} onClick={() => { setSort(s.value); close(); }}>
                    <span className="cz-menu-label">{s.label}</span>
                    {sort === s.value && <span className="cz-menu-check"><Check size={11} strokeWidth={3} /></span>}
                  </button>
                ))}
              </Dropdown>
            </div>
          </div>
        </div>

        <div className="or-scroll">
          {loading ? (
            <div className="or-card"><div className="cz-loading"><span className="cz-spinner" /> Loading prizes</div></div>
          ) : loadError && campaigns.length === 0 ? (
            <div className="or-card"><div className="cz-empty"><Trophy /><span className="cz-empty-title">Could not load prizes</span>
              <button type="button" className="or-cta" onClick={fetchCampaigns}>Try again</button></div></div>
          ) : campaigns.length === 0 ? (
            <div className="or-card"><div className="cz-empty"><Trophy /><span className="cz-empty-title">No prizes yet</span>
              Create your first prize, then link a T-shirt to it on the Products page.</div></div>
          ) : shown.length === 0 ? (
            <div className="or-card"><div className="cz-empty"><Trophy /><span className="cz-empty-title">Nothing here</span>
              {search ? 'No prizes match this search.' : 'No prizes in this tab.'}</div></div>
          ) : (
            <div className="prz-grid">
              {rows.map((c) => {
                const st = stateOf(c);
                const S = PRIZE_STATES[st];
                const SIcon = S.icon;
                const total = c.shirts_allocated != null ? Number(c.shirts_allocated) : null;
                const sold = Number(c.shirts_sold || 0);
                const pct = c.sales_progress_percent || 0;
                return (
                  <article
                    key={c.id}
                    className={`prz-card is-${S.tone}`}
                    tabIndex={0}
                    onClick={() => setDetail(c)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setDetail(c); }}
                  >
                    <div className="prz-cover">
                      <Img src={imageOf(c)} className="prz-cover-img" fallback={<span className="prz-cover-img is-empty"><Trophy size={34} /></span>} />
                      <span className={`prz-state is-${S.tone}`}><SIcon size={12} />{S.label}</span>
                      <span className="prz-kebab-wrap">
                        <Dropdown
                          label={`Actions for ${c.title}`}
                          button={({ open, toggle }) => (
                            <button type="button" className={`prz-kebab${open ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${c.title}`}>
                              <MoreHorizontal size={16} />
                            </button>
                          )}
                        >
                          {(close) => menu(c, close)}
                        </Dropdown>
                      </span>
                    </div>

                    <div className="prz-body">
                      <div className="prz-title-row">
                        <h3>{c.title}</h3>
                        <span className="prz-cat">{categoryLabel(c.category)}</span>
                      </div>

                      {c.product_id ? (
                        <div className="prz-shirt">
                          <Img src={c.product_image} className="prz-shirt-img" fallback={<span className="prz-shirt-img is-empty"><Shirt size={13} /></span>} />
                          <span className="prz-shirt-name">{c.product_name || 'Linked T-shirt'}</span>
                          {c.product_status && c.product_status !== 'active' && <span className="prz-warn">T-shirt {c.product_status}</span>}
                        </div>
                      ) : (
                        <button type="button" className="prz-shirt is-missing" onClick={(e) => { e.stopPropagation(); navigate('/products'); }}>
                          <AlertCircle size={14} /> No T-shirt linked yet <span>Link one →</span>
                        </button>
                      )}

                      {total != null && (
                        <SalesBar sold={sold} total={total} pct={pct} leftLabel={(n) => `${n} shirt${n === 1 ? '' : 's'} left`} doneLabel={st === 'won' ? 'Sold out · winner picked' : undefined} />
                      )}

                      <div className="prz-stats">
                        <span title="Tickets issued"><Ticket size={13} /><b>{c.tickets_count}</b> ticket{c.tickets_count === 1 ? '' : 's'}</span>
                        {c.donated_tickets > 0 && <span className="is-rose" title={`${c.donated_tickets} from donated shirts`}><Heart size={13} /><b>{c.donated_tickets}</b></span>}
                        <span title="Customers with tickets"><Users size={13} /><b>{c.participants}</b></span>
                        <span title="Paid sales of the linked T-shirt" className="prz-rev"><b>{formatIQD(c.paid_revenue)}</b></span>
                      </div>
                    </div>

                    <div className="prz-foot">
                      {st === 'won' ? (
                        <span className="prz-winner">
                          <span className="prz-foot-ico is-gold"><Trophy size={14} /></span>
                          <span><b>{c.winner_name || 'Winner'}</b><small>{c.winner_ticket} · {relative(c.winner_at)}</small></span>
                        </span>
                      ) : c.draw_date ? (
                        <span className="prz-draw">
                          <span className={`prz-foot-ico${st === 'ready' ? ' is-amber' : ''}`}>{st === 'ready' ? <Timer size={14} /> : <CalendarDays size={14} />}</span>
                          <span><b>Draw {relative(c.draw_date)}</b><small>{fmtDrawDate(c.draw_date)}, Iraq time</small></span>
                        </span>
                      ) : (
                        <span className="prz-draw">
                          <span className="prz-foot-ico"><CalendarDays size={14} /></span>
                          <span><b>{st === 'ready' ? 'Set the draw date' : 'Draw after sell-out'}</b><small>{st === 'ready' ? 'Sold out, waiting for a date' : 'Date is set on the T-shirt'}</small></span>
                        </span>
                      )}
                      {st === 'ready' && (
                        <button type="button" className="prz-go" onClick={(e) => { e.stopPropagation(); navigate(`/draws?prize=${c.id}`); }}>
                          <Dices size={13} /> Draw
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <Pager {...pager} noun="prizes" sizes={PRIZE_PAGE_SIZES} />

        {detail && (
          <PrizeDetailModal
            campaign={detail}
            onClose={() => setDetail(null)}
            onEdit={(c) => setForm({ prize: c })}
            onDelete={() => deletePrize(detail)}
            onStatus={(to) => changeStatus(detail, to)}
            canManage={canManage}
            onTickets={() => ticketsLink(detail)}
            onDraw={() => navigate(`/draws?prize=${detail.id}`)}
          />
        )}

        {form && (
          <PrizeFormModal
            prize={form.prize || null}
            onClose={() => setForm(null)}
            onSaved={async (msg) => {
              setForm(null);
              const list = await fetchCampaigns();
              if (detail) setDetail(list?.find(x => x.id === detail.id) || null);
              setToast({ type: 'success', message: msg });
            }}
          />
        )}
      </div>
    </Layout>
  );
};

export default Campaigns;
