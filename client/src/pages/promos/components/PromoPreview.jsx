import React, { useEffect, useRef } from 'react';
import { Bell, Search, Tag, ArrowRight, ShoppingBag, MessageSquare } from 'lucide-react';
import '../../banners/Banners.css';

/** The rose card the app shows on Home for a `promo` (admin_promos.dart). */
export const PromoCard = ({ title, description, hasLink, focused, placeholder }) => (
  <div className={`pmc${focused ? ' is-focus' : ''}${placeholder ? ' is-placeholder' : ''}`}>
    <span className="pmc-ico"><Tag size={15} /></span>
    <span className="pmc-text">
      <b>{title || 'Your title'}</b>
      {description ? <small>{description}</small> : null}
    </span>
    {hasLink && <span className="pmc-go"><ArrowRight size={12} /></span>}
  </div>
);

/** The white dialog the app shows once per phone for a `popup`. */
export const PopupDialog = ({ title, description, hasLink }) => (
  <div className="pmd">
    <b className="pmd-title">{title || 'Your title'}</b>
    {description ? <p className="pmd-body">{description}</p> : null}
    <div className="pmd-actions">
      <span className="pmd-text-btn">{hasLink ? 'Not now' : 'Got it'}</span>
      {hasLink && <span className="pmd-fill-btn">Open</span>}
    </div>
  </div>
);

const Top = ({ banner }) => (
  <>
    <div className="bn-app-bar">
      <img src="/icon-192.png" alt="" className="bn-app-logo" />
      <span className="bn-app-hello"><small>Welcome back</small><b>Canzey</b></span>
      <span className="bn-app-ico"><Search size={13} /></span>
      <span className="bn-app-ico"><Bell size={13} /></span>
    </div>
    <div className={`pmp-banner${banner ? ' has-image' : ''}`} aria-hidden="true">
      {banner ? <img src={banner} alt="" /> : <span>Banners</span>}
    </div>
  </>
);

const Rest = () => (
  <>
    <div className="pmp-section">Recently viewed</div>
    <div className="bn-app-cards">
      {[0, 1].map(i => (
        <div key={i} className="bn-app-card"><span><ShoppingBag size={16} /></span><i /><i /></div>
      ))}
    </div>
  </>
);

/**
 * The app's Home screen with the promo cards under the banner.
 * `banner` = the first live banner's image URL, if any.
 * `promos` = [{ id, title, description, hasLink }], highest priority first.
 */
export const HomeWithPromos = ({ promos, focusId, banner, empty = 'No home cards live' }) => {
  const strip = useRef(null);
  useEffect(() => {
    const el = strip.current?.querySelector(`[data-id="${focusId}"]`);
    if (el && strip.current) strip.current.scrollTo({ left: el.offsetLeft - 14, behavior: 'smooth' });
  }, [focusId, promos.length]);

  return (
    <div className="bn-app pmp">
      <Top banner={banner} />
      {promos.length === 0 ? (
        <div className="pmp-none">{empty}</div>
      ) : promos.length === 1 ? (
        <div className="pmp-one"><PromoCard {...promos[0]} focused={focusId === promos[0].id} /></div>
      ) : (
        <div className="pmp-strip" ref={strip}>
          {promos.map(p => (
            <div key={p.id} data-id={p.id} className="pmp-strip-item"><PromoCard {...p} focused={focusId === p.id} /></div>
          ))}
        </div>
      )}
      <Rest />
    </div>
  );
};

/** The Home screen dimmed behind a pop-up. */
export const PopupScreen = ({ popup, banner, empty = 'No pop-up live' }) => (
  <div className="bn-app pmp is-dim">
    <Top banner={banner} />
    <Rest />
    <div className="pmp-scrim">
      {popup ? <PopupDialog {...popup} /> : <span className="pmp-scrim-none"><MessageSquare size={18} />{empty}</span>}
    </div>
  </div>
);
