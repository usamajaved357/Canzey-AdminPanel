import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/** Shared modal: Esc and the backdrop close it; footer holds the actions. */
const Modal = ({ open = true, title, onClose, children, footer, size, closeOnBackdrop = true }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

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
