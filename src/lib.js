// ---------- 通用工具 ----------
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const pad = (n) => String(n).padStart(2, '0');
// 本地日期 YYYY-MM-DD（不用 toISOString，避免時區跑掉）
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const hm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export const fmtClock = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};
export const fmtDur = (sec) => {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (h) return `${h} 小時 ${m} 分`;
  if (sec < 60) return `${sec} 秒`;
  return `${m} 分鐘`;
};
export const fmtSec = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s}s`);

// ---------- 單位 ----------
const LB = 0.45359237;
export const toUnit = (kg, unit) => (kg == null ? null : unit === 'lb' ? kg / LB : kg);
export const fromUnit = (v, unit) => (v == null ? null : unit === 'lb' ? v * LB : v);
export const round1 = (n) => Math.round(n * 10) / 10;
export const fmtW = (kg, unit) => (kg == null ? '' : String(round1(toUnit(kg, unit))));

export const num = (v) => {
  if (v === '' || v == null) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// 一組的文字摘要
export const setText = (s, type, unit, { rpe = true } = {}) => {
  let t;
  if (type === 'time') t = fmtSec(s.duration || 0);
  else if (s.weight) t = `${fmtW(s.weight, unit)}${unit} × ${s.reps ?? 0}`;
  else t = `${s.reps ?? 0} 下`;
  return `${s.isWarmup ? 'W ' : ''}${t}${rpe && s.rpe ? ` @${s.rpe}` : ''}`;
};
export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
export const RPE_HINT = { 6: '還能做 4 下以上', 6.5: '還能做 3~4 下', 7: '還能做 3 下', 7.5: '還能做 2~3 下', 8: '還能做 2 下', 8.5: '還能做 1~2 下', 9: '還能做 1 下', 9.5: '也許還能 1 下', 10: '力竭，一下都不行' };

export const logVolume = (log) =>
  log.records.reduce((t, r) => t + r.sets.reduce((a, s) => a + (s.isWarmup ? 0 : (s.weight || 0) * (s.reps || 0)), 0), 0);

export const CATEGORIES = ['重訓', '徒手', '核心', '伸展', '有氧'];
export const CAT_COLOR = {
  重訓: 'text-accent border-accent/40 bg-accent/10',
  徒手: 'text-blue border-blue/40 bg-blue/10',
  核心: 'text-amber-400 border-amber-400/40 bg-amber-400/10',
  伸展: 'text-pink-400 border-pink-400/40 bg-pink-400/10',
  有氧: 'text-orange-400 border-orange-400/40 bg-orange-400/10',
};

// ---------- 提醒音效 / 震動 ----------
let ctx;
export const unlockAudio = () => {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {}
};
export const beep = (times = 3, freq = 880, len = 0.18) => {
  try {
    unlockAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = freq;
      const st = t0 + i * (len + 0.12);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.25, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + len);
      o.connect(g).connect(ctx.destination);
      o.start(st); o.stop(st + len + 0.02);
    }
  } catch {}
};
export const vibrate = (p) => { try { navigator.vibrate?.(p); } catch {} };
export const alertDone = (settings) => {
  if (settings.sound) beep(3, 988);
  if (settings.vibrate) vibrate([250, 120, 250, 120, 400]);
};
export const tick = (settings) => { if (settings.sound) beep(1, 660, 0.08); };

// ---------- PR / 進步統計 ----------
export const e1rm = (w, r) => (w && r ? (r === 1 ? w : w * (1 + Math.min(r, 15) / 30)) : 0);

// 單一動作每次訓練的摘要（舊 → 新）
export function exerciseSessions(logs, exId) {
  const out = [];
  for (let i = logs.length - 1; i >= 0; i--) {
    const l = logs[i];
    const r = l.records.find((x) => x.exerciseId === exId);
    if (!r) continue;
    const sets = r.sets.filter((s) => !s.isWarmup);
    if (!sets.length) continue;
    let best = null;
    sets.forEach((s) => { if (!best || (s.weight || 0) > (best.weight || 0) || ((s.weight || 0) === (best.weight || 0) && (s.reps || 0) > (best.reps || 0))) best = s; });
    out.push({
      x: l.startedAt, log: l, record: r, best,
      maxW: Math.max(0, ...sets.map((s) => s.weight || 0)),
      e1rm: Math.max(0, ...sets.map((s) => e1rm(s.weight, s.reps))),
      volume: sets.reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0),
      maxReps: Math.max(0, ...sets.map((s) => s.reps || 0)),
      totalReps: sets.reduce((a, s) => a + (s.reps || 0), 0),
      maxDur: Math.max(0, ...sets.map((s) => s.duration || 0)),
      totalDur: sets.reduce((a, s) => a + (s.duration || 0), 0),
      rpe: (() => { const r = sets.filter((s) => s.rpe); return r.length ? r.reduce((a, s) => a + s.rpe, 0) / r.length : null; })(),
    });
  }
  return out;
}

// 每個動作目前的最佳成績（用於訓練中即時判斷 PR）
export function bestByExercise(logs) {
  const m = {};
  logs.forEach((l) => l.records.forEach((r) => r.sets.forEach((s) => {
    if (s.isWarmup) return;
    const b = (m[r.exerciseId] = m[r.exerciseId] || { w: 0, e: 0, reps: 0, dur: 0 });
    b.w = Math.max(b.w, s.weight || 0);
    b.e = Math.max(b.e, e1rm(s.weight, s.reps));
    b.reps = Math.max(b.reps, s.reps || 0);
    b.dur = Math.max(b.dur, s.duration || 0);
  })));
  return m;
}
