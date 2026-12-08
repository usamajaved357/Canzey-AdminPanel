import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus, Pencil, Trash2, Search, Eye, EyeOff, ArrowUp, ArrowDown, MoreHorizontal, Smartphone, Megaphone,
  MessageSquare, CalendarClock, Clock, ExternalLink, AlertTriangle, KeyRound, Tag, X,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import Tabs from '../../components/ui/Tabs';
import PromoModal from './components/PromoModal';
import { PromoCard, PopupDialog, HomeWithPromos, PopupScreen } from './components/PromoPreview';
import { API_BASE_URL, API_ENDPOINTS, getAuthHeaders } from '../../config/api';
import { toIraqInputValue } from '../../utils/time';
import {
  parseMeta, promoLink, linkLabel, assetUrl, placeOf, stateOf, STATE_LABEL, scheduleText, byPriority,
} from './promoUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import '../../components/ui/ToggleSwitch.css';
import './Promos.css';
import SearchClear from '../../components/ui/SearchClear';
import useAccess from '../../utils/useAccess';

const CONTENT_URL = `${API_BASE_URL}/api/content/admin`;
const JSON_HEADERS = () => ({ ...getAuthHeaders(), 'Content-Type': 'application/json' });

/** PUT rewrites the whole row, so send every field back. */
const putContent = (c, changes) => {
  const next = { ...c, ...changes };
  return fetch(`${CONTENT_URL}/${c.id}`, {
    method: 'PUT',
    headers: JSON_HEADERS(),
    body: JSON.stringify({
      key_name: next.key_name,
      title: next.title,
      description: next.description || '',
      content_type: next.content_type,
      status: next.status,
      priority: Number(next.priority) || 0,
      start_date: toIraqInputValue(next.start_date) || null,
      end_date: toIraqInputValue(next.end_date) || null,
      metadata: Object.keys(parseMeta(next.metadata)).length ? parseMeta(next.metadata) : null,
    }),
  }).then(r => r.json());
};

const GROUPS = [
  { value: 'promo', title: 'Home cards', note: 'Rose cards under the banners on the Home screen, highest first.', icon: Megaphone },
  { value: 'popup', title: 'Pop-ups', note: 'Shown once per phone when the app opens. The top live one shows first.', icon: MessageSquare },
  { value: 'other', title: 'Other content', note: 'Texts and links the app looks up by key.', icon: KeyRound },
];
const groupOf = (c) => (c.content_type === 'promo' || c.content_type === 'popup' ? c.content_type : 'other');

/** In the app right now: live, and (for home cards) has a link. */
const showsInApp = (c, now) => stateOf(c, now) === 'live' && (c.content_type !== 'promo' || Boolean(promoLink(c.metadata)));
const cardOf = (c) => ({ id: c.id, title: c.title, description: c.description, hasLink: Boolean(promoLink(c.metadata)) });

const Promos = () => {
  const { canManage } = useAccess('promos');
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [banner, setBanner] = useState(null); // first live banner, for the preview
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // null | { type } | item
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(null);
  const [view, setView] = useState('home'); // preview: home | popup
  const [focus, setFocus] = useState(null);
  const now = useMemo(() => new Date(), [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  const fetchItems = useCallback(async () => {
    try {
      const res = await fetch(CONTENT_URL, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load the content');
      setItems(data.content || []);
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
    fetch(API_ENDPOINTS.PRODUCTS.LIST, { headers: getAuthHeaders() })
      .then(r => r.json()).then(d => { if (d.success) setProducts(d.products || []); })
      .catch(() => {});
    fetch(`${API_BASE_URL}/api/admin/banners`, { headers: getAuthHeaders() })
      .then(r => r.json()).then(d => {
        const first = (d.banners || []).filter(b => b.is_active).sort(byPriority)[0];
        if (first) setBanner(assetUrl(first.image_url));
      })
      .catch(() => {});
  }, [fetchItems]);

  const homeCards = useMemo(() => items.filter(c => c.content_type === 'promo' && showsInApp(c, now)).sort(byPriority), [items, now]);
  const livePopups = useMemo(() => items.filter(c => c.content_type === 'popup' && showsInApp(c, now)).sort(byPriority), [items, now]);
  const scheduled = items.filter(c => stateOf(c, now) === 'scheduled').length;
  const nextPriority = items.reduce((m, c) => Math.max(m, Number(c.priority) || 0), 0) + 1;

  const q = query.trim().toLowerCase();
  const matches = (c) => !q || [c.title, c.description, c.key_name].some(v => String(v || '').toLowerCase().includes(q));
  const counts = GROUPS.reduce((o, g) => ({ ...o, [g.value]: items.filter(c => groupOf(c) === g.value).length }), {});

  // Active first (in the app's order), then the switched-off ones.
  const listOf = (g) => {
    const all = items.filter(c => groupOf(c) === g && matches(c));
    return [...all.filter(c => c.status === 'active').sort(byPriority), ...all.filter(c => c.status !== 'active').sort(byPriority)];
  };

  const previewPopup = (() => {
    const f = focus && items.find(c => c.id === focus && c.content_type === 'popup');
    return f || livePopups[0] || null;
  })();

  const hover = (c) => {
    setFocus(c.id);
    if (c.content_type === 'promo') setView('home');
    if (c.content_type === 'popup') setView('popup');
  };

  const toggle = async (c) => {
    const status = c.status === 'active' ? 'inactive' : 'active';
    setBusy(c.id);
    try {
      const res = await fetch(`${CONTENT_URL}/${c.id}/status`, { method: 'PATCH', headers: JSON_HEADERS(), body: JSON.stringify({ status }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change it');
      setItems(list => list.map(x => (x.id === c.id ? { ...x, status } : x)));
      const after = stateOf({ ...c, status }, new Date());
      setToast({ type: 'success', message: status === 'inactive' ? 'Switched off. Customers no longer see it.' : after === 'scheduled' ? 'Switched on. It goes live at its start time.' : after === 'ended' ? 'Switched on, but its end date has passed.' : 'Now live in the app' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setBusy(null);
    }
  };

  // Reordering rewrites the switched-on items' priorities in this group to n..1.
  const reorder = async (c, to) => {
    const order = items.filter(x => groupOf(x) === groupOf(c) && x.status === 'active').sort(byPriority);
    const from = order.findIndex(x => x.id === c.id);
    if (from < 0 || to < 0 || to >= order.length || to === from) return;
    order.splice(from, 1);
    order.splice(to, 0, c);
    const changes = order.map((x, i) => ({ c: x, priority: order.length - i })).filter(ch => Number(ch.c.priority) !== ch.priority);
    const before = items;
    setItems(list => list.map(x => { const ch = changes.find(y => y.c.id === x.id); return ch ? { ...x, priority: ch.priority } : x; }));
    try {
      const results = await Promise.all(changes.map(ch => putContent(ch.c, { priority: ch.priority })));
      if (results.some(r => !r.success)) throw new Error('Could not save the new order');
    } catch (err) {
      setItems(before);
      setToast({ type: 'error', message: err.message });
    }
  };

  const remove = async (c) => {
    const ok = await ask({
      title: 'Delete this content?', tone: 'red', icon: Trash2, confirm: 'Delete', cancel: 'Keep it',
      body: showsInApp(c, now) ? 'Customers stop seeing it straight away. This cannot be undone.' : 'It is deleted for good. This cannot be undone.',
    }, c.title);
    if (!ok) return;
    try {
      const res = await fetch(`${CONTENT_URL}/${c.id}`, { method: 'DELETE', headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not delete it');
      setItems(list => list.filter(x => x.id !== c.id));
      setToast({ type: 'success', message: 'Deleted' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const saved = (msg) => {
    setEditing(null);
    setToast({ type: 'success', message: msg });
    fetchItems();
  };

  const mini = (c) => {
    if (c.content_type === 'promo') return <div className="pm-mini is-card"><PromoCard {...cardOf(c)} /></div>;
    if (c.content_type === 'popup') return <div className="pm-mini is-popup"><PopupDialog {...cardOf(c)} /></div>;
    const place = placeOf(c);
    return (
      <div className={`pm-mini is-key${place.unused ? ' is-unused' : ''}`}>
        <span className="pm-key-ico"><place.icon size={15} /></span>
        <span className="pm-key-text"><code>{c.key_name}</code><small>{place.short || place.text}</small></span>
      </div>
    );
  };

  const row = (c, i, active) => {
    const state = stateOf(c, now);
    const link = promoLink(c.metadata);
    const L = linkLabel(link, products);
    const g = groupOf(c);
    const orderable = g !== 'other' && c.status === 'active';
    const noLink = c.content_type === 'promo' && !link;
    // A live home card without a link is skipped by the app.
    const shown = noLink && state === 'live' ? 'hidden' : state;
    const label = shown === 'hidden' ? 'Hidden in the app' : STATE_LABEL[state];
    return (
      <li key={c.id} className={`pm-row${c.status === 'active' ? '' : ' is-off'}${focus === c.id ? ' is-focus' : ''}`} onMouseEnter={() => hover(c)}>
        {orderable
          ? <span className="bn-pos" title={`Shown ${i + 1}${['st', 'nd', 'rd'][i] || 'th'}`}>{i + 1}</span>
          : <span className="bn-pos is-off">{g === 'other' ? <KeyRound size={12} /> : <EyeOff size={12} />}</span>}

        <button type="button" className="pm-mini-btn" onClick={() => canManage && setEditing(c)} disabled={!canManage} aria-label={canManage ? `Edit ${c.title}` : c.title}>{mini(c)}</button>

        <div className="pm-info">
          <div className="pm-name-row">
            <b className="pm-name" title={c.title}>{c.title}</b>
            <span className={`pm-state is-${shown}`}>{label}</span>
          </div>
          <div className="pm-meta">
            {noLink ? (
              <span className="pm-meta-item is-warn">
                <AlertTriangle size={13} />Needs a link
                {canManage && <button type="button" className="pm-fix" onClick={() => setEditing(c)}>Add link</button>}
              </span>
            ) : (
              <span className={`pm-meta-item${L.muted ? ' is-muted' : ' is-link'}`} title={link || 'Nothing opens'}>
                <L.icon size={13} />{L.muted ? 'No link' : <span className="pm-ellipsis">Opens <em>{L.text}</em></span>}{L.external && <ExternalLink size={11} />}
              </span>
            )}
            <span className={`pm-meta-item${state === 'ended' ? ' is-warn' : state === 'scheduled' ? ' is-blue' : ''}`}>
              {state === 'scheduled' ? <CalendarClock size={13} /> : <Clock size={13} />}<span className="pm-ellipsis">{scheduleText(c)}</span>
            </span>
          </div>
        </div>

        <div className="pm-controls">
          <label className="pm-switch" title={c.status === 'active' ? 'On. Click to switch it off.' : 'Off. Click to switch it on.'}>
            <span className="toggle-switch">
              <input type="checkbox" checked={c.status === 'active'} disabled={busy === c.id || !canManage} onChange={() => toggle(c)} aria-label={c.status === 'active' ? 'Switch off' : 'Switch on'} />
              <span className="slider" />
            </span>
          </label>

          {!orderable || !canManage ? <span className="pm-order is-empty" aria-hidden="true" /> : (
            <span className="pm-order">
              <button type="button" onClick={() => reorder(c, i - 1)} disabled={i === 0} aria-label="Move up" title="Show earlier"><ArrowUp size={13} /></button>
              <button type="button" onClick={() => reorder(c, i + 1)} disabled={i === active - 1} aria-label="Move down" title="Show later"><ArrowDown size={13} /></button>
            </span>
          )}

        {!canManage ? <span className="cu-kebab is-spacer" aria-hidden="true" /> : <Dropdown
          label="Content actions"
          button={({ open, toggle: t }) => (
            <button type="button" className={`cu-kebab${open ? ' is-open' : ''}`} onClick={t} aria-label="Content actions" aria-haspopup="menu" aria-expanded={open}><MoreHorizontal size={16} /></button>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={Pencil} label="Edit" onClick={() => setEditing(c)} close={close} />
              <MenuItem icon={c.status === 'active' ? EyeOff : Eye} tone={c.status === 'active' ? 'amber' : 'green'} label={c.status === 'active' ? 'Switch off' : 'Switch on'} onClick={() => toggle(c)} close={close} />
              {orderable && i > 0 && <MenuItem icon={ArrowUp} label="Move to first" onClick={() => reorder(c, 0)} close={close} />}
              <div className="cz-menu-group"><MenuItem icon={Trash2} tone="danger" label="Delete" onClick={() => remove(c)} close={close} /></div>
            </>
          )}
        </Dropdown>}
        </div>
      </li>
    );
  };

  const shownGroups = GROUPS.filter(g => (tab === 'all' || tab === g.value)
    && (q ? listOf(g.value).length > 0 : (tab !== 'all' || counts[g.value] > 0 || g.value !== 'other')));

  return (
    <Layout fill>
      <div className="orders-page pm-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Promos</h1>
              <div className="or-stats">
                <span className="or-stat"><Megaphone size={13} /><b>{homeCards.length}</b> home card{homeCards.length === 1 ? '' : 's'} live</span>
                <span className="or-stat"><MessageSquare size={13} /><b>{livePopups.length}</b> pop-up{livePopups.length === 1 ? '' : 's'} live</span>
                <span className="or-stat"><CalendarClock size={13} /><b>{scheduled}</b> scheduled</span>
              </div>
            </div>
            {canManage && <button type="button" className="or-cta" onClick={() => setEditing({ type: tab === 'popup' ? 'popup' : tab === 'other' ? 'other' : 'promo' })}><Plus size={14} /> Add content</button>}
          </div>

          <div className="or-bar">
            <Tabs
              label="Filter by type"
              value={tab}
              onChange={setTab}
              items={[{ value: 'all', label: 'All', count: items.length }, ...GROUPS.map(g => ({ value: g.value, label: g.title, count: counts[g.value] }))]}
            />
            <div className="or-bar-right">
              <div className="or-search pm-search">
                <Search size={13} />
                <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, message or key" aria-label="Search content" />
                <SearchClear value={query} onClear={() => setQuery('')} />
              </div>
            </div>
          </div>
        </div>

        <div className="or-scroll pm-scroll">
          <div className="bn-grid">
            <div className="bn-main">
              {loading ? (
                <section className="bn-card"><div className="cz-loading"><span className="cz-spinner" /> Loading content</div></section>
              ) : items.length === 0 ? (
                <section className="bn-card bn-empty">
                  <span className="bn-empty-art"><Tag size={24} /></span>
                  <b>Add your first promo</b>
                  <small>Put a card on the app's Home screen, or show a pop-up when customers open the app. Good for double-ticket weekends, new drops and draw dates.</small>
                  {canManage && <button type="button" className="cz-btn cz-btn-primary" onClick={() => setEditing({ type: 'promo' })}><Plus /> Add content</button>}
                </section>
              ) : shownGroups.length === 0 ? (
                <section className="bn-card bn-empty pm-no-match">
                  <Search size={22} />
                  <b>Nothing matches “{query.trim()}”</b>
                  <small>Search looks at titles, messages and keys{tab !== 'all' ? ' in this tab' : ''}.</small>
                  <button type="button" className="or-cta" onClick={() => setQuery('')}><X size={13} />Clear search</button>
                </section>
              ) : shownGroups.map(g => {
                const list = listOf(g.value);
                const active = list.filter(c => c.status === 'active').length;
                return (
                  <section key={g.value} className="bn-card">
                    <div className="bn-card-head">
                      <h2><g.icon size={14} />{g.title}</h2>
                      <span>{g.note}</span>
                      {g.value !== 'other' && canManage && <button type="button" className="or-cta pm-add" onClick={() => setEditing({ type: g.value })}><Plus size={13} />Add</button>}
                    </div>
                    {list.length ? (
                      <ul className="bn-list">{list.map((c, i) => row(c, i, active))}</ul>
                    ) : (
                      <div className="bn-none">{q ? 'Nothing matches your search.' : g.value === 'promo' ? 'No home cards yet.' : g.value === 'popup' ? 'No pop-ups yet.' : 'Nothing here.'}</div>
                    )}
                  </section>
                );
              })}
            </div>

            <aside className="bn-side">
              <div className="bn-preview-card">
                <div className="bn-preview-head pm-preview-head">
                  <Smartphone size={13} />How it looks in the app
                  <span className="pm-seg">
                    <Tabs label="Preview" value={view} onChange={setView} items={[{ value: 'home', label: 'Home' }, { value: 'popup', label: 'Pop-up' }]} />
                  </span>
                </div>
                <div className="bn-preview-body">
                  {view === 'home'
                    ? <HomeWithPromos promos={homeCards.map(cardOf)} focusId={focus} banner={banner} />
                    : <PopupScreen popup={previewPopup && cardOf(previewPopup)} banner={banner} />}
                </div>
                <div className="bn-preview-foot">
                  {view === 'home' ? (
                    <><b>{homeCards.length ? `${homeCards.length} card${homeCards.length === 1 ? '' : 's'} on Home` : 'No cards on Home'}</b><span>{homeCards.length > 1 ? 'Swipe sideways' : ''}</span></>
                  ) : (
                    <><b>{previewPopup ? previewPopup.title : 'No pop-up'}</b><span>{previewPopup && !showsInApp(previewPopup, now) ? 'Not live' : previewPopup ? 'Shows first' : ''}</span></>
                  )}
                </div>
              </div>
              <p className="bn-tip">
                {view === 'home'
                  ? <>Home cards show under the banners. Keep the title short: the app shows <b>one line</b> of title and <b>two lines</b> of message.</>
                  : <>Each phone sees a pop-up <b>once</b>. Editing it shows it again to everyone, so fix typos before it goes live.</>}
              </p>
            </aside>
          </div>
        </div>

        {editing && (
          <PromoModal
            item={editing.id ? editing : null}
            type={editing.type}
            items={items}
            products={products}
            banner={banner}
            nextPriority={nextPriority}
            onClose={() => setEditing(null)}
            onSaved={saved}
          />
        )}
      </div>
    </Layout>
  );
};

export default Promos;
