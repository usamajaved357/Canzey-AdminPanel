// Page scroll lock shared by every overlay (modal, confirm dialog).
// Counts open overlays so stacking them never leaves the page locked after they close.
let locks = 0;

export function lockScroll() {
  locks += 1;
  document.body.style.overflow = 'hidden';
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0) document.body.style.overflow = '';
  };
}
