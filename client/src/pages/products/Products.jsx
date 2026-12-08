import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus, Search, ChevronDown, Check, ArrowDownUp, MoreHorizontal, Eye, Pencil, Trash2, Shirt, Trophy,
  ShoppingBag, Wallet, AlertCircle, AlertTriangle, Link2, CalendarClock, Dices, PackageX, Package,
} from 'lucide-react';
import Layout from '../../components/layout/Layout';
import Tabs from '../../components/ui/Tabs';
import Toast from '../../components/ui/Toast';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Pager from '../../components/ui/Pager';
import usePaged from '../../hooks/usePaged';
import Dropdown, { MenuItem } from '../../components/ui/Dropdown';
import { API_ENDPOINTS, getImageUrl, API_BASE_URL } from '../../config/api';
import { formatIQD } from '../../utils/money';
import ProductFormModal from './ProductFormModal';
import ProductDetailModal from './ProductDetailModal';
import {
  PRODUCT_STATUS, PRIZE_STAGE, statusOf, stageOf, tabOf, priceOf, imageOf, LOW_STOCK, fmtDrawDate, statusAsk,
} from './productUtils';
import '../orders/Orders.css';
import '../customers/Customers.css';
import '../campaigns/Campaigns.css';
import './Products.css';

const SORTS = [
  { value: 'newest', label: 'Newest first', fn: (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id },
  { value: 'name', label: 'Name A–Z', fn: (a, b) => a.name.localeCompare(b.name) },
  { value: 'ordered', label: 'Most ordered', fn: (a, b) => (b.units_ordered || 0) - (a.units_ordered || 0) },
  { value: 'stock', label: 'Lowest stock', fn: (a, b) => (a.stock_quantity || 0) - (b.stock_quantity || 0) },
  { value: 'price', label: 'Highest price', fn: (a, b) => priceOf(b) - priceOf(a) },
];

const Img = ({ src, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img className={className} src={getImageUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />;
};

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const Products = () => {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [form, setForm] = useState(null); // { product, focus } | { create: true }
  const [detailId, setDetailId] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);

  const fetchAll = useCallback(async () => {
    setLoadError(false);
    try {
      const [pr, cr] = await Promise.all([
        fetch(API_ENDPOINTS.PRODUCTS.LIST, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/api/admin/campaigns`, { headers: authHeaders() }),
      ]);
      const pd = await pr.json().catch(() => ({}));
      const cd = await cr.json().catch(() => ({}));
      if (!pr.ok || !pd.success) throw new Error(pd.message || 'Could not load T-shirts');
      setProducts(pd.products || []);
      if (cd.success) setCampaigns(cd.campaigns || []);
    } catch (err) {
      setLoadError(true);
      setToast({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ?product=<id> opens that T-shirt; with &focus=draw|prize it opens the edit form there (Draws page links here).
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = Number(searchParams.get('product'));
    if (!id || loading) return;
    const found = products.find(p => p.id === id);
    const focus = searchParams.get('focus');
    if (found) {
      if (focus === 'draw' || focus === 'prize') setForm({ product: found, focus });
      else setDetailId(found.id);
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, loading, products, setSearchParams]);

  const campaignById = useMemo(() => Object.fromEntries(campaigns.map(c => [c.id, c])), [campaigns]);
  const detail = detailId != null ? products.find(p => p.id === detailId) || null : null;

  const ask = (a, subject) => new Promise(resolve => setDialog({ ask: a, subject, resolve }));
  const closeDialog = useCallback((answer) => { setDialog(d => { d?.resolve(answer); return null; }); }, []);

  const changeStatus = async (p, to) => {
    if (p.status === to) return;
    if (!(await ask(statusAsk(to), p.name))) return;
    try {
      const res = await fetch(API_ENDPOINTS.PRODUCTS.UPDATE_STATUS(p.id), {
        method: 'PATCH', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ status: to }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Could not change the status');
      setProducts(prev => prev.map(x => (x.id === p.id ? { ...x, status: to } : x)));
      setToast({ type: 'success', message: { active: 'T-shirt is on sale', inactive: 'T-shirt hidden from the app', draft: 'T-shirt moved to drafts' }[to] });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const deleteProduct = async (p) => {
    const first = await ask({
      title: 'Delete this T-shirt?', tone: 'red', icon: Trash2, confirm: 'Delete T-shirt', cancel: 'Keep it',
      body: 'The T-shirt, its photos, colours and sizes are removed, and it is unlinked from its prize. This cannot be undone.',
    }, p.name);
    if (!first) return;
    const send = (force) => fetch(`${API_ENDPOINTS.PRODUCTS.DELETE(p.id)}${force ? '?force=1' : ''}`, { method: 'DELETE', headers: authHeaders() });
    try {
      let res = await send(false);
      if (res.status === 409) {
        const info = await res.json();
        const parts = [];
        if (info.orders_count) parts.push(`${info.orders_count} order${info.orders_count === 1 ? '' : 's'}`);
        if (info.tickets_count) parts.push(`${info.tickets_count} prize ticket${info.tickets_count === 1 ? '' : 's'}`);
        const again = await ask({
          title: 'This T-shirt has sales history', tone: 'red', icon: AlertTriangle, confirm: 'Delete anyway', cancel: 'Keep it',
          body: `It is in ${parts.join(' and ')}. Those orders keep their line, but lose the link to this T-shirt. Hiding it keeps everything and removes it from the app.`,
        }, p.name);
        if (!again) return;
        res = await send(true);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.message || 'Could not delete the T-shirt');
      setDetailId(null);
      await fetchAll();
      setToast({ type: 'success', message: 'T-shirt deleted' });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    }
  };

  const counts = useMemo(() => {
    const by = { all: products.length, selling: 0, ready: 0, drawn: 0, unlinked: 0, hidden: 0 };
    products.forEach(p => { by[tabOf(p)] += 1; });
    return {
      ...by,
      onSale: products.filter(p => p.status === 'active').length,
      lowStock: products.filter(p => p.status === 'active' && Number(p.stock_quantity) <= LOW_STOCK).length,
      ordered: products.reduce((n, p) => n + (p.units_ordered || 0), 0),
      revenue: products.reduce((n, p) => n + (p.paid_revenue || 0), 0),
    };
  }, [products]);

  const shown = useMemo(() => {
    let list = tab === 'all' ? products : products.filter(p => tabOf(p) === tab);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(p => p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)
        || campaignById[p.campaign_id]?.title?.toLowerCase().includes(q) || String(p.id) === q.replace(/^#/, ''));
    }
    return [...list].sort((SORTS.find(s => s.value === sort) || SORTS[0]).fn);
  }, [products, tab, search, sort, campaignById]);
  const { rows, pager } = usePaged(shown, `${tab}|${search}|${sort}`);

  const TABS = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'selling', label: 'Selling', count: counts.selling },
    { value: 'ready', label: 'Ready to draw', count: counts.ready },
    { value: 'drawn', label: 'Drawn', count: counts.drawn },
    { value: 'unlinked', label: 'No prize', count: counts.unlinked },
    { value: 'hidden', label: 'Hidden & drafts', count: counts.hidden },
  ];

  const ordersLink = (p) => navigate(`/orders?search=${encodeURIComponent(p.name)}`);
  const prizeLink = (p) => navigate(`/campaigns?prize=${p.campaign_id}`);

  const menu = (p, close) => {
    const st = stageOf(p);
    return (
      <>
        <div className="cz-menu-group">
          <MenuItem close={close} icon={Eye} tone="rose" label="Open details" onClick={() => setDetailId(p.id)} />
          <MenuItem close={close} icon={Pencil} tone="blue" label="Edit T-shirt" onClick={() => setForm({ product: p })} />
          <MenuItem close={close} icon={ShoppingBag} tone="amber" label={p.orders_count ? `View ${p.orders_count} order${p.orders_count === 1 ? '' : 's'}` : 'View orders'} onClick={() => ordersLink(p)} />
        </div>
        <div className="cz-menu-group">
          <span className="cz-menu-title">Prize</span>
          {st === 'none' && <MenuItem close={close} icon={Link2} tone="blue" label="Link to a prize" onClick={() => setForm({ product: p, focus: 'prize' })} />}
          {st !== 'none' && <MenuItem close={close} icon={Trophy} tone="amber" label="Open prize" onClick={() => prizeLink(p)} />}
          {st === 'ready' && <MenuItem close={close} icon={CalendarClock} tone="blue" label={p.draw_date ? 'Change draw date' : 'Set draw date'} onClick={() => setForm({ product: p, focus: 'draw' })} />}
          {st === 'ready' && <MenuItem close={close} icon={Dices} tone="green" label="Pick the winner" onClick={() => navigate(`/draws?prize=${p.campaign_id}`)} />}
        </div>
        <div className="cz-menu-group">
          <span className="cz-menu-title">In the app</span>
          {Object.entries(PRODUCT_STATUS).map(([value, s]) => (
            <MenuItem key={value} close={close} icon={s.icon} tone={s.tone === 'grey' ? undefined : s.tone} label={s.label} current={p.status === value} onClick={() => changeStatus(p, value)} />
          ))}
        </div>
        <div className="cz-menu-group">
          <MenuItem close={close} icon={Trash2} tone="danger" label="Delete T-shirt" onClick={() => deleteProduct(p)} />
        </div>
      </>
    );
  };

  return (
    <Layout fill>
      <div className="orders-page prd-page">
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {dialog && <ConfirmDialog ask={dialog.ask} subject={dialog.subject} onDone={closeDialog} />}

        <div className="or-top">
          <div className="or-head-row">
            <div className="or-head-text">
              <h1 className="or-title">Products</h1>
              {products.length > 0 ? (
                <div className="or-stats">
                  <span className="or-stat"><Shirt size={13} /><b>{counts.all}</b> T-shirt{counts.all === 1 ? '' : 's'}</span>
                  <span className="or-stat"><Package size={13} /><b>{counts.onSale}</b> on sale</span>
                  {counts.ready > 0 && <span className="or-stat is-alert"><AlertCircle size={13} /><b>{counts.ready}</b> ready to draw</span>}
                  {counts.lowStock > 0 && <span className="or-stat is-alert"><PackageX size={13} /><b>{counts.lowStock}</b> low on stock</span>}
                  <span className="or-stat"><ShoppingBag size={13} /><b>{counts.ordered}</b> ordered</span>
                  <span className="or-stat"><Wallet size={13} /><b>{formatIQD(counts.revenue)}</b> paid</span>
                </div>
              ) : (
                <p className="or-sub">T-shirts in the shop. Link one to a prize to sell it with raffle tickets.</p>
              )}
            </div>
            <button type="button" className="cu-add" onClick={() => setForm({ create: true })}>
              <Plus size={14} /> Add product
            </button>
          </div>

          <div className="or-bar">
            <Tabs label="Filter T-shirts" value={tab} onChange={setTab} items={TABS} />
            <div className="or-bar-right">
              <div className="or-search">
                <Search size={13} />
                <input type="text" placeholder="Name, SKU, prize or ID" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search T-shirts" />
              </div>
              <Dropdown
                label="Sort T-shirts"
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
          <div className="or-card" role="table" aria-label="T-shirts">
            <div className="or-row prd-row or-head" role="row">
              <span role="columnheader">T-shirt</span>
              <span role="columnheader">Price</span>
              <span role="columnheader">Stock</span>
              <span role="columnheader" className="prd-sales-col">Sales</span>
              <span role="columnheader">Prize</span>
              <span role="columnheader">Status</span>
              <span role="columnheader"><span className="customers-sr">Actions</span></span>
            </div>

            {loading && products.length === 0 ? (
              <div className="cz-loading"><span className="cz-spinner" /> Loading T-shirts</div>
            ) : loadError && products.length === 0 ? (
              <div className="cz-empty"><Shirt /><span className="cz-empty-title">Could not load T-shirts</span>
                <button type="button" className="or-cta" onClick={fetchAll}>Try again</button></div>
            ) : shown.length === 0 ? (
              <div className="cz-empty"><Shirt />
                <span className="cz-empty-title">{products.length === 0 ? 'No T-shirts yet' : 'Nothing here'}</span>
                {products.length === 0 ? 'Add your first T-shirt to start selling.' : search ? 'No T-shirts match this search.' : 'No T-shirts in this tab.'}</div>
            ) : rows.map((p) => {
              const S = statusOf(p);
              const st = stageOf(p);
              const G = PRIZE_STAGE[st];
              const prize = campaignById[p.campaign_id];
              const stock = Number(p.stock_quantity) || 0;
              const total = Number(p.tickets_required) || 0;
              const sold = Number(p.tickets_sold) || 0;
              const pct = p.sales_progress_percent || 0;
              const onSale = Number(p.sale_price) > 0 && Number(p.sale_price) < Number(p.price);
              return (
                <div
                  key={p.id}
                  role="row"
                  tabIndex={0}
                  className={`or-row prd-row or-item${p.status !== 'active' ? ' is-off' : ''}`}
                  onClick={() => setDetailId(p.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setDetailId(p.id); }}
                >
                  <span role="cell" className="prd-who">
                    <Img src={imageOf(p)} className="prd-photo" fallback={<span className="prd-photo is-empty"><Shirt size={18} /></span>} />
                    <span className="prd-who-text">
                      <span className="prd-name-line">
                        <span className="prd-name">{p.name}</span>
                        <span className="cu-id">#{p.id}</span>
                      </span>
                      <span className="prd-sku">{p.sku || 'No SKU'}</span>
                      {(p.colors?.length > 0 || p.sizes?.length > 0) && (
                        <span className="prd-variants">
                          {p.colors?.length > 0 && (
                            <span className="prd-dots" title={p.colors.map(c => c.name).join(', ')}>
                              {p.colors.slice(0, 5).map(c => <i key={c.id || c.name} style={{ background: c.code }} />)}
                              {p.colors.length > 5 && <em>+{p.colors.length - 5}</em>}
                            </span>
                          )}
                          {p.sizes?.length > 0 && <span className="prd-sizes">{p.sizes.map(s => s.size).join(' · ')}</span>}
                        </span>
                      )}
                    </span>
                  </span>

                  <span role="cell" className="cu-money">
                    <span className="cu-amount">{formatIQD(priceOf(p)).replace('IQD ', '')}<small>IQD</small></span>
                    {onSale && <s className="prd-was">{formatIQD(p.price)}</s>}
                  </span>

                  <span role="cell" className={`prd-stock${stock <= 0 ? ' is-out' : stock <= LOW_STOCK ? ' is-low' : ''}`}>
                    <b>{stock}</b>
                    <small>{stock <= 0 ? 'Out of stock' : stock <= LOW_STOCK ? 'Running low' : 'in stock'}</small>
                  </span>

                  <span role="cell" className="cu-orders prd-sales-col">
                    {p.units_ordered > 0 ? (
                      <>
                        <span className="cu-big"><b>{p.units_ordered}</b> ordered</span>
                        <span className="or-cell-sub">{formatIQD(p.paid_revenue)} paid{p.open_orders ? <span className="cu-open"> · {p.open_orders} open</span> : null}</span>
                      </>
                    ) : <span className="cu-none">No orders yet</span>}
                  </span>

                  <span role="cell" className={`prd-prize is-${G.tone}`}>
                    {st === 'none' ? (
                      <button type="button" className="prd-link-btn" onClick={(e) => { e.stopPropagation(); setForm({ product: p, focus: 'prize' }); }}>
                        <Link2 size={13} /> Link a prize
                      </button>
                    ) : (
                      <>
                        <span className="prd-prize-top">
                          <Img src={prize?.image_url || prize?.images?.[0]?.image_url} className="prd-prize-img" fallback={<span className="prd-prize-img is-empty"><Trophy size={11} /></span>} />
                          <span className="prd-prize-title">{prize?.title || `Prize #${p.campaign_id}`}</span>
                        </span>
                        <span className="prd-mini"><i style={{ width: `${Math.min(100, pct)}%` }} /></span>
                        <span className="prd-prize-sub">
                          {st === 'drawn' ? <><Trophy size={11} /> {p.winner_name || 'Winner picked'}</>
                            : st === 'ready' ? <><AlertCircle size={11} /> {p.draw_date ? `Draw ${fmtDrawDate(p.draw_date)}` : 'Sold out, set a draw date'}</>
                              : <>{sold}/{total} sold{p.draw_date ? ` · draw ${fmtDrawDate(p.draw_date)}` : ''}</>}
                        </span>
                      </>
                    )}
                  </span>

                  <span role="cell">
                    <span className={`cu-status is-${S.tone}`}><i />{S.label}</span>
                  </span>

                  <span role="cell" className="cu-actions">
                    <Dropdown
                      label={`Actions for ${p.name}`}
                      button={({ open, toggle }) => (
                        <button type="button" className={`cu-kebab${open ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${p.name}`}>
                          <MoreHorizontal size={16} />
                        </button>
                      )}
                    >
                      {(close) => menu(p, close)}
                    </Dropdown>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <Pager {...pager} noun="T-shirts" />

        {detail && (
          <ProductDetailModal
            product={detail}
            prize={campaignById[detail.campaign_id]}
            onClose={() => setDetailId(null)}
            onEdit={(focus) => setForm({ product: detail, focus })}
            onDelete={() => deleteProduct(detail)}
            onStatus={(to) => changeStatus(detail, to)}
            onOrders={() => ordersLink(detail)}
            onPrize={() => prizeLink(detail)}
            onDraw={() => navigate(`/draws?prize=${detail.campaign_id}`)}
          />
        )}

        {form && (
          <ProductFormModal
            product={form.product || null}
            focus={form.focus}
            products={products}
            campaigns={campaigns}
            onClose={() => setForm(null)}
            onSaved={async (msg) => {
              setForm(null);
              await fetchAll();
              setToast({ type: 'success', message: msg });
            }}
          />
        )}
      </div>
    </Layout>
  );
};

export default Products;
