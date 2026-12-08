import { CheckCircle2, EyeOff, Flag, Trophy, Timer, CalendarClock } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';

export const CATEGORIES = [
  { value: 'featured', label: 'Featured' },
  { value: 'exclusive', label: 'Exclusive' },
  { value: 'premium', label: 'Premium' },
  { value: 'new', label: 'New' },
  { value: 'cash', label: 'Cash' },
  { value: 'electronics', label: 'Electronics' },
];
export const categoryLabel = (v) => CATEGORIES.find(c => c.value === v)?.label || 'Featured';

// Where a prize is, from the admin's point of view.
// scheduled: active but the start date is still ahead; hidden: status inactive.
export const stateOf = (c) => {
  if (Number(c.winner_count) > 0) return 'won';
  if (c.status === 'closed') return 'closed';
  if (c.status === 'inactive') return 'hidden';
  if (c.shirts_remaining != null && Number(c.shirts_remaining) <= 0) return 'ready';
  if (c.start_at && Date.parse(c.start_at) > Date.now()) return 'scheduled';
  return 'live';
};

export const PRIZE_STATES = {
  live: { label: 'Selling now', tone: 'green', icon: CheckCircle2, tab: 'active' },
  scheduled: { label: 'Scheduled', tone: 'blue', icon: CalendarClock, tab: 'active' },
  ready: { label: 'Ready to draw', tone: 'amber', icon: Timer, tab: 'ready' },
  won: { label: 'Winner picked', tone: 'gold', icon: Trophy, tab: 'ended' },
  closed: { label: 'Closed', tone: 'grey', icon: Flag, tab: 'ended' },
  hidden: { label: 'Hidden', tone: 'grey', icon: EyeOff, tab: 'hidden' },
};

export const imageOf = (c) => c.image_url || c.images?.[0]?.image_url || null;

export const fmtDate = (iso, opts) => (iso
  ? new Date(iso).toLocaleString('en-GB', { timeZone: IRAQ_TZ, ...opts })
  : '');
export const fmtDrawDate = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

// "in 20 days", "in 5 hours", "today", "3 days ago".
export const relative = (iso) => {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  const abs = Math.abs(ms);
  const h = Math.round(abs / 3600000);
  const d = Math.round(abs / 86400000);
  const text = abs < 3600000 ? 'less than an hour' : h < 24 ? `${h} hour${h === 1 ? '' : 's'}` : `${d} day${d === 1 ? '' : 's'}`;
  return ms >= 0 ? `in ${text}` : `${text} ago`;
};

export const statusAsk = (to) => ({
  active: {
    title: 'Show this prize in the app?', tone: 'green', icon: CheckCircle2, confirm: 'Show in app',
    body: 'Customers can see it, and its linked T-shirt can be bought again (unless it is sold out).',
  },
  inactive: {
    title: 'Hide this prize?', tone: 'grey', icon: EyeOff, confirm: 'Hide prize',
    body: 'It disappears from the app and its T-shirt cannot be bought. Tickets already issued stay valid. You can show it again any time.',
  },
  closed: {
    title: 'Close this prize?', tone: 'red', icon: Flag, confirm: 'Close prize',
    body: 'Sales stop and the prize counts as ended. Use this only when the prize will not be drawn. Tickets already issued are kept.',
  },
}[to]);
