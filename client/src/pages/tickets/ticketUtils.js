import { Ticket, Heart, Trophy, CheckCircle2, XCircle, Archive, PlusCircle } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';

// What a ticket's result looks like (pill tone + label).
export const resultOf = (t) => {
  if (Number(t.is_winner) === 1) return { key: 'winner', label: 'Winner', tone: 'gold', icon: Trophy };
  if (t.status === 'expired') return { key: 'lost', label: "Didn't win", tone: 'grey', icon: XCircle };
  if (t.status === 'used') return { key: 'used', label: 'Used', tone: 'grey', icon: Archive };
  return { key: 'active', label: 'In the draw', tone: 'green', icon: CheckCircle2 };
};

// Where a ticket came from.
export const sourceOf = (t) => (t.source === 'donation'
  ? { label: 'Donated', tone: 'rose', icon: Heart, hint: 'T-shirt donated at checkout (2 tickets)' }
  : t.source === 'direct'
    ? { label: 'Added', tone: 'blue', icon: PlusCircle, hint: 'Added by hand' }
    : { label: 'Bought', tone: 'grey', icon: Ticket, hint: 'Bought with a T-shirt' });

export const fmtDay = (iso) => (iso
  ? new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

export const fmtTime = (iso) => (iso
  ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: IRAQ_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()
  : '');

export const relative = (iso) => {
  if (!iso) return '';
  const diff = Date.now() - Date.parse(iso);
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.round(days / 365);
  return `${years} year${years === 1 ? '' : 's'} ago`;
};

const cell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const downloadTicketsCsv = (tickets, name = 'tickets') => {
  const head = ['Ticket', 'Prize', 'T-shirt', 'Customer', 'Phone', 'Email', 'Order', 'Source', 'Result', 'Issued (Iraq time)'];
  const rows = tickets.map(t => [
    t.ticket_number, t.campaign_title, t.product_name, t.customer_name, t.customer_phone, t.customer_email,
    t.order_number, sourceOf(t).label, resultOf(t).label, `${fmtDay(t.created_at)} ${fmtTime(t.created_at)}`,
  ]);
  const csv = [head, ...rows].map(r => r.map(cell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

// Calendar day in Iraq (YYYY-MM-DD) and a short "how long ago" in Iraq days, as on the Orders page.
export const iraqDay = (d) => d.toLocaleDateString('en-CA', { timeZone: IRAQ_TZ });
export const datePart = (iso, opts) => new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, ...opts });
export const agoLabel = (iso) => {
  const days = Math.round((Date.parse(iraqDay(new Date())) - Date.parse(iraqDay(new Date(iso)))) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) { const w = Math.floor(days / 7); return `${w} week${w === 1 ? '' : 's'} ago`; }
  if (days < 365) { const m = Math.floor(days / 30); return `${m} month${m === 1 ? '' : 's'} ago`; }
  const y = Math.floor(days / 365); return `${y} year${y === 1 ? '' : 's'} ago`;
};

// Order status → tone for the small dot next to it.
export const ORDER_TONE = { pending: 'amber', processing: 'blue', shipped: 'blue', delivered: 'green', cancelled: 'red', refunded: 'grey' };

export const initials = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
