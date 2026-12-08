import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, ImagePlus, Save, Info, Trophy, ChevronDown, Check, Lock, Plus, Link2Off, AlertCircle } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Dropdown from '../../components/ui/Dropdown';
import { API_ENDPOINTS, getImageUrl } from '../../config/api';
import { toIraqInputValue } from '../../utils/time';
import { formatIQD } from '../../utils/money';
import { PRIZE_STATES, stateOf as prizeStateOf } from '../campaigns/prizeUtils';
import {
  PRODUCT_STATUS, PREDEFINED_COLORS, PREDEFINED_SIZES, PREDEFINED_TAGS, GENDERS, CATEGORIES, SUB_CATEGORIES,
  stageOf, slugify,
} from './productUtils';

const MAX_IMAGES = 10;
const num = (v) => (v === '' || v == null ? null : Number(v));

/** Create or edit a T-shirt. Sends the same multipart form the API has always taken. */
const ProductFormModal = ({ product, focus, products = [], campaigns = [], onClose, onSaved }) => {
  const isEdit = Boolean(product);
  const drawn = isEdit && stageOf(product) === 'drawn';
  const soldOut = isEdit && product.tickets_remaining != null && Number(product.tickets_remaining) <= 0;
  const alreadySold = isEdit ? Number(product.tickets_sold) || 0 : 0;

  const [data, setData] = useState(() => ({
    name: product?.name || '',
    slug: product?.slug || '',
    sku: product?.sku || '',
    description: product?.description || '',
    category: product?.category || '',
    sub_category: product?.sub_category || '',
    for_gender: product?.for_gender || '',
    is_customized: product?.is_customized === 1 || product?.is_customized === true,
    tags: product?.tags ? String(product.tags).split(',').map(t => t.trim()).filter(Boolean) : [],
    price: product?.price != null ? String(Number(product.price)) : '',
    sale_price: Number(product?.sale_price) > 0 ? String(Number(product.sale_price)) : '',
    stock_quantity: product?.stock_quantity != null ? String(product.stock_quantity) : '',
    status: product?.status || 'draft',
    colors: product?.colors?.map(c => ({ name: c.name, code: c.code, stock_quantity: c.stock_quantity || 0 })) || [],
    sizes: product?.sizes?.map(s => ({ size: s.size, stock_quantity: s.stock_quantity || 0 })) || [],
    campaign_id: product?.campaign_id ? String(product.campaign_id) : '',
    tickets_required: product?.tickets_required ? String(product.tickets_required) : '',
    countdown_start_tickets: Number(product?.countdown_start_tickets) > 0 ? String(product.countdown_start_tickets) : '',
    draw_date: toIraqInputValue(product?.draw_date) || '',
  }));
  const [slugTouched, setSlugTouched] = useState(Boolean(product?.slug));
  const [existing, setExisting] = useState(() => {
    // Older T-shirts keep their photo only in main_image_url (no product_images rows).
    const list = (product?.images || []).map(i => i.image_url).filter(Boolean);
    return list.length ? list : (product?.main_image_url ? [product.main_image_url] : []);
  });
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [custom, setCustom] = useState({ name: '', code: '#c0392b' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const prizeRef = useRef(null);
  const drawRef = useRef(null);
  const formRef = useRef(null);

  useEffect(() => () => previews.forEach(u => URL.revokeObjectURL(u)), [previews]);

  // Jump to the part the admin came for ("Link to a prize", "Set draw date").
  useEffect(() => {
    const el = focus === 'draw' ? drawRef.current : focus === 'prize' ? prizeRef.current : null;
    if (!el) return;
    const t = setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (focus === 'draw') el.querySelector('input')?.focus();
    }, 120);
    return () => clearTimeout(t);
  }, [focus]);

  const set = (e) => {
    const { name, value } = e.target;
    setData(prev => {
      const next = { ...prev, [name]: value };
      if (name === 'name' && !slugTouched) next.slug = slugify(value);
      if (name === 'category' && prev.category !== value) next.sub_category = '';
      return next;
    });
  };
  const put = (name, value) => setData(prev => ({ ...prev, [name]: value }));
  const toggleIn = (name, item, same) => setData(prev => ({
    ...prev,
    [name]: prev[name].some(x => same(x, item)) ? prev[name].filter(x => !same(x, item)) : [...prev[name], item],
  }));

  const room = MAX_IMAGES - existing.length - files.length;
  const addFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) return;
    if (picked.length > room) setError(`Only ${MAX_IMAGES} photos in total. ${room} more can be added.`);
    const take = picked.slice(0, Math.max(0, room));
    setFiles(prev => [...prev, ...take]);
    setPreviews(prev => [...prev, ...take.map(f => URL.createObjectURL(f))]);
  };

  // Prizes this T-shirt can be linked to. Each prize has one T-shirt.
  const takenBy = useMemo(() => Object.fromEntries(
    products.filter(p => p.campaign_id && p.id !== product?.id).map(p => [p.campaign_id, p.name])
  ), [products, product]);
  const prizeOptions = useMemo(() => campaigns
    .filter(c => String(c.id) === data.campaign_id || !['won', 'closed'].includes(prizeStateOf(c)))
    .sort((a, b) => (takenBy[a.id] ? 1 : 0) - (takenBy[b.id] ? 1 : 0)), [campaigns, data.campaign_id, takenBy]);
  const prize = campaigns.find(c => String(c.id) === data.campaign_id) || null;
  const prizeImg = (c) => c?.image_url || c?.images?.[0]?.image_url;

  // Everything a T-shirt needs before it can be saved. Each issue names the field
  // it belongs to so the form can mark it and scroll to the first one.
  const issues = useMemo(() => {
    const list = [];
    const add = (field, msg) => list.push({ field, msg });
    if (existing.length + files.length === 0) add('photos', 'Add at least one photo.');
    if (!data.name.trim()) add('name', 'Give the T-shirt a name.');
    const price = num(data.price);
    if (!(price > 0)) add('price', 'Set a price above 0.');
    const sale = num(data.sale_price);
    if (price > 0 && sale != null && sale > 0 && sale >= price) add('sale', 'The sale price must be lower than the price.');
    if (num(data.stock_quantity) != null && num(data.stock_quantity) < 0) add('stock', 'Stock cannot be below 0.');
    if (data.colors.length === 0) add('colors', 'Pick at least one colour.');
    if (data.sizes.length === 0) add('sizes', 'Pick at least one size.');
    if (data.campaign_id && !drawn) {
      const alloc = num(data.tickets_required);
      if (!(alloc >= 1)) add('alloc', 'Set how many T-shirts are sold for this prize.');
      else if (alloc < alreadySold) add('alloc', `${alreadySold} T-shirts are already sold for this prize, so this cannot be lower.`);
      const cd = num(data.countdown_start_tickets);
      if (cd != null && alloc >= 1 && cd > alloc) add('countdown', 'The countdown must start at or before this number.');
    }
    return list;
  }, [data, existing.length, files.length, drawn, alreadySold]);
  const [tried, setTried] = useState(false);
  const issueOf = (field) => (tried ? issues.find(i => i.field === field)?.msg : '') || '';
  const Err = ({ field }) => {
    const msg = issueOf(field);
    return msg ? <span className="pf-err" role="alert"><AlertCircle size={12} />{msg}</span> : null;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (issues.length) {
      setTried(true);
      setError('');
      const first = formRef.current?.querySelector(`[data-field="${issues[0].field}"]`);
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      first?.querySelector('input:not([type="color"]), textarea')?.focus({ preventScroll: true });
      return;
    }
    setSaving(true);
    setError('');
    try {
      const body = new FormData();
      body.append('name', data.name.trim());
      body.append('slug', data.slug || slugify(data.name));
      body.append('description', data.description || '');
      body.append('sku', data.sku.trim());
      body.append('price', data.price);
      body.append('sale_price', data.sale_price || '');
      body.append('stock_quantity', data.stock_quantity || 0);
      body.append('status', data.status);
      body.append('category', data.category || '');
      body.append('sub_category', data.sub_category || '');
      body.append('for_gender', data.for_gender || '');
      body.append('is_customized', data.is_customized ? '1' : '0');
      body.append('tags', data.tags.join(','));
      body.append('campaign_id', data.campaign_id || '');
      body.append('tickets_required', data.campaign_id ? data.tickets_required : '');
      body.append('countdown_start_tickets', data.campaign_id ? data.countdown_start_tickets || '' : '');
      // The server accepts a draw date only once the allocation is sold out; otherwise it keeps the stored one.
      body.append('draw_date', data.campaign_id && soldOut ? data.draw_date || '' : '');
      body.append('prize_end_date', '');
      body.append('colors', JSON.stringify(data.colors));
      body.append('sizes', JSON.stringify(data.sizes));
      if (isEdit) body.append('existing_images', JSON.stringify(existing));
      files.forEach(f => body.append('images', f));
      const res = await fetch(isEdit ? API_ENDPOINTS.PRODUCTS.UPDATE(product.id) : API_ENDPOINTS.PRODUCTS.CREATE, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        body,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.success === false) throw new Error(out.message || out.error || 'Could not save the T-shirt');
      onSaved(isEdit ? 'T-shirt saved' : 'Product added');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const price = num(data.price);
  const sale = num(data.sale_price);
  const discount = price > 0 && sale > 0 && sale < price ? Math.round((1 - sale / price) * 100) : 0;
  const subOptions = SUB_CATEGORIES[data.category] || Object.values(SUB_CATEGORIES).flat();

  return (
    <Modal
      title={isEdit ? 'Edit T-shirt' : 'Add product'}
      onClose={onClose}
      closeOnBackdrop={false}
      size="wide"
      footer={(
        <>
          {(error || (tried && issues.length > 0)) && <span className="cm-error" role="alert">{error || (issues.length === 1 ? issues[0].msg : `${issues.length} things to fix before saving.`)}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="product-form" className="cz-btn cz-btn-primary" disabled={saving}>
            <Save />{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add product'}
          </button>
        </>
      )}
    >
      <form id="product-form" ref={formRef} onSubmit={submit} className="pf" noValidate>
        {/* photos */}
        <section className={`pf-section${issueOf('photos') ? ' is-invalid' : ''}`} data-field="photos">
          <h4 className="pf-title">Photos<span className="req">*</span> <span>{existing.length + files.length} of {MAX_IMAGES} · the first is the cover</span></h4>
          <div className="prz-images">
            {existing.map((url, i) => (
              <div key={`e-${url}`} className="prz-image">
                <img src={getImageUrl(url)} alt="" />
                {i === 0 && <span className="prz-image-tag">Cover</span>}
                <button type="button" onClick={() => setExisting(prev => prev.filter(u => u !== url))} aria-label="Remove photo"><X size={13} /></button>
              </div>
            ))}
            {previews.map((url, i) => (
              <div key={url} className="prz-image">
                <img src={url} alt="" />
                <span className="prz-image-tag is-new">{existing.length === 0 && i === 0 ? 'Cover · new' : 'New'}</span>
                <button type="button" onClick={() => { setFiles(prev => prev.filter((_, k) => k !== i)); setPreviews(prev => prev.filter((_, k) => k !== i)); }} aria-label="Remove photo"><X size={13} /></button>
              </div>
            ))}
            {room > 0 && (
              <button type="button" className="prz-image-add" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={18} /><span>Add photos</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addFiles} />
          </div>
          <Err field="photos" />
        </section>

        {/* details */}
        <section className="pf-section">
          <h4 className="pf-title">Details</h4>
          <div className="cz-form-grid">
            <div className={`cz-field span-2${issueOf('name') ? ' is-invalid' : ''}`} data-field="name">
              <label className="cz-label" htmlFor="pf-name">Name<span className="req">*</span></label>
              <input className="cz-input" id="pf-name" name="name" value={data.name} onChange={set} placeholder="e.g. Canzey Classic Tee" aria-invalid={Boolean(issueOf('name'))} />
              <Err field="name" />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pf-sku">SKU <span className="cz-muted">optional</span></label>
              <input className="cz-input" id="pf-sku" name="sku" value={data.sku} onChange={set} placeholder="e.g. CZ-TEE-001" />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pf-slug">Web address</label>
              <input className="cz-input" id="pf-slug" name="slug" value={data.slug} onChange={(e) => { setSlugTouched(true); set(e); }} placeholder="made from the name" />
            </div>
            <div className="cz-field span-2">
              <label className="cz-label" htmlFor="pf-desc">Description</label>
              <textarea className="cz-textarea" id="pf-desc" name="description" value={data.description} onChange={set} rows="3" placeholder="Fabric, fit, print…" />
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pf-cat">Category</label>
              <select className="cz-select" id="pf-cat" name="category" value={data.category} onChange={set}>
                <option value="">Choose</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                {data.category && !CATEGORIES.includes(data.category) && <option value={data.category}>{data.category}</option>}
              </select>
            </div>
            <div className="cz-field">
              <label className="cz-label" htmlFor="pf-sub">Type</label>
              <select className="cz-select" id="pf-sub" name="sub_category" value={data.sub_category} onChange={set}>
                <option value="">Choose</option>
                {subOptions.map(c => <option key={c} value={c}>{c}</option>)}
                {data.sub_category && !subOptions.includes(data.sub_category) && <option value={data.sub_category}>{data.sub_category}</option>}
              </select>
            </div>
            <div className="cz-field">
              <span className="cz-label">For</span>
              <div className="cm-seg pf-seg" role="radiogroup" aria-label="For">
                {GENDERS.map(g => (
                  <button key={g} type="button" role="radio" aria-checked={data.for_gender === g}
                    className={`cm-seg-btn${data.for_gender === g ? ' is-on' : ''}`}
                    onClick={() => put('for_gender', data.for_gender === g ? '' : g)}>{g}</button>
                ))}
              </div>
            </div>
            <div className="cz-field">
              <span className="cz-label">Customisation</span>
              <button type="button" role="switch" aria-checked={data.is_customized} className={`pf-switch${data.is_customized ? ' is-on' : ''}`} onClick={() => put('is_customized', !data.is_customized)}>
                <i /><span>{data.is_customized ? 'Customers can personalise it' : 'Not customisable'}</span>
              </button>
            </div>
            <div className="cz-field span-2">
              <span className="cz-label">Tags</span>
              <div className="pf-chips">
                {PREDEFINED_TAGS.map(t => {
                  const on = data.tags.includes(t);
                  return (
                    <button key={t} type="button" aria-pressed={on} className={`pf-chip${on ? ' is-on' : ''}`} onClick={() => toggleIn('tags', t, (a, b) => a === b)}>
                      {on && <Check size={11} strokeWidth={3} />}{t}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* price and stock */}
        <section className="pf-section">
          <h4 className="pf-title">Price and stock</h4>
          <div className="pf-grid-3">
            <div className={`cz-field${issueOf('price') ? ' is-invalid' : ''}`} data-field="price">
              <label className="cz-label" htmlFor="pf-price">Price (IQD)<span className="req">*</span></label>
              <input className="cz-input" id="pf-price" type="number" min="0" step="0.01" name="price" value={data.price} onChange={set} aria-invalid={Boolean(issueOf('price'))} />
              <Err field="price" />
            </div>
            <div className={`cz-field${issueOf('sale') ? ' is-invalid' : ''}`} data-field="sale">
              <label className="cz-label" htmlFor="pf-sale">Sale price (IQD)</label>
              <input className="cz-input" id="pf-sale" type="number" min="0" step="0.01" name="sale_price" value={data.sale_price} onChange={set} placeholder="Optional" />
              {discount > 0 && <span className="cz-hint pf-good">{discount}% off · customers pay {formatIQD(sale)}</span>}
              <Err field="sale" />
            </div>
            <div className={`cz-field${issueOf('stock') ? ' is-invalid' : ''}`} data-field="stock">
              <label className="cz-label" htmlFor="pf-stock">Stock</label>
              <input className="cz-input" id="pf-stock" type="number" min="0" name="stock_quantity" value={data.stock_quantity} onChange={set} placeholder="0" />
              <Err field="stock" />
            </div>
          </div>
          <div className="cz-field">
            <span className="cz-label">In the app</span>
            <div className="cm-seg" role="radiogroup" aria-label="Status">
              {Object.entries(PRODUCT_STATUS).map(([value, s]) => {
                const Icon = s.icon;
                return (
                  <button key={value} type="button" role="radio" aria-checked={data.status === value}
                    className={`cm-seg-btn${value === 'active' ? ' is-green' : value === 'draft' ? ' is-amber' : ''}${data.status === value ? ' is-on' : ''}`}
                    onClick={() => put('status', value)}>
                    <Icon size={13} />{s.label}
                  </button>
                );
              })}
            </div>
            <span className="cz-hint">{PRODUCT_STATUS[data.status]?.hint}</span>
          </div>
        </section>

        {/* colours and sizes */}
        <section className="pf-section">
          <h4 className="pf-title">Colours and sizes</h4>
          <div className={`cz-field${issueOf('colors') ? ' is-invalid' : ''}`} data-field="colors">
            <span className="cz-label">Colours<span className="req">*</span> {data.colors.length > 0 && <span className="cz-muted">({data.colors.length})</span>}</span>
            <div className="pf-chips">
              {[...PREDEFINED_COLORS, ...data.colors.filter(c => !PREDEFINED_COLORS.some(p => p.name === c.name))].map(c => {
                const on = data.colors.some(x => x.name === c.name);
                return (
                  <button key={c.name} type="button" aria-pressed={on} className={`pf-chip is-colour${on ? ' is-on' : ''}`}
                    onClick={() => toggleIn('colors', { name: c.name, code: c.code, stock_quantity: 0 }, (a, b) => a.name === b.name)}>
                    <span className="pf-swatch" style={{ background: c.code }} />{c.name}
                  </button>
                );
              })}
              <span className="pf-custom">
                <input type="color" value={custom.code} onChange={(e) => setCustom(prev => ({ ...prev, code: e.target.value }))} aria-label="Custom colour" />
                <input type="text" value={custom.name} onChange={(e) => setCustom(prev => ({ ...prev, name: e.target.value }))} placeholder="Custom colour" aria-label="Custom colour name"
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.nextSibling?.click(); } }} />
                <button type="button" aria-label="Add colour" disabled={!custom.name.trim() || data.colors.some(c => c.name.toLowerCase() === custom.name.trim().toLowerCase())}
                  onClick={() => { put('colors', [...data.colors, { name: custom.name.trim(), code: custom.code, stock_quantity: 0 }]); setCustom({ name: '', code: custom.code }); }}>
                  <Plus size={13} />
                </button>
              </span>
            </div>
            <Err field="colors" />
          </div>
          <div className={`cz-field${issueOf('sizes') ? ' is-invalid' : ''}`} data-field="sizes">
            <span className="cz-label">Sizes<span className="req">*</span> {data.sizes.length > 0 && <span className="cz-muted">({data.sizes.length})</span>}</span>
            <div className="pf-chips">
              {[...PREDEFINED_SIZES, ...data.sizes.map(s => s.size).filter(s => !PREDEFINED_SIZES.includes(s))].map(sz => {
                const on = data.sizes.some(x => x.size === sz);
                return (
                  <button key={sz} type="button" aria-pressed={on} className={`pf-chip is-size${on ? ' is-on' : ''}`}
                    onClick={() => toggleIn('sizes', { size: sz, stock_quantity: 0 }, (a, b) => a.size === b.size)}>{sz}</button>
                );
              })}
            </div>
            <Err field="sizes" />
          </div>
        </section>

        {/* prize */}
        <section className={`pf-section pf-prize-section${focus === 'prize' || focus === 'draw' ? ' is-focus' : ''}`} ref={prizeRef}>
          <h4 className="pf-title">Prize</h4>
          {drawn ? (
            <div className="pf-locked">
              <Lock size={15} />
              <span><b>{prize?.title || 'Prize'}</b> has been drawn, so its link and allocation can't change. Everything else on this T-shirt can still be edited.</span>
            </div>
          ) : (
            <>
              <div className="cz-field">
                <span className="cz-label">Linked prize</span>
                <Dropdown
                  match
                  label="Choose a prize"
                  button={({ open, toggle }) => (
                    <button type="button" className={`pf-picker${open ? ' is-open' : ''}`} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
                      {prize ? (
                        <>
                          <PrizeThumb src={prizeImg(prize)} size={14} />
                          <span className="pf-picker-text"><b>{prize.title}</b><small>{PRIZE_STATES[prizeStateOf(prize)]?.label}</small></span>
                        </>
                      ) : (
                        <>
                          <span className="pf-picker-ico is-empty"><Link2Off size={14} /></span>
                          <span className="pf-picker-text"><b>Not linked</b><small>Sold as a normal T-shirt, no tickets</small></span>
                        </>
                      )}
                      <ChevronDown size={14} className="pf-picker-chev" />
                    </button>
                  )}
                >
                  {(close) => (
                    <div className="pf-options">
                      <button type="button" role="menuitem" className={`pf-option${!data.campaign_id ? ' is-current' : ''}`} onClick={() => { put('campaign_id', ''); close(); }}>
                        <span className="pf-picker-ico is-empty"><Link2Off size={13} /></span>
                        <span className="pf-picker-text"><b>Not linked</b><small>No raffle tickets</small></span>
                        {!data.campaign_id && <Check size={13} className="pf-option-check" />}
                      </button>
                      {prizeOptions.map(c => {
                        const taken = takenBy[c.id];
                        const current = data.campaign_id === String(c.id);
                        return (
                          <button key={c.id} type="button" role="menuitem" disabled={Boolean(taken)} className={`pf-option${current ? ' is-current' : ''}`}
                            onClick={() => { put('campaign_id', String(c.id)); close(); }}>
                            <PrizeThumb src={prizeImg(c)} size={13} />
                            <span className="pf-picker-text"><b>{c.title}</b><small>{taken ? `Has a T-shirt: ${taken}` : PRIZE_STATES[prizeStateOf(c)]?.label}</small></span>
                            {current && <Check size={13} className="pf-option-check" />}
                          </button>
                        );
                      })}
                      {prizeOptions.length === 0 && <span className="pf-none">No open prizes. Create one on the Prizes page.</span>}
                    </div>
                  )}
                </Dropdown>
                <span className="cz-hint">Each prize has one T-shirt. Every T-shirt bought gives a raffle ticket (2 if donated).</span>
              </div>

              {data.campaign_id && (
                <div className="pf-grid-3">
                  <div className={`cz-field${issueOf('alloc') ? ' is-invalid' : ''}`} data-field="alloc">
                    <label className="cz-label" htmlFor="pf-alloc">T-shirts for this prize<span className="req">*</span></label>
                    <input className="cz-input" id="pf-alloc" type="number" min={Math.max(1, alreadySold)} name="tickets_required" value={data.tickets_required} onChange={set} placeholder="e.g. 100" />
                    <span className="cz-hint">{alreadySold > 0 ? `${alreadySold} sold so far. ` : ''}Sales stop at this number.</span>
                    <Err field="alloc" />
                  </div>
                  <div className={`cz-field${issueOf('countdown') ? ' is-invalid' : ''}`} data-field="countdown">
                    <label className="cz-label" htmlFor="pf-count">Countdown from</label>
                    <input className="cz-input" id="pf-count" type="number" min="0" name="countdown_start_tickets" value={data.countdown_start_tickets} onChange={set} placeholder="e.g. 80" />
                    <span className="cz-hint">The app shows a countdown after this many are sold.</span>
                    <Err field="countdown" />
                  </div>
                  <div className="cz-field" ref={drawRef}>
                    <label className="cz-label" htmlFor="pf-draw">Draw date (Iraq time)</label>
                    <input className="cz-input" id="pf-draw" type="datetime-local" name="draw_date" value={data.draw_date} onChange={set} disabled={!soldOut} />
                    <span className={`cz-hint${soldOut && !data.draw_date ? ' pf-warn' : ''}`}>
                      {!isEdit ? 'Set it once the T-shirts sell out.' : soldOut ? (data.draw_date ? 'Sold out. Customers see this date.' : 'Sold out. Set the draw date now.') : 'Opens when the T-shirts sell out.'}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
          <p className="prz-note"><Info size={14} /> The prize itself (photos, title, showing it in the app) is managed on the Prizes page.</p>
        </section>
      </form>
    </Modal>
  );
};

// Prize photo for the picker; falls back to a trophy when missing or broken.
function PrizeThumb({ src, size }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  if (!src || failed) return <span className="pf-picker-ico"><Trophy size={size} /></span>;
  return <img src={getImageUrl(src)} alt="" onError={() => setFailed(true)} />;
}

export default ProductFormModal;
