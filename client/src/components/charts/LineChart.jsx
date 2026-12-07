import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import './LineChart.css';

const PAD = { top: 12, right: 10, bottom: 28, left: 40 };

// Monotone cubic (Fritsch–Carlson): smooth, never overshoots below 0 or above a peak.
function monotonePath(pts) {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    dy[i] = pts[i + 1][1] - pts[i][1];
    m[i] = dy[i] / dx[i];
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i += 1) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i += 1) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const c1x = pts[i][0] + dx[i] / 3, c1y = pts[i][1] + (t[i] * dx[i]) / 3;
    const c2x = pts[i + 1][0] - dx[i] / 3, c2y = pts[i + 1][1] - (t[i + 1] * dx[i]) / 3;
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

function niceMax(v) {
  if (v <= 0) return 4;
  const raw = v / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(s => s * pow).find(s => s >= raw) || raw;
  return step * 4;
}

/**
 * Line chart with a soft area, dashed grid and a hover tooltip.
 * data: [{ date: 'YYYY-MM-DD', value: number }]
 */
const LineChart = ({ data, height = 230, color = '#D97A70', seriesLabel = 'This period', format = (v) => String(v), dateLabel }) => {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState(null);
  const gradId = `lc-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { pts, top, ticks, xLabels } = useMemo(() => {
    const values = data.map(d => Number(d.value) || 0);
    const topV = niceMax(Math.max(...values, 0));
    const iw = width - PAD.left - PAD.right;
    const ih = height - PAD.top - PAD.bottom;
    const p = values.map((v, i) => [
      PAD.left + (values.length > 1 ? (i / (values.length - 1)) * iw : iw / 2),
      PAD.top + ih - (v / topV) * ih,
    ]);
    const every = width < 520 ? 6 : 3;
    // Count back from the latest day so the spacing stays even and today is always labelled.
    const labels = data.map((d, i) => {
      const back = data.length - 1 - i;
      return { i, show: back === 0 || (back % every === 0 && back >= every * 1.5) };
    });
    return { pts: p, top: topV, ticks: [0, 0.25, 0.5, 0.75, 1].map(f => f * topV), xLabels: labels };
  }, [data, width, height]);

  const line = monotonePath(pts);
  const base = height - PAD.bottom;
  const area = pts.length ? `${line}L${pts[pts.length - 1][0].toFixed(1)},${base}L${pts[0][0].toFixed(1)},${base}Z` : '';
  const yFor = (v) => PAD.top + (height - PAD.top - PAD.bottom) - (v / top) * (height - PAD.top - PAD.bottom);
  const fmtDate = dateLabel || ((iso, long) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', long
    ? { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }
    : { timeZone: 'UTC', day: 'numeric', month: 'short' }));

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(pts[best][0] - x)) best = i; });
    setHover(best);
  };

  const h = hover != null ? pts[hover] : null;
  const tipLeft = h ? Math.min(Math.max(h[0] + 14, 8), width - 190) : 0;
  const flip = h && h[0] + 14 + 180 > width;

  return (
    <div className="lc" ref={wrapRef} style={{ height }}>
      <svg
        width={width}
        height={height}
        className="lc-svg"
        onMouseMove={onMove}
        onTouchMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={`${seriesLabel}: ${data.map(d => `${fmtDate(d.date)} ${format(d.value)}`).join(', ')}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={width - PAD.right} y1={yFor(v)} y2={yFor(v)} className={i === 0 ? 'lc-base' : 'lc-grid'} />
            <text x={PAD.left - 10} y={yFor(v)} className="lc-ylabel" textAnchor="end" dominantBaseline="middle">{format(v, true)}</text>
          </g>
        ))}
        {xLabels.filter(l => l.show).map(l => (
          <text key={l.i} x={pts[l.i][0]} y={height - 8} className="lc-xlabel"
            textAnchor={l.i === data.length - 1 ? 'end' : l.i <= 1 ? 'start' : 'middle'}>
            {fmtDate(data[l.i].date)}
          </text>
        ))}
        {area && <path d={area} fill={`url(#${gradId})`} />}
        {line && <path d={line} fill="none" stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />}
        {h && (
          <>
            <line x1={h[0]} x2={h[0]} y1={PAD.top} y2={base} className="lc-cursor" />
            <circle cx={h[0]} cy={h[1]} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
          </>
        )}
        {!h && pts.length > 0 && (
          <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="4" fill={color} stroke="#fff" strokeWidth="2" />
        )}
      </svg>
      {h && (
        <div className={`lc-tip${flip ? ' is-flipped' : ''}`} style={{ left: flip ? h[0] - 14 : tipLeft, top: Math.max(4, Math.min(h[1] - 70, height - 110)) }}>
          <div className="lc-tip-date">{fmtDate(data[hover].date, true)}</div>
          <div className="lc-tip-row">
            <span className="lc-tip-key" style={{ background: color }} />
            <span>{seriesLabel}</span>
            <strong>{format(data[hover].value)}</strong>
          </div>
        </div>
      )}
    </div>
  );
};

export default LineChart;
