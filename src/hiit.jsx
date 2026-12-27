import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Play, Pause, SkipForward, SkipBack, Plus, ChevronUp, ChevronDown, Timer, Check, Save, Music, VolumeX, Bell } from 'lucide-react';
import { useStore, useNow } from './store.jsx';
import { Sheet, Stepper, Chip, Segmented, Toggle, useDialog, cx } from './ui.jsx';
import { ExercisePicker } from './exercises.jsx';
import { VideoLink } from './video.jsx';
import { uid, ymd, fmtClock, fmtSec, fmtDur, unlockAudio, beep, chime, vibrate, setAudioSession, speak, unlockSpeech, stopSpeech, canSpeak } from './lib.js';
import { startMusic, stopMusic, setMusicPhase, setMusicVolume } from './music.js';

export const HIIT_EXERCISE_ID = 'hiit_interval';

export const HIIT_PRESETS = [
  { name: 'Tabata', work: 20, rest: 10, rounds: 8 },
  { name: '30 / 15', work: 30, rest: 15, rounds: 10 },
  { name: '40 / 20', work: 40, rest: 20, rounds: 8 },
  { name: '45 / 15', work: 45, rest: 15, rounds: 10 },
];

// ---------- 建立間歇序列 ----------
// interval: { type: 'prep'|'work'|'rest', secs, exerciseId, name, pos }
export function buildCustomIntervals(cfg, exMap) {
  const list = cfg.exercises?.length ? cfg.exercises : [null];
  const out = [];
  if (cfg.prep) out.push({ type: 'prep', secs: cfg.prep, exerciseId: null, name: '準備', pos: '' });
  for (let r = 1; r <= cfg.rounds; r++) {
    list.forEach((id, i) => {
      const name = id ? exMap[id]?.name || '動作' : '動作';
      const pos = `第 ${r} / ${cfg.rounds} 回合${list.length > 1 ? ` · ${i + 1} / ${list.length}` : ''}`;
      out.push({ type: 'work', secs: cfg.work, exerciseId: id, name, pos });
      const lastInRound = i === list.length - 1;
      const isLast = r === cfg.rounds && lastInRound;
      if (isLast) return;
      const secs = lastInRound && cfg.roundRest ? cfg.roundRest : cfg.rest;
      if (secs > 0) out.push({ type: 'rest', secs, exerciseId: null, name: lastInRound && cfg.roundRest ? '回合間休息' : '休息', pos });
    });
  }
  return out;
}

export function buildRoutineIntervals(routine, exMap, prep) {
  const out = [];
  if (prep) out.push({ type: 'prep', secs: prep, exerciseId: null, name: '準備', pos: '' });
  const items = routine.exercises.filter((x) => exMap[x.exerciseId]);
  items.forEach((x, i) => {
    const ex = exMap[x.exerciseId];
    for (let s = 1; s <= x.defaultSets; s++) {
      const pos = `${i + 1} / ${items.length}${x.defaultSets > 1 ? ` · 第 ${s} / ${x.defaultSets} 組` : ''}`;
      out.push({ type: 'work', secs: x.defaultDuration || 30, exerciseId: ex.id, name: ex.name, pos });
      const isLast = i === items.length - 1 && s === x.defaultSets;
      if (!isLast && x.defaultRestSeconds > 0) out.push({ type: 'rest', secs: x.defaultRestSeconds, exerciseId: null, name: '休息', pos });
    }
  });
  return out;
}

export const isTimedRoutine = (r, exMap) =>
  r.exercises.length > 0 && r.exercises.every((x) => exMap[x.exerciseId]?.trackingType === 'time');

export const newSession = (title, intervals) => ({
  id: uid('hiit'), title, intervals, idx: 0, running: false, endAt: 0,
  remain: intervals[0].secs * 1000, done: [], startedAt: Date.now(), finished: false,
});

const total = (ints) => ints.reduce((a, x) => a + x.secs, 0);

// 內建節拍用 'playback'（靜音模式也會響）；用自己的音樂 App 時用 'ambient'，提示音才能疊在音樂上
export const audioSessionFor = (music) => setAudioSession(music === 'beat' ? 'playback' : music === 'own' ? 'ambient' : 'auto');

const openMusicApp = (url) => { try { window.location.href = url; } catch {} };

// 30 秒提示：'every' = 動作每做滿 30 秒；'remain' = 動作剩 30 秒
export const cue30At = (mode, secs, remain) => {
  if (mode === 'every') { const el = secs - remain; return el > 0 && el % 30 === 0 && remain > 3; }
  if (mode === 'remain') return remain === 30 && secs > 35;
  return false;
};

// ---------- 語音內容 ----------
const named = (x) => x && x.name && x.name !== '動作';
// 括號內容不唸，但標左右邊的要唸（「（右手）」「（左/單邊）」），不然兩邊聽起來一樣
const spoken = (n) => n.replace(/\s*[（(]([^）)]*)[）)]/g, (_, t) => {
  if (!/^(左|右)/.test(t) || /^左右/.test(t)) return '';
  const side = t.split('/')[0];
  return `，${side.length === 1 ? `${side}邊` : side}`;
}).trim() || n;
const secText = (s) => (s >= 60 && s % 60 === 0 ? `${s / 60} 分鐘` : s > 60 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${s} 秒`);
export function voiceLine(ints, i) {
  const x = ints[i];
  if (!x) return '完成，辛苦了';
  const nextWork = ints.slice(i + 1).find((y) => y.type === 'work');
  const isLastWork = x.type === 'work' && !nextWork && ints.slice(0, i).some((y) => y.type === 'work');
  if (x.type === 'work') return `${isLastWork ? (named(x) ? '最後一個，' : '最後一組，') : ''}${named(x) ? spoken(x.name) : '開始'}，${secText(x.secs)}`;
  if (x.type === 'prep') return named(nextWork) ? `準備，第一個是${spoken(nextWork.name)}` : '準備';
  return named(nextWork) ? `休息 ${secText(x.secs)}，下一個是${spoken(nextWork.name)}` : `休息 ${secText(x.secs)}`;
}

// ---------- 音樂與 30 秒提示選項（設定畫面與播放畫面共用） ----------
export function AudioOptions({ value, onChange }) {
  const music = value.music || 'off';
  return (
    <div className="space-y-4">
      <div>
        <div className="text-[13px] font-semibold text-muted mb-2">背景音樂</div>
        <Segmented value={music} onChange={(v) => { audioSessionFor(v); unlockAudio(); onChange({ music: v }); }}
          options={[{ value: 'off', label: '不要' }, { value: 'beat', label: '內建節拍' }, { value: 'own', label: '我的音樂 App' }]} />
        {music === 'beat' && (
          <div className="mt-3">
            <div className="flex items-center justify-between">
              <div className="text-[15px]">音樂音量</div>
              <Stepper value={Math.round((value.musicVol ?? 0.5) * 100)} min={10} max={100} step={10} fmt={(v) => `${v}%`}
                onChange={(v) => onChange({ musicVol: v / 100 })} label="音樂音量" />
            </div>
            <p className="text-[13px] text-muted mt-2">124 BPM 電子節拍，App 內即時合成。動作時節奏全開，休息時自動變輕；提示音響起時音樂會自動壓低。用內建節拍時，iPhone 開著靜音模式也會出聲。</p>
          </div>
        )}
        {music === 'own' && (
          <div className="mt-3">
            <div className="grid grid-cols-2 gap-2">
              <button id="open-spotify" className="btn btn-ghost h-11" onClick={() => openMusicApp('spotify:')}>開啟 Spotify</button>
              <button id="open-apple-music" className="btn btn-ghost h-11" onClick={() => openMusicApp('music://')}>開啟 Apple Music</button>
            </div>
            <p className="text-[13px] text-muted mt-2">先在音樂 App 按播放，再回到 FitLog 開始計時；提示音會疊在你的音樂上。計時中 FitLog 要留在畫面上（螢幕會保持亮著），切到別的 App 時聽不到提示音。iPhone 開著靜音模式時網頁提示音不會響。</p>
          </div>
        )}
      </div>
      {canSpeak() && (
        <div className="-my-2">
          <Toggle checked={value.voice !== false} onChange={(v) => { onChange({ voice: v }); if (v) speak('語音提示已開啟，下一個是棒式'); else stopSpeech(); }}
            label="語音提示" hint="唸出動作名稱；休息時預告下一個動作；30 秒提示也會用講的" />
        </div>
      )}
      <div>
        <div className="text-[13px] font-semibold text-muted mb-2">30 秒提示音</div>
        <Segmented value={value.cue30 || 'off'} onChange={(v) => onChange({ cue30: v })}
          options={[{ value: 'off', label: '關' }, { value: 'every', label: '每 30 秒' }, { value: 'remain', label: '剩 30 秒' }]} />
        <div className="flex items-center gap-2 mt-2">
          <p className="flex-1 text-[13px] text-muted">{value.cue30 === 'remain' ? '動作超過 35 秒時，剩 30 秒響兩聲。' : value.cue30 === 'every' ? '動作每做滿 30 秒響兩聲（例如 60 秒的棒式在 30 秒響）。' : '只在換段與最後 3 秒倒數時響。'}</p>
          <button id="cue30-test" className="btn btn-ghost h-9 px-3 text-[13px]" onClick={() => chime()}><Bell size={15} /> 試聽</button>
        </div>
      </div>
    </div>
  );
}

// ================= 設定畫面 =================
export function HiitSetup({ open, onClose }) {
  const { settings, setSettings, exercises, setHiit, hiit } = useStore();
  const { confirm } = useDialog();
  const exMap = useMemo(() => Object.fromEntries(exercises.map((e) => [e.id, e])), [exercises]);
  const [cfg, setCfg] = useState(settings.hiit);
  const [was, setWas] = useState(false);
  const [picking, setPicking] = useState(false);
  if (open !== was) { setWas(open); if (open) setCfg({ ...settings.hiit, exercises: (settings.hiit.exercises || []).filter((id) => exMap[id]) }); }
  const set = (k) => (v) => setCfg((c) => ({ ...c, [k]: v }));
  const ints = buildCustomIntervals(cfg, exMap);
  const move = (i, d) => setCfg((c) => { const a = [...c.exercises]; const j = i + d; if (j < 0 || j >= a.length) return c; [a[i], a[j]] = [a[j], a[i]]; return { ...c, exercises: a }; });

  const start = async () => {
    audioSessionFor(cfg.music);
    unlockAudio();
    if (cfg.voice !== false) unlockSpeech();
    if (hiit && !hiit.finished && !(await confirm({ title: '已有進行中的計時', message: '要放棄目前的計時並重新開始嗎？', danger: true, okText: '重新開始' }))) return;
    setSettings({ hiit: cfg });
    const title = `HIIT ${cfg.work}/${cfg.rest} × ${cfg.rounds}`;
    setHiit({ ...newSession(title, ints), running: true, endAt: Date.now() + ints[0].secs * 1000 });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="HIIT／循環計時器">
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {HIIT_PRESETS.map((p) => (
          <Chip key={p.name} active={cfg.work === p.work && cfg.rest === p.rest && cfg.rounds === p.rounds}
            onClick={() => setCfg((c) => ({ ...c, work: p.work, rest: p.rest, rounds: p.rounds }))}>{p.name}</Chip>
        ))}
      </div>

      <div className="card mt-4 divide-y divide-line">
        <Row label="動作秒數" hint="每個動作做多久"><Stepper value={cfg.work} min={5} max={600} step={5} fmt={fmtSec} onChange={set('work')} label="動作秒數" /></Row>
        <Row label="休息秒數" hint="動作之間"><Stepper value={cfg.rest} min={0} max={300} step={5} fmt={fmtSec} onChange={set('rest')} label="休息秒數" /></Row>
        <Row label="回合數"><Stepper value={cfg.rounds} min={1} max={50} onChange={set('rounds')} label="回合數" /></Row>
        <Row label="回合間休息" hint="0 = 與一般休息相同"><Stepper value={cfg.roundRest} min={0} max={600} step={15} fmt={(v) => (v ? fmtSec(v) : '同上')} onChange={set('roundRest')} label="回合間休息" /></Row>
        <Row label="準備倒數"><Stepper value={cfg.prep} min={0} max={30} step={5} fmt={(v) => (v ? fmtSec(v) : '無')} onChange={set('prep')} label="準備倒數" /></Row>
      </div>

      <div className="flex items-end justify-between mt-5 mb-2 px-1">
        <div className="text-[13px] font-semibold text-muted">動作清單（選填，每回合依序輪流）</div>
      </div>
      <div className="space-y-2">
        {cfg.exercises.map((id, i) => (
          <div key={id + i} className="card flex items-center gap-2 p-2 pl-3">
            <span className="text-muted tabular-nums w-5">{i + 1}</span>
            <span className="flex-1 truncate font-medium">{exMap[id]?.name}</span>
            <button className="icon-btn text-muted disabled:opacity-20" disabled={!i} onClick={() => move(i, -1)} aria-label="上移"><ChevronUp size={18} /></button>
            <button className="icon-btn text-muted disabled:opacity-20" disabled={i === cfg.exercises.length - 1} onClick={() => move(i, 1)} aria-label="下移"><ChevronDown size={18} /></button>
            <button className="icon-btn text-muted" onClick={() => setCfg((c) => ({ ...c, exercises: c.exercises.filter((_, j) => j !== i) }))} aria-label="移除"><X size={18} /></button>
          </div>
        ))}
        <button className="btn btn-ghost w-full text-accent" onClick={() => setPicking(true)}><Plus size={18} /> 加入動作</button>
        {!cfg.exercises.length && <p className="text-[13px] text-muted px-1">不選動作就是單純的間歇計時，畫面只顯示「動作 / 休息」。</p>}
      </div>

      <div className="card p-4 mt-5" id="hiit-audio">
        <AudioOptions value={cfg} onChange={(v) => setCfg((c) => ({ ...c, ...v }))} />
      </div>

      <div className="card p-4 mt-5 flex items-center gap-3">
        <div className="flex-1">
          <div className="text-[12px] text-muted">總時間</div>
          <div className="font-display text-3xl font-bold tabular-nums">{fmtClock(total(ints))}</div>
        </div>
        <div className="text-right text-[13px] text-muted">{ints.filter((x) => x.type === 'work').length} 個動作區段</div>
      </div>
      <button className="btn btn-primary w-full h-14 mt-3 text-[17px]" onClick={start}><Play size={20} fill="currentColor" /> 開始</button>
      <div className="h-6" />
      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={(ids) => setCfg((c) => ({ ...c, exercises: [...c.exercises, ...ids] }))} />
    </Sheet>
  );
}

const Row = ({ label, hint, children }) => (
  <div className="flex items-center justify-between gap-3 px-4 py-3">
    <div><div className="text-[16px]">{label}</div>{hint && <div className="text-[12px] text-muted">{hint}</div>}</div>
    {children}
  </div>
);

// ================= 播放畫面 =================
const PHASE = {
  prep: { label: '準備', bg: 'bg-[#1a1405]', ring: '#F59E0B', text: 'text-amber-400' },
  work: { label: '動作', bg: 'bg-accent', ring: '#0A0A0A', text: 'text-black' },
  rest: { label: '休息', bg: 'bg-[#07142b]', ring: '#3B82F6', text: 'text-blue' },
};

export function HiitPlayer() {
  const { hiit: p, setHiit, exercises, settings, setSettings, addLog, logs, autoBackup } = useStore();
  const { confirm, notify } = useDialog();
  const now = useNow(p.running && !p.finished, 200);
  const tickRef = useRef('');
  const cueRef = useRef('');
  const [audioOpen, setAudioOpen] = useState(false);
  const hs = settings.hiit || {};
  const setHs = (v) => setSettings({ hiit: { ...settings.hiit, ...v } });
  const ints = p.intervals;
  const cur = ints[p.idx];
  const remainMs = p.finished ? 0 : p.running ? Math.max(0, p.endAt - now) : p.remain;
  const curElapsed = cur.secs - remainMs / 1000;
  const doneSecs = p.done.reduce((a, x, i) => a + (ints[i]?.type === 'prep' ? 0 : x || 0), 0);
  const prepSecs = p.done.reduce((a, x, i) => a + (ints[i]?.type === 'prep' ? x || 0 : 0), 0);
  const elapsedTotal = doneSecs + prepSecs + (p.finished ? 0 : curElapsed);
  const leftTotal = p.finished ? 0 : remainMs / 1000 + total(ints.slice(p.idx + 1));
  const next = ints.slice(p.idx + 1).find((x) => x.type === 'work');
  const workCount = ints.filter((x) => x.type === 'work').length;
  const workDone = ints.filter((x, i) => x.type === 'work' && p.done[i] > 0).length;

  // 螢幕常亮
  useEffect(() => {
    let lock;
    const req = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
    req();
    const onVis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); try { lock?.release(); } catch {} };
  }, []);

  // 背景音樂：計時進行中才播，暫停、結束或離開就停
  const musicOn = hs.music === 'beat' && p.running && !p.finished;
  useEffect(() => { audioSessionFor(hs.music); }, [hs.music]);
  useEffect(() => () => { stopMusic(); stopSpeech(); setAudioSession('auto'); }, []);
  // 剛按開始進來：唸出第一段
  useEffect(() => { if (p.running && !p.finished && curElapsed < 1) say(p.idx); }, []); // eslint-disable-line
  useEffect(() => { if (musicOn) startMusic(cur.type, hs.musicVol ?? 0.5); else stopMusic(); }, [musicOn]); // eslint-disable-line
  useEffect(() => { setMusicPhase(cur.type); }, [cur.type]);
  useEffect(() => { setMusicVolume(hs.musicVol ?? 0.5); }, [hs.musicVol]);

  const say = (i) => { if (hs.voice !== false) speak(voiceLine(ints, i), 600); };
  const cue = (type, i) => {
    if (i !== undefined || type === 'end') say(type === 'end' ? -1 : i);
    if (type === 'work') { if (settings.sound) beep(1, 1175, 0.5); if (settings.vibrate) vibrate(400); }
    else if (type === 'rest') { if (settings.sound) beep(2, 660, 0.16); if (settings.vibrate) vibrate([150, 80, 150]); }
    else if (type === 'end') { if (settings.sound) beep(4, 988, 0.2); if (settings.vibrate) vibrate([300, 120, 300, 120, 600]); }
  };

  // 時間推進（背景回來時會一次補上經過的區段）
  useEffect(() => {
    if (!p.running || p.finished) return;
    const t = Date.now();
    if (t < p.endAt) {
      const n = Math.ceil((p.endAt - t) / 1000);
      const k = `${p.idx}-${n}`;
      if (n <= 3 && n > 0 && tickRef.current !== k) { tickRef.current = k; if (settings.sound) beep(1, 660, 0.08); }
      if (ints[p.idx].type === 'work' && cueRef.current !== k && cue30At(hs.cue30, ints[p.idx].secs, n)) {
        cueRef.current = k;
        if (settings.sound) chime();
        if (settings.vibrate) vibrate([120, 60, 120]);
        if (hs.voice !== false) speak(hs.cue30 === 'remain' ? '剩 30 秒' : `${ints[p.idx].secs - n} 秒`, 500);
      }
      return;
    }
    let idx = p.idx, endAt = p.endAt;
    const done = [...p.done];
    while (idx < ints.length && t >= endAt) {
      done[idx] = ints[idx].secs;
      idx++;
      if (idx < ints.length) endAt += ints[idx].secs * 1000;
    }
    if (idx >= ints.length) {
      cue('end');
      setHiit({ ...p, idx: ints.length - 1, done, running: false, finished: true, remain: 0 });
    } else {
      if (t - p.endAt < 3000) cue(ints[idx].type, idx);
      setHiit({ ...p, idx, endAt, done });
    }
  }, [now]); // eslint-disable-line

  const toggle = () => {
    unlockAudio();
    if (p.running) setHiit({ ...p, running: false, remain: Math.max(0, p.endAt - Date.now()) });
    else { setHiit({ ...p, running: true, endAt: Date.now() + p.remain }); if (curElapsed < 0.3) cue(cur.type, p.idx); }
  };
  const goto = (idx, done) => {
    if (idx >= ints.length) { cue('end'); return setHiit({ ...p, done, idx: ints.length - 1, running: false, finished: true, remain: 0 }); }
    const ms = ints[idx].secs * 1000;
    if (p.running) cue(ints[idx].type, idx);
    setHiit({ ...p, idx, done, endAt: Date.now() + ms, remain: ms });
  };
  const skip = () => {
    unlockAudio();
    const done = [...p.done];
    done[p.idx] = cur.type === 'work' ? Math.round(curElapsed) : cur.secs;
    goto(p.idx + 1, done);
  };
  const back = () => {
    unlockAudio();
    const done = [...p.done];
    if (curElapsed > 2 || p.idx === 0) { done[p.idx] = 0; return goto(p.idx, done); }
    done[p.idx] = 0; done[p.idx - 1] = 0;
    goto(p.idx - 1, done);
  };
  const stop = () => {
    const done = [...p.done];
    if (cur.type === 'work' && curElapsed >= 1) done[p.idx] = Math.round(curElapsed);
    setHiit({ ...p, done, running: false, finished: true, early: true, remain: remainMs });
  };
  const resume = () => {
    const done = [...p.done]; done[p.idx] = 0;
    setHiit({ ...p, done, finished: false, early: false, running: false });
  };

  const save = () => {
    const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));
    const recs = [];
    ints.forEach((x, i) => {
      if (x.type !== 'work' || !(p.done[i] > 0)) return;
      const id = x.exerciseId && exMap[x.exerciseId] ? x.exerciseId : HIIT_EXERCISE_ID;
      let r = recs.find((y) => y.exerciseId === id);
      if (!r) { r = { exerciseId: id, exerciseName: exMap[id]?.name || '間歇訓練（HIIT）', trackingType: 'time', sets: [] }; recs.push(r); }
      r.sets.push({ setNumber: r.sets.length + 1, weight: null, reps: null, duration: Math.round(p.done[i]), isWarmup: false, completed: true });
    });
    if (!recs.length) { notify('還沒有完成任何動作區段', 'err'); return; }
    const log = { id: uid('log'), date: ymd(new Date(p.startedAt)), startedAt: p.startedAt, routineName: p.title, durationSeconds: Math.round(doneSecs), records: recs, mode: 'hiit' };
    addLog(log);
    setHiit(null);
    autoBackup([log, ...logs]);
    notify(`已儲存：${fmtDur(doneSecs)} · ${workDone} 個動作區段`);
  };
  const discard = async () => {
    if (await confirm({ title: '不儲存就離開？', message: '這次計時不會留下紀錄。', danger: true, okText: '不儲存' })) setHiit(null);
  };

  // ---------- 完成 / 結束畫面 ----------
  if (p.finished) {
    return (
      <div className="fixed inset-0 z-50 bg-bg flex flex-col pt-safe pb-safe-3 px-5">
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <div className={cx('w-20 h-20 rounded-full flex items-center justify-center', p.early ? 'bg-card2 text-white' : 'bg-accent text-black')}>
            {p.early ? <Timer size={38} /> : <Check size={42} strokeWidth={3} />}
          </div>
          <h2 className="text-3xl font-bold mt-5">{p.early ? '計時已暫停' : '全部完成！'}</h2>
          <div className="text-muted mt-1">{p.title}</div>
          <div className="grid grid-cols-2 gap-3 mt-8 w-full max-w-sm">
            <div className="card p-4"><div className="text-[12px] text-muted">訓練時間</div><div className="font-display text-3xl font-bold tabular-nums">{fmtClock(doneSecs)}</div></div>
            <div className="card p-4"><div className="text-[12px] text-muted">完成區段</div><div className="font-display text-3xl font-bold tabular-nums">{workDone}<span className="text-base text-muted"> / {workCount}</span></div></div>
          </div>
        </div>
        <div className="space-y-3 max-w-sm w-full mx-auto">
          <button className="btn btn-primary w-full h-14 text-[17px]" onClick={save}><Save size={20} /> 儲存到歷史紀錄</button>
          {p.early && <button className="btn btn-ghost w-full h-12" onClick={resume}><Play size={18} /> 回去繼續</button>}
          <button className="btn w-full h-12 text-red-400" onClick={discard}>不儲存</button>
        </div>
      </div>
    );
  }

  const ph = PHASE[cur.type];
  const onWork = cur.type === 'work';
  // 示範影片：動作時看現在這個，準備／休息時看下一個；打開影片會先暫停計時
  const demo = exercises.find((e) => e.id === (onWork ? cur : next)?.exerciseId);
  const frac = cur.secs ? remainMs / 1000 / cur.secs : 0;
  const R = 46, C = 2 * Math.PI * R;
  const big = Math.ceil(remainMs / 1000);

  return (
    <div onPointerDown={unlockAudio} className={cx('fixed inset-0 z-50 flex flex-col pt-safe pb-safe-3 transition-colors duration-300', ph.bg, onWork ? 'text-black' : 'text-white')}>
      <div className="flex items-center gap-2 px-3 h-16">
        <button className={cx('icon-btn', onWork ? 'active:bg-black/10' : '')} onClick={stop} aria-label="結束計時"><X size={26} /></button>
        <div className="flex-1 min-w-0 text-center">
          <div className={cx('text-[13px] truncate', onWork ? 'text-black/70' : 'text-muted')}>{p.title}</div>
          <div className="text-[14px] font-semibold tabular-nums">已進行 {fmtClock(elapsedTotal)} · 剩 {fmtClock(leftTotal)}</div>
        </div>
        <button id="hiit-audio-open" className={cx('icon-btn', onWork ? 'active:bg-black/10' : '')} onClick={() => setAudioOpen(true)} aria-label="音樂與提示音">
          {hs.music === 'off' ? <VolumeX size={24} /> : <Music size={24} />}
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-5 min-h-0">
        <div className={cx('text-[15px] font-bold tracking-wide', ph.text)}>{ph.label}{cur.pos ? ` · ${cur.pos}` : ''}</div>
        <div className="text-[clamp(26px,7.5vw,40px)] font-bold text-center leading-tight mt-1 max-w-full">{cur.type === 'rest' && next ? '休息一下' : cur.name}</div>
        {demo && <VideoLink ex={demo} onOpen={() => p.running && toggle()} className={cx('mt-2', onWork ? 'bg-black/10 text-black' : 'bg-white/10 text-white')} />}
        <div className="relative w-[min(78vw,46vh,380px)] aspect-square mt-4">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" stroke={onWork ? 'rgba(0,0,0,.15)' : 'rgba(255,255,255,.08)'} strokeWidth="5" />
            <circle cx="50" cy="50" r={R} fill="none" stroke={ph.ring} strokeWidth="5" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: p.running ? 'stroke-dashoffset .2s linear' : 'none' }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="font-display font-bold tabular-nums leading-none text-[min(30vw,20vh,150px)]">{big >= 60 ? fmtClock(big) : big}</div>
            {!p.running && <div className={cx('text-[15px] font-semibold mt-1', onWork ? 'text-black/70' : 'text-muted')}>已暫停</div>}
          </div>
        </div>
        <div className={cx('mt-5 text-[15px] text-center min-h-[1.5em]', onWork ? 'text-black/75' : 'text-muted')}>
          {next ? <>下一個：<b className={onWork ? 'text-black' : 'text-white'}>{next.name}</b>{next.pos ? `（${next.pos}）` : ''}</> : '最後一個區段，撐住！'}
        </div>
      </div>

      <div className="px-5">
        <div className={cx('h-1.5 rounded-full overflow-hidden mb-5', onWork ? 'bg-black/15' : 'bg-white/10')}>
          <div className={cx('h-full rounded-full', onWork ? 'bg-black' : 'bg-accent')} style={{ width: `${(elapsedTotal / Math.max(1, elapsedTotal + leftTotal)) * 100}%` }} />
        </div>
        <div className="flex items-center justify-center gap-6">
          <button className={cx('w-16 h-16 rounded-full flex items-center justify-center', onWork ? 'bg-black/10' : 'bg-white/10')} onClick={back} aria-label="上一段 / 重來"><SkipBack size={26} fill="currentColor" /></button>
          <button className={cx('w-24 h-24 rounded-full flex items-center justify-center shadow-xl', onWork ? 'bg-black text-accent' : 'bg-accent text-black')} onClick={toggle} aria-label={p.running ? '暫停' : '開始'}>
            {p.running ? <Pause size={40} fill="currentColor" /> : <Play size={40} fill="currentColor" className="ml-1" />}
          </button>
          <button className={cx('w-16 h-16 rounded-full flex items-center justify-center', onWork ? 'bg-black/10' : 'bg-white/10')} onClick={skip} aria-label="跳到下一段"><SkipForward size={26} fill="currentColor" /></button>
        </div>
      </div>
      <div className="text-white">
        <Sheet open={audioOpen} onClose={() => setAudioOpen(false)} title="音樂與提示音" full={false}>
          <AudioOptions value={hs} onChange={setHs} />
          <div className="h-4" />
        </Sheet>
      </div>
    </div>
  );
}

