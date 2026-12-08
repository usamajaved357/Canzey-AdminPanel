import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './Pager.css';

export const PAGE_SIZES = [25, 50, 100, 200];

// 1 … 4 5 6 … 20
const pageList = (page, pages) => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const nums = [...new Set([1, pages, page - 1, page, page + 1])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) out.push(`gap-${n}`);
    out.push(n);
  });
  return out;
};

/**
 * The list footer used across the admin (same look as Orders):
 * "Showing 1 to 25 of 140 · 25 50 100 200 per page · ‹ 1 2 3 ›".
 */
const Pager = ({ total, page, perPage, onPage, onPerPage, noun = 'items', sizes = PAGE_SIZES, loading = false, className = '' }) => {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const from = total ? (page - 1) * perPage + 1 : 0;
  const to = Math.min(page * perPage, total);
  const ref = useRef(null);
  // New page starts at the top of the list (the scroll area just above the footer).
  const go = (n) => {
    onPage(n);
    const list = ref.current?.previousElementSibling;
    if (list && list.scrollHeight > list.clientHeight) list.scrollTo({ top: 0 });
  };
  return (
    <div ref={ref} className={`cz-pager ${className}`}>
      <span className="cz-pager-showing">
        {total > 0 ? <>Showing <b>{from}</b> to <b>{to}</b> of <b>{total}</b></> : `No ${noun}`}
      </span>
      <span className="cz-pager-perpage">
        <span className="cz-tabs cz-pager-sizes" role="group" aria-label={`${noun} per page`}>
          {sizes.map(n => (
            <button key={n} type="button" className={`cz-tab${perPage === n ? ' is-active' : ''}`} aria-pressed={perPage === n} onClick={() => onPerPage(n)}>{n}</button>
          ))}
        </span>
        per page
      </span>
      <nav className="cz-pager-pages" aria-label="Pages">
        <button type="button" className="cz-pager-arrow" onClick={() => go(Math.max(1, page - 1))} disabled={loading || page <= 1} aria-label="Previous page"><ChevronLeft size={16} /></button>
        {pageList(page, pages).map(n => (typeof n === 'string'
          ? <span key={n} className="cz-pager-gap">…</span>
          : <button key={n} type="button" className={`cz-pager-page${n === page ? ' is-active' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>
        ))}
        <button type="button" className="cz-pager-arrow" onClick={() => go(Math.min(pages, page + 1))} disabled={loading || page >= pages} aria-label="Next page"><ChevronRight size={16} /></button>
      </nav>
    </div>
  );
};

export default Pager;
