import { CheckCircle2, MinusCircle, Ban } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';
import { getImageUrl } from '../../config/api';

// Customer statuses. Inactive and suspended customers can't sign in to the app again;
// a phone that is already signed in keeps working until that session ends.
export const CUSTOMER_STATES = {
  active: { label: 'Active', tone: 'green', icon: CheckCircle2, sub: 'Can use the app' },
  inactive: { label: 'Inactive', tone: 'grey', icon: MinusCircle, sub: 'Sign-in blocked' },
  suspended: { label: 'Suspended', tone: 'red', icon: Ban, sub: 'Sign-in blocked' },
};

export const SIGN_IN = {
  google: 'Google', apple: 'Apple', phone: 'Phone', email: 'Email', firebase: 'Email', local: 'Email',
};

export const fullName = (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Unnamed customer';
export const initials = (c) => `${c.first_name?.[0] || ''}${c.last_name?.[0] || ''}`.toUpperCase() || '?';
export const avatarUrl = (c) => (c.profile_url ? getImageUrl(c.profile_url) : null);

// WhatsApp link for an Iraqi number (07xx… → 9647xx…). Null when there is no usable number.
export const waLink = (phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `964${d.slice(1)}`;
  return d.length >= 10 ? `https://wa.me/${d}` : null;
};

export const iraqDay = (d) => d.toLocaleDateString('en-CA', { timeZone: IRAQ_TZ });

// Today, Yesterday, 3 days ago, 2 weeks ago, 5 months ago (Iraq days).
export const agoLabel = (iso) => {
  if (!iso) return '';
  const days = Math.round((Date.parse(iraqDay(new Date())) - Date.parse(iraqDay(new Date(iso)))) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) { const w = Math.floor(days / 7); return `${w} week${w === 1 ? '' : 's'} ago`; }
  if (days < 365) { const m = Math.floor(days / 30); return `${m} month${m === 1 ? '' : 's'} ago`; }
  const y = Math.floor(days / 365); return `${y} year${y === 1 ? '' : 's'} ago`;
};

export const datePart = (iso, opts) => new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, ...opts });

// Asks before a status change that blocks sign-in.
export const statusAsk = (to) => {
  if (to === 'suspended') {
    return {
      title: 'Suspend this customer?', tone: 'red', icon: Ban, confirm: 'Suspend', cancel: 'Keep active',
      body: "They won't be able to sign in to the app again. If they're signed in now, their phone keeps working until that session ends. Their orders and tickets stay as they are.",
    };
  }
  if (to === 'inactive') {
    return {
      title: 'Mark as inactive?', tone: 'grey', icon: MinusCircle, confirm: 'Mark inactive',
      body: "They won't be able to sign in to the app again until you make them active. Their orders and tickets stay as they are.",
    };
  }
  return {
    title: 'Make this customer active?', tone: 'green', icon: CheckCircle2, confirm: 'Make active',
    body: 'They can sign in to the app and order again.',
  };
};

const cell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', {
  timeZone: IRAQ_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
}) : '');

const COLUMNS = [
  ['Customer ID', c => c.id],
  ['First name', c => c.first_name],
  ['Last name', c => c.last_name],
  ['Email', c => c.email],
  ['Phone', c => c.phone_number],
  ['Status', c => (c.deleted_at ? 'deleted' : c.status)],
  ['Sign-in', c => SIGN_IN[c.auth_method] || c.auth_method],
  ['Push notifications', c => (c.has_push ? 'yes' : 'no')],
  ['Joined (Iraq time)', c => when(c.created_at)],
  ['Orders', c => c.orders_count],
  ['Open orders', c => c.open_orders],
  ['Paid total (IQD)', c => c.paid_total],
  ['Last order (Iraq time)', c => when(c.last_order_at)],
  ['Tickets', c => c.tickets_count],
  ['Wins', c => c.wins_count],
];

/** Saves the customers CSV. The BOM makes Excel read Arabic/Kurdish names as UTF-8. */
export function downloadCustomersCsv(rows) {
  const text = [COLUMNS.map(([l]) => cell(l)).join(','), ...rows.map(c => COLUMNS.map(([, get]) => cell(get(c))).join(','))].join('\r\n');
  const href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = `canzey-customers-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}
