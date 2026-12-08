import React from 'react';

const SEGMENT_LIMIT = 30;

/**
 * Shirts sold toward the draw. Small stock shows one slim segment per shirt;
 * larger stock shows a thin continuous line with an end marker.
 */
const SalesBar = ({ sold, total, pct, leftLabel, doneLabel = 'Sold out · ready for the draw' }) => {
  const left = Math.max(0, total - sold);
  const segmented = total > 0 && total <= SEGMENT_LIMIT;
  return (
    <div className="prz-sales">
      <div className="prz-sales-top">
        <span><b>{sold}</b><em>/{total}</em> sold</span>
        <span className="prz-pct">{pct}%</span>
      </div>
      {segmented ? (
        <div className="prz-segs" role="img" aria-label={`${sold} of ${total} sold`}>
          {Array.from({ length: total }, (_, i) => <i key={i} className={i < sold ? 'is-on' : ''} />)}
        </div>
      ) : (
        <div className="prz-line" role="img" aria-label={`${pct}% sold`}>
          <i style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      )}
      <span className="prz-left">{left > 0 ? leftLabel(left) : doneLabel}</span>
    </div>
  );
};

export default SalesBar;
