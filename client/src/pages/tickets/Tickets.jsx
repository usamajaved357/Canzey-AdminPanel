import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Ticket, Trophy, Heart, Users, CheckCircle2, MoreHorizontal, Eye, ShoppingBag, User, Dices,
  Copy, Download, ChevronDown, ArrowDownUp, Check, X, Filter, Shirt, RotateCcw,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Tabs from '../../components/ui/Tabs';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Pager from '../../components/ui/Pager';
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import { API_BASE_URL, getImageUrl } from '../../config/api';
import TicketDetailsModal from './components/TicketDetailsModal';
import {
  resultOf, sourceOf, fmtTime, downloadTicketsCsv, iraqDay, datePart, agoLabel, ORDER_TONE, initials,
} from './ticketUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import '../campaigns/Campaigns.css';
import './Tickets.css';
import SearchClear from '../../components/ui/SearchClear';
import useAccess from '../../utils/useAccess';

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'prize', label: 'Prize A–Z' },
  { value: 'customer', label: 'Customer A–Z' },
];
const SOURCES = [
  { value: '', label: 'Any source' },
  { value: 'purchase', label: 'Bought', icon: Ticket, tone: 'grey' },
  { value: 'donation', label: 'Donated', icon: Heart, tone: 'rose' },
];

const Img = ({ src, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

const Tickets = () => {
  // Marking a winner is allowed with Manage on Tickets or on Draws (same as the server).
  const ticketAccess = useAccess('tickets');
  const drawAccess = useAccess('draws');
  const canManage = ticketAccess.canManage || drawAccess.canManage;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [stats, setStats] = useState(null);
  const [prizes, setPrizes] = useState([]);
  const [total, setTotal] = useState(0);

  // ?search= pre-fills the box (the Prizes page links here with the prize title); ?prize=<id> picks the prize.
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [query, setQuery] = useState(() => (searchParams.get('search') || '').trim());
  const [tab, setTab] = useState('all');
  const [prizeId, setPrizeId] = useState(() => searchParams.get('prize') || '');
  const [source, setSource] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const [openId, setOpenId] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(null);
  const scrollRef = useRef(null);

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  // Search runs on the server, a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [query, tab, prizeId, source, sort, perPage]);

  const params = useCallback((extra = {}) => {
    const p = new URLSearchParams({ sort, ...extra });
    if (tab !== 'all') p.set('status', tab);
    if (query) p.set('search', query);
    if (prizeId) p.set('campaign_id', prizeId);
    if (source) p.set('source', source);
    return p;
  }, [sort, tab, query, prizeId, source]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch(`${API_BASE_URL}/api/tickets/admin/all?${params({ page: String(page), limit: String(perPage) })}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load tickets');
      setTickets(data.tickets || []);
      setTotal(data.pagination?.total ?? (data.tickets || []).length);
      if (data.stats) setStats(data.stats);
      if (data.prizes) setPrizes(data.prizes);
      return data.tickets || [];
    } catch (err) {
      setLoadError(true);
      setToast({ type: 'error', message: err.message || 'Could not load tickets' });
      return null;
    } finally {
      setLoading(false);
    }
  }, [params, page, perPage]);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  const open = openId ? tickets.find(t => t.id === openId) : null;

  // Every ticket that matches the current filters, 500 at a time.
  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const all = [];
      for (let p = 1; p <= 40; p += 1) {
        const res = await fetch(`${API_BASE_URL}/api/tickets/admin/all?${params({ page: String(p), limit: '500' })}`, { headers: authHeaders() });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.message || 'Could not export tickets');
        all.push(...(data.tickets || []));
        if (p >= (data.pagination?.pages || 1)) break;
      }
      if (!all.length) throw new Error('No tickets to export');
      downloadTicketsCsv(all);
      setToast({ type: 'success', message: `Exported ${all.length} ticket${all.length === 1 ? '' : 's'}` });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setExporting(false);
    }
  };

  const copy = async (text, what = 'Ticket number') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(c => (c === text ? null : c)), 1500);
      setToast({ type: 'success', message: `${what} copied` });
    } catch {
      setToast({ type: 'error', message: 'Could not copy' });
    }
  };

  const setWinner = async (t, makeWinner) => {
    const name = t.customer_name?.trim() || 'This customer';
    const ok = await ask(makeWinner ? {
      title: 'Make this ticket the winner?', tone: 'green', icon: Trophy, confirm: 'Confirm winner',
      body: `${name} wins ${t.campaign_title || 'this prize'}. They get a "You won!" notification, everyone else with a ticket is told the draw is complete, and the other tickets become "Didn't win". The Draws page is the usual place to pick a winner.`,
    } : {
      title: 'Remove the winner?', tone: 'red', icon: X, confirm: 'Remove winner',
      body: `${name} will no longer be the winner of ${t.campaign_title || 'this prize'}, and every other ticket goes back into the draw. Customers who were already notified are not told about this.`,
    }, t.ticket_number);
    if (!ok) return false;
    try {
      const res = await fetch(`${API_BASE_URL}/api/tickets/admin/mark-winner/${t.id}`, {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ is_winner: makeWinner }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not update the winner');
      setToast({ type: 'success', message: makeWinner ? `${name} is the winner` : 'Winner removed' });
      await fetchTickets();
      return true;
    } catch (err) {
      setToast({ type: 'error', message: err.message });
      return false;
    }
  };

  const goOrder = (t) => navigate(`/orders/${t.order_id}`);
  const goCustomer = (t) => navigate(`/customers?search=${encodeURIComponent(t.customer_email || t.customer_name || '')}`);
  const goDraw = (t) => navigate(`/draws?prize=${t.campaign_id}`);

  const menu = (t, close) => {
    const won = Number(t.is_winner) === 1;
    const canWin = !won && !t.campaign_winner_ticket && t.status === 'active';
    return (
      <>
        <div className="cz-menu-group">
          <MenuItem close={close} icon={Eye} tone="rose" label="View ticket" onClick={() => setOpenId(t.id)} />
          <MenuItem close={close} icon={Copy} tone="grey" label="Copy ticket number" onClick={() => copy(t.ticket_number)} />
        </div>
        <div className="cz-menu-group">
          {t.order_id && <MenuItem close={close} icon={ShoppingBag} tone="blue" label="Open order" onClick={() => goOrder(t)} />}
          {t.customer_id && <MenuItem close={close} icon={User} tone="blue" label="Find customer" onClick={() => goCustomer(t)} />}
          {t.campaign_id && <MenuItem close={close} icon={Dices} tone="amber" label="Open draw" onClick={() => goDraw(t)} />}
        </div>
        {canManage && (won || canWin) && (
          <div className="cz-menu-group">
            {won
              ? <MenuItem close={close} icon={X} tone="red" label="Remove winner" onClick={() => setWinner(t, false)} />
              : <MenuItem close={close} icon={Trophy} tone="green" label="Mark as winner" onClick={() => setWinner(t, true)} />}
          </div>
        )}
      </>
    );
  };

  const TABS = [
    { value: 'all', label: 'All', count: stats?.total },
    { value: 'active', label: 'In the draw', count: stats?.active },
    { value: 'winners', label: 'Winners', count: stats?.winners },
    { value: 'expired', label: "Didn't win", count: stats?.expired },
  ];
  const today = iraqDay(new Date());
  const prize = prizes.find(p => String(p.id) === String(prizeId));
  const filtered = Boolean(query || tab !== 'all' || prizeId || source);
  // The tab already shows its own count, so the filter line only appears for prize, source or search.
  const narrowed = Boolean(query || prizeId || source);
  const clearAll = () => { setSearch(''); setQuery(''); setTab('all'); setPrizeId(''); setSource(''); };

  return (
    <Layout fill>
      <div className="orders-page tk-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Tickets</h1>
              {stats ? (
                <div className="or-stats">
                  <span className="or-stat"><Ticket size={13} /><b>{stats.total}</b> ticket{stats.total === 1 ? '' : 's'}</span>
                  <span className="or-stat"><CheckCircle2 size={13} /><b>{stats.active}</b> in the draw</span>
                  <span className="or-stat"><Trophy size={13} /><b>{stats.winners}</b> winner{stats.winners === 1 ? '' : 's'}</span>
                  <span className="or-stat"><Heart size={13} /><b>{stats.donated ?? 0}</b> from donations</span>
                  <span className="or-stat"><Users size={13} /><b>{stats.customers ?? 0}</b> customer{stats.customers === 1 ? '' : 's'}</span>
                </div>
              ) : (
                <p className="or-sub">Raffle tickets from prize T-shirt orders. Times are Iraq time.</p>
              )}
            </div>
            <button type="button" className="or-cta" onClick={exportCsv} disabled={exporting || total === 0}>
              {exporting ? <span className="cz-spinner" /> : <Download size={13} />} {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>

          <div className="or-bar">
            <Tabs label="Filter tickets" value={tab} onChange={setTab} items={TABS} />
            <div className="or-bar-right">
              <div className="or-search">
                <Search size={13} />
                <input type="text" placeholder="Ticket, order, name or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search tickets" />
                <SearchClear value={search} onClear={() => setSearch('')} />
              </div>

              <Dropdown
                label="Filter by prize"
                button={({ open: isOpen, toggle }) => (
                  <button type="button" className={`or-filter-btn tk-prize-btn${isOpen || prizeId ? ' is-on' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen}>
                    <Trophy size={12} /> <span>{prize ? prize.title : prizeId ? `Prize #${prizeId}` : 'Any prize'}</span> <ChevronDown size={12} />
                  </button>
                )}
              >
                {(close) => (
                  <div className="tk-menu-scroll">
                    {[{ id: '', title: 'Any prize' }, ...prizes].map(p => (
                      <button key={p.id || 'all'} type="button" role="menuitem" className={`cz-menu-item is-plain${String(prizeId) === String(p.id) ? ' is-current' : ''}`} onClick={() => { setPrizeId(String(p.id)); close(); }}>
                        <span className="cz-menu-label">{p.title}</span>
                        {p.tickets !== undefined && <span className="tk-menu-count">{p.tickets}</span>}
                        {String(prizeId) === String(p.id) && <span className="cz-menu-check"><Check size={11} strokeWidth={3} /></span>}
                      </button>
                    ))}
                  </div>
                )}
              </Dropdown>

              <Dropdown
                label="Filter by source"
                button={({ open: isOpen, toggle }) => (
                  <button type="button" className={`or-filter-btn${isOpen || source ? ' is-on' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen}>
                    <Filter size={12} /> {SOURCES.find(s => s.value === source)?.label} <ChevronDown size={12} />
                  </button>
                )}
              >
                {(close) => SOURCES.map(s => (
                  <button key={s.value || 'any'} type="button" role="menuitem" className={`cz-menu-item is-plain${source === s.value ? ' is-current' : ''}`} onClick={() => { setSource(s.value); close(); }}>
                    <span className="cz-menu-label">{s.label}</span>
                    {source === s.value && <span className="cz-menu-check"><Check size={11} strokeWidth={3} /></span>}
                  </button>
                ))}
              </Dropdown>

              <Dropdown
                label="Sort tickets"
                button={({ open: isOpen, toggle }) => (
                  <button type="button" className={`or-filter-btn${isOpen || sort !== 'newest' ? ' is-on' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen}>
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

          {narrowed && (
            <div className="tk-filters">
              <span className="tk-filters-label">Filtered by</span>
              {prize && <button type="button" className="tk-chip" onClick={() => setPrizeId('')} title="Remove this filter"><Trophy size={11} /><span>{prize.title}</span><X size={11} /></button>}
              {source && <button type="button" className="tk-chip" onClick={() => setSource('')} title="Remove this filter"><Filter size={11} /><span>{SOURCES.find(s => s.value === source)?.label}</span><X size={11} /></button>}
              {query && <button type="button" className="tk-chip" onClick={() => setSearch('')} title="Clear the search"><Search size={11} /><span>“{query}”</span><X size={11} /></button>}
              <button type="button" className="tk-clear" onClick={clearAll}><RotateCcw size={11} />Clear</button>
              <span className="tk-filters-count">{loading ? 'Searching…' : `${total} ticket${total === 1 ? '' : 's'}`}</span>
            </div>
          )}
        </div>

        <div className="or-scroll" ref={scrollRef}>
          <div className="or-card" role="table" aria-label="Tickets">
            <div className="or-row tk-row or-head" role="row">
              <span role="columnheader">Ticket</span>
              <span role="columnheader">Prize</span>
              <span role="columnheader">Customer</span>
              <span role="columnheader" className="tk-order-col">Order</span>
              <span role="columnheader">Result</span>
              <span role="columnheader" className="tk-date-col">Issued</span>
              <span role="columnheader"><span className="customers-sr">Actions</span></span>
            </div>

            {loading && tickets.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading tickets</div>
            ) : loadError && tickets.length === 0 ? (
              <div className="cz-empty"><Ticket /><span className="cz-empty-title">Could not load tickets</span>
                <button type="button" className="or-cta" onClick={fetchTickets}>Try again</button></div>
            ) : tickets.length === 0 ? (
              <div className="cz-empty"><Ticket />
                <span className="cz-empty-title">{stats?.total ? 'Nothing here' : 'No tickets yet'}</span>
                {stats?.total ? (
                  <>No tickets match these filters.{filtered && <button type="button" className="or-cta" onClick={clearAll}>Clear filters</button>}</>
                ) : 'Tickets appear when customers buy a T-shirt that is linked to a prize.'}
              </div>
            ) : tickets.map((t) => {
              const R = resultOf(t);
              const Src = sourceOf(t);
              const won = R.key === 'winner';
              return (
                <div
                  key={t.id}
                  role="row"
                  tabIndex={0}
                  className={`or-row tk-row or-item is-${R.key}${loading ? ' is-stale' : ''}`}
                  onClick={() => setOpenId(t.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setOpenId(t.id); }}
                >
                  <span role="cell" className="tk-ticket">
                    <span className={`tk-ico is-${won ? 'won' : Src.tone}`} title={Src.hint}>{won ? <Trophy size={14} /> : <Src.icon size={14} />}</span>
                    <span className="tk-ticket-text">
                      <span className="tk-num">
                        {t.ticket_number}
                        <button type="button" className="or-copy" aria-label={`Copy ticket number ${t.ticket_number}`}
                          onClick={(e) => { e.stopPropagation(); copy(t.ticket_number); }} onKeyDown={(e) => e.stopPropagation()}>
                          {copied === t.ticket_number ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                      </span>
                      <span className={`tk-src is-${Src.tone}`}>{won ? 'Winning ticket' : Src.label}</span>
                    </span>
                  </span>

                  <span role="cell" className="tk-prize">
                    <Img src={t.campaign_image || t.product_image} className="tk-thumb" fallback={<span className="tk-thumb is-empty"><Trophy size={14} /></span>} />
                    <span className="tk-cell-text">
                      <b>{t.campaign_title || (t.campaign_id ? `Prize #${t.campaign_id}` : 'No prize')}</b>
                      {t.product_name && <small><Shirt size={11} />{t.product_name}</small>}
                    </span>
                  </span>

                  <span role="cell" className="tk-person">
                    <span className="cu-avatar tk-avatar" aria-hidden="true">{initials(t.customer_name)}</span>
                    <span className="tk-cell-text">
                      <b>{t.customer_name || 'Customer'}</b>
                      <small>{t.customer_phone || t.customer_email || `Customer #${t.customer_id}`}</small>
                    </span>
                  </span>

                  <span role="cell" className="tk-cell-text tk-order-col">
                    {t.order_id ? (
                      <button type="button" className="tk-order" title="Open order" onClick={(e) => { e.stopPropagation(); goOrder(t); }}>{t.order_number || `#${t.order_id}`}</button>
                    ) : <span className="tk-order is-none">Added by hand</span>}
                    {t.order_status && <span className={`tk-ost is-${ORDER_TONE[t.order_status] || 'grey'}`}><i />{t.order_status}</span>}
                  </span>

                  <span role="cell">
                    <span className={`cu-status is-${R.tone}`}><i />{R.label}</span>
                  </span>

                  <span role="cell" className="or-placed tk-date-col" title={`${datePart(t.created_at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${fmtTime(t.created_at)} (Iraq time)`}>
                    <span className={`or-cal${iraqDay(new Date(t.created_at)) === today ? ' is-today' : ''}`} aria-hidden="true">
                      <small>{datePart(t.created_at, { month: 'short' })}</small>
                      <b>{datePart(t.created_at, { day: 'numeric' })}</b>
                    </span>
                    <span className="or-when">
                      <span className="or-day">{agoLabel(t.created_at)}</span>
                      <span className="or-cell-sub">{fmtTime(t.created_at)}</span>
                    </span>
                  </span>

                  <span role="cell" className="cu-actions" onClick={(e) => e.stopPropagation()}>
                    <Dropdown
                      label={`Actions for ${t.ticket_number}`}
                      button={({ open: isOpen, toggle }) => (
                        <button type="button" className={`cu-kebab${isOpen ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen} aria-label={`Actions for ${t.ticket_number}`}>
                          <MoreHorizontal size={16} />
                        </button>
                      )}
                    >
                      {(close) => menu(t, close)}
                    </Dropdown>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <Pager total={total} page={page} perPage={perPage} onPage={setPage} onPerPage={setPerPage} noun="tickets" loading={loading} />

        {open && (
          <TicketDetailsModal
            ticket={open}
            onClose={() => setOpenId(null)}
            onWinner={(make) => setWinner(open, make)}
            canManage={canManage}
            onCopy={copy}
            onOrder={() => goOrder(open)}
            onCustomer={() => goCustomer(open)}
            onDraw={() => goDraw(open)}
          />
        )}
      </div>
    </Layout>
  );
};

export default Tickets;
