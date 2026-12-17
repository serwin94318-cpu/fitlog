import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chip, cx } from './ui.jsx';

const ACCENT = '#22C55E';

function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
function ticks(min, max, n = 3) {
  if (min === max) { const d = Math.abs(min) * 0.1 || 1; min -= d; max += d; }
  const step = niceStep((max - min) / n);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}
const md = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };

/**
 * 單一序列折線圖。data: [{ x: ms, y: number, sub?: string }]，依 x 由舊到新。
 * 滑動/點擊可看每個點的數值；markIndex 的點會標上 label（例如 PR）。
 */
export function LineChart({ data, fmtY = (v) => v, height = 190, markIndex = -1, markLabel = 'PR', ariaLabel, onHover }) {
  const ref = useRef();
  const [w, setW] = useState(320);
  const [hi, setHiRaw] = useState(null);
  const setHi = (i) => { setHiRaw(i); onHover?.(i); };
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const L = 44, R = 14, T = 22, B = 26;
  const geo = useMemo(() => {
    if (!data.length) return null;
    const ys = data.map((d) => d.y);
    const tk = ticks(Math.min(...ys), Math.max(...ys));
    const y0 = tk[0], y1 = tk[tk.length - 1];
    const x0 = data[0].x, x1 = data[data.length - 1].x;
    const iw = Math.max(10, w - L - R), ih = height - T - B;
    const sx = (x) => (x1 === x0 ? L + iw / 2 : L + ((x - x0) / (x1 - x0)) * iw);
    const sy = (y) => T + ih - ((y - y0) / (y1 - y0 || 1)) * ih;
    const pts = data.map((d) => [sx(d.x), sy(d.y)]);
    return { tk, sx, sy, pts, ih, iw };
  }, [data, w, height]);

  if (!data.length) return <div ref={ref} className="h-24 flex items-center justify-center text-[14px] text-muted">還沒有資料</div>;
  const { tk, sy, pts } = geo;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const area = `${line}L${pts[pts.length - 1][0].toFixed(1)},${height - B}L${pts[0][0].toFixed(1)},${height - B}Z`;
  const showDots = data.length <= 40;

  const pick = (e) => {
    const r = ref.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    let best = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = Math.abs(p[0] - x); if (d < bd) { bd = d; best = i; } });
    setHi(best);
  };
  // x 軸標籤：頭、尾，空間夠再加中間
  const xl = [0, data.length - 1];
  if (data.length > 2 && w > 300) xl.splice(1, 0, Math.floor((data.length - 1) / 2));
  const hp = hi != null ? pts[hi] : null;
  const tipLeft = hp ? Math.min(Math.max(hp[0] - 70, 0), w - 140) : 0;

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      <svg width={w} height={height} role="img" aria-label={ariaLabel} className="block touch-pan-y"
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && setHi(null)}>
        <defs>
          <linearGradient id="lcfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={ACCENT} stopOpacity=".22" /><stop offset="1" stopColor={ACCENT} stopOpacity="0" />
          </linearGradient>
        </defs>
        {tk.map((t) => (
          <g key={t}>
            <line x1={L} x2={w - R} y1={sy(t)} y2={sy(t)} stroke="#262626" strokeWidth="1" />
            <text x={L - 8} y={sy(t)} dy="0.32em" textAnchor="end" fill="#8a8a8a" fontSize="12">{fmtY(t)}</text>
          </g>
        ))}
        {xl.map((i) => (
          <text key={i} x={pts[i][0]} y={height - 6} textAnchor={xl.length > 1 && i === 0 ? 'start' : i === data.length - 1 && data.length > 1 ? 'end' : 'middle'} fill="#8a8a8a" fontSize="12">{md(data[i].x)}</text>
        ))}
        {data.length > 1 && <path d={area} fill="url(#lcfill)" />}
        {data.length > 1 && <path d={line} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {hp && <line x1={hp[0]} x2={hp[0]} y1={T - 6} y2={height - B} stroke="#525252" strokeWidth="1" strokeDasharray="3 3" />}
        {pts.map((p, i) => (showDots || i === markIndex || i === hi || data.length === 1) && (
          <circle key={i} cx={p[0]} cy={p[1]} r={i === hi ? 6 : 4} fill={i === markIndex || i === hi ? ACCENT : '#141414'} stroke={i === markIndex || i === hi ? '#141414' : ACCENT} strokeWidth="2" />
        ))}
        {markIndex >= 0 && hi !== markIndex && (
          <text x={pts[markIndex][0]} y={pts[markIndex][1] - 10} textAnchor={pts[markIndex][0] > w - 30 ? 'end' : pts[markIndex][0] < L + 20 ? 'start' : 'middle'} fill="#fff" fontSize="12" fontWeight="700">{markLabel}</text>
        )}
      </svg>
      {hp && !onHover && (
        <div className="absolute top-0 pointer-events-none w-[140px] rounded-xl bg-card2 border border-line px-2.5 py-1.5 shadow-lg" style={{ left: tipLeft, transform: 'translateY(-100%)' }}>
          <div className="text-[12px] text-muted">{new Date(data[hi].x).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' })}</div>
          <div className="font-semibold tabular-nums text-[15px]">{fmtY(data[hi].y, true)}</div>
          {data[hi].sub && <div className="text-[12px] text-muted truncate">{data[hi].sub}</div>}
        </div>
      )}
    </div>
  );
}

const RANGES = [
  { id: '1m', label: '1 個月', days: 31 },
  { id: '3m', label: '3 個月', days: 92 },
  { id: '1y', label: '1 年', days: 366 },
  { id: 'all', label: '全部', days: Infinity },
];

/** 帶指標切換與時間範圍的圖表卡 */
export function ChartCard({ metrics, initial, title }) {
  const [m, setM] = useState(initial || metrics[0]?.id);
  const [range, setRange] = useState('3m');
  const [hi, setHi] = useState(null);
  const cur = metrics.find((x) => x.id === m) || metrics[0];
  if (!cur) return null;
  const days = RANGES.find((r) => r.id === range).days;
  const from = Date.now() - days * 864e5;
  const data = cur.data.filter((d) => d.x >= from);
  let markIndex = -1;
  if (cur.markMax && data.length > 1) { let mx = -Infinity; data.forEach((d, i) => { if (d.y >= mx) { mx = d.y; markIndex = i; } }); }
  const last = data[data.length - 1], first = data[0];
  const shown = hi != null && data[hi] ? data[hi] : null;
  const delta = last && first && data.length > 1 ? last.y - first.y : null;
  return (
    <div className="card p-4">
      {title && <div className="text-[13px] font-semibold text-muted mb-2">{title}</div>}
      {metrics.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 mb-3">
          {metrics.map((x) => <Chip key={x.id} active={x.id === m} onClick={() => { setM(x.id); setHi(null); }}>{x.label}</Chip>)}
        </div>
      )}
      <div className="flex items-end justify-between gap-2 mb-3">
        <div>
          <div className="text-[12px] text-muted">{cur.label}（{shown ? new Date(shown.x).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' }) : cur.lastLabel || '最近一次'}）</div>
          <div className={cx('font-display text-3xl font-bold tabular-nums leading-tight', shown && 'text-accent')}>{shown ? cur.fmt(shown.y, true) : last ? cur.fmt(last.y, true) : '—'}</div>
          <div className="text-[12px] text-muted h-4 truncate">{shown ? shown.sub || '' : data.length > 1 ? '點圖表看每一次的數值' : ''}</div>
        </div>
        {delta != null && !shown && !cur.noDelta && (
          <div className={cx('text-[14px] font-semibold tabular-nums text-right', delta === 0 ? 'text-muted' : cur.neutral ? 'text-white' : (delta > 0) === !cur.lowerIsBetter ? 'text-accent' : 'text-orange-400')}>
            {delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : ''}{cur.fmt(Math.abs(delta), true)}
            <div className="text-[12px] text-muted font-normal">區間內變化</div>
          </div>
        )}
      </div>
      <LineChart key={m + range} data={data} fmtY={cur.fmt} markIndex={markIndex} onHover={setHi} ariaLabel={`${cur.label}折線圖，共 ${data.length} 筆`} />
      <div className="flex gap-1.5 mt-3">
        {RANGES.map((r) => (
          <button key={r.id} onClick={() => { setRange(r.id); setHi(null); }}
            className={cx('flex-1 h-9 rounded-lg text-[13px] font-medium', range === r.id ? 'bg-line text-white' : 'text-muted')}>{r.label}</button>
        ))}
      </div>
    </div>
  );
}
