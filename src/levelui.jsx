// 等級的畫面：首頁等級卡、詳細頁、練完的經驗值／升級畫面
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, ArrowUp } from 'lucide-react';
import { useStore } from './store.jsx';
import { Sheet, cx } from './ui.jsx';
import { chime, vibrate } from './lib.js';
import { progress, rankIndex, RANKS, STATS, statLevel, DAY_CAP } from './level.js';

// 徽章：羽球＋階級顏色，階級越高光芒與翅膀越多
export function Emblem({ lv, size = 64 }) {
  const i = rankIndex(lv), c = RANKS[i].color, rays = i >= 2 ? 6 + i * 2 : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0">
      {Array.from({ length: rays }, (_, k) => <line key={k} x1="50" y1="2" x2="50" y2={i >= 6 ? 12 : 8} stroke={c} strokeWidth="3" strokeLinecap="round" transform={`rotate(${(360 / rays) * k} 50 50)`} />)}
      <polygon points="50,12 83,31 83,69 50,88 17,69 17,31" fill="#0A0A0A" stroke={c} strokeWidth={i >= 4 ? 5 : 3.5} strokeLinejoin="round" />
      {i >= 1 && <polygon points="50,20 76,35 76,65 50,80 24,65 24,35" fill={c} opacity={0.1 + i * 0.025} />}
      <g transform="rotate(35 50 50)" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M43 57 L34 28 M50 57 L50 25 M57 57 L66 28 M34 28 Q42 33 50 25 Q58 33 66 28 M39.5 45 H60.5" />
        <path d="M42 58 H58 V62 A8 8 0 0 1 42 62 Z" fill={c} />
      </g>
      {i >= 5 && <path d="M12 74 Q24 92 44 95 M88 74 Q76 92 56 95" stroke={c} strokeWidth="4" fill="none" strokeLinecap="round" />}
      {i >= 7 && <path d="M38 12 L42 3 L50 9 L58 3 L62 12 Z" fill={c} />}
    </svg>
  );
}

const Bar = ({ pct, color, className }) => (
  <div className={cx('rounded-full bg-line overflow-hidden', className || 'h-2')}><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%`, background: color }} /></div>
);
const leftText = (p) => (p.max ? '已經滿級' : `再 ${p.need - p.into} XP 升級`);

export function LevelCard() {
  const { logs, exercises, settings } = useStore();
  const [open, setOpen] = useState(false);
  const p = useMemo(() => progress(logs, exercises), [logs, exercises]);
  if (settings.levels === false) return null;
  const r = RANKS[rankIndex(p.lv)], left = p.quests.filter((q) => !q.done).length;
  return (
    <>
      <button id="level-card" onClick={() => setOpen(true)} className="card w-full p-4 mt-4 flex items-center gap-3 text-left active:bg-card2">
        <Emblem lv={p.lv} />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold leading-none">Lv {p.lv}</span>
            <span className="text-[14px] font-semibold truncate" style={{ color: r.color }}>{r.name}</span>
          </div>
          <Bar pct={p.into / p.need} color={r.color} className="h-2 mt-2" />
          <div className="flex justify-between gap-2 text-[13px] text-muted mt-1.5"><span>{leftText(p)}</span><span>{left ? `本週任務剩 ${left} 個` : '本週任務完成'}</span></div>
        </div>
        <ChevronRight size={18} className="text-line2 shrink-0" />
      </button>
      {open && <LevelSheet p={p} logs={logs} onClose={() => setOpen(false)} />}
    </>
  );
}

function LevelSheet({ p, logs, onClose }) {
  const i = rankIndex(p.lv), r = RANKS[i], next = RANKS[i + 1];
  return (
    <Sheet open onClose={onClose} title="我的等級">
      <div className="flex flex-col items-center text-center">
        <Emblem lv={p.lv} size={132} />
        <div className="font-display text-5xl font-bold mt-2 leading-none">Lv {p.lv}</div>
        <div className="text-lg font-semibold mt-1.5" style={{ color: r.color }}>{r.name}</div>
        <Bar pct={p.into / p.need} color={r.color} className="h-2.5 w-full mt-4" />
        <div className="w-full flex justify-between text-[13px] text-muted mt-1.5"><span>{p.max ? '' : `${p.into} / ${p.need} XP`}</span><span>累積 {p.xp.toLocaleString()} XP</span></div>
        {next && <div className="text-[13px] text-muted mt-1">Lv {next.lv} 升上「{next.name}」</div>}
      </div>

      <div className="lbl mt-6">本週任務（週一重新開始）</div>
      <div className="card divide-y divide-line">
        {p.quests.map((q) => (
          <div key={q.id} className="quest flex items-center gap-3 px-4 py-3">
            <span className={cx('w-6 h-6 rounded-full border flex items-center justify-center shrink-0', q.done ? 'bg-accent border-accent text-black' : 'border-line2')}>{q.done && <Check size={14} strokeWidth={3} />}</span>
            <span className="flex-1">{q.label}</span>
            <span className="text-[13px] text-muted tabular-nums">{q.n} / {q.goal}</span>
            <span className={cx('text-[13px] font-semibold tabular-nums', q.done ? 'text-accent' : 'text-muted')}>+{q.xp}</span>
          </div>
        ))}
      </div>

      <div className="lbl mt-6">能力</div>
      <div className="card p-4 space-y-3.5">
        {STATS.map((s) => {
          const v = statLevel(p.stats[s.id]);
          return (
            <div key={s.id} className="stat">
              <div className="flex items-baseline gap-2 mb-1.5"><span className="font-medium">{s.label}</span><span className="text-[12px] text-muted flex-1">{s.hint}</span><span className="font-display text-xl font-bold leading-none tabular-nums">{v.n}</span></div>
              <Bar pct={v.pct} color={s.color} />
            </div>
          );
        })}
      </div>

      {logs.length > 0 && <>
        <div className="lbl mt-6">最近得到的經驗值</div>
        <div className="card divide-y divide-line">
          {logs.slice(0, 5).map((l) => (
            <div key={l.id} className="flex items-center gap-3 px-4 py-3 text-[14px]">
              <span className="text-muted tabular-nums">{l.date.slice(5).replace('-', '/')}</span><span className="flex-1 truncate">{l.routineName}</span><span className="font-semibold tabular-nums">+{p.byLog[l.id]?.got ?? 0}</span>
            </div>
          ))}
        </div>
      </>}

      <div className="lbl mt-6">階級</div>
      <div className="card p-2">
        {RANKS.map((x, k) => (
          <div key={x.lv} className={cx('flex items-center gap-3 px-2 py-2 rounded-xl', k === i && 'bg-card2', k > i && 'opacity-50')}>
            <Emblem lv={x.lv} size={40} /><span className="flex-1 font-medium">{x.name}</span><span className="text-[13px] text-muted">Lv {x.lv}</span>
          </div>
        ))}
      </div>

      <div className="lbl mt-6">經驗值怎麼算</div>
      <ul className="card p-4 text-[14px] text-neutral-300 leading-relaxed space-y-1">
        <li>· 完成一次訓練最多 60，每做一組再加 8</li>
        <li>· 計時動作依秒數加，30 秒約 4</li>
        <li>· 打羽球每分鐘 2，一次最多 240</li>
        <li>· 刷新個人紀錄一項 30，一次最多算 3 項</li>
        <li>· 一天最多 {DAY_CAP}（任務另外加），休息不會扣分</li>
      </ul>
      <p className="text-[13px] text-muted mt-3 mb-4 leading-relaxed">等級是從你的訓練紀錄算的，補登、修改或刪除紀錄都會重新計算。重量多重不影響分數，不用為了升級硬加。</p>
    </Sheet>
  );
}

// 新增一筆紀錄後跳出：這次得到多少、有沒有升級、完成哪些任務
export function LevelUpWatcher() {
  const { logs, exercises, settings } = useStore();
  const prev = useRef(logs);
  const [res, setRes] = useState(null);
  const [fill, setFill] = useState(false);
  useEffect(() => {
    const old = prev.current; prev.current = logs;
    if (settings.levels === false || logs.length !== old.length + 1) return;
    const ids = new Set(old.map((l) => l.id)), added = logs.filter((l) => !ids.has(l.id));
    if (added.length !== 1) return;
    const a = progress(old, exercises), b = progress(logs, exercises);
    if (b.xp <= a.xp) return;
    const up = b.lv > a.lv;
    setFill(false);
    setRes({ a, b, up, log: added[0], gain: b.xp - a.xp, one: b.byLog[added[0].id], quests: b.quests.filter((q, k) => q.done && !a.quests[k].done) });
    setTimeout(() => setFill(true), 250);
    if (up) { if (settings.sound) chime([523, 659, 784, 1047]); if (settings.vibrate) vibrate([80, 60, 160]); }
  }, [logs]);
  if (!res) return null;
  const { a, b, up, one, quests } = res, r = RANKS[rankIndex(b.lv)], newRank = rankIndex(b.lv) > rankIndex(a.lv);
  const capped = one.got < one.raw, qx = quests.reduce((x, q) => x + q.xp, 0), rest = res.gain - one.got - qx;
  const Row = ({ t, v }) => <div className="flex justify-between gap-3"><span className="text-muted">{t}</span><span className="font-semibold tabular-nums">{v > 0 ? `+${v}` : v}</span></div>;
  return (
    <div id="level-result" role="dialog" aria-label="得到經驗值" className="fixed inset-0 z-[55] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/85 fade-in" onClick={() => setRes(null)} />
      <div className="relative w-full max-w-sm card p-5 pop-in flex flex-col items-center text-center max-h-[86dvh] overflow-y-auto">
        <div className={up ? 'level-burst' : ''}><Emblem lv={b.lv} size={up ? 128 : 88} /></div>
        {up && <div id="level-up" className="mt-2 text-[15px] font-bold flex items-center gap-1" style={{ color: r.color }}><ArrowUp size={18} strokeWidth={3} /> 升級了！Lv {a.lv} → {b.lv}</div>}
        <div className="font-display text-5xl font-bold mt-1 leading-none">+{res.gain} XP</div>
        <div className="mt-2 font-semibold" style={{ color: r.color }}>{newRank ? `新階級：${r.name}` : `Lv ${b.lv} ${r.name}`}</div>
        <Bar pct={fill ? b.into / b.need : up ? 0 : a.into / a.need} color={r.color} className="h-2.5 w-full mt-4" />
        <div className="text-[13px] text-muted mt-1.5">{leftText(b)}</div>
        <div className="w-full mt-4 pt-4 border-t border-line text-[14px] space-y-1.5">
          {one.base > 0 && <Row t="完成訓練" v={one.base} />}
          <Row t={res.log.mode === 'sport' ? '打羽球' : '做的組數與時間'} v={one.sets} />
          {one.pr > 0 && <Row t="刷新個人紀錄" v={one.pr} />}
          {capped && <Row t="今天已達上限" v={one.got - one.raw} />}
          {quests.map((q) => <Row key={q.id} t={`任務：${q.label}`} v={q.xp} />)}
          {rest !== 0 && <Row t="其他紀錄重新計算" v={rest} />}
        </div>
        <button className="btn btn-primary w-full h-12 mt-5" onClick={() => setRes(null)}>{up ? '太棒了' : '好'}</button>
      </div>
    </div>
  );
}
