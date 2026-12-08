import React from 'react';
import { X } from 'lucide-react';

/**
 * The round ✕ inside a search field: shown while there is text, clears it and
 * puts the cursor back in the field. Place it next to the <input>.
 * `inline`: for flex search bars (the sidebar) instead of absolutely placed ones.
 */
const SearchClear = ({ value, onClear, inline = false, label = 'Clear search' }) => {
  if (!value) return null;
  return (
    <button
      type="button"
      className={`cz-search-clear${inline ? ' is-inline' : ''}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        const input = e.currentTarget.parentElement?.querySelector('input');
        onClear();
        input?.focus();
      }}
      aria-label={label}
      title={label}
    >
      <X size={12} strokeWidth={2.4} />
    </button>
  );
};

export default SearchClear;
