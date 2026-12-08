import { CheckCircle2, Timer, Trophy } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';

// Where a draw is: still selling T-shirts, sold out and waiting, or drawn.
export const DRAW_STAGE = {
  selling: { label: 'Selling', tone: 'green', icon: CheckCircle2 },
  ready: { label: 'Ready to draw', tone: 'amber', icon: Timer },
  drawn: { label: 'Winner picked', tone: 'gold', icon: Trophy },
};

// The API returns three lists; flatten them into one list with a stage each.
export const flattenDraws = (data) => [
  ...(data.upcoming || []).map(d => ({ ...d, stage: 'ready' })),
  ...(data.active || []).map(d => ({ ...d, stage: 'selling' })),
  ...(data.past || []).map(d => ({ ...d, stage: 'drawn' })),
].map(d => {
  const total = Number(d.tickets_required) || 0;
  const remaining = Math.max(0, Number(d.tickets_remaining) || 0);
  const sold = Math.max(0, total - remaining);
  return { ...d, key: `${d.product_id}-${d.campaign_id}`, total, sold, pct: total ? Math.round((sold / total) * 100) : 0 };
});

export const drawImage = (d) => d.campaign_image || d.product_image || null;

export const fmtDate = (iso, opts) => (iso
  ? new Date(iso).toLocaleString('en-GB', { timeZone: IRAQ_TZ, ...opts })
  : '');
export const fmtDrawDate = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const fmtShort = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

// "in 20 days", "in 5 hours", "3 days ago".
export const relative = (iso) => {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  const abs = Math.abs(ms);
  const h = Math.round(abs / 3600000);
  const d = Math.round(abs / 86400000);
  const text = abs < 3600000 ? 'less than an hour' : h < 24 ? `${h} hour${h === 1 ? '' : 's'}` : `${d} day${d === 1 ? '' : 's'}`;
  return ms >= 0 ? `in ${text}` : `${text} ago`;
};

// A fair pick: every ticket in the pool has the same chance.
export const randomIndex = (n) => {
  if (n <= 0) return -1;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n; // drop the biased tail
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % n;
};

export const ticketsCsv = (draw, tickets) => {
  const headers = ['Ticket', 'Order', 'Customer', 'Email', 'Phone', 'Got it (Iraq time)', 'Source', 'Winner'];
  const rows = tickets.map(t => [
    t.ticket_number || '',
    t.order_number || '',
    t.customer_name || '',
    t.customer_email || '',
    t.customer_phone || '',
    t.created_at ? new Date(t.created_at).toLocaleString('en-GB', { timeZone: IRAQ_TZ }) : '',
    t.source === 'donation' ? 'Donated' : t.source === 'direct' ? 'Added by admin' : 'Bought',
    Number(t.is_winner) === 1 ? 'Yes' : '',
  ]);
  const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  const safe = (draw.campaign_title || 'draw').replace(/[^a-z0-9]+/gi, '_');
  a.href = url;
  a.download = `tickets_${safe}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};
