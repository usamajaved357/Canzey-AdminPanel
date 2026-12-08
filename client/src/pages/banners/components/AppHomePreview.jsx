import React, { useEffect, useState } from 'react';
import { Bell, ImageOff, Search, ShoppingBag } from 'lucide-react';
import { ROTATE_MS } from '../bannerUtils';

/**
 * The top of the app's Home (shop) screen with its banner carousel, the way a
 * customer sees it. `slides` = [{ key, src }]; it rotates like the app does.
 */
const AppHomePreview = ({ slides, index, onIndex, rotate = true, empty = 'No live banners' }) => {
  const [own, setOwn] = useState(0);
  const at = index ?? own;
  const go = onIndex ?? setOwn;
  const count = slides.length;

  useEffect(() => {
    if (!rotate || count < 2) return undefined;
    const t = setTimeout(() => go((at + 1) % count), ROTATE_MS);
    return () => clearTimeout(t);
  }, [rotate, count, at, go]);

  const current = count ? slides[at % count] : null;

  return (
    <div className="bn-app">
      <div className="bn-app-bar">
        <img src="/icon-192.png" alt="" className="bn-app-logo" />
        <span className="bn-app-hello"><small>Welcome back</small><b>Canzey</b></span>
        <span className="bn-app-ico"><Search size={13} /></span>
        <span className="bn-app-ico"><Bell size={13} /></span>
      </div>

      <div className="bn-app-banner">
        {current ? (
          <img key={current.key} src={current.src} alt="" />
        ) : (
          <span className="bn-app-none"><ImageOff size={18} />{empty}</span>
        )}
      </div>
      <div className="bn-app-dots">
        {(count ? slides : [0]).map((s, i) => (
          <button
            key={s.key ?? i}
            type="button"
            className={i === at % Math.max(count, 1) ? 'is-on' : ''}
            onClick={() => count && go(i)}
            aria-label={`Show banner ${i + 1}`}
            tabIndex={count > 1 ? 0 : -1}
          />
        ))}
      </div>

      <div className="bn-app-tabs"><b>All</b><span>Men</span><span>Women</span><span>Kids</span></div>
      <div className="bn-app-cards">
        {[0, 1].map(i => (
          <div key={i} className="bn-app-card"><span><ShoppingBag size={16} /></span><i /><i /></div>
        ))}
      </div>
    </div>
  );
};

export default AppHomePreview;
