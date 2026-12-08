import { Megaphone, MessageSquare, KeyRound, PlayCircle, EyeOff } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';

export { linkLabel, assetUrl } from '../../utils/appLinks';

// metadata is JSON; mysql2 may hand it back as an object or a string.
export const parseMeta = (raw) => {
  if (!raw) return {};
  if (typeof raw === 'object') return { ...raw };
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

// The app opens metadata.link_url (older keys: link, url).
export const promoLink = (raw) => {
  const meta = parseMeta(raw);
  return String(meta.link_url || meta.link || meta.url || '').trim();
};

/**
 * Request body for POST/PUT /api/content/admin. Keeps the other metadata keys
 * and writes the link back to the key it came from (how_it_works reads
 * metadata.url), else to link_url.
 */
export const buildPayload = (fields, link, original) => {
  const metadata = parseMeta(original?.metadata);
  const key = ['link_url', 'link', 'url'].find((k) => metadata[k]) || 'link_url';
  const value = (link || '').trim();
  if (value) metadata[key] = value;
  else delete metadata[key];
  return { ...fields, metadata: Object.keys(metadata).length ? metadata : null };
};

/** What each content type does in the app. */
export const TYPES = {
  promo: { label: 'Home card', where: 'Home screen card', icon: Megaphone, tone: 'rose' },
  popup: { label: 'Pop-up', where: 'Pop-up · once per phone', icon: MessageSquare, tone: 'violet' },
  other: { label: 'Looked up by key', where: 'Read by the app by its key', icon: KeyRound, tone: 'grey' },
};

/** Keys the app reads on its own. */
export const KNOWN_KEYS = {
  how_it_works: { where: 'How it works · “Watch the video”', short: 'Video on How it works', icon: PlayCircle, note: 'The link is the video the “Watch the video” button opens.' },
};

/** Where an item shows in the app, as { text, icon, unused }. */
export const placeOf = (item) => {
  const known = KNOWN_KEYS[item.key_name];
  if (known) return { text: known.where, short: known.short, icon: known.icon };
  if (item.content_type === 'promo' || item.content_type === 'popup') {
    const t = TYPES[item.content_type];
    return { text: t.where, icon: t.icon };
  }
  return { text: 'Not shown in the app', icon: EyeOff, unused: true };
};

const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** live | scheduled | ended | off, the way GET /content/active decides it. */
export const stateOf = (item, now = new Date()) => {
  if (item.status !== 'active') return 'off';
  const start = toDate(item.start_date);
  const end = toDate(item.end_date);
  if (start && start > now) return 'scheduled';
  if (end && end < now) return 'ended';
  return 'live';
};

export const STATE_LABEL = { live: 'Live', scheduled: 'Scheduled', ended: 'Ended', off: 'Off' };

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const fmtDate = (d) => fmt.format(d).replace(',', '');

/** "Always on", "From 12 Dec 18:00", "Until …", "12 Dec 18:00 → 1 Jan 00:00". */
export const scheduleText = (item) => {
  const start = toDate(item.start_date);
  const end = toDate(item.end_date);
  if (!start && !end) return 'Always on';
  if (start && end) return `${fmtDate(start)} → ${fmtDate(end)}`;
  return start ? `From ${fmtDate(start)}` : `Until ${fmtDate(end)}`;
};

/** The order the app shows them: priority, highest first. */
export const byPriority = (a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0) || (b.id - a.id);

/** title → "double_tickets_weekend", unique among `taken`. */
export const keyFrom = (title, taken = []) => {
  const base = String(title || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s-]+/g, '_').slice(0, 60) || 'content';
  let key = base;
  for (let i = 2; taken.includes(key); i += 1) key = `${base}_${i}`;
  return key;
};

export const KEY_RE = /^[a-z0-9_]{2,100}$/;
