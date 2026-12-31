import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play, Plus, Pencil, Trash2, ChevronUp, ChevronDown, X, Check, Timer, Clock, Flame, Zap,
  SkipForward, MoreHorizontal, Repeat, Trophy, CalendarPlus, Square, Watch, Dumbbell, ListPlus, CalendarCheck,
  TrendingUp, Link2, Download, Wand2, StickyNote,
  PlayCircle,
} from 'lucide-react';
import { backupJson, downloadBackup, backupAge, needsBackupReminder, snoozeUntil } from './backup.js';
import { AiSheet, AiButton } from './ai.jsx';
import { useStore, lastRecord, useNow } from './store.jsx';
import { Sheet, Stepper, Toggle, Segmented, useDialog, cx, Empty } from './ui.jsx';
import { ExercisePicker, CatTag } from './exercises.jsx';
import { BackfillSetup } from './backfill.jsx';
import { HiitSetup, buildRoutineIntervals, isTimedRoutine, newSession, audioSessionFor } from './hiit.jsx';
import {
  uid, ymd, fmtClock, fmtDur, fmtSec, num, fromUnit, toUnit, round1, fmtW, setText,
  unlockAudio, unlockSpeech, alertDone, alertGo, tick, logVolume, bestByExercise, RPE_VALUES, RPE_HINT, hm,
  suggestNext, suggestSet, sugLabel, warmupSets, exStep, exEquip, isNoLoad, setNumbers, countSets, SIDE_LABEL, reducedW, parseRepRange, stretchIdsOf, isGoalLog,
  setLetter, setLetterColor, setGroup, SET_KINDS, readinessScore, readinessAdvice, weekGoalStats, SRPE_HINT, matchPhase, MATCH_TEXT, isLegExercise,
} from './lib.js';
import { ReadinessSheet } from './readiness.jsx';
import { VideoLink, RoutineVideos } from './video.jsx';
import { LevelCard } from './levelui.jsx';
import { SoreCard, SoreNote } from './soreui.jsx';
import { soreNow, soreFor, holdIfSore } from './sore.js';
import { SportSheet, LoadCard, SportIcon } from './sport.jsx';
import { MatchSheet, MatchCard } from './matches.jsx';

// ---------- 建立一個進行中的訓練 ----------
const newSet = () => ({ id: uid('s'), weight: '', reps: '', duration: '', completed: false });
// 單側動作開了「每組分左、右記錄」：每一組是左、右兩列
export const splitSides = (ex) => !!(ex?.unilateral && ex?.splitSides);
const setRow = (split) => (split ? [{ ...newSet(), side: 'L' }, { ...newSet(), side: 'R' }] : [newSet()]);
const makeItem = (exerciseId, sets = 3, restSeconds = 90, defaultDuration = null, targetReps = '', split = false) => ({
  key: uid('it'), exerciseId, restSeconds, defaultDuration, targetReps, sets: Array.from({ length: Math.max(1, sets) }, () => setRow(split)).flat(),
});
// 同一個動作的難易版本：訓練中可以把還沒做的組換過去，紀錄分開
const VARIANT = { push_up: 'knee_push_up', knee_push_up: 'push_up' };
// 有做完也有沒做的 → 只換還沒做的組；全部沒做或全部做完（編輯舊紀錄）→ 整個換。另一個版本已經在旁邊就併過去
const swapVariant = (items, key) => {
  const i = items.findIndex((x) => x.key === key), it = items[i], to = VARIANT[it?.exerciseId];
  if (!to) return items;
  const done = it.sets.filter((s) => s.completed), todo = it.sets.filter((s) => !s.completed);
  const keep = todo.length ? done : [], move = todo.length ? todo : done;
  const j = [i - 1, i + 1].find((k) => items[k]?.exerciseId === to);
  if (j != null) {
    const ss = items[Math.max(i, j)].ssNext;
    return items.flatMap((x, k) => {
      if (k === j) return [{ ...x, sets: [...x.sets, ...move], ...(keep.length ? {} : { ssNext: ss }) }];
      if (k === i) return keep.length ? [{ ...x, sets: keep }] : [];
      return [x];
    });
  }
  const next = { ...it, key: keep.length ? uid('it') : it.key, exerciseId: to, sets: move };
  return items.flatMap((x, k) => (k !== i ? [x] : keep.length ? [{ ...it, sets: keep, ssNext: it.ssNext }, next] : [next]));
};
// 已完成幾「組」：緊接在左邊後面的右邊算同一組
const doneUnits = (sets) => sets.filter((x, i) => x.completed && !(x.side === 'R' && sets[i - 1]?.side === 'L')).length;
const warmRows = (ws, unit) => ws.map((z) => ({ ...newSet(), isWarmup: true, weight: String(round1(toUnit(z.weight, unit))), reps: String(z.reps) }));

// ctx：{ logs, exercises, before, reduce }，用來替勾了「自動熱身組」的動作算好熱身組（before = 只看這個時間以前的紀錄；reduce = 減量，熱身組跟著正式組降 10%）
export const buildWorkout = (routine, settings, ctx = {}) => {
  const exMap = Object.fromEntries((ctx.exercises || []).map((e) => [e.id, e]));
  const logs = (ctx.logs || []).filter((l) => l.startedAt < (ctx.before ?? Infinity));
  return {
    id: uid('w'),
    routineId: routine?.id || null,
    routineName: routine?.name || '自由訓練',
    startedAt: Date.now(),
    unit: settings.unit,
    rest: null,
    ...(routine?.light ? { light: true } : {}), // 固定輕量：不給進步建議、次數照課表
    items: routine ? routine.exercises.map((x) => {
      const ex = exMap[x.exerciseId];
      const it = { ...makeItem(x.exerciseId, x.defaultSets, x.defaultRestSeconds, x.defaultDuration || null, x.targetReps || '', splitSides(ex)), ssNext: !!x.ssNext };
      if (x.autoWarmup && !routine.light && ex && ex.trackingType !== 'time') {
        const sug = holdIfSore(suggestNext(lastRecord(logs, x.exerciseId)?.record, x.targetReps, exStep(ex), ex.assisted), soreFor(ex, ctx.sore || {}));
        const top = sug?.newW || 0;
        const ws = warmupSets(ctx.reduce ? reducedW(top, exStep(ex)) : top, ex, settings.barWeight ?? 20);
        if (ws.length) it.sets = [...warmRows(ws, settings.unit), ...it.sets];
      }
      return it;
    }) : [],
  };
};

// 把一筆已存的紀錄轉回訓練畫面可編輯的狀態（所有組都是已完成）
export const logToWorkout = (log, settings) => {
  const unit = settings.unit;
  const str = (v) => (v == null ? '' : String(v));
  return {
    id: uid('w'),
    routineId: log.routineId || null,
    routineName: log.routineName,
    startedAt: log.startedAt,
    unit,
    rest: null,
    backfill: { durationSeconds: log.durationSeconds || 0 },
    edit: { logId: log.id },
    ...(log.sessionRpe ? { sessionRpe: log.sessionRpe } : {}),
    items: log.records.map((r) => ({
      key: uid('it'), exerciseId: r.exerciseId, restSeconds: settings.defaultRest, defaultDuration: r.sets.find((x) => x.duration)?.duration || null, targetReps: '', note: r.note || '',
      sets: r.sets.map((x) => ({
        id: uid('s'), completed: true, isWarmup: !!x.isWarmup, kind: x.kind || null, rpe: str(x.rpe), side: x.side || null,
        weight: x.weight == null ? '' : String(round1(toUnit(x.weight, unit))), reps: str(x.reps), duration: str(x.duration),
      })),
    })),
  };
};

// ================= 首頁 / 課表 =================
export function WorkoutTab() {
  const store = useStore();
  const { routines, exercises, logs, active, setActive, settings, deleteRoutine, hiit, setHiit } = store;
  const [hiitOpen, setHiitOpen] = useState(false);
  const [sportOpen, setSportOpen] = useState(false);
  const exMap = useMemo(() => Object.fromEntries(exercises.map((e) => [e.id, e])), [exercises]);
  const autoPlay = async (r) => {
    audioSessionFor(settings.hiit?.music);
    unlockAudio();
    if (settings.hiit?.voice !== false) unlockSpeech();
    if (hiit && !hiit.finished && !(await confirm({ title: '已有進行中的計時', message: '要放棄目前的計時並開始這個課表嗎？', danger: true, okText: '開始' }))) return;
    const ints = buildRoutineIntervals(r, exMap, settings.hiit?.prep ?? 10);
    if (!ints.length) return;
    setHiit({ ...newSession(r.name, ints), running: true, endAt: Date.now() + ints[0].secs * 1000 });
  };
  const { confirm, notify } = useDialog();
  const [edit, setEdit] = useState(null); // null | 'new' | routine
  const [menu, setMenu] = useState(null);
  const [vids, setVids] = useState(null); // 看動作影片的課表
  const [bfOpen, setBfOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const now = useNow(!!active, 1000);
  const exName = (id) => exercises.find((e) => e.id === id)?.name;

  const start = async (routine) => {
    unlockAudio();
    if (active && !(await confirm({ title: '已有進行中的訓練', message: `要放棄「${active.routineName}」並開始新的訓練嗎？`, danger: true, okText: '放棄並開始' }))) return;
    const mp = matchPhase(settings.matches);
    const matchWeek = mp && ['day', 'taper', 'week'].includes(mp.phase) ? mp : null;
    if (settings.askReadiness !== false || matchWeek) return setReady({ routine, match: matchWeek, ask: settings.askReadiness !== false });
    setActive(buildWorkout(routine, settings, { logs, exercises, sore: soreNow(store.soreness) }));
  };
  const [ready, setReady] = useState(null); // { routine, match, ask }
  const [matchOpen, setMatchOpen] = useState(false);
  const startWithReadiness = (r, reduce, skipLegs) => {
    if (ready.routine?.light) { reduce = false; skipLegs = false; } // 固定輕量的課表（賽前啟動）照原樣做
    const w = buildWorkout(ready.routine, settings, { logs, exercises, reduce, sore: soreNow(store.soreness) });
    if (skipLegs) {
      const n = w.items.length;
      w.items = w.items.filter((it) => !isLegExercise(exercises.find((e) => e.id === it.exerciseId)));
      if (n !== w.items.length) notify(`賽前先跳過 ${n - w.items.length} 個腿部動作`);
    }
    if (reduce) {
      w.items = w.items.map((it) => {
        if (exercises.find((e) => e.id === it.exerciseId)?.trackingType === 'time') return it;
        const work = it.sets.filter((s) => !s.isWarmup);
        if (countSets(work) <= 1) return it;
        // 分左右的動作：少一組 = 拿掉最後的左、右兩列
        const tail = work[work.length - 1].side === 'R' && work[work.length - 2]?.side === 'L' ? 2 : 1;
        const drop = new Set(work.slice(-tail).map((x) => x.id));
        return { ...it, sets: it.sets.filter((s) => !drop.has(s.id)) };
      });
    }
    setReady(null);
    setActive({ ...w, ...(r ? { readiness: { ...r } } : {}), ...(reduce ? { reduced: true } : {}), ...(ready.match ? { match: { name: ready.match.match.name, days: ready.match.days, phase: ready.match.phase } } : {}) });
  };
  const goal = weekGoalStats(logs, settings.weeklyGoal ?? 2, Date.now(), exercises);

  const age = backupAge(settings, logs);
  const showBackup = needsBackupReminder(settings, logs);
  const backupNow = async () => {
    const r = await downloadBackup(backupJson(store));
    if (r === 'declined') return;
    if (r === 'failed') return notify('無法下載，請到「設定 → 資料備份」改用複製 JSON', 'err');
    store.setSettings({ lastBackupAt: Date.now(), backupSnoozeUntil: null });
    notify(r === 'saved' ? '備份已匯出' : '已開始下載備份檔，請存到「檔案」或雲端硬碟');
  };

  const week = useMemo(() => {
    const d = new Date(); const day = (d.getDay() + 6) % 7;
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
    const from = ymd(mon);
    const ls = logs.filter((l) => l.date >= from);
    const stretch = stretchIdsOf(exercises);
    const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); return ymd(x); });
    return { count: ls.length, secs: ls.reduce((a, l) => a + l.durationSeconds, 0), vol: ls.reduce((a, l) => a + logVolume(l), 0), days, has: new Set(ls.filter((l) => isGoalLog(l, stretch)).map((l) => l.date)), sport: new Set(ls.filter((l) => l.mode === 'sport').map((l) => l.date)) };
  }, [logs, exercises]);
  const today = ymd();
  const hour = new Date().getHours();
  const hello = hour < 11 ? '早安' : hour < 18 ? '午安' : '晚安';

  return (
    <div>
      <header className="pt-2 pb-2">
        <div className="text-muted text-[14px]">{new Date().toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' })}</div>
        <h1 className="text-3xl font-bold mt-0.5">{hello}，今天練什麼？</h1>
      </header>

      {active && (
        <button onClick={() => setActive({ ...active, min: false })} className="mt-3 w-full rounded-2xl bg-accent text-black p-4 flex items-center gap-3 text-left pulse-ring">
          <div className="w-12 h-12 rounded-xl bg-black/15 flex items-center justify-center"><Flame size={26} /></div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold opacity-70">訓練進行中</div>
            <div className="font-bold text-lg truncate">{active.routineName}</div>
            {active.rest && <div className="text-[13px] font-semibold">休息中 · 剩 {fmtClock(Math.max(0, Math.ceil((active.rest.endAt - now) / 1000)))}</div>}
          </div>
          <div className="font-display text-2xl font-bold tabular-nums">{active.backfill ? '補登' : fmtClock((now - active.startedAt) / 1000)}</div>
        </button>
      )}

      {showBackup && (
        <div id="backup-reminder" className="card mt-4 p-4 border-amber-400/50">
          <div className="flex items-start gap-3">
            <Download size={22} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="font-semibold">{age.never ? '還沒有備份過訓練紀錄' : `已經 ${age.days} 天沒有備份`}</div>
              <div className="text-[13px] text-muted mt-0.5 leading-relaxed">紀錄只存在這支手機。刪掉主畫面圖示或換手機，資料就會消失。</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button className="btn btn-ghost h-11 text-[14px]" onClick={() => store.setSettings({ backupSnoozeUntil: snoozeUntil(7) })}>7 天後再提醒</button>
            <button className="btn btn-primary h-11 text-[14px]" onClick={backupNow}><Download size={16} /> 立即備份</button>
          </div>
        </div>
      )}

      <SoreCard />
      <LevelCard />

      {/* 本週概況 */}
      <div className="card p-4 mt-4">
        <div className="flex items-center justify-between">
          <div id="week-goal" className={cx('text-[13px] font-semibold', goal.met ? 'text-accent' : 'text-muted')}>
            {goal.goal ? <>本週目標 {goal.thisWeek} / {goal.goal} 天{goal.met && ' ✓'}</> : '本週'}
          </div>
          <div className="text-[13px] text-muted">{week.count} 次 · {fmtDur(week.secs)}</div>
        </div>
        {goal.goal > 0 && (
          <div className="h-1.5 bg-line rounded-full mt-2 overflow-hidden"><div className="h-full bg-accent rounded-full" style={{ width: `${Math.min(100, (goal.thisWeek / goal.goal) * 100)}%` }} /></div>
        )}
        <div className="grid grid-cols-7 gap-1.5 mt-3">
          {week.days.map((d, i) => (
            <div key={d} className="flex flex-col items-center gap-1.5">
              <span className={cx('text-[12px]', d === today ? 'text-white font-semibold' : 'text-muted')}>{'一二三四五六日'[i]}</span>
              <span className={cx('w-full aspect-square max-w-[40px] rounded-xl flex items-center justify-center border',
                week.has.has(d) ? 'bg-accent border-accent text-black' : week.sport.has(d) ? 'bg-blue border-blue text-white' : d === today ? 'border-white/60' : 'border-line bg-bg')}>
                {week.has.has(d) ? <Check size={16} strokeWidth={3} /> : week.sport.has(d) && <SportIcon size={15} />}
              </span>
            </div>
          ))}
        </div>
        {goal.goal > 0 && (
          <div id="week-streak" className="mt-3 flex items-center justify-between text-[13px]">
            <span className="flex items-center gap-1.5"><Flame size={15} className={goal.streak ? 'text-orange-400' : 'text-muted'} />
              {goal.streak ? <>連續 <b className="text-white">{goal.streak}</b> 週達標</> : <span className="text-muted">還沒有連續達標</span>}
            </span>
            <span className="text-muted">{goal.met ? `最佳 ${goal.best} 週` : `再練 ${goal.goal - goal.thisWeek} 天就達標`}</span>
          </div>
        )}
      </div>

      <MatchCard matches={settings.matches} onOpen={() => setMatchOpen(true)} />
      {matchOpen && <MatchSheet onClose={() => setMatchOpen(false)} />}
      <LoadCard logs={logs} compact />
      <div className="grid grid-cols-3 gap-2 mt-4">
        <button onClick={() => start(null)} className="btn btn-ghost h-16 text-[15px] flex-col gap-1 px-1">
          <Zap size={20} className="text-blue" /> 空白訓練
        </button>
        <button onClick={() => setHiitOpen(true)} className="btn btn-ghost h-16 text-[15px] flex-col gap-1 px-1">
          <Repeat size={20} className="text-accent" /> HIIT
        </button>
        <button id="sport-open" onClick={() => setSportOpen(true)} className="btn btn-ghost h-16 text-[15px] flex-col gap-1 px-1">
          <SportIcon size={20} className="text-sky-400" /> 記錄羽球
        </button>
      </div>
      {sportOpen && <SportSheet onClose={() => setSportOpen(false)} />}
      <div className="grid grid-cols-2 gap-2 mt-2">
        <button onClick={() => setBfOpen(true)} className="h-12 rounded-2xl text-muted text-[14px] flex items-center justify-center gap-1.5 active:bg-card">
          <CalendarPlus size={18} /> 補登過去的訓練
        </button>
        <button id="match-open" onClick={() => setMatchOpen(true)} className="h-12 rounded-2xl text-muted text-[14px] flex items-center justify-center gap-1.5 active:bg-card">
          <Trophy size={18} /> 比賽行事曆
        </button>
      </div>
      {logs.length > 0 && <AiButton onClick={() => setAiOpen(true)} />}
      <AiSheet open={aiOpen} onClose={() => setAiOpen(false)} />

      <div className="flex items-end justify-between mt-6 mb-2 px-1">
        <h2 className="text-[13px] font-semibold text-muted">我的課表</h2>
        <button className="text-accent text-[14px] font-medium h-9 px-2 flex items-center gap-1" onClick={() => setEdit('new')}><Plus size={16} /> 新增課表</button>
      </div>
      <div className="space-y-3">
        {routines.map((r) => {
          const sets = r.exercises.reduce((a, x) => a + x.defaultSets, 0);
          const last = logs.find((l) => l.routineName === r.name);
          return (
            <div key={r.id} className="card p-4">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-lg font-semibold truncate">{r.name}</div>
                  <div className="text-[13px] text-muted mt-0.5">{r.exercises.length} 個動作 · {sets} 組{last ? ` · 上次 ${last.date.slice(5).replace('-', '/')}` : ''}</div>
                </div>
                <button className="icon-btn -mr-2 -mt-1" onClick={() => setMenu(r)} aria-label="更多"><MoreHorizontal size={22} /></button>
              </div>
              <div className="text-[14px] text-neutral-300 mt-2 line-clamp-2 leading-relaxed">
                {r.exercises.map((x) => exName(x.exerciseId)).filter(Boolean).join('、') || '尚未加入動作'}
              </div>
              {r.exercises.length > 0 && (
                <button className="routine-videos mt-2 h-10 px-3 -ml-1 rounded-xl text-blue text-[15px] font-medium inline-flex items-center gap-1.5 active:bg-card2" onClick={() => setVids(r)}><PlayCircle size={18} /> 看動作影片</button>
              )}
              {isTimedRoutine(r, exMap) ? (
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <button className="btn btn-primary h-12" onClick={() => autoPlay(r)}><Repeat size={18} /> 自動循環</button>
                  <button className="btn btn-ghost h-12" onClick={() => start(r)}><Play size={16} fill="currentColor" /> 逐組記錄</button>
                </div>
              ) : (
                <button className="btn btn-primary w-full mt-3 h-12" onClick={() => start(r)}><Play size={18} fill="currentColor" /> 開始訓練</button>
              )}
            </div>
          );
        })}
        {!routines.length && <Empty icon={ListPlus} title="還沒有課表" text="建立常用的課表模板，下次一鍵開始。" />}
        <button className="w-full rounded-2xl border border-dashed border-line2 h-14 text-muted flex items-center justify-center gap-2" onClick={() => setEdit('new')}><Plus size={18} /> 新增課表模板</button>
      </div>

      <RoutineVideos routine={vids} exercises={store.exercises} onClose={() => setVids(null)} />
      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.name} full={false}>
        <div className="space-y-2 pb-2">
          <button className="btn btn-ghost w-full justify-start" onClick={() => { setEdit(menu); setMenu(null); }}><Pencil size={18} /> 編輯課表</button>
          <button className="btn btn-ghost w-full justify-start" onClick={() => {
            store.saveRoutine({ ...menu, id: uid('rt'), name: `${menu.name}（複製）` }); notify('已複製課表'); setMenu(null);
          }}><ListPlus size={18} /> 複製一份</button>
          <button className="btn btn-ghost w-full justify-start text-red-400" onClick={async () => {
            const r = menu; setMenu(null);
            if (await confirm({ title: `刪除「${r.name}」？`, message: '過去的訓練紀錄不受影響。', danger: true, okText: '刪除' })) { deleteRoutine(r.id); notify('已刪除課表'); }
          }}><Trash2 size={18} /> 刪除課表</button>
        </div>
      </Sheet>
      <HiitSetup open={hiitOpen} onClose={() => setHiitOpen(false)} />
      <BackfillSetup open={bfOpen} onClose={() => setBfOpen(false)} />
      {ready && <ReadinessSheet title={ready.routine?.name || '空白訓練'} ask={ready.ask} match={ready.match} light={!!ready.routine?.light} onClose={() => setReady(null)} onStart={startWithReadiness} />}
      <RoutineEditor open={!!edit} initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
    </div>
  );
}

// ================= 課表編輯器 =================
function RoutineEditor({ open, initial, onClose }) {
  const { exercises, saveRoutine, settings } = useStore();
  const { notify } = useDialog();
  const [r, setR] = useState({ name: '', exercises: [] });
  const [picking, setPicking] = useState(false);
  const [was, setWas] = useState(false);
  if (open !== was) { setWas(open); if (open) setR(initial ? JSON.parse(JSON.stringify(initial)) : { name: '', exercises: [] }); }
  const upd = (i, k, v) => setR((x) => ({ ...x, exercises: x.exercises.map((e, j) => (j === i ? { ...e, [k]: v } : e)) }));
  const move = (i, d) => setR((x) => { const a = [...x.exercises]; const j = i + d; if (j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j], a[i]]; return { ...x, exercises: a }; });
  const remove = (i) => setR((x) => ({ ...x, exercises: x.exercises.filter((_, j) => j !== i) }));
  const save = () => {
    if (!r.name.trim()) return notify('請輸入課表名稱', 'err');
    const exs = r.exercises.map((x, j, a) => (j === a.length - 1 && x.ssNext ? { ...x, ssNext: false } : x)); // 最後一個動作後面沒有東西可以串
    saveRoutine({ ...r, exercises: exs, name: r.name.trim(), id: r.id || uid('rt') });
    notify(initial ? '課表已更新' : '課表已建立');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={initial ? '編輯課表' : '新增課表'}
      action={<button className="btn btn-primary h-10 px-5" onClick={save}>儲存</button>}>
      <label className="lbl">課表名稱</label>
      <input className="inp text-left" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="例如：健身房上肢日" />
      <div className="card px-4 mt-3">
        <Toggle checked={!!r.light} onChange={(v) => setR({ ...r, light: v })} label="固定輕量" hint="照課表的目標次數做，不給加重建議；賽前也不會被減量或跳過動作（例如賽前啟動）" />
      </div>
      <div className="lbl mt-5">動作（{r.exercises.length}）</div>
      <div className="space-y-2">
        {r.exercises.map((x, i) => {
          const ex = exercises.find((e) => e.id === x.exerciseId);
          const linkedPrev = i > 0 && r.exercises[i - 1].ssNext;
          return (
            <React.Fragment key={i}>
            <div className={cx('card p-3', (x.ssNext && i < r.exercises.length - 1) || linkedPrev ? 'border-blue/50' : '')}>
              <div className="flex items-center gap-2">
                <div className="flex flex-col -my-1">
                  <button className="h-6 w-8 flex items-center justify-center text-muted disabled:opacity-20" disabled={!i} onClick={() => move(i, -1)} aria-label="上移"><ChevronUp size={18} /></button>
                  <button className="h-6 w-8 flex items-center justify-center text-muted disabled:opacity-20" disabled={i === r.exercises.length - 1} onClick={() => move(i, 1)} aria-label="下移"><ChevronDown size={18} /></button>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{ex?.name || '（已刪除的動作）'}</div>
                  {ex && <div className="text-[12px] text-muted">{ex.category} · {ex.trackingType === 'time' ? '計時' : '重量×次數'}</div>}
                </div>
                <button className="icon-btn text-muted" onClick={() => remove(i)} aria-label="移除"><X size={20} /></button>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div className="bg-bg rounded-xl border border-line p-2 flex flex-col items-center">
                  <span className="text-[12px] text-muted mb-1">組數</span>
                  <Stepper value={x.defaultSets} min={1} max={20} onChange={(v) => upd(i, 'defaultSets', v)} label="組數" />
                </div>
                <div className="bg-bg rounded-xl border border-line p-2 flex flex-col items-center">
                  <span className="text-[12px] text-muted mb-1">組間休息</span>
                  <Stepper value={x.defaultRestSeconds} min={0} max={600} step={15} fmt={fmtSec} onChange={(v) => upd(i, 'defaultRestSeconds', v)} label="休息秒數" />
                </div>
              </div>
              <input className="inp text-left mt-2 h-11 text-[15px]" placeholder="目標次數／備註（例如 8~12 下、每邊）" value={x.targetReps || ''}
                onChange={(e) => upd(i, 'targetReps', e.target.value)} aria-label="目標次數或備註" />
              {ex?.trackingType === 'time' && (
                <div className="mt-2 bg-bg rounded-xl border border-line px-3 py-2 flex items-center justify-between">
                  <span className="text-[13px] text-muted">每組秒數</span>
                  <Stepper value={x.defaultDuration || 30} min={5} max={600} step={15} fmt={fmtSec} onChange={(v) => upd(i, 'defaultDuration', v)} label="每組秒數" />
                </div>
              )}
              {ex && ex.trackingType !== 'time' && !isNoLoad(exEquip(ex)) && (
                <div className="mt-2 bg-bg rounded-xl border border-line px-3">
                  <Toggle checked={!!x.autoWarmup} onChange={(v) => upd(i, 'autoWarmup', v)} label="開始時自動加熱身組"
                    hint={exEquip(ex) === 'barbell' ? '空槓 ×10、50% ×5、70% ×3（依這次建議的重量）' : '50% ×10、70% ×5（依這次建議的重量）'} />
                </div>
              )}
            </div>
            {i < r.exercises.length - 1 && (
              <button onClick={() => upd(i, 'ssNext', !x.ssNext)} aria-pressed={!!x.ssNext}
                className={cx('w-full h-10 -my-1 flex items-center justify-center gap-1.5 text-[13px] font-medium rounded-xl', x.ssNext ? 'text-blue' : 'text-muted')}>
                <Link2 size={15} /> {x.ssNext ? '超級組：做完下一個才休息（點一下取消）' : '和下一個動作組成超級組'}
              </button>
            )}
            </React.Fragment>
          );
        })}
      </div>
      <button className="btn btn-ghost w-full mt-3 h-14 text-accent" onClick={() => setPicking(true)}><Plus size={20} /> 加入動作</button>
      <div className="h-8" />
      <ExercisePicker open={picking} onClose={() => setPicking(false)}
        onPick={(ids) => setR((x) => ({ ...x, exercises: [...x.exercises, ...ids.map((id) => ({ exerciseId: id, defaultSets: 3, defaultRestSeconds: settings.defaultRest }))] }))} />
    </Sheet>
  );
}

// ================= 訓練執行模式 =================
export function ActiveWorkout() {
  const store = useStore();
  const { active, setActive, exercises, logs, settings, addLog, updateLog, autoBackup } = store;
  const editing = active.edit ? logs.find((l) => l.id === active.edit.logId) : null;
  const [timeOpen, setTimeOpen] = useState(false);
  const { confirm, notify } = useDialog();
  const [timer, setTimer] = useState(null); // {key,setId,mode:'down'|'up',startAt,target,prep}；startAt 在未來 = 還在準備倒數
  const [picking, setPicking] = useState(false);
  const [itemMenu, setItemMenu] = useState(null);
  const [noteFor, setNoteFor] = useState(null); // item key
  const now = useNow(true, 250);
  const lastBeep = useRef(null);
  const unit = active.unit;

  const exMap = useMemo(() => Object.fromEntries(exercises.map((e) => [e.id, e])), [exercises]);
  const priorLogs = useMemo(() => logs.filter((l) => l.startedAt < active.startedAt && l.id !== active.edit?.logId), [logs, active.startedAt, active.edit]);
  const bestMap = useMemo(() => bestByExercise(priorLogs), [priorLogs]);
  const isPR = (it, s, type) => {
    const b = bestMap[it.exerciseId];
    if (!b || !s.completed || s.isWarmup) return false;
    if (type === 'time') return (num(s.duration) || 0) > b.dur && b.dur > 0;
    const w = num(s.weight) != null ? fromUnit(num(s.weight), unit) : 0;
    if (exMap[it.exerciseId]?.assisted) return Number.isFinite(b.a) && num(s.weight) != null && (num(s.reps) || 0) > 0 && w < b.a - 1e-6; // 輔助更少就是 PR
    if (w > 0) return b.w > 0 && w > b.w + 1e-6;
    return b.w === 0 && b.reps > 0 && (num(s.reps) || 0) > b.reps;
  };
  const prevMap = useMemo(() => {
    const m = {};
    active.items.forEach((it) => { m[it.exerciseId] = lastRecord(priorLogs, it.exerciseId); });
    return m;
  }, [priorLogs, active.items]);

  const update = (fn) => setActive((a) => (a ? fn(a) : a));
  const updItem = (key, fn) => update((a) => ({ ...a, items: a.items.map((it) => (it.key === key ? fn(it) : it)) }));
  const updSet = (key, setId, p) => updItem(key, (it) => ({ ...it, sets: it.sets.map((s) => (s.id === setId ? { ...s, ...p } : s)) }));

  // 螢幕常亮
  useEffect(() => {
    let lock;
    const req = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
    req();
    const onVis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); try { lock?.release(); } catch {} };
  }, []);

  const startRest = (secs) => {
    if (!secs) return;
    update((a) => ({ ...a, rest: { endAt: Date.now() + secs * 1000, total: secs } }));
  };

  const prevFor = (it, idx) => {
    const all = prevMap[it.exerciseId]?.record?.sets;
    if (!all?.length) return null;
    const cur = it.sets[idx] || {};
    const g = setGroup(cur);
    const before = it.sets.slice(0, idx).filter((x) => setGroup(x) === g);
    let p = all.filter((x) => setGroup(x) === g);
    if (!p.length) return g === 'n' ? all.filter((x) => !x.isWarmup).pop() || null : null;
    // 分左右：左邊對上次的左邊、右邊對上次的右邊；上次沒分左右，就對同一組號
    if (cur.side) {
      const ps = p.filter((x) => x.side === cur.side);
      if (ps.length) { const k = before.filter((x) => x.side === cur.side).length; return ps[k] || ps[ps.length - 1]; }
      const k = before.filter((x) => x.side !== 'R').length - (cur.side === 'R' ? 1 : 0);
      return p[Math.max(0, k)] || p[p.length - 1];
    }
    if (p.some((x) => x.side)) p = p.filter((x) => x.side !== 'R'); // 上次有分左右、這次沒分：每組對上次的左邊
    const k = before.length;
    return p[k] || p[p.length - 1];
  };
  const [setMenu, setSetMenu] = useState(null); // { key, setId }
  const [rpeAsk, setRpeAsk] = useState(null); // setId

  // 漸進超負荷建議（編輯舊紀錄時不顯示）
  // 隔天痠痛：很痠的部位先不加重，會痛的提醒跳過（補登與編輯舊紀錄時不看；固定輕量只提醒會痛的）
  const soreMap = useMemo(() => {
    const m = {};
    if (active.edit || active.backfill) return m;
    const st = soreNow(store.soreness);
    active.items.forEach((it) => { const so = soreFor(exMap[it.exerciseId], st); if (so && !(active.light && so.level < 3)) m[it.key] = so; });
    return m;
  }, [active.items, active.edit, active.backfill, active.light, exMap, store.soreness]);
  // 少做 1 組：拿掉最後一個還沒做的正式組（分左右就拿掉一對）；至少留 1 組
  const canLess = (it) => { const w = it.sets.filter((s) => !s.isWarmup); return !it.sorecut && countSets(w) > 1 && !w[w.length - 1].completed && !(w[w.length - 1].side === 'R' && w[w.length - 2]?.completed); };
  const lessSet = (it) => updItem(it.key, (x) => {
    const w = x.sets.filter((s) => !s.isWarmup), n = w[w.length - 1].side === 'R' && w[w.length - 2]?.side === 'L' ? 2 : 1;
    const drop = new Set(w.slice(-n).map((s) => s.id));
    return { ...x, sorecut: true, sets: x.sets.filter((s) => !drop.has(s.id)) };
  });
  const sugMap = useMemo(() => {
    const m = {};
    if (active.edit || active.light) return m;
    active.items.forEach((it) => {
      const ex = exMap[it.exerciseId];
      if (ex && ex.trackingType !== 'time') m[it.key] = holdIfSore(suggestNext(prevMap[it.exerciseId]?.record, it.targetReps, exStep(ex), ex.assisted), soreMap[it.key]);
    });
    return m;
  }, [active.items, active.edit, active.light, exMap, prevMap, soreMap]);
  // 計時動作的秒數：固定輕量的課表照課表設定，其他用上次的
  const durOf = (it, p) => (active.light && it.defaultDuration) || p?.duration || it.defaultDuration || 30;
  // 某一組沒填時要用的數值：正式組優先用建議值，否則用上次
  const fillFor = (it, idx) => {
    const p = prevFor(it, idx);
    const cur = it.sets[idx];
    // 固定輕量的課表（賽前啟動）：不推進，次數照課表目標（不被其他課表做的次數帶著走）
    if (active.light && !cur?.isWarmup) { const lo = parseRepRange(it.targetReps)?.[0]; return lo ? { ...(p || {}), reps: lo } : p; }
    const g = !cur?.isWarmup && cur?.kind !== 'drop' && suggestSet(sugMap[it.key], p);
    const res = g ? { ...g, sug: true } : p;
    // 狀態差選了減量：正式組的建議重量降約 10%（輔助動作改成多一格輔助）
    const ex = exMap[it.exerciseId];
    if (active.reduced && res?.weight != null && res.weight !== '' && (res.weight > 0 || ex?.assisted) && !cur?.isWarmup) return { ...res, weight: reducedW(res.weight, exStep(ex), ex?.assisted), sug: true };
    return res;
  };

  // 超級組：用 ssNext 串起來的連續動作
  const groupOf = (key) => {
    const items = active.items, i = items.findIndex((x) => x.key === key);
    if (i < 0) return [];
    let a = i, b = i;
    while (a > 0 && items[a - 1].ssNext) a -= 1;
    while (b < items.length - 1 && items[b].ssNext) b += 1;
    return items.slice(a, b + 1);
  };
  const groupLabels = useMemo(() => {
    const m = {}, items = active.items;
    let g = 0, pos = 0;
    items.forEach((it, i) => {
      const linkedPrev = i > 0 && items[i - 1].ssNext;
      const linkedNext = it.ssNext && i < items.length - 1;
      if (!linkedPrev && !linkedNext) return;
      if (!linkedPrev) { g += 1; pos = 0; }
      pos += 1;
      m[it.key] = { letter: String.fromCharCode(64 + g), pos, last: !linkedNext };
    });
    return m;
  }, [active.items]);
  // 做完一組後：超級組裡還有別的動作沒跟上，就先不休息，提示接著做哪個
  const afterSet = (it, s) => {
    // 分左右：做完一邊、同一組的另一邊還沒做，就直接換邊，不休息
    const i = it.sets.findIndex((x) => x.id === s?.id);
    const mate = s?.side === 'L' && it.sets[i + 1]?.side === 'R' ? it.sets[i + 1] : s?.side === 'R' && it.sets[i - 1]?.side === 'L' ? it.sets[i - 1] : null;
    if (mate && !mate.completed) return notify(`換${SIDE_LABEL[mate.side]}邊`);
    const grp = groupOf(it.key);
    if (grp.length < 2) return startRest(it.restSeconds);
    const sets = it.sets.map((x) => (x.id === s?.id ? { ...x, completed: true } : x));
    // 標準＋跪姿拆開做時，兩邊加起來才是這個動作做了幾輪
    const units = (y) => grp.filter((z) => z.key === y.key || (VARIANT[y.exerciseId] && z.exerciseId === VARIANT[y.exerciseId])).reduce((a, z) => a + doneUnits(z.key === it.key ? sets : z.sets), 0);
    const n = units(it);
    const gi = grp.findIndex((x) => x.key === it.key);
    const nxt = [...grp.slice(gi + 1), ...grp.slice(0, gi)]
      .find((y) => units(y) < n && y.sets.some((x) => !x.completed));
    if (nxt) notify(`超級組：接著做「${exMap[nxt.exerciseId]?.name || '下一個動作'}」`);
    else startRest(grp[grp.length - 1].restSeconds);
  };

  // 依正式組的重量產生熱身組（取代還沒做的熱身組）
  const autoWarm = (it) => {
    const ex = exMap[it.exerciseId];
    const wi = it.sets.findIndex((x) => !x.isWarmup);
    const s = it.sets[wi];
    const w = s && (num(s.weight) != null ? fromUnit(num(s.weight), unit) : fillFor(it, wi)?.weight);
    if (!(w > 0)) return notify('先填第一組正式組的重量，才能算熱身組', 'err');
    const ws = warmupSets(w, ex, settings.barWeight ?? 20);
    if (!ws.length) return notify('重量很輕，不需要熱身組');
    updItem(it.key, (x) => ({ ...x, sets: [...x.sets.filter((y) => y.isWarmup && y.completed), ...warmRows(ws, unit), ...x.sets.filter((y) => !y.isWarmup)] }));
    notify(`已加入 ${ws.length} 組熱身：${ws.map((z) => `${fmtW(z.weight, unit)}×${z.reps}`).join('、')}`);
  };

  const completeSet = (it, s, idx, extra = {}) => {
    unlockAudio();
    const ex = exMap[it.exerciseId];
    const prev = fillFor(it, idx);
    if (s.completed) return updSet(it.key, s.id, { completed: false });
    const p = { completed: true, ...extra };
    if (ex?.trackingType === 'time') {
      if (p.duration == null && s.duration === '') p.duration = String(durOf(it, prev));
    } else {
      if (s.weight === '' && prev?.weight != null && prev.weight !== '' && (prev.weight > 0 || ex?.assisted)) p.weight = String(round1(toUnit(prev.weight, unit))); // 輔助 0 kg 也要存成 0，不是空白
      if (s.reps === '') {
        if (prev?.reps) p.reps = String(prev.reps);
        else return notify('請先輸入次數', 'err');
      }
    }
    updSet(it.key, s.id, p);
    if (!active.backfill) afterSet(it, s);
    if (settings.askRpe && !s.isWarmup && !s.kind && ex?.trackingType !== 'time') setRpeAsk(s.id);
  };

  // 計時類：倒數 / 碼錶
  const startTimer = (it, s, idx, mode) => {
    unlockAudio();
    const prev = prevFor(it, idx);
    const target = num(s.duration) || durOf(it, prev);
    update((a) => ({ ...a, rest: null }));
    lastBeep.current = null;
    const prep = settings.setPrep ?? 5;
    setTimer({ key: it.key, setId: s.id, idx, mode, startAt: Date.now() + prep * 1000, target, prep });
  };
  const stopTimer = (finish = true) => {
    if (!timer) return;
    const it = active.items.find((x) => x.key === timer.key);
    const s = it?.sets.find((x) => x.id === timer.setId);
    const elapsed = Math.round((Date.now() - timer.startAt) / 1000);
    setTimer(null);
    if (finish && Date.now() >= timer.startAt && it && s && !s.completed) completeSet(it, s, timer.idx, { duration: String(timer.mode === 'down' ? Math.min(elapsed, timer.target) : elapsed) });
  };
  const timerLeft = timer ? (timer.mode === 'down' ? timer.target - (now - timer.startAt) / 1000 : (now - timer.startAt) / 1000) : 0;
  // 準備倒數：最後 3 秒滴聲，時間到一聲長音才開始算
  const prepLeft = timer ? (timer.startAt - now) / 1000 : 0;
  const prepping = !!timer?.prep && prepLeft > 0;
  const skipPrep = () => setTimer((t) => (t ? { ...t, startAt: Date.now() } : t));
  useEffect(() => {
    if (!timer?.prep) return;
    const left = Math.ceil(prepLeft);
    if (left > 0) { if (left <= 3 && lastBeep.current !== 'p' + left) { lastBeep.current = 'p' + left; tick(settings); } }
    else if (lastBeep.current === null || String(lastBeep.current).startsWith('p')) { lastBeep.current = 'go'; alertGo(settings); }
  }, [now, timer]); // eslint-disable-line
  useEffect(() => {
    if (!timer || timer.mode !== 'down') return;
    const left = Math.ceil(timerLeft);
    if (left <= 3 && left > 0 && lastBeep.current !== left) { lastBeep.current = left; tick(settings); }
    if (timerLeft <= 0) {
      alertDone(settings);
      const it = active.items.find((x) => x.key === timer.key);
      const s = it?.sets.find((x) => x.id === timer.setId);
      setTimer(null);
      if (it && s && !s.completed) completeSet(it, s, timer.idx, { duration: String(timer.target) });
    }
  }, [now]); // eslint-disable-line

  // 組間休息結束
  const rest = active.rest;
  const restLeft = rest ? (rest.endAt - now) / 1000 : 0;
  useEffect(() => {
    if (!rest) return;
    const left = Math.ceil(restLeft);
    if (left <= 3 && left > 0 && lastBeep.current !== 'r' + left) { lastBeep.current = 'r' + left; tick(settings); }
    if (restLeft <= 0) {
      update((a) => ({ ...a, rest: null }));
      // 若是很久以前就結束（例如重新整理），不再響
      if (restLeft > -5) { alertDone(settings); notify('休息結束，上吧！'); }
    }
  }, [now]); // eslint-disable-line
  const adjRest = (d) => update((a) => (a.rest ? { ...a, rest: { ...a.rest, endAt: Math.max(Date.now() + 1000, a.rest.endAt + d * 1000), total: Math.max(1, a.rest.total + d) } } : a));

  const elapsed = active.backfill ? active.backfill.durationSeconds : (now - active.startedAt) / 1000;
  const doneSets = active.items.reduce((a, it) => a + doneUnits(it.sets), 0);
  const totalSets = active.items.reduce((a, it) => a + countSets(it.sets), 0);

  const finish = async () => {
    if (!doneSets) {
      if (active.edit) {
        if (await confirm({ title: '沒有勾選任何一組', message: '要放棄修改、保留原本的紀錄嗎？（想刪掉整筆紀錄，請到歷史頁按垃圾桶）', okText: '放棄修改' })) setActive(null);
        return;
      }
      if (await confirm({ title: '還沒有完成任何一組', message: '要直接放棄這次訓練嗎？', danger: true, okText: '放棄訓練' })) setActive(null);
      return;
    }
    if (active.edit && !editing) { notify('找不到原本的紀錄，可能已被刪除', 'err'); setActive(null); return; }
    if (!(await confirm({ title: active.edit ? '儲存修改？' : active.backfill ? '儲存補登？' : '完成訓練？', message: `已完成 ${doneSets} / ${totalSets} 組，未勾選的組數不會儲存。`, okText: '完成並儲存' }))) return;
    const records = active.items.map((it) => {
      const ex = exMap[it.exerciseId];
      const type = ex?.trackingType || 'weight_reps';
      const done = it.sets.filter((s) => s.completed);
      const nos = setNumbers(done);
      const sets = done.map((s, i) => ({
        setNumber: nos[i] ?? done.slice(0, i + 1).filter((x) => setGroup(x) === setGroup(s)).length,
        kind: s.kind || undefined,
        side: s.side || undefined,
        weight: type === 'time' ? null : (num(s.weight) != null ? fromUnit(num(s.weight), unit) : null),
        reps: type === 'time' ? null : num(s.reps),
        duration: type === 'time' ? num(s.duration) : null,
        isWarmup: !!s.isWarmup,
        rpe: num(s.rpe),
        completed: true,
      }));
      return { exerciseId: it.exerciseId, exerciseName: ex?.name || '未知動作', trackingType: type, unilateral: ex?.unilateral ? true : undefined, assisted: ex?.assisted ? true : undefined, ...(it.note?.trim() ? { note: it.note.trim() } : {}), sets };
    }).filter((r) => r.sets.length);
    const log = {
      id: uid('log'), date: ymd(new Date(active.startedAt)), startedAt: active.startedAt,
      routineName: active.routineName, durationSeconds: Math.round(elapsed), records,
      ...(active.readiness ? { readiness: active.readiness } : {}),
      sessionRpe: active.sessionRpe || undefined,
    };
    if (active.edit) {
      const upd = { ...editing, ...log, id: editing.id };
      updateLog(upd);
      setActive(null);
      autoBackup(logs.map((l) => (l.id === upd.id ? upd : l)));
      notify('已更新紀錄');
      return;
    }
    addLog(log);
    setActive(null);
    autoBackup([log, ...logs]);
    const prNames = active.items.filter((it) => it.sets.some((s) => isPR(it, s, exMap[it.exerciseId]?.trackingType))).map((it) => exMap[it.exerciseId]?.name).filter(Boolean);
    if (active.backfill) { notify(`已補登 ${log.date.slice(5).replace('-', '/')} 的訓練 · ${doneSets} 組`); return; }
    notify(prNames.length ? `訓練完成！刷新 ${prNames.length} 項 PR：${[...new Set(prNames)].join('、')}` : `訓練完成！${fmtDur(log.durationSeconds)} · ${doneSets} 組`);
  };
  const discard = async () => {
    if (active.edit) { if (await confirm({ title: '放棄修改？', message: '紀錄會維持原本的樣子。', okText: '放棄修改' })) setActive(null); return; }
    if (await confirm({ title: '放棄這次訓練？', message: '目前的紀錄將不會儲存。', danger: true, okText: '放棄' })) setActive(null);
  };

  return (
    <div className={cx('fixed inset-0 z-30 bg-bg flex flex-col', active.min && 'hidden')}>
      {/* 頂部 */}
      <div className="pt-safe bg-bg/95 backdrop-blur border-b border-line">
        <div className="flex items-center gap-2 px-3 h-16">
          <button className="icon-btn" onClick={() => update((a) => ({ ...a, min: true }))} aria-label="縮小，回到首頁"><ChevronDown size={26} /></button>
          <div className="flex-1 min-w-0 text-center">
            <div className="text-[13px] text-muted truncate">{active.routineName}</div>
            {active.backfill ? (
              <button id="wk-time" className="font-display text-2xl font-bold tabular-nums leading-tight inline-flex items-center gap-1.5 active:opacity-60" onClick={() => setTimeOpen(true)} aria-label="修改日期、時間與時長">
                {active.edit ? '編輯' : '補登'} {new Date(active.startedAt).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} {hm(active.startedAt)}<Pencil size={15} className="text-muted" />
              </button>
            ) : <div className="font-display text-2xl font-bold tabular-nums leading-tight">{fmtClock(elapsed)}</div>}
          </div>
          <button className="btn btn-primary h-11 px-4" onClick={finish}>完成</button>
        </div>
        <div className="h-1 bg-line"><div className="h-full bg-accent transition-all" style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} /></div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pt-3" style={{ paddingBottom: rest ? 180 : 40 }}>
        {active.match && !active.edit && MATCH_TEXT[active.match.phase] && (
          <div id="match-banner" className="rounded-2xl border border-orange-400/40 bg-orange-400/10 px-3 py-2 mb-3 text-[13px] leading-relaxed">
            <b>{active.match.name} · {active.match.days === 0 ? '今天比賽' : `${active.match.days} 天後比賽`}</b>（{MATCH_TEXT[active.match.phase].title}）
            <div className="text-neutral-300">{active.match.phase === 'week' ? '重量不加、每組留 2 下餘力。' : '輕鬆做就好，不要練到很累。'}</div>
          </div>
        )}
        {active.readiness && !active.edit && (() => {
          const adv = readinessAdvice(active.readiness);
          return (
            <div id="ready-banner" className={cx('rounded-2xl border px-3 py-2 mb-3 text-[13px] leading-relaxed', adv.level === 'low' ? 'border-red-400/40 bg-red-400/10' : adv.level === 'mid' ? 'border-amber-400/40 bg-amber-400/10' : 'border-accent/30 bg-accent/5')}>
              <b>今日狀態 {readinessScore(active.readiness)}/15 · {adv.title}</b>{active.reduced ? '（已減量：少 1 組、建議重量 −10%）' : ''}
              {adv.level !== 'high' && <div className="text-neutral-300">{adv.level === 'low' ? '重量和次數保守一點，覺得不對就提早結束。' : '每組留 1～2 下餘力。'}</div>}
            </div>
          );
        })()}
        {active.items.map((it) => {
          const ex = exMap[it.exerciseId] || { name: '（已刪除的動作）', trackingType: 'weight_reps', category: '' };
          const isTime = ex.trackingType === 'time';
          const prev = prevMap[it.exerciseId];
          const allDone = it.sets.every((s) => s.completed);
          const gl = groupLabels[it.key];
          const sug = sugMap[it.key];
          const nos = setNumbers(it.sets);
          const canWarm = !isTime && !isNoLoad(exEquip(ex)) && !ex.assisted;
          return (
            <div key={it.key} className={cx('card overflow-hidden', gl && !gl.last ? 'mb-1.5' : 'mb-3', gl ? 'border-blue/50' : allDone && 'border-accent/40')}>
              <div className="flex items-start gap-2 p-3 pb-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {gl && <span className="shrink-0 h-6 px-2 rounded-md bg-blue/15 text-blue text-[12px] font-bold inline-flex items-center gap-1"><Link2 size={12} />{gl.letter}{gl.pos}</span>}
                    <h3 className="text-[17px] font-semibold truncate">{ex.name}</h3>
                    {ex.unilateral && <span className="shrink-0 text-[11px] px-1.5 h-5 inline-flex items-center rounded bg-blue/10 text-blue">單側</span>}
                    {ex.assisted && <span className="shrink-0 text-[11px] px-1.5 h-5 inline-flex items-center rounded bg-amber-400/10 text-amber-300">輔助重量</span>}
                    {allDone && <Check size={18} className="text-accent shrink-0" strokeWidth={3} />}
                  </div>
                  {!active.edit && <VideoLink ex={ex} routineId={active.routineId} thumb className="float-right ml-2 mt-1" />}
                  {it.sets.some((s) => !s.isWarmup) && (
                    <div className="text-[13px] text-accent mt-0.5 truncate">目標 {countSets(it.sets.filter((s) => !s.isWarmup))} 組{it.targetReps ? ` × ${it.targetReps}` : ''}</div>
                  )}
                  <div className="text-[13px] text-muted mt-0.5 truncate">
                    {prev ? <>上次 <span className="text-blue">{prev.record.sets.map((s) => setText(s, ex.trackingType, unit)).join('、')}</span></> : '第一次做這個動作'}
                  </div>
                  {(ex.note || it.note || prev?.record?.note) && (
                    <button className="note-line block w-full text-left mt-1 space-y-0.5" onClick={() => setNoteFor(it.key)} aria-label="編輯備註">
                      {ex.note && <div className="text-[13px] text-amber-300 flex items-start gap-1 leading-snug"><StickyNote size={13} className="shrink-0 mt-0.5" /><span>{ex.note}</span></div>}
                      {it.note && <div className="text-[13px] text-neutral-200 leading-snug">這次：{it.note}</div>}
                      {!it.note && prev?.record?.note && <div className="text-[12px] text-muted leading-snug">上次備註：{prev.record.note}</div>}
                    </button>
                  )}
                  {sug && (
                    <div className="sug-line text-[13px] mt-1 flex items-start gap-1 text-accent leading-snug">
                      <TrendingUp size={14} className="shrink-0 mt-0.5" />
                      <span>
                        建議{sugLabel(sug, unit)}
                        <span className="text-muted">（{sug.reason}）</span>
                      </span>
                    </div>
                  )}
                  <SoreNote so={soreMap[it.key]} onLess={soreMap[it.key]?.level === 2 && !active.reduced && canLess(it) ? () => lessSet(it) : null} />
                </div>
                <button className="icon-btn -mr-1" onClick={() => setItemMenu(it)} aria-label="動作選項"><MoreHorizontal size={22} /></button>
              </div>

              {/* 計時面板 */}
              {timer?.key === it.key && (
                <div id="set-timer" className={cx('mx-3 mb-2 rounded-2xl border p-3 flex items-center gap-3', prepping ? 'bg-amber-400/10 border-amber-400/40' : 'bg-blue/10 border-blue/40')}>
                  <div className="flex-1">
                    <div className={cx('text-[12px] font-semibold', prepping ? 'text-amber-400' : 'text-blue')}>{prepping ? `準備 · 第 ${timer.idx + 1} 組` : timer.mode === 'down' ? `倒數 · 第 ${timer.idx + 1} 組` : `碼錶 · 第 ${timer.idx + 1} 組`}</div>
                    <div className="font-display text-5xl font-bold tabular-nums leading-none mt-1">{prepping ? Math.ceil(prepLeft) : fmtClock(Math.max(0, timer.mode === 'down' ? Math.ceil(timerLeft) : timerLeft))}</div>
                  </div>
                  <button className="icon-btn bg-card2 text-muted" onClick={() => stopTimer(false)} aria-label="取消計時"><X size={22} /></button>
                  {prepping
                    ? <button className="h-14 px-4 rounded-2xl bg-amber-400 text-black font-semibold flex items-center gap-1.5" onClick={skipPrep}><Play size={16} fill="currentColor" /> 直接開始</button>
                    : <button className="h-14 px-4 rounded-2xl bg-blue text-white font-semibold flex items-center gap-1.5" onClick={() => stopTimer(true)}><Square size={16} fill="currentColor" /> 完成</button>}
                </div>
              )}

              <div className="px-3">
                <div className={cx('grid gap-2 text-[12px] text-muted font-medium pb-1', isTime ? 'grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.2fr)_3.25rem_3.25rem]' : 'grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_3.25rem]')}>
                  <span className="text-center">組</span><span>上次</span>
                  {isTime ? <span className="text-center">秒數</span> : <><span className="text-center">{unit}</span><span className="text-center">次數</span></>}
                  <span />{isTime && <span />}
                </div>
                {it.sets.map((s, idx) => {
                  const p = prevFor(it, idx);
                  const f = fillFor(it, idx);
                  const running = timer?.setId === s.id;
                  const no = `${nos[idx]}${SIDE_LABEL[s.side] || ''}`;
                  return (
                    <React.Fragment key={s.id}>
                    <div className={cx('grid gap-2 items-center py-1.5 rounded-xl -mx-1 px-1 transition-colors',
                      isTime ? 'grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.2fr)_3.25rem_3.25rem]' : 'grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_3.25rem]',
                      s.completed && 'bg-accent/10')}>
                      <button className={cx('h-12 -mx-1 rounded-lg font-semibold tabular-nums active:bg-line', s.side && 'text-[13px]', setLetter(s) ? setLetterColor(s) : s.completed ? 'text-accent' : 'text-muted')}
                        onClick={() => setSetMenu({ key: it.key, setId: s.id })} aria-label={`第${idx + 1}組選項（熱身組、遞減組、力竭組、RPE）`}>{setLetter(s) ? `${setLetter(s)}${SIDE_LABEL[s.side] || ''}` : no}</button>
                      {isPR(it, s, ex.trackingType) ? <span className="justify-self-start inline-flex items-center gap-1 h-6 px-2 rounded-md bg-accent text-black text-[12px] font-bold"><Trophy size={13} /> PR{s.rpe ? ` @${s.rpe}` : ''}</span>
                        : s.completed && s.rpe ? <span className="text-[13px] font-semibold tabular-nums">RPE {s.rpe}</span>
                        : <span className="text-[13px] text-muted truncate tabular-nums">{p ? setText(p, ex.trackingType, unit, { rpe: false }) : s.isWarmup ? '熱身' : '—'}</span>}
                      {isTime ? (
                        <input className="inp inp-set" inputMode="numeric" placeholder={String(durOf(it, p))} value={s.duration}
                          disabled={s.completed && !active.backfill} onChange={(e) => updSet(it.key, s.id, { duration: e.target.value.replace(/[^\d]/g, '') })} aria-label={`第${idx + 1}組秒數`} />
                      ) : (
                        <>
                          <input className={cx('inp inp-set', f?.sug && 'placeholder:text-accent/70')} inputMode="decimal" placeholder={f?.weight != null && f.weight !== '' && (f.weight > 0 || ex.assisted) ? fmtW(f.weight, unit) : '0'} value={s.weight}
                            disabled={s.completed && !active.backfill} onChange={(e) => updSet(it.key, s.id, { weight: e.target.value.replace(/[^\d.,]/g, '') })} aria-label={`第${idx + 1}組重量`} />
                          <input className={cx('inp inp-set', f?.sug && 'placeholder:text-accent/70')} inputMode="numeric" placeholder={f?.reps ? String(f.reps) : '次'} value={s.reps}
                            disabled={s.completed && !active.backfill} onChange={(e) => updSet(it.key, s.id, { reps: e.target.value.replace(/[^\d]/g, '') })} aria-label={`第${idx + 1}組次數`} />
                        </>
                      )}
                      {isTime && (
                        <button className={cx('set-btn', running ? 'bg-blue text-white' : 'bg-blue/15 text-blue')} disabled={s.completed || (timer && !running)}
                          onClick={() => (running ? stopTimer(true) : startTimer(it, s, idx, 'down'))} aria-label="開始倒數">
                          {running ? <Square size={16} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                        </button>
                      )}
                      <button className={cx('set-btn', s.completed ? 'bg-accent text-black' : 'bg-card2 text-muted border border-line')}
                        onClick={() => completeSet(it, s, idx)} aria-label={s.completed ? '取消完成' : '完成這組'}>
                        <Check size={22} strokeWidth={3} />
                      </button>
                    </div>
                    {rpeAsk === s.id && s.completed && (
                      <div className="mb-1.5 mt-0.5 rounded-xl bg-bg border border-line p-2 pop-in">
                        <div className="flex items-center justify-between px-1 mb-1.5 text-[12px] text-muted">
                          <span>這組感覺如何？RPE（自覺強度）</span>
                          <button className="h-7 px-2 text-muted" onClick={() => setRpeAsk(null)}>略過</button>
                        </div>
                        <div className="grid grid-cols-9 gap-1">
                          {RPE_VALUES.map((v) => (
                            <button key={v} onClick={() => { updSet(it.key, s.id, { rpe: String(v) }); setRpeAsk(null); }}
                              className={cx('h-11 rounded-lg text-[13px] font-semibold tabular-nums', v >= 9.5 ? 'bg-red-500/15 text-red-300' : v >= 8 ? 'bg-amber-400/15 text-amber-300' : 'bg-accent/15 text-accent')}>{v}</button>
                          ))}
                        </div>
                      </div>
                    )}
                    </React.Fragment>
                  );
                })}
              </div>
              <div className={cx('grid gap-2 p-3 pt-2', canWarm ? 'grid-cols-3' : 'grid-cols-2')}>
                <button className="btn btn-ghost h-11 text-[14px] px-2" onClick={() => updItem(it.key, (x) => ({ ...x, sets: [...x.sets, ...setRow(splitSides(exMap[x.exerciseId]))] }))}><Plus size={16} /> 加一組</button>
                {isTime ? (
                  <button className="btn btn-ghost h-11 text-[14px]" disabled={!!timer || allDone} onClick={() => {
                    const idx = it.sets.findIndex((s) => !s.completed); if (idx >= 0) startTimer(it, it.sets[idx], idx, 'up');
                  }}><Watch size={16} /> 碼錶計時</button>
                ) : (
                  <button className="btn btn-ghost h-11 text-[14px] px-2 text-amber-400" onClick={() => updItem(it.key, (x) => { const n = x.sets.filter((y) => y.isWarmup).length; const a = [...x.sets]; a.splice(n, 0, { ...newSet(), isWarmup: true }); return { ...x, sets: a }; })}><Plus size={16} /> 熱身組</button>
                )}
                {canWarm && <button className="btn btn-ghost h-11 text-[14px] px-2 text-amber-400" onClick={() => autoWarm(it)} aria-label="自動產生熱身組"><Wand2 size={16} /> 自動熱身</button>}
              </div>
              {gl && !gl.last ? (
                <div className="px-3 pb-3 -mt-1 flex items-center gap-1 text-[13px] text-blue"><Link2 size={14} /> 超級組：做完下一個動作才休息</div>
              ) : (
                <div className="px-3 pb-3 -mt-1 flex items-center justify-between text-[13px] text-muted">
                  <span className="flex items-center gap-1"><Clock size={14} /> {gl ? '超級組做完後休息' : '組間休息'}</span>
                  <Stepper value={it.restSeconds} step={15} min={0} max={600} fmt={fmtSec} label="休息"
                    onChange={(v) => updItem(it.key, (x) => ({ ...x, restSeconds: v }))} />
                </div>
              )}
            </div>
          );
        })}

        {!active.items.length && <Empty icon={Dumbbell} title="這是空白訓練" text="加入動作開始記錄吧。" />}
        <button className="btn btn-ghost w-full h-14 mt-1 text-accent" onClick={() => setPicking(true)}><Plus size={20} /> 加入動作</button>
        <div id="session-rpe" className="card p-3 mt-3">
          <div className="text-[14px] font-medium">這次整體有多累？<span className="text-muted font-normal">（選填，用來算訓練負荷）</span></div>
          <div className="grid grid-cols-10 gap-1 mt-2">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button key={n} id={`srpe-${n}`} onClick={() => update((a) => ({ ...a, sessionRpe: a.sessionRpe === n ? null : n }))}
                className={cx('h-10 rounded-lg text-[14px] font-semibold tabular-nums border', active.sessionRpe === n ? 'bg-blue text-white border-blue' : 'border-line bg-bg')}>{n}</button>
            ))}
          </div>
          <div className="text-[12px] text-muted mt-1.5">{active.sessionRpe ? `${active.sessionRpe}：${SRPE_HINT[active.sessionRpe]}` : '1 非常輕鬆、5 吃力、10 極限；沒選就用各組 RPE 平均'}</div>
        </div>
        <button className="btn btn-primary w-full h-14 mt-3 text-[17px]" onClick={finish}><CalendarCheck size={20} /> {active.edit ? '儲存修改' : '完成訓練'}</button>
        <button className="btn w-full h-12 mt-3 text-red-400" onClick={discard}><X size={18} /> {active.edit ? '放棄修改' : '放棄這次訓練'}</button>
      </div>

      {/* 組間休息浮動條 */}
      {rest && (
        <div className="absolute left-0 right-0 bottom-0 px-3 pb-safe-3 slide-up">
          <div className="rounded-3xl bg-card2 border border-accent/40 shadow-2xl shadow-black p-4">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <div className="text-[13px] font-semibold text-accent flex items-center gap-1"><Timer size={14} /> 組間休息</div>
                <div className="font-display text-5xl font-bold tabular-nums leading-none mt-1">{fmtClock(Math.ceil(restLeft))}</div>
              </div>
              <button className="h-14 px-5 rounded-2xl bg-accent text-black font-semibold flex items-center gap-1.5" onClick={() => update((a) => ({ ...a, rest: null }))}><SkipForward size={18} /> 跳過</button>
            </div>
            <div className="h-1.5 bg-line rounded-full mt-3 overflow-hidden">
              <div className="h-full bg-accent rounded-full" style={{ width: `${Math.max(0, Math.min(100, (restLeft / rest.total) * 100))}%`, transition: 'width .25s linear' }} />
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button className="btn btn-ghost h-12" onClick={() => adjRest(-15)}>−15 秒</button>
              <button className="btn btn-ghost h-12" onClick={() => adjRest(15)}>+15 秒</button>
            </div>
          </div>
        </div>
      )}

      {timeOpen && <TimeSheet active={active} onClose={() => setTimeOpen(false)} onSave={(startedAt, durationSeconds) => update((a) => ({ ...a, startedAt, backfill: { ...a.backfill, durationSeconds } }))} />}

      <ExercisePicker open={picking} onClose={() => setPicking(false)}
        onPick={(ids) => update((a) => ({ ...a, items: [...a.items, ...ids.map((id) => makeItem(id, 3, settings.defaultRest, null, '', splitSides(exMap[id])))] }))} />

      {(() => {
        const it = setMenu && active.items.find((x) => x.key === setMenu.key);
        const s = it?.sets.find((x) => x.id === setMenu.setId);
        if (!s) return null;
        const idx = it.sets.indexOf(s);
        const ex0 = exMap[it.exerciseId];
        const close = () => setSetMenu(null);
        return (
          <Sheet open onClose={close} full={false} title={`${exMap[it.exerciseId]?.name || '動作'} · ${s.isWarmup ? '熱身組' : s.kind === 'drop' ? '遞減組' : `第 ${setNumbers(it.sets)[idx]} 組${s.kind === 'failure' ? '（力竭）' : ''}${SIDE_LABEL[s.side] ? `（${SIDE_LABEL[s.side]}）` : ''}`}`}>
            <div className="lbl">組別</div>
            <div className="grid grid-cols-2 gap-2">
              <button id="kind-normal" className={cx('btn', !s.isWarmup && !s.kind ? 'btn-primary' : 'btn-ghost')} onClick={() => updSet(it.key, s.id, { isWarmup: false, kind: null })}>正式組</button>
              <button id="kind-warm" className={cx('btn', s.isWarmup ? 'bg-amber-400 text-black' : 'btn-ghost')} onClick={() => updSet(it.key, s.id, { isWarmup: true, kind: null, rpe: '' })}>W 熱身組</button>
              <button id="kind-drop" className={cx('btn', s.kind === 'drop' ? 'bg-sky-400 text-black' : 'btn-ghost')} onClick={() => updSet(it.key, s.id, { isWarmup: false, kind: 'drop' })}>D 遞減組</button>
              <button id="kind-failure" className={cx('btn', s.kind === 'failure' ? 'bg-red-400 text-black' : 'btn-ghost')} onClick={() => updSet(it.key, s.id, { isWarmup: false, kind: 'failure', rpe: '10' })}>F 力竭組</button>
            </div>
            <p className="text-[12px] text-muted mt-2">W 熱身組不計入訓練容量與 PR。D 遞減組：做完一組立刻減重繼續做，不算組號，也不影響加重建議。F 力竭組：做到一下都做不動，RPE 記為 10。</p>
            {!s.isWarmup && ex0?.trackingType !== 'time' && (
              <button id="add-drop" className="btn btn-ghost w-full mt-2 text-sky-400" onClick={() => {
                const w = num(s.weight) ?? (fillFor(it, idx)?.weight != null ? round1(toUnit(fillFor(it, idx).weight, unit)) : null);
                const dw = w ? String(round1(w * 0.8)) : '';
                updItem(it.key, (x) => { const a = [...x.sets]; let i = a.findIndex((y) => y.id === s.id) + 1; while (a[i]?.kind === 'drop') i++; a.splice(i, 0, { ...newSet(), kind: 'drop', weight: dw, side: s.side || null }); return { ...x, sets: a }; });
                close();
              }}><Plus size={16} /> 在後面加一組遞減組（重量 −20%）</button>
            )}
            {exMap[it.exerciseId]?.unilateral && (
              <>
                <div className="lbl mt-5">左右</div>
                <Segmented value={s.side || ''} onChange={(v) => updSet(it.key, s.id, { side: v || null })}
                  options={[{ value: '', label: '兩邊都做' }, { value: 'L', label: '只算左邊' }, { value: 'R', label: '只算右邊' }]} />
                {!s.side && (
                  <button id="split-lr" className="btn btn-ghost w-full mt-2" onClick={() => {
                    updItem(it.key, (x) => { const a = [...x.sets]; a.splice(a.findIndex((y) => y.id === s.id), 1, { ...s, id: uid('s'), side: 'L' }, { ...s, id: uid('s'), side: 'R' }); return { ...x, sets: a }; });
                    close();
                  }}>拆成左、右兩組（左右次數不同時用）</button>
                )}
                <p className="text-[12px] text-muted mt-2">「兩邊都做」的組，訓練量會算兩次。</p>
              </>
            )}
            {!s.isWarmup && (
              <>
                <div className="lbl mt-5">RPE 自覺強度 {s.rpe ? <span className="text-white">· {s.rpe}（{RPE_HINT[s.rpe]}）</span> : ''}</div>
                <div className="grid grid-cols-5 gap-2">
                  {RPE_VALUES.map((v) => (
                    <button key={v} onClick={() => updSet(it.key, s.id, { rpe: String(v) })}
                      className={cx('h-12 rounded-xl font-semibold tabular-nums border', String(v) === String(s.rpe) ? 'bg-white text-black border-white' : 'border-line bg-card')}>{v}</button>
                  ))}
                  <button className="h-12 rounded-xl border border-line bg-card text-muted text-[14px]" onClick={() => updSet(it.key, s.id, { rpe: '' })}>清除</button>
                </div>
                <p className="text-[12px] text-muted mt-2">10 = 力竭；9 = 還能做 1 下；8 = 還能做 2 下；7 = 還能做 3 下。</p>
              </>
            )}
            <div className="grid grid-cols-2 gap-2 mt-5 pb-2">
              <button className="btn btn-ghost text-red-400" disabled={it.sets.length <= 1} onClick={() => { updItem(it.key, (x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) })); close(); }}><Trash2 size={18} /> 刪除這組</button>
              <button className="btn btn-primary" onClick={close}>完成</button>
            </div>
          </Sheet>
        );
      })()}

      {noteFor && (() => {
        const it = active.items.find((x) => x.key === noteFor);
        if (!it) return null;
        return <NoteSheet ex={exMap[it.exerciseId]} note={it.note || ''} onClose={() => setNoteFor(null)}
          onSave={(fixed, now) => {
            const ex = exMap[it.exerciseId];
            if (ex && (ex.note || '') !== fixed) store.saveExercise({ ...ex, note: fixed || undefined });
            updItem(it.key, (x) => ({ ...x, note: now }));
          }} />;
      })()}

      <Sheet open={!!itemMenu} onClose={() => setItemMenu(null)} title={exMap[itemMenu?.exerciseId]?.name || '動作'} full={false}>
        <div className="space-y-2 pb-2">
          <button id="item-note" className="btn btn-ghost w-full justify-start" onClick={() => { const k = itemMenu.key; setItemMenu(null); setNoteFor(k); }}><StickyNote size={18} className="text-amber-300" /> 備註</button>
          {(() => {
            const cur = active.items.find((x) => x.key === itemMenu?.key), to = exMap[VARIANT[cur?.exerciseId]];
            if (!to) return null;
            const part = cur.sets.some((s) => s.completed) && cur.sets.some((s) => !s.completed);
            return (
              <button id="item-variant" className="btn btn-ghost w-full justify-start text-accent" onClick={() => {
                if (timer?.key === cur.key) setTimer(null);
                update((a) => ({ ...a, items: swapVariant(a.items, cur.key) })); setItemMenu(null);
                notify(part ? `剩下的組改成「${to.name}」，做完的保留` : `已改成「${to.name}」`);
              }}><Repeat size={18} /> <span className="truncate">{part ? `剩下的組改成${to.name}` : `改成${to.name}`}</span></button>
            );
          })()}
          <button className="btn btn-ghost w-full justify-start" onClick={() => { update((a) => { const i = a.items.findIndex((x) => x.key === itemMenu.key); if (i <= 0) return a; const it = [...a.items]; [it[i - 1], it[i]] = [it[i], it[i - 1]]; return { ...a, items: it }; }); setItemMenu(null); }}><ChevronUp size={18} /> 往上移</button>
          <button className="btn btn-ghost w-full justify-start" onClick={() => { update((a) => { const i = a.items.findIndex((x) => x.key === itemMenu.key); if (i < 0 || i >= a.items.length - 1) return a; const it = [...a.items]; [it[i + 1], it[i]] = [it[i], it[i + 1]]; return { ...a, items: it }; }); setItemMenu(null); }}><ChevronDown size={18} /> 往下移</button>
          {(() => {
            const i = active.items.findIndex((x) => x.key === itemMenu?.key);
            const cur = active.items[i], next = active.items[i + 1];
            if (!cur || !next) return null;
            return (
              <button className="btn btn-ghost w-full justify-start text-blue" onClick={() => { updItem(cur.key, (x) => ({ ...x, ssNext: !x.ssNext })); setItemMenu(null); }}>
                <Link2 size={18} /> <span className="truncate">{cur.ssNext ? '取消和下一個動作的超級組' : `和「${exMap[next.exerciseId]?.name || '下一個動作'}」組成超級組`}</span>
              </button>
            );
          })()}
          <button className="btn btn-ghost w-full justify-start text-red-400" onClick={() => {
            const k = itemMenu.key; setItemMenu(null);
            if (timer?.key === k) setTimer(null);
            update((a) => ({ ...a, items: a.items.filter((x) => x.key !== k) }));
          }}><Trash2 size={18} /> 從這次訓練移除</button>
        </div>
      </Sheet>
    </div>
  );
}

// 補登 / 編輯：修改日期、開始時間與總時長
function TimeSheet({ active, onClose, onSave }) {
  const { notify } = useDialog();
  const d0 = new Date(active.startedAt);
  const pad = (n) => String(n).padStart(2, '0');
  const today = ymd();
  const [date, setDate] = useState(ymd(d0));
  const [time, setTime] = useState(`${pad(d0.getHours())}:${pad(d0.getMinutes())}`);
  const [minutes, setMinutes] = useState(Math.max(1, Math.round((active.backfill?.durationSeconds || 0) / 60)));
  const save = () => {
    const [y, m, dd] = date.split('-').map(Number);
    const [h, mi] = (time || '00:00').split(':').map(Number);
    const t = new Date(y, m - 1, dd, h || 0, mi || 0).getTime();
    if (!(t > 0)) return notify('日期格式不正確', 'err');
    if (t > Date.now()) return notify('時間不能在未來', 'err');
    onSave(t, minutes * 60);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="日期與時間" full={false} action={<button className="btn btn-primary h-10 px-5" onClick={save}>確定</button>}>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="lbl">日期</span>
          <input id="wk-date" type="date" className="inp" value={date} max={today} onChange={(e) => setDate(e.target.value || date)} />
        </label>
        <label className="block"><span className="lbl">開始時間</span>
          <input id="wk-start" type="time" className="inp" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      <div className="card mt-3 px-4 py-3 flex items-center justify-between">
        <div className="text-[16px]">訓練總時間</div>
        <Stepper value={minutes} min={1} max={300} step={5} fmt={(v) => `${v} 分`} onChange={setMinutes} label="訓練分鐘" />
      </div>
      <div className="h-4" />
    </Sheet>
  );
}

// 動作備註：固定備註（存在動作上，每次都顯示）＋這次的備註（存在這次紀錄裡）
function NoteSheet({ ex, note, onSave, onClose }) {
  const [fixed, setFixed] = useState(ex?.note || '');
  const [now, setNow] = useState(note);
  const save = () => { onSave(fixed.trim(), now.trim()); onClose(); };
  return (
    <Sheet open onClose={onClose} title={`${ex?.name || '動作'} · 備註`} full={false} action={<button id="note-save" className="btn btn-primary h-10 px-5" onClick={save}>儲存</button>}>
      <label className="block"><span className="lbl">固定備註（每次做這個動作都會顯示）</span>
        <textarea id="note-fixed" className="inp text-left h-20 py-2 leading-relaxed" value={fixed} onChange={(e) => setFixed(e.target.value)} placeholder="例如：座椅調第 4 格、用繩索把手、握距比肩寬一個拳頭" />
      </label>
      <label className="block mt-4"><span className="lbl">這次的備註（只記在今天的紀錄）</span>
        <textarea id="note-now" className="inp text-left h-20 py-2 leading-relaxed" value={now} onChange={(e) => setNow(e.target.value)} placeholder="例如：左膝有點緊、最後一組有借力" />
      </label>
      <div className="h-4" />
    </Sheet>
  );
}
