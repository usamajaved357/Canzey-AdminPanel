import { IRAQ_TZ } from '../../utils/time';

const formatDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', {
    timeZone: IRAQ_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
};

// One CSV row per order item (the export endpoint joins the items onto the orders).
const COLUMNS = [
  ['Order #', o => o.order_number],
  ['Order ID', o => o.id],
  ['Date (Iraq time)', o => formatDateTime(o.created_at)],
  ['Customer', o => `${o.first_name || ''} ${o.last_name || ''}`.trim()],
  ['Email', o => o.email],
  ['Phone', o => o.shipping_address?.phone || o.phone_number],
  ['City', o => o.shipping_address?.city],
  ['Address', o => o.shipping_address?.address],
  ['Order status', o => o.order_status],
  ['Payment status', o => o.payment_status],
  ['Payment method', o => o.payment_method],
  ['Order total (IQD)', o => o.total_amount],
  ['Product', o => o.product_name],
  ['Color', o => o.item_color],
  ['Size', o => o.item_size],
  ['Quantity', o => o.item_quantity],
  ['Donated', o => o.item_donated_quantity],
  ['Unit price (IQD)', o => o.item_price],
  ['Line total (IQD)', o => o.item_total],
  ['Shipping company', o => o.shipping_company],
  ['Tracking no.', o => o.shipping_track_id],
  ['Shipping status', o => o.shipping_status],
];

const cell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function buildOrdersCsv(rows) {
  const lines = [
    COLUMNS.map(([label]) => cell(label)).join(','),
    ...rows.map(o => COLUMNS.map(([, get]) => cell(get(o))).join(',')),
  ];
  return lines.join('\r\n');
}

/** Saves the CSV in the browser. The BOM makes Excel read Arabic/Kurdish names as UTF-8. */
export function downloadOrdersCsv(rows) {
  const file = new Blob(['﻿' + buildOrdersCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = `canzey-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}
