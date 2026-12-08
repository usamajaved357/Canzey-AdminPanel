import { useEffect, useState } from 'react';
import { API_BASE_URL, getAuthHeaders } from '../config/api';

// The ZMC mode (sandbox / prod) new bookings use, shared by the header and Settings.
let cached = null;
let cachedAt = 0;
let pending = null;
const EVENT = 'zmc-mode-changed';
const TTL = 60 * 1000;

export async function fetchZmcMode(force = false) {
  if (!force && cached && Date.now() - cachedAt < TTL) return cached;
  if (!pending) {
    pending = fetch(`${API_BASE_URL}/api/admin/shipping/mode`, { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.mode) { cached = data.mode === 'prod' ? 'prod' : 'sandbox'; cachedAt = Date.now(); }
        return cached;
      })
      .catch(() => cached)
      .finally(() => { pending = null; });
  }
  return pending;
}

/** Call after the mode changes so every open header updates at once. */
export function announceZmcMode(mode) {
  cached = mode === 'prod' ? 'prod' : 'sandbox';
  cachedAt = Date.now();
  window.dispatchEvent(new CustomEvent(EVENT, { detail: cached }));
}

/** 'sandbox' | 'prod' | null (unknown or no Orders access). */
export function useZmcMode(enabled = true) {
  const [mode, setMode] = useState(enabled ? cached : null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    fetchZmcMode().then((m) => { if (alive) setMode(m); });
    const onChange = (e) => setMode(e.detail);
    window.addEventListener(EVENT, onChange);
    return () => { alive = false; window.removeEventListener(EVENT, onChange); };
  }, [enabled]);
  return mode;
}
