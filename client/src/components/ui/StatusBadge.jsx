import React from 'react';

// One place that decides how every status in the admin looks.
const TONES = {
  // orders
  pending: 'amber', processing: 'blue', shipped: 'violet', delivered: 'green', cancelled: 'red',
  // payments
  paid: 'green', failed: 'red', refunded: 'grey',
  // generic
  active: 'green', inactive: 'grey', draft: 'grey', suspended: 'red', blocked: 'red',
  expired: 'grey', used: 'grey', upcoming: 'blue', ended: 'grey', completed: 'green',
  ready_to_draw: 'rose', winner: 'green', donation: 'rose', test: 'amber', live: 'green',
};

const pretty = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());

const StatusBadge = ({ status, tone, label, outline = false, noDot = false, icon: Icon, title }) => {
  const key = String(status || '').toLowerCase();
  const resolved = tone || TONES[key] || 'grey';
  return (
    <span className={`cz-badge tone-${resolved}${outline ? ' is-outline' : ''}${noDot || Icon ? ' no-dot' : ''}`} title={title}>
      {Icon && <Icon />}
      {label ?? pretty(status)}
    </span>
  );
};

export default StatusBadge;
