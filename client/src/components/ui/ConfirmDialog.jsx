import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import { lockScroll } from '../../utils/scrollLock';
import './ConfirmDialog.css';

// Styled confirm dialog (replaces window.confirm).
// ask: { title, body, tone: 'amber'|'red'|'blue'|'grey', icon?, confirm?, cancel? }
// subject: short reference shown under the title (order number, customer name).
// onDone(true|false) is called with the answer.
const ConfirmDialog = ({ ask, subject, onDone }) => {
  const cancelRef = useRef(null);
  useEffect(() => {
    cancelRef.current?.focus();
    // Capture on window so Esc answers the dialog without also closing a modal under it.
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone(false); } };
    window.addEventListener('keydown', onKey, true);
    const unlock = lockScroll();
    return () => { window.removeEventListener('keydown', onKey, true); unlock(); };
  }, [onDone]);
  const Icon = ask.icon || AlertTriangle;
  return createPortal(
    <div className="cz-dialog-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onDone(false); }}>
      <div className={`cz-dialog is-${ask.tone || 'amber'}`} role="alertdialog" aria-modal="true" aria-labelledby="cz-dialog-title" aria-describedby="cz-dialog-body">
        <span className="cz-dialog-ico"><Icon size={20} /></span>
        <h2 id="cz-dialog-title">{ask.title}</h2>
        {subject && <span className="cz-dialog-ref">{subject}</span>}
        <p id="cz-dialog-body">{ask.body}</p>
        <div className="cz-dialog-actions">
          <button ref={cancelRef} type="button" className="cz-dialog-btn" onClick={() => onDone(false)}>{ask.cancel || 'Go back'}</button>
          <button type="button" className={`cz-dialog-btn ${ask.tone === 'red' ? 'is-solid-red' : 'is-primary'}`} onClick={() => onDone(true)}>{ask.confirm || 'Confirm'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default ConfirmDialog;
