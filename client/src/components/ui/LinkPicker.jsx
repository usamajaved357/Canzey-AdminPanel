import React, { useMemo, useState } from 'react';
import { Link2Off, Smartphone, Shirt, Globe2, ChevronDown, Search, Check } from 'lucide-react';
import Dropdown from './Dropdown';
import { formatIQD } from '../../utils/money';
import { SCREENS, assetUrl, parseLink } from '../../utils/appLinks';
import { imageOf, priceOf, statusOf } from '../../pages/products/productUtils';
import './LinkPicker.css';
import SearchClear from './SearchClear';

const KINDS = [
  { value: 'none', label: 'Nothing', icon: Link2Off },
  { value: 'screen', label: 'App screen', icon: Smartphone },
  { value: 'product', label: 'A T-shirt', icon: Shirt },
  { value: 'web', label: 'Website', icon: Globe2 },
];

/** Picker state from a saved link ("", "/orders", "/product/12", "https://…"). */
export const linkValueFrom = (raw) => {
  const l = parseLink(raw);
  return { kind: l.kind, route: l.route || SCREENS[0].value, productId: l.productId || '', url: l.url || '' };
};

/** The link string to save. */
export const linkFromValue = (v) => (
  v.kind === 'screen' ? v.route
    : v.kind === 'product' ? (v.productId ? `/product/${v.productId}` : '')
      : v.kind === 'web' ? v.url.trim() : ''
);

/** A message when the choice is incomplete, else null. */
export const linkProblem = (v) => {
  if (v.kind === 'product' && !v.productId) return 'Choose which T-shirt opens.';
  if (v.kind === 'web' && !/^(https?:\/\/|www\.)\S+\.\S+/i.test(v.url.trim())) return 'Enter a full web address, for example https://canzey.com/sale';
  return null;
};

/**
 * "When a customer taps it": nothing, an app screen, a T-shirt or a website.
 * Saves the same link formats the app's banner/promo handler opens.
 */
const Thumb = ({ p }) => (
  <span className="lp-thumb">{p && imageOf(p) ? <img src={assetUrl(imageOf(p))} alt="" /> : <Shirt size={16} />}</span>
);

const productSub = (p) => {
  const st = statusOf(p);
  return { status: st, text: `#${p.id}${priceOf(p) ? ` · ${formatIQD(priceOf(p))}` : ''}` };
};

/** Searchable T-shirt list with pictures; shows which ones customers can't see. */
const ProductPicker = ({ products, value, onChange, error }) => {
  const [q, setQ] = useState('');
  const chosen = products.find(p => String(p.id) === String(value));
  // On sale first, then the rest.
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const hit = products.filter(p => !t || String(p.name).toLowerCase().includes(t) || String(p.id) === t.replace('#', ''));
    return [...hit.filter(p => p.status === 'active'), ...hit.filter(p => p.status !== 'active')];
  }, [products, q]);
  const sub = chosen && productSub(chosen);

  return (
    <Dropdown
      match
      label="T-shirts"
      button={({ open, toggle }) => (
        <button type="button" className={`lp-pick${open ? ' is-open' : ''}${error ? ' has-error' : ''}`} onClick={() => { setQ(''); toggle(); }} aria-haspopup="menu" aria-expanded={open}>
          <Thumb p={chosen} />
          {chosen ? (
            <span className="lp-pick-text">
              <b>{chosen.name}</b>
              <small>{sub.text}{chosen.status !== 'active' && <em className={`is-${sub.status.tone}`}>{sub.status.label}</em>}</small>
            </span>
          ) : (
            <span className="lp-pick-text is-empty"><b>Choose a T-shirt</b><small>{products.length} in the shop</small></span>
          )}
          <span className="lp-pick-chev"><ChevronDown size={15} /></span>
        </button>
      )}
    >
      {(close) => (
        <div className="lp-menu">
          <label className="lp-menu-search">
            <Search size={13} />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search T-shirts or #id" />
            <SearchClear value={q} onClear={() => setQ('')} />
          </label>
          {list.length === 0 && <span className="lp-menu-none">No T-shirt matches “{q}”.</span>}
          {list.map(p => {
            const ps = productSub(p);
            const on = String(p.id) === String(value);
            return (
              <button key={p.id} type="button" role="menuitem" className={`lp-menu-item${on ? ' is-on' : ''}`} onClick={() => { onChange(String(p.id)); close(); }}>
                <Thumb p={p} />
                <span className="lp-pick-text">
                  <b>{p.name}</b>
                  <small>{ps.text}{p.status !== 'active' && <em className={`is-${ps.status.tone}`}>{ps.status.label}</em>}</small>
                </span>
                {on && <span className="lp-menu-check"><Check size={11} strokeWidth={3} /></span>}
              </button>
            );
          })}
        </div>
      )}
    </Dropdown>
  );
};

const LinkPicker = ({ value, onChange, products = [], error, noneNote = 'Nothing opens when it’s tapped.', hideNone = false }) => {
  const set = (patch) => onChange({ ...value, ...patch });
  const sorted = useMemo(() => [...products].sort((a, b) => String(a.name).localeCompare(String(b.name))), [products]);
  const kinds = hideNone ? KINDS.filter(k => k.value !== 'none') : KINDS;

  return (
    <div className="lp">
      <div className="lp-kinds" role="radiogroup" aria-label="When tapped" style={{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }}>
        {kinds.map(k => (
          <button key={k.value} type="button" role="radio" aria-checked={value.kind === k.value} className={`lp-kind${value.kind === k.value ? ' is-on' : ''}`} onClick={() => set({ kind: k.value })}>
            <k.icon size={14} />{k.label}
          </button>
        ))}
      </div>

      {value.kind === 'none' && <p className="lp-note">{noneNote}</p>}

      {value.kind === 'screen' && (
        <div className="lp-screens">
          {SCREENS.map(s => (
            <button key={s.value} type="button" className={`lp-screen${value.route === s.value ? ' is-on' : ''}`} onClick={() => set({ route: s.value })}>
              <s.icon size={13} />{s.label}
            </button>
          ))}
          {!SCREENS.some(s => s.value === value.route) && <span className="lp-note">Current link: <code>{value.route}</code></span>}
        </div>
      )}

      {value.kind === 'product' && (
        <ProductPicker products={sorted} value={value.productId} onChange={(id) => set({ productId: id })} error={error} />
      )}

      {value.kind === 'web' && (
        <>
          <div className="lp-web">
            <Globe2 size={14} />
            <input className={`lp-input${error ? ' has-error' : ''}`} type="url" value={value.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://canzey.com/sale" />
          </div>
          {!error && <p className="lp-note">Opens in the phone's browser, outside the app.</p>}
        </>
      )}

      {error && <span className="lp-error">{error}</span>}
    </div>
  );
};

export default LinkPicker;
