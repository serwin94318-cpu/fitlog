import React, { useMemo, useState } from 'react';
import { Trophy, ChevronLeft, ChevronRight, Clock, Trash2, Pencil, CalendarDays, Dumbbell, Layers, CalendarPlus } from 'lucide-react';
import { useStore } from './store.jsx';
import { useDialog, cx, Empty } from './ui.jsx';
import { ChartCard } from './charts.jsx';
import { BackfillSetup } from './backfill.jsx';
import { logToWorkout } from './workout.jsx';
import { SportSheet, LoadCard, SportIcon } from './sport.jsx';
import { MuscleMap } from './musclemap.jsx';
import { SoreHistory } from './soreui.jsx';
import { ymd, parseYmd, hm, fmtDur, setText, countSets, logVolume, fmtW, round1, toUnit, setLetter, setLetterColor, readinessScore, isSport, logLoad, SRPE_HINT } from './lib.js';

export function HistoryTab() {
  const { logs, settings, deleteLog, active, setActive, exercises } = useStore();
  const { confirm, notify } = useDialog();
  const unit = settings.unit;
  const today = ymd();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(today);
  const [bfOpen, setBfOpen] = useState(false);
  const matchDays = new Set((settings.matches || []).map((m) => m.date));
  const [sport, setSport] = useState(null); // null | { log? }

  const byDate = useMemo(() => {
    const m = {};
    logs.forEach((l) => { (m[l.date] = m[l.date] || []).push(l); });
    Object.values(m).forEach((a) => a.sort((x, y) => x.startedAt - y.startedAt));
    return m;
  }, [logs]);

  const y = cursor.getFullYear(), mo = cursor.getMonth();
  const first = (new Date(y, mo, 1).getDay() + 6) % 7; // 週一開頭
  const daysIn = new Date(y, mo + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: daysIn }, (_, i) => ymd(new Date(y, mo, i + 1)))];
  const monthKey = `${y}-${String(mo + 1).padStart(2, '0')}`;
  const monthLogs = logs.filter((l) => l.date.startsWith(monthKey));
  const shift = (d) => setCursor(new Date(y, mo + d, 1));
  const dayLogs = byDate[sel] || [];

  return (
    <div>
      <header className="pt-2 pb-4"><h1 className="text-3xl font-bold">歷史紀錄</h1></header>

      <div className="card p-3">
        <div className="flex items-center justify-between">
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="上個月"><ChevronLeft size={22} /></button>
          <button className="text-lg font-semibold h-11 px-3" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(today); }}>
            {y} 年 {mo + 1} 月
          </button>
          <button className="icon-btn" onClick={() => shift(1)} aria-label="下個月"><ChevronRight size={22} /></button>
        </div>
        <div className="grid grid-cols-7 text-center text-[12px] text-muted mt-1 mb-1">
          {'一二三四五六日'.split('').map((d) => <span key={d} className="py-1">{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <span key={'e' + i} />;
            const n = byDate[d]?.length || 0;
            const isMatch = matchDays.has(d);
            const isSel = d === sel, isToday = d === today;
            return (
              <button key={d} onClick={() => setSel(d)} aria-label={`${d}${n ? `，${n} 次訓練` : ''}`}
                className={cx('aspect-square rounded-xl flex flex-col items-center justify-center relative text-[15px] tabular-nums transition',
                  n ? 'bg-accent/15 text-white font-semibold' : 'text-neutral-400',
                  isSel && 'ring-2 ring-accent', isToday && !isSel && 'ring-1 ring-white/50')}>
                {parseInt(d.slice(8), 10)}
                {isMatch && <Trophy size={11} className="absolute top-1 right-1 text-orange-400" />}
                {n > 0 && <span className="absolute bottom-1.5 flex gap-0.5">{Array.from({ length: Math.min(n, 3) }).map((_, k) => <i key={k} className="w-1.5 h-1.5 rounded-full bg-accent" />)}</span>}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-line text-center">
          <div><div className="font-display text-2xl font-bold text-accent">{monthLogs.length}</div><div className="text-[12px] text-muted">本月訓練</div></div>
          <div><div className="font-display text-2xl font-bold">{new Set(monthLogs.map((l) => l.date)).size}</div><div className="text-[12px] text-muted">訓練天數</div></div>
          <div><div className="font-display text-2xl font-bold">{Math.round(monthLogs.reduce((a, l) => a + l.durationSeconds, 0) / 60)}</div><div className="text-[12px] text-muted">總分鐘</div></div>
        </div>
      </div>

      <div className="mt-6 mb-2 px-1 text-[13px] font-semibold text-muted">
        {parseYmd(sel).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' })}
      </div>
      {dayLogs.length ? (
        <div className="space-y-3">
          {dayLogs.map((l) => {
            const vol = logVolume(l);
            const sets = l.records.reduce((a, r) => a + countSets(r.sets), 0);
            return (
              <article key={l.id} className="card overflow-hidden">
                <div className="p-4 pb-3 flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-semibold truncate">{l.routineName}</h3>
                    <div className="text-[13px] text-muted mt-0.5">{hm(l.startedAt)} 開始{l.readiness ? ` · 狀態 ${readinessScore(l.readiness)}/15` : ''}</div>
                  </div>
                  <button className="icon-btn text-muted" aria-label="編輯紀錄" onClick={async () => {
                    if (!isSport(l) && active && !(await confirm({ title: '已有進行中的訓練', message: `要放棄「${active.routineName}」並編輯這筆紀錄嗎？`, danger: true, okText: '放棄並編輯' }))) return;
                    if (isSport(l)) return setSport({ log: l });
                    setActive(logToWorkout(l, settings));
                  }}><Pencil size={19} /></button>
                  <button className="icon-btn text-muted -mr-2" aria-label="刪除紀錄" onClick={async () => {
                    if (await confirm({ title: '刪除這筆訓練紀錄？', message: '刪除後無法復原。', danger: true, okText: '刪除' })) { deleteLog(l.id); notify('已刪除紀錄'); }
                  }}><Trash2 size={19} /></button>
                </div>
                {isSport(l) ? (
                  <>
                    <div className="grid grid-cols-3 border-y border-line text-center">
                      <Mini icon={Clock} v={fmtDur(l.durationSeconds)} />
                      <Mini icon={SportIcon} v={`強度 ${l.sport?.rpe ?? '—'}`} />
                      <Mini icon={Layers} v={`負荷 ${logLoad(l).load}`} />
                    </div>
                    {l.sport?.note && <div className="p-4 pt-3 text-[14px] text-neutral-300">{l.sport.note}</div>}
                  </>
                ) : (
                <div className="grid grid-cols-3 border-y border-line text-center">
                  <Mini icon={Clock} v={fmtDur(l.durationSeconds)} />
                  <Mini icon={Layers} v={`${sets} 組`} />
                  <Mini icon={Dumbbell} v={vol ? `${Math.round(toUnit(vol, unit)).toLocaleString()} ${unit}` : '—'} />
                </div>
                )}
                <div className="p-4 pt-3 space-y-3">
                  {l.records.map((r, i) => (
                    <div key={i}>
                      <div className="font-medium">{r.exerciseName}{r.assisted && <span className="text-[12px] text-amber-300 font-normal"> · 輔助重量</span>}</div>
                      {r.note && <div className="text-[13px] text-muted mt-0.5">備註：{r.note}</div>}
                      <div className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-1.5">
                        {r.sets.map((s, k) => (
                          <span key={k} className="text-[13px] tabular-nums whitespace-nowrap overflow-hidden text-ellipsis bg-bg border border-line rounded-lg px-2 py-1.5">
                            <span className={cx('mr-1', setLetter(s) ? `${setLetterColor(s)} font-semibold` : 'text-muted')}>{setLetter(s) || s.setNumber}</span>{setText({ ...s, isWarmup: false, kind: undefined }, r.trackingType, unit)}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty icon={CalendarDays} title={sel === today ? '今天還沒訓練' : '這天沒有訓練紀錄'} text="有訓練的日期在月曆上會以綠點標示。" />
      )}

      <button onClick={() => setBfOpen(true)} disabled={sel > today}
        className="w-full h-12 mt-3 rounded-2xl border border-dashed border-line2 text-muted text-[14px] flex items-center justify-center gap-2">
        <CalendarPlus size={18} /> 補登 {parseYmd(sel).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} 的訓練
      </button>
      <BackfillSetup open={bfOpen} onClose={() => setBfOpen(false)} initialDate={sel} />
      <button id="sport-add-day" onClick={() => setSport({})} disabled={sel > today}
        className="w-full h-12 mt-2 rounded-2xl border border-dashed border-line2 text-muted text-[14px] flex items-center justify-center gap-2">
        <SportIcon size={18} /> 記錄 {parseYmd(sel).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} 的羽球
      </button>
      {sport && <SportSheet log={sport.log} initialDate={sel} onClose={() => setSport(null)} />}

      {logs.length > 0 && <div className="mt-6"><LoadCard logs={logs} matches={settings.matches} /></div>}
      {logs.length > 0 && <SoreHistory />}
      {logs.length > 0 && <div className="mt-3"><MuscleMap logs={logs} exercises={exercises} /></div>}
      {logs.length > 0 && <div className="mt-3"><WeeklyTrend logs={logs} unit={unit} /></div>}
    </div>
  );
}

function WeeklyTrend({ logs, unit }) {
  const weeks = useMemo(() => {
    const mon = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
    const m = new Map();
    logs.forEach((l) => {
      const k = mon(l.startedAt).getTime();
      const w = m.get(k) || { vol: 0, min: 0, n: 0, load: 0, sload: 0 };
      const x = logLoad(l);
      w.vol += logVolume(l); w.min += l.durationSeconds / 60; w.n += 1; w.load += x.load; if (x.sport) w.sload += x.load;
      m.set(k, w);
    });
    const out = [];
    const start = mon(Math.min(...logs.map((l) => l.startedAt)));
    for (let d = start, end = mon(Date.now()); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) {
      out.push({ x: d.getTime(), ...(m.get(d.getTime()) || { vol: 0, min: 0, n: 0, load: 0, sload: 0 }) });
    }
    return out;
  }, [logs]);
  const metrics = [
    { id: 'load', label: '每週負荷', lastLabel: '本週', noDelta: true, fmt: (v) => `${Math.round(v).toLocaleString()}`, data: weeks.map((w) => ({ x: w.x, y: w.load, sub: `重訓 ${Math.round(w.load - w.sload)} · 羽球 ${Math.round(w.sload)}` })) },
    { id: 'vol', label: '每週訓練容量', lastLabel: '本週', noDelta: true, fmt: (v, full) => `${Math.round(toUnit(v, unit)).toLocaleString()}${full ? ` ${unit}` : ''}`, data: weeks.map((w) => ({ x: w.x, y: w.vol, sub: `${w.n} 次訓練` })) },
    { id: 'min', label: '每週訓練分鐘', lastLabel: '本週', noDelta: true, fmt: (v, full) => `${Math.round(v)}${full ? ' 分' : ''}`, data: weeks.map((w) => ({ x: w.x, y: w.min, sub: `${w.n} 次訓練` })) },
    { id: 'n', label: '每週次數', lastLabel: '本週', noDelta: true, fmt: (v, full) => `${Math.round(v)}${full ? ' 次' : ''}`, data: weeks.map((w) => ({ x: w.x, y: w.n })) },
  ];
  return <ChartCard title="每週趨勢（x 軸為每週一）" metrics={metrics} />;
}

const Mini = ({ icon: Icon, v }) => (
  <div className="py-2.5 flex items-center justify-center gap-1.5 text-[14px] border-r border-line last:border-r-0">
    <Icon size={15} className="text-muted" /><span className="tabular-nums truncate">{v}</span>
  </div>
);
