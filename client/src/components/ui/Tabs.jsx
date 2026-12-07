import React from 'react';

// The pill tab switch used across the admin (same look as the Overview chart switch).
// items: [{ value, label, count?, icon? }]
const Tabs = ({ items, value, onChange, label }) => (
  <div className="cz-tabs" role="tablist" aria-label={label}>
    {items.map((t) => {
      const Icon = t.icon;
      const active = value === t.value;
      return (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={active}
          className={`cz-tab${active ? ' is-active' : ''}`}
          onClick={() => onChange(t.value)}
        >
          {Icon && <Icon />}
          {t.label}
          {t.count !== undefined && t.count !== null && <span className="cz-count">{t.count}</span>}
        </button>
      );
    })}
  </div>
);

export default Tabs;
