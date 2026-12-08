import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import './Dropdown.css';

// Small dropdown used for the sort button and each row's ⋯ menu. The menu floats in
// document.body so the list card never clips it, and opens upward near the bottom.
export const Dropdown = ({ button, children, label }) => {
  const [pos, setPos] = useState(null);
  const wrap = useRef(null);
  const menu = useRef(null);
  const open = Boolean(pos);
  const close = () => setPos(null);
  const toggle = () => {
    if (open) { close(); return; }
    const r = wrap.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    setPos({
      right: Math.max(8, window.innerWidth - r.right),
      ...(below < 320 && r.top > below ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
  };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrap.current?.contains(e.target) && !menu.current?.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { close(); wrap.current?.querySelector('button')?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = [...(menu.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])];
      if (!list.length) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement);
      list[e.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length].focus();
    };
    const onMove = (e) => { if (!menu.current?.contains(e.target)) close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <span className="cz-dd" ref={wrap} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {button({ open, toggle })}
      {open && createPortal(
        <div ref={menu} className="cz-menu" role="menu" aria-label={label} style={pos} onClick={(e) => e.stopPropagation()}>
          {children(close)}
        </div>,
        document.body,
      )}
    </span>
  );
};

export const MenuItem = ({ icon: Icon, tone = 'grey', label, current, onClick, close }) => (
  <button
    type="button"
    role="menuitem"
    className={`cz-menu-item is-${tone}${current ? ' is-current' : ''}`}
    onClick={() => { close(); if (!current) onClick(); }}
  >
    <span className="cz-menu-ico"><Icon size={14} /></span>
    <span className="cz-menu-label">{label}</span>
    {current && <span className="cz-menu-check"><Check size={11} strokeWidth={3} /></span>}
  </button>
);

export default Dropdown;
