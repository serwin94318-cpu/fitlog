import React, { useMemo, useState } from 'react';
import { Segmented, cx } from './ui.jsx';
import { MUSCLE_REGIONS, muscleSets, round1 } from './lib.js';

// 每週組數 → 顏色深淺
const LEVELS = [
  { min: 0, fill: '#262626', label: '0' },
  { min: 0.01, fill: 'rgba(34,197,94,0.28)', label: '1–3' },
  { min: 4, fill: 'rgba(34,197,94,0.5)', label: '4–7' },
  { min: 8, fill: 'rgba(34,197,94,0.75)', label: '8–12' },
  { min: 13, fill: '#22C55E', label: '13+' },
];
const fillOf = (n) => [...LEVELS].reverse().find((l) => (n || 0) >= l.min).fill;
const BADMINTON = ['calves', 'hamstrings', 'glutes', 'obliques', 'rear', 'upperback', 'forearms'];

// 簡化的人體正面、背面：每個區塊都有 data-region，點了會選取
function Body({ side, sets, sel, onSel }) {
  const R = (id, el) => React.cloneElement(el, {
    key: `${id}-${el.props.cx ?? el.props.d ?? el.props.x}`, 'data-region': id, fill: fillOf(sets[id]),
    stroke: sel === id ? '#fff' : '#0A0A0A', strokeWidth: sel === id ? 1.6 : 1, onClick: () => onSel(id), style: { cursor: 'pointer' },
  });
  const N = { fill: '#1a1a1a', stroke: '#0A0A0A' }; // 不計算的部位（頭、手、骨盆）
  const pair = (id, mk) => [R(id, mk(1)), R(id, mk(-1))];
  const X = (dx, s) => 60 + dx * s;
  return (
    <svg viewBox="0 0 120 250" className="w-full h-auto" role="img" aria-label={side === 'front' ? '身體正面' : '身體背面'}>
      <circle cx="60" cy="16" r="11" {...N} />
      <rect x="54" y="26" width="12" height="9" rx="3" {...N} />
      {side === 'front' ? (
        <>
          {pair('shoulders', (s) => <ellipse cx={X(-24, s)} cy="46" rx="9" ry="8" />)}
          {pair('chest', (s) => <path d={`M${X(-1, s)},40 Q${X(-14, s)},37 ${X(-18, s)},44 L${X(-17, s)},60 Q${X(-9, s)},66 ${X(-1, s)},62 Z`} />)}
          {R('abs', <rect x="51" y="65" width="18" height="44" rx="6" />)}
          {pair('obliques', (s) => <path d={`M${X(-10, s)},66 L${X(-17, s)},64 Q${X(-21, s)},86 ${X(-16, s)},108 L${X(-10, s)},108 Z`} />)}
          {pair('biceps', (s) => <ellipse cx={X(-29, s)} cy="68" rx="5.5" ry="12" />)}
          {pair('forearms', (s) => <ellipse cx={X(-33, s)} cy="96" rx="5" ry="13" />)}
          {[1, -1].map((s) => <circle key={s} cx={X(-35, s)} cy="115" r="4" {...N} />)}
          <path d="M44,110 L76,110 L73,124 L47,124 Z" {...N} />
          {pair('quads', (s) => <ellipse cx={X(-10, s)} cy="152" rx="9.5" ry="26" />)}
          {pair('calves', (s) => <ellipse cx={X(-10, s)} cy="206" rx="6.5" ry="20" />)}
        </>
      ) : (
        <>
          {R('upperback', <path d="M60,32 L80,43 L73,62 L60,68 L47,62 L40,43 Z" />)}
          {pair('rear', (s) => <ellipse cx={X(-24, s)} cy="46" rx="9" ry="8" />)}
          {pair('lats', (s) => <path d={`M${X(-14, s)},62 L${X(-2, s)},70 L${X(-2, s)},96 L${X(-12, s)},94 Q${X(-19, s)},78 ${X(-14, s)},62 Z`} />)}
          {R('lowerback', <rect x="50" y="97" width="20" height="13" rx="4" />)}
          {pair('triceps', (s) => <ellipse cx={X(-29, s)} cy="68" rx="5.5" ry="12" />)}
          {pair('forearms', (s) => <ellipse cx={X(-33, s)} cy="96" rx="5" ry="13" />)}
          {[1, -1].map((s) => <circle key={s} cx={X(-35, s)} cy="115" r="4" {...N} />)}
          {pair('glutes', (s) => <ellipse cx={X(-9, s)} cy="122" rx="10" ry="10" />)}
          {pair('hamstrings', (s) => <ellipse cx={X(-10, s)} cy="158" rx="9" ry="22" />)}
          {pair('calves', (s) => <ellipse cx={X(-10, s)} cy="204" rx="7.5" ry="18" />)}
        </>
      )}
    </svg>
  );
}

export function MuscleMap({ logs, exercises }) {
  const [range, setRange] = useState('4w');
  const [sel, setSel] = useState(null);
  const { sets, by } = useMemo(() => {
    const now = Date.now(), d0 = new Date(); d0.setHours(0, 0, 0, 0);
    if (range === 'week') { d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7)); return muscleSets(logs, exercises, d0.getTime(), now, 1); }
    return muscleSets(logs, exercises, d0.getTime() - 27 * 86400000, now, 4);
  }, [logs, exercises, range]);
  const low = BADMINTON.filter((id) => (sets[id] || 0) < 4);
  const label = (id) => MUSCLE_REGIONS.find((r) => r.id === id)?.label;
  const n = (id) => round1(sets[id] || 0);
  return (
    <div id="muscle-map" className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-semibold text-muted">肌群分佈（正式組數）</div>
        <div className="w-44"><Segmented value={range} onChange={setRange} options={[{ value: 'week', label: '本週' }, { value: '4w', label: '4 週平均' }]} /></div>
      </div>
      <div className="grid grid-cols-2 gap-4 mt-3 px-4">
        <div><Body side="front" sets={sets} sel={sel} onSel={setSel} /><div className="text-center text-[12px] text-muted mt-1">正面</div></div>
        <div><Body side="back" sets={sets} sel={sel} onSel={setSel} /><div className="text-center text-[12px] text-muted mt-1">背面</div></div>
      </div>
      <div className="flex items-center justify-center gap-1.5 mt-3 text-[11px] text-muted">
        每週組數
        {LEVELS.map((l) => <span key={l.label} className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm inline-block border border-line" style={{ background: l.fill }} />{l.label}</span>)}
      </div>
      <div id="muscle-detail" className="mt-3 rounded-xl bg-bg border border-line px-3 py-2 text-[14px] min-h-[44px]">
        {sel ? (
          <>
            <b>{label(sel)}</b>：每週 {n(sel)} 組
            {by[sel] && <div className="text-[12px] text-muted mt-0.5">{Object.entries(by[sel]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} 組`).join('、')}{range === '4w' ? '（4 週合計）' : ''}</div>}
            {!by[sel] && <div className="text-[12px] text-muted mt-0.5">{sel === 'forearms' ? '動作庫裡還沒有練前臂的動作。' : '這段期間沒有練到。'}</div>}
          </>
        ) : <span className="text-muted">點身體的部位，看組數和是哪些動作。</span>}
      </div>
      <div className="mt-3 space-y-1">
        {MUSCLE_REGIONS.map((r) => (
          <button key={r.id} onClick={() => setSel(r.id)} className={cx('w-full flex items-center gap-2 text-[13px] py-0.5', sel === r.id && 'text-white')}>
            <span className="w-24 text-left text-muted shrink-0">{r.label}</span>
            <span className="flex-1 h-2 bg-line rounded-full overflow-hidden"><i className="block h-full bg-accent rounded-full" style={{ width: `${Math.min(100, ((sets[r.id] || 0) / 15) * 100)}%` }} /></span>
            <span className="w-10 text-right tabular-nums">{n(r.id)}</span>
          </button>
        ))}
      </div>
      {low.length > 0 && (
        <p id="muscle-low" className="text-[13px] mt-3 leading-relaxed"><span className="text-amber-400 font-semibold">羽球常用、但每週不到 4 組：</span>{low.map(label).join('、')}</p>
      )}
    </div>
  );
}
