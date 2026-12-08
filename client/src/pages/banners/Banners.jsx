import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus, Pencil, Trash2, Image as ImageIcon, Eye, EyeOff, ArrowUp, ArrowDown, MoreHorizontal, Smartphone,
  Timer, Layers, ExternalLink, GripVertical,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import BannerModal from './components/BannerModal';
import AppHomePreview from './components/AppHomePreview';
import { API_BASE_URL, API_ENDPOINTS, getAuthHeaders } from '../../config/api';
import { assetUrl, linkLabel, fmtDay, byCarousel, ROTATE_MS } from './bannerUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import '../../components/ui/ToggleSwitch.css';
import './Banners.css';
import useAccess from '../../utils/useAccess';

const BANNERS_URL = `${API_BASE_URL}/api/admin/banners`;

/** PUT needs every field (the backend rewrites the whole row). */
const putBanner = (b, changes) => {
  const next = { ...b, ...changes };
  const body = new FormData();
  body.append('title', next.title || '');
  body.append('width', next.width || 1080);
  body.append('height', next.height || 560);
  body.append('priority', next.priority ?? 0);
  body.append('is_active', String(Boolean(next.is_active)));
  body.append('link_url', next.link_url || '');
  return fetch(`${BANNERS_URL}/${b.id}`, { method: 'PUT', headers: getAuthHeaders(), body }).then(r => r.json());
};

const Banners = () => {
  const { canManage } = useAccess('banners');
  const [banners, setBanners] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | 'new' | banner
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(null);

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  const fetchBanners = useCallback(async () => {
    try {
      const res = await fetch(BANNERS_URL, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not load banners');
      setBanners(data.banners || []);
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBanners();
    fetch(API_ENDPOINTS.PRODUCTS.LIST, { headers: getAuthHeaders() })
      .then(r => r.json()).then(d => { if (d.success) setProducts(d.products || []); })
      .catch(() => {});
  }, [fetchBanners]);

  const live = useMemo(() => banners.filter(b => b.is_active).sort(byCarousel), [banners]);
  const hidden = useMemo(() => banners.filter(b => !b.is_active).sort(byCarousel), [banners]);
  const slides = live.map(b => ({ key: b.id, src: assetUrl(b.image_url) }));
  const nextPriority = banners.reduce((m, b) => Math.max(m, Number(b.priority) || 0), 0) + 1;

  useEffect(() => { if (slide >= live.length) setSlide(0); }, [live.length, slide]);

  const toggle = async (b) => {
    setBusy(b.id);
    try {
      const res = await fetch(`${BANNERS_URL}/${b.id}/toggle`, {
        method: 'PATCH', headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ is_active: !b.is_active }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change the banner');
      setBanners(list => list.map(x => (x.id === b.id ? { ...x, is_active: !b.is_active } : x)));
      setToast({ type: 'success', message: b.is_active ? 'Hidden from the app' : 'Now live in the app' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setBusy(null);
    }
  };

  // Reordering rewrites the live banners' priorities to n..1 in the new order.
  const reorder = async (b, to) => {
    const order = [...live];
    const from = order.findIndex(x => x.id === b.id);
    if (from < 0 || to < 0 || to >= order.length || to === from) return;
    order.splice(from, 1);
    order.splice(to, 0, b);
    const changes = order.map((x, i) => ({ b: x, priority: order.length - i })).filter(c => Number(c.b.priority) !== c.priority);
    const before = banners;
    setBanners(list => list.map(x => { const c = changes.find(y => y.b.id === x.id); return c ? { ...x, priority: c.priority } : x; }));
    setSlide(to);
    try {
      const results = await Promise.all(changes.map(c => putBanner(c.b, { priority: c.priority })));
      if (results.some(r => !r.success)) throw new Error('Could not save the new order');
    } catch (err) {
      setBanners(before);
      setToast({ type: 'error', message: err.message });
    }
  };

  const remove = async (b) => {
    const ok = await ask({
      title: 'Delete this banner?', tone: 'red', icon: Trash2, confirm: 'Delete banner', cancel: 'Keep it',
      body: b.is_active ? 'It disappears from the app home screen straight away. This cannot be undone.' : 'The banner and its image are deleted. This cannot be undone.',
    }, b.title || 'Untitled banner');
    if (!ok) return;
    try {
      const res = await fetch(`${BANNERS_URL}/${b.id}`, { method: 'DELETE', headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not delete the banner');
      setBanners(list => list.filter(x => x.id !== b.id));
      setToast({ type: 'success', message: 'Banner deleted' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const saved = (msg) => {
    setEditing(null);
    setToast({ type: 'success', message: msg });
    fetchBanners();
  };

  const row = (b, i, list, isLive) => {
    const L = linkLabel(b.link_url, products);
    const showing = isLive && i === slide % Math.max(live.length, 1);
    return (
      <li
        key={b.id}
        className={`bn-row${isLive ? '' : ' is-hidden'}${showing ? ' is-showing' : ''}`}
        onMouseEnter={() => isLive && setSlide(i)}
      >
        {isLive ? <span className="bn-pos" title={`Shown ${i + 1}${['st', 'nd', 'rd'][i] || 'th'} in the carousel`}>{i + 1}</span> : <span className="bn-pos is-off"><EyeOff size={12} /></span>}

        <button type="button" className="bn-thumb" onClick={() => canManage && setEditing(b)} disabled={!canManage} aria-label={canManage ? `Edit ${b.title || 'banner'}` : (b.title || 'Banner')}>
          <img src={assetUrl(b.image_url)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
        </button>

        <div className="bn-info">
          <b className="bn-name">{b.title || 'Untitled banner'}</b>
          <span className={`bn-link${L.muted ? ' is-muted' : ''}`} title={b.link_url || 'Tapping does nothing'}>
            <L.icon size={12} />Opens <em>{L.text}</em>{L.external && <ExternalLink size={11} />}
          </span>
          <small className="bn-meta">Added {fmtDay(b.created_at)}{b.width && b.height ? ` · ${b.width} × ${b.height}` : ''}</small>
        </div>

        <label className="bn-switch" title={b.is_active ? 'Live in the app. Click to hide.' : 'Hidden. Click to show it in the app.'}>
          <span className="toggle-switch">
            <input type="checkbox" checked={Boolean(b.is_active)} disabled={busy === b.id || !canManage} onChange={() => toggle(b)} />
            <span className="slider" />
          </span>
          <span className={`bn-state${b.is_active ? ' is-on' : ''}`}>{b.is_active ? 'Live' : 'Hidden'}</span>
        </label>

        {!isLive || !canManage ? <span className="bn-order is-empty" aria-hidden="true" /> : (
          <span className="bn-order">
            <button type="button" onClick={() => reorder(b, i - 1)} disabled={i === 0} aria-label="Move up" title="Show earlier"><ArrowUp size={13} /></button>
            <button type="button" onClick={() => reorder(b, i + 1)} disabled={i === list.length - 1} aria-label="Move down" title="Show later"><ArrowDown size={13} /></button>
          </span>
        )}

        {!canManage ? <span className="cu-kebab is-spacer" aria-hidden="true" /> : <Dropdown
          label="Banner actions"
          button={({ open, toggle: t }) => (
            <button type="button" className={`cu-kebab${open ? ' is-open' : ''}`} onClick={t} aria-label="Banner actions" aria-haspopup="menu" aria-expanded={open}><MoreHorizontal size={16} /></button>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={Pencil} label="Edit banner" onClick={() => setEditing(b)} close={close} />
              <MenuItem icon={b.is_active ? EyeOff : Eye} tone={b.is_active ? 'amber' : 'green'} label={b.is_active ? 'Hide from the app' : 'Show in the app'} onClick={() => toggle(b)} close={close} />
              {isLive && i > 0 && <MenuItem icon={ArrowUp} label="Move to first" onClick={() => reorder(b, 0)} close={close} />}
              <div className="cz-menu-group"><MenuItem icon={Trash2} tone="danger" label="Delete" onClick={() => remove(b)} close={close} /></div>
            </>
          )}
        </Dropdown>}
      </li>
    );
  };

  return (
    <Layout fill>
      <div className="orders-page bn-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Banners</h1>
              <div className="or-stats">
                <span className="or-stat"><Layers size={13} /><b>{live.length}</b> live in the app</span>
                <span className="or-stat"><EyeOff size={13} /><b>{hidden.length}</b> hidden</span>
                <span className="or-stat"><Timer size={13} />Rotates every <b>{ROTATE_MS / 1000}s</b></span>
              </div>
            </div>
            {canManage && <button type="button" className="or-cta" onClick={() => setEditing('new')}><Plus size={14} /> Add banner</button>}
          </div>
        </div>

        <div className="or-scroll bn-scroll">
          <div className="bn-grid">
            <div className="bn-main">
              {loading ? (
                <section className="bn-card"><div className="cz-loading"><span className="cz-spinner" /> Loading banners</div></section>
              ) : banners.length === 0 ? (
                <section className="bn-card bn-empty">
                  <span className="bn-empty-art"><ImageIcon size={26} /></span>
                  <b>Add your first banner</b>
                  <small>Banners rotate at the top of the app's Home screen. Use them for a new prize, a draw date or new T-shirts.</small>
                  {canManage && <button type="button" className="cz-btn cz-btn-primary" onClick={() => setEditing('new')}><Plus /> Add banner</button>}
                </section>
              ) : (
                <>
                  <section className="bn-card">
                    <div className="bn-card-head">
                      <h2>In the app</h2>
                      <span>{live.length ? (canManage ? 'Shown in this order. Use the arrows to change it.' : 'Shown in this order.') : canManage ? 'Nothing live. Turn a banner on to show it.' : 'Nothing live right now.'}</span>
                    </div>
                    {live.length > 0 ? (
                      <ul className="bn-list">{live.map((b, i, l) => row(b, i, l, true))}</ul>
                    ) : (
                      <div className="bn-none"><GripVertical size={14} />The Home screen shows the default picture until a banner is live.</div>
                    )}
                  </section>

                  {hidden.length > 0 && (
                    <section className="bn-card">
                      <div className="bn-card-head">
                        <h2>Hidden</h2>
                        <span>Saved, but customers don't see these.</span>
                      </div>
                      <ul className="bn-list">{hidden.map((b, i, l) => row(b, i, l, false))}</ul>
                    </section>
                  )}
                </>
              )}
            </div>

            <aside className="bn-side">
              <div className="bn-preview-card">
                <div className="bn-preview-head"><Smartphone size={13} />How it looks in the app</div>
                <div className="bn-preview-body">
                  <AppHomePreview slides={slides} index={slide} onIndex={setSlide} />
                </div>
                {live.length > 0 && (
                  <div className="bn-preview-foot">
                    <b>{live[slide % live.length]?.title || 'Untitled banner'}</b>
                    <span>{slide % live.length + 1} of {live.length}</span>
                  </div>
                )}
              </div>
              <p className="bn-tip">Best image size <b>1080 × 560 px</b>. The app fills the space and trims the edges, so keep text and faces away from the sides.</p>
            </aside>
          </div>
        </div>

        {editing && (
          <BannerModal
            banner={editing === 'new' ? null : editing}
            products={products}
            nextPriority={nextPriority}
            onClose={() => setEditing(null)}
            onSaved={saved}
          />
        )}
      </div>
    </Layout>
  );
};

export default Banners;
