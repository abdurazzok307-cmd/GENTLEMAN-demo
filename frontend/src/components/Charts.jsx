import { useEffect, useRef, useState } from 'react';
import { formatCompact } from '../utils/format';

const SERIES = 'rgb(var(--c-gold))'; // single-series charts use the brand gold
const GRID = 'rgb(var(--c-line))';
const AXIS = 'rgb(var(--c-sub))';

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

const niceMax = (value) => {
  if (value <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
};

const shortLabel = (label) => (/^\d{4}-\d{2}-\d{2}$/.test(label) ? `${label.slice(8, 10)}.${label.slice(5, 7)}` : label);

/**
 * One-series time chart with a hover crosshair + tooltip.
 * type="line" draws a line with a soft area, type="bar" draws thin rounded bars.
 * data: [{ label, value }]
 */
export function TimeChart({ data, type = 'line', height = 240, format = formatCompact, valueLabel = '' }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { top: 12, right: 12, bottom: 26, left: 46 };
  const innerW = Math.max(10, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const n = data.length;
  const step = n > 1 ? innerW / (type === 'bar' ? n : n - 1) : innerW;
  const x = (i) => pad.left + (type === 'bar' ? step * (i + 0.5) : n > 1 ? step * i : innerW / 2);
  const y = (v) => pad.top + innerH - (v / max) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 64))));
  const barW = Math.max(2, Math.min(22, step - 2));

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - pad.left;
    const index = type === 'bar' ? Math.floor(px / step) : Math.round(px / step);
    setHover(Math.max(0, Math.min(n - 1, index)));
  };

  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(' ');
  const active = hover !== null ? data[hover] : null;
  const tipLeft = active ? Math.min(Math.max(x(hover) - 70, 4), Math.max(4, width - 144)) : 0;

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      {width > 0 && n > 0 && (
        <svg width={width} height={height} role="img" aria-label={valueLabel} onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={(e) => onMove(e.touches[0] ? { currentTarget: e.currentTarget, clientX: e.touches[0].clientX } : e)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke={GRID} />
              <text x={pad.left - 8} y={y(tick) + 3.5} textAnchor="end" fontSize="10.5" fill={AXIS}>
                {format(tick)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            i % labelEvery === 0 ? (
              <text key={d.label} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10.5" fill={AXIS}>
                {shortLabel(d.label)}
              </text>
            ) : null
          )}
          {type === 'line' ? (
            <>
              <path d={`${line} L${x(n - 1).toFixed(1)} ${pad.top + innerH} L${x(0).toFixed(1)} ${pad.top + innerH} Z`} fill={SERIES} opacity="0.09" />
              <path d={line} fill="none" stroke={SERIES} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            </>
          ) : (
            data.map((d, i) => {
              const h = Math.max(d.value > 0 ? 2 : 0, pad.top + innerH - y(d.value));
              const r = Math.min(4, barW / 2, h);
              const left = x(i) - barW / 2;
              const top = pad.top + innerH - h;
              return (
                <path
                  key={d.label}
                  d={`M${left} ${top + h} L${left} ${top + r} Q${left} ${top} ${left + r} ${top} L${left + barW - r} ${top} Q${left + barW} ${top} ${left + barW} ${top + r} L${left + barW} ${top + h} Z`}
                  fill={SERIES}
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              );
            })
          )}
          {active && type === 'line' && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} stroke="rgb(var(--c-sub))" strokeDasharray="3 3" />
              <circle cx={x(hover)} cy={y(active.value)} r="4.5" fill={SERIES} stroke="rgb(var(--c-surface))" strokeWidth="2" />
            </>
          )}
        </svg>
      )}
      {active && (
        <div className="pointer-events-none absolute top-1 w-[140px] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-card" style={{ left: tipLeft }}>
          <div className="text-sub">{active.label}</div>
          <div className="font-semibold text-ink">
            {format(active.value)} {valueLabel}
          </div>
        </div>
      )}
      {n === 0 && <div className="grid h-full place-items-center text-sm text-sub">—</div>}
    </div>
  );
}

/** Ranked horizontal bars with direct labels. rows: [{ label, value, hint }] */
export function BarList({ rows, format = formatCompact, empty = '—' }) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (!rows.length || max <= 0) return <div className="py-8 text-center text-sm text-sub">{empty}</div>;
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,110px)_1fr_auto] items-center gap-3 text-[13px]" title={`${row.label}: ${format(row.value)}${row.hint ? ` · ${row.hint}` : ''}`}>
          <span className="truncate">{row.label}</span>
          <span className="h-2.5 rounded-full bg-muted">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (row.value / max) * 100)}%`, background: SERIES }} />
          </span>
          <span className="min-w-[64px] text-right tabular-nums text-ink">
            {format(row.value)}
            {row.hint && <span className="ml-1.5 text-sub">{row.hint}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
