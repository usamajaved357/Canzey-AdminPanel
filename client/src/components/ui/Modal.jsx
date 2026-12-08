import React, { useEffect, useRef } from 'react';
import { lockScroll } from '../../utils/scrollLock';
import { X } from 'lucide-react';

const openModals = [];

/** Shared modal: Esc and the backdrop close it; footer holds the actions. */
const Modal = ({ open = true, title, onClose, children, footer, size, closeOnBackdrop = true }) => {
  // Latest onClose without re-running the effect on every parent render.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const me = {};
    openModals.push(me);
    // Esc closes only the top modal when two are stacked (e.g. edit form over a detail view).
    const onKey = (e) => { if (e.key === 'Escape' && openModals[openModals.length - 1] === me) closeRef.current?.(); };
    document.addEventListener('keydown', onKey);
    const unlock = lockScroll();
    return () => {
      document.removeEventListener('keydown', onKey);
      openModals.splice(openModals.indexOf(me), 1);
      unlock();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="cz-modal-overlay" onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) onClose?.(); }}>
      <div className={`cz-modal${size ? ` is-${size}` : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="cz-modal-head">
          <h2 className="cz-modal-title">{title}</h2>
          <button type="button" className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm" onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="cz-modal-body">{children}</div>
        {footer && <div className="cz-modal-foot">{footer}</div>}
      </div>
    </div>
  );
};

export default Modal;
