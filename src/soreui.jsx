// 隔天痠痛：首頁提醒、填寫畫面、歷史頁的紀錄、訓練中的提醒
import React, { useMemo, useState } from 'react';
import { HeartPulse, Trash2, TriangleAlert } from 'lucide-react';
import { useStore } from './store.jsx';
import { Sheet, useDialog, cx } from './ui.jsx';
import { ymd } from './lib.js';
import { AREAS, LEVELS, areaLabel, recentAreas, shouldAsk, soreText, soreRuns, oftenSore, daysAgo } from './sore.js';

const TONE = { 1: 'bg-amber-300 text-black border-amber-300', 2: 'bg-orange-500 text-black border-orange-500', 3: 'bg-red-500 text-white border-red-500' };
const Chip = ({ a, lv, onClick }) => (
  <button type="button" data-area={a.id} onClick={onClick} aria-label={`${a.label}：${LEVELS[lv] || '沒事'}`}
    className={cx('min-h-[56px] rounded-xl border px-1 py-1.5 flex flex-col items-center justify-center leading-tight', lv ? TONE[lv] : 'border-line bg-card')}>
    <span className="font-medium text-[15px]">{a.label}</span>
    <span className={cx('text-[12px] mt-0.5', lv ? 'font-semibold' : 'text-muted')}>{LEVELS[lv] || '沒事'}</span>
  </button>
);

export function SorenessSheet({ onClose }) {
  const { soreness, logs, exercises, saveSoreness } = useStore();
  const { notify } = useDialog();
  const today = ymd(), old = soreness.find((s) => s.date === today);
  const [v, setV] = useState(old?.v || {});
  const recent = useMemo(() => new Set(recentAreas(logs, exercises)), [logs, exercises]);
  // 點一下換下一級；關節只有「會痛」
  const tap = (a) => setV((x) => { const n = a.joint ? (x[a.id] ? 0 : 3) : ((x[a.id] || 0) + 1) % 4; const { [a.id]: _, ...rest } = x; return n ? { ...rest, [a.id]: n } : rest; });
  const save = (val) => { saveSoreness({ date: today, at: Date.now(), v: val }); notify(Object.keys(val).length ? '已記錄今天的痠痛' : '已記錄：今天不痠'); onClose(); };
  const group = (list) => <div className="grid grid-cols-3 gap-2">{list.map((a) => <Chip key={a.id} a={a} lv={v[a.id]} onClick={() => tap(a)} />)}</div>;
  const mus = AREAS.filter((a) => !a.joint), first = mus.filter((a) => recent.has(a.id)), others = mus.filter((a) => !recent.has(a.id));
  const pain = Object.keys(v).filter((k) => v[k] === 3);
  return (
    <Sheet open onClose={onClose} title="今天哪裡痠？" action={<button id="sore-save" className="btn btn-primary h-10 px-5" onClick={() => save(v)}>儲存</button>}>
      <p className="text-[14px] text-muted -mt-1 mb-3 leading-relaxed">點一下是有點痠，再點是很痠，第三下是會痛。沒事的不用點。</p>
      {first.length > 0 && <><div className="lbl">這兩天練到的</div>{group(first)}</>}
      {others.length > 0 && <><div className={cx('lbl', first.length > 0 && 'mt-5')}>{first.length ? '其他部位' : '部位'}</div>{group(others)}</>}
      <div className="lbl mt-5">關節會不會痛</div>{group(AREAS.filter((a) => a.joint))}
      {pain.length > 0 && (
        <div id="sore-pain" className="mt-4 rounded-2xl border border-red-400/50 bg-red-400/10 p-3 text-[14px] leading-relaxed">
          <div className="font-semibold flex items-center gap-1.5"><TriangleAlert size={16} className="text-red-400" /> {pain.map(areaLabel).join('、')}會痛</div>
          <div className="text-neutral-300 mt-0.5">刺痛、夾痛、關節痛都不是正常的痠。會痛的動作先不要做，伸展也不要硬拉。腫起來、使不上力、發麻，或一直沒好，就去看醫師或物理治療師。</div>
        </div>
      )}
      <button id="sore-none" className="btn btn-ghost w-full h-12 mt-5 mb-3" onClick={() => save({})}>今天都不痠</button>
    </Sheet>
  );
}

// 首頁：練完隔天問一次
export function SoreCard() {
  const { soreness, logs, exercises, settings, setSettings } = useStore();
  const [open, setOpen] = useState(false);
  const ask = settings.askSore !== false && settings.soreSkip !== ymd() && shouldAsk(soreness, logs, exercises);
  return (
    <>
      {ask && (
        <div id="sore-card" className="card p-4 mt-4">
          <div className="flex items-center gap-2 font-semibold"><HeartPulse size={20} className="text-orange-400" /> 今天身體哪裡痠？</div>
          <div className="text-[13px] text-muted mt-1">記一下，下次訓練的重量建議會跟著調整。</div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button className="btn btn-ghost h-11 text-[14px]" onClick={() => setSettings({ soreSkip: ymd() })}>今天不記</button>
            <button id="sore-open" className="btn btn-primary h-11 text-[14px]" onClick={() => setOpen(true)}>記錄痠痛</button>
          </div>
        </div>
      )}
      {open && <SorenessSheet onClose={() => setOpen(false)} />}
    </>
  );
}

// 歷史頁：最近的紀錄與「常常痠很久」的提醒
export function SoreHistory() {
  const { soreness, logs, exercises, deleteSoreness } = useStore();
  const { confirm } = useDialog();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const { often, long } = useMemo(() => ({
    often: oftenSore(soreness, logs, exercises),
    long: Object.entries(soreRuns(soreness, logs, exercises)).map(([id, r]) => ({ id, ...r[r.length - 1] })).filter((r) => r.days > 3),
  }), [soreness, logs, exercises]);
  const newest = soreness[0], active = newest && daysAgo(newest.date) <= 1 ? long.filter((r) => newest.v[r.id]) : [];
  const done = newest?.date === ymd();
  return (
    <div id="sore-history" className="card p-4 mt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-semibold text-muted">痠痛紀錄</div>
        <button id="sore-add" className="h-9 px-3 -mr-2 text-accent text-[14px] font-medium" onClick={() => setOpen(true)}>{done ? '修改今天' : '記錄今天'}</button>
      </div>
      {active.map((r) => <div key={r.id} className="sore-long mt-2 rounded-xl bg-orange-400/10 border border-orange-400/40 px-3 py-2 text-[14px] leading-relaxed">{areaLabel(r.id)}已經痠 {r.days} 天，下次練到時先少做 1 組。</div>)}
      {often.map((x) => <div key={x.id} className="sore-often mt-2 rounded-xl bg-orange-400/10 border border-orange-400/40 px-3 py-2 text-[14px] leading-relaxed">{areaLabel(x.id)}最近 6 週有 {x.n} 次痠超過 3 天，每週組數可能太多，可以考慮少排 1～2 組。</div>)}
      {!soreness.length && <div className="text-[14px] text-muted mt-1">還沒有紀錄。練完隔天記一次，就看得出哪個部位恢復比較慢。</div>}
      <div className="divide-y divide-line mt-1">
        {soreness.slice(0, all ? 60 : 4).map((s) => (
          <div key={s.date} className="flex items-center gap-3 py-2 text-[14px]">
            <span className="text-muted tabular-nums shrink-0">{s.date.slice(5).replace('-', '/')}</span>
            <span className="flex-1 leading-snug">{soreText(s.v)}</span>
            <button className="icon-btn text-muted -mr-2" aria-label={`刪除 ${s.date} 的痠痛紀錄`} onClick={async () => { if (await confirm({ title: '刪除這筆痠痛紀錄？', danger: true, okText: '刪除' })) deleteSoreness(s.date); }}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      {soreness.length > 4 && <button className="w-full h-10 text-[14px] text-muted" onClick={() => setAll(!all)}>{all ? '收起' : '顯示更多'}</button>}
      {open && <SorenessSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

// 訓練中：動作卡上的提醒。onLess 有傳才顯示「少做 1 組」
export function SoreNote({ so, onLess }) {
  if (!so) return null;
  const who = so.areas.join('、');
  return (
    <div className={cx('sore-note clear-both mt-2 rounded-xl border px-3 py-2 text-[13px] leading-relaxed flex items-center gap-2', so.level === 3 ? 'border-red-400/50 bg-red-400/10' : 'border-orange-400/40 bg-orange-400/10')}>
      <span className="flex-1">{so.level === 3 ? (so.stretch ? `你記錄${who}會痛，輕輕做就好，一痛就停。` : `你記錄${who}會痛，建議先跳過這個動作。`) : `${who}還很痠，這次先不加重，建議少做 1 組。`}</span>
      {onLess && <button className="sore-less shrink-0 h-9 px-3 rounded-lg bg-card2 border border-line text-[13px] font-medium" onClick={onLess}>少做 1 組</button>}
    </div>
  );
}
