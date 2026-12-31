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

// 組別：W 熱身組、D 遞減組、F 力竭組（沒有標記就是一般正式組）
export const SET_KINDS = { drop: { letter: 'D', label: '遞減組', color: 'text-sky-400' }, failure: { letter: 'F', label: '力竭組', color: 'text-red-400' } };
export const setLetter = (s) => (s.isWarmup ? 'W' : SET_KINDS[s.kind]?.letter || null);
export const setLetterColor = (s) => (s.isWarmup ? 'text-amber-400' : SET_KINDS[s.kind]?.color || '');
// 對照上次的組時用：熱身對熱身、遞減對遞減，其他（含力竭）對一般組
export const setGroup = (s) => (s.isWarmup ? 'w' : s.kind === 'drop' ? 'd' : 'n');
// 力竭組沒填 RPE 時視為 10
export const setRpe = (s) => s.rpe || (s.kind === 'failure' ? 10 : null);

// 一組的文字摘要
export const setText = (s, type, unit, { rpe = true } = {}) => {
  let t;
  if (type === 'time') t = fmtSec(s.duration || 0);
  else if (s.weight) t = `${fmtW(s.weight, unit)}${unit} × ${s.reps ?? 0}`;
  else t = `${s.reps ?? 0} 下`;
  return `${setLetter(s) ? `${setLetter(s)} ` : ''}${SIDE_LABEL[s.side] ? `${SIDE_LABEL[s.side]} ` : ''}${t}${rpe && s.rpe ? ` @${s.rpe}` : ''}`;
};
export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
export const RPE_HINT = { 6: '還能做 4 下以上', 6.5: '還能做 3~4 下', 7: '還能做 3 下', 7.5: '還能做 2~3 下', 8: '還能做 2 下', 8.5: '還能做 1~2 下', 9: '還能做 1 下', 9.5: '也許還能 1 下', 10: '力竭，一下都不行' };

// 單側動作：沒標左右的組代表兩邊各做一次，訓練量 ×2；標了「左」或「右」的組只算一邊
export const SIDE_LABEL = { L: '左', R: '右' };
// 輔助動作（輔助引體向上機）記的是機器幫忙的重量，不算訓練容量
export const setVolume = (r, s) => (s.isWarmup || r.assisted ? 0 : (s.weight || 0) * (s.reps || 0) * (r.unilateral && !s.side ? 2 : 1));
export const recordVolume = (r) => r.sets.reduce((a, s) => a + setVolume(r, s), 0);
export const logVolume = (log) => log.records.reduce((t, r) => t + recordVolume(r), 0);

// 幾「組」：分左右記的動作，緊接在左邊後面的右邊和左邊算同一組
export const countSets = (sets) => sets.filter((x, i) => !(x.side === 'R' && sets[i - 1]?.side === 'L')).length;

// 組號：熱身組不編號；連續的「左、右」兩組共用同一個號碼
export const setNumbers = (sets) => {
  let n = 0, open = null;
  return sets.map((s) => {
    if (s.isWarmup || s.kind === 'drop') return null;
    if (s.side && open && open !== s.side) { open = null; return n; }
    n += 1; open = s.side || null;
    return n;
  });
};

// ---------- 器材與加重幅度 ----------
export const EQUIPMENT = [
  { value: 'barbell', label: '槓鈴', step: 5 },
  { value: 'dumbbell', label: '啞鈴', step: 2 },
  { value: 'machine', label: '器械／滑輪', step: 5 },
  { value: 'bodyweight', label: '徒手', step: 0 },
  { value: 'band', label: '彈力帶', step: 0 },
  { value: 'other', label: '其他', step: 2.5 },
];
export const guessEquipment = (name = '') =>
  /彈力帶|彈力繩/.test(name) ? 'band' : /槓鈴/.test(name) ? 'barbell' : /啞鈴/.test(name) ? 'dumbbell'
    : /滑輪|器械|機|划船|下拉|face pull/i.test(name) ? 'machine'
    : /徒手|引體|伏地|平板|棒式/.test(name) ? 'bodyweight' : 'other';
export const exEquip = (ex) => ex?.equipment || guessEquipment(ex?.name);
// 徒手、彈力帶這類不能加公斤的器材：進步改成加次數，也不產生熱身組
export const isNoLoad = (eq) => EQUIPMENT.find((e) => e.value === eq)?.step === 0;
export const exStep = (ex) => ex?.step ?? (ex?.assisted && exEquip(ex) === 'bodyweight' ? 5 : EQUIPMENT.find((e) => e.value === exEquip(ex))?.step ?? 2.5);
// 輔助減到下一個整數格：30 → 25；不在格子上的 32.5 → 30
const nextDown = (w, step) => Math.max(0, Math.round(Math.floor((w - 1e-6) / step) * step * 100) / 100);
// 加重到下一個整數格：80 → 85；不在格子上的 82.5 → 85（而不是 87.5）
const nextUp = (w, step) => Math.round(Math.ceil((w + 1e-6) / step) * step * 100) / 100;
const roundTo = (v, step) => Math.round((step > 0 ? Math.round(v / step) * step : v) * 100) / 100;
// 狀態差選了減量：重量降約 10%，再對齊加重單位（徒手的單位是 0，就不對齊）；輔助動作改成多一格輔助
export const reducedW = (w, step, assisted) => {
  if (assisted) return Math.round((step > 0 ? w + step : w * 1.1) * 100) / 100;
  const r = Math.max(0, roundTo(w * 0.9, step));
  // 輕的重量降 10% 再對齊會回到原重（例如啞鈴 10 kg → 9 → 10）：改成往下一格（10 → 8）；
  // 再往下會變 0 就維持原重；不管怎樣都不會比原本重（例如 3 kg、每格 5 不會變 5）
  if (step > 0 && r >= w - 1e-6) { const d = nextDown(w, step); return d > 0 ? d : Math.min(r, w); }
  return Math.min(r, w);
};

// 從「8~12 下」「每邊 10-12」「15 下」這類文字讀出目標次數範圍
export const parseRepRange = (t = '') => {
  const m = String(t).match(/(\d+)\s*[~～\-–—至到]\s*(\d+)/);
  if (m) { const a = +m[1], b = +m[2]; return a <= b ? [a, b] : [b, a]; }
  const one = String(t).match(/(\d+)\s*(下|次|reps?)/i);
  return one ? [+one[1], +one[1]] : null;
};

// ---------- 漸進超負荷建議 ----------
// 依上次的正式組（只看最重的那幾組）與目標次數範圍，決定這次加重、加次數或維持
// assisted：輔助動作，看輔助最少的那幾組，進步時是減少輔助
export function suggestNext(record, targetText, step, assisted = false) {
  if (!record || record.trackingType === 'time') return null;
  const sets = record.sets.filter((s) => !s.isWarmup && s.kind !== 'drop' && (s.reps || 0) > 0);
  if (!sets.length) return null;
  // 輔助動作：重量空白的組不知道用了多少輔助，不拿來判斷（空白不等於 0 kg）
  const known = assisted ? sets.filter((s) => s.weight != null && s.weight !== '') : sets;
  if (!known.length) return null;
  const W = assisted ? Math.min(...known.map((s) => +s.weight)) : Math.max(0, ...sets.map((s) => s.weight || 0));
  const top = known.filter((s) => (s.weight || 0) === W);
  const range = parseRepRange(targetText);
  const rpes = top.map(setRpe).filter(Boolean);
  const maxRpe = rpes.length ? Math.max(...rpes) : null;
  const minReps = Math.min(...top.map((s) => s.reps));
  const hard = maxRpe != null && maxRpe >= 9.5;
  let kind, reason;
  if (range) {
    const [lo, hi] = range;
    if (minReps >= hi && !hard) { kind = 'up'; reason = `上次每組都做到 ${hi} 下`; }
    else if (minReps >= hi) { kind = 'hold'; reason = `上次做到 ${hi} 下但很吃力（RPE ${maxRpe}）`; }
    else if (minReps < lo) { kind = 'hold'; reason = `上次有組沒做到 ${lo} 下`; }
    else { kind = 'reps'; reason = `目標 ${lo === hi ? lo : `${lo}~${hi}`} 下，上次還沒每組都做到 ${hi} 下`; }
  } else if (rpes.length === top.length && maxRpe <= 8) { kind = 'up'; reason = '上次每組 RPE 都在 8 以下'; }
  else if (hard) { kind = 'hold'; reason = `上次很吃力（RPE ${maxRpe}）`; }
  else { kind = 'reps'; reason = rpes.length ? `上次 RPE ${maxRpe}` : '課表沒有設定目標次數'; }
  if (kind === 'up' && !(W > 0 && step > 0)) kind = 'reps'; // 徒手動作（或已經不用輔助）改成加次數
  return { kind, reason, W, assisted: !!assisted, newW: kind === 'up' ? (assisted ? nextDown(W, step) : nextUp(W, step)) : W, lo: range?.[0] ?? null, hi: range?.[1] ?? null };
}
// 建議的簡短說明（不含「建議」兩字與理由）
export const sugLabel = (sug, unit) => {
  const w = `${sug.assisted ? '輔助 ' : ''}${fmtW(sug.W, unit)} ${unit}`;
  if (sug.kind === 'up') return sug.assisted ? (sug.newW > 0 ? `輔助減到 ${fmtW(sug.newW, unit)} ${unit}` : '試試不用輔助') : `加重到 ${fmtW(sug.newW, unit)} ${unit}`;
  if (sug.kind === 'reps') return sug.W > 0 ? `維持 ${w}，${sug.hi ? `次數往 ${sug.hi} 下推` : '每組多做 1 下'}` : '每組多做 1 下';
  return sug.W > 0 ? `維持 ${w}` : '維持上次的次數';
};
// 依建議算出某一組要填的重量與次數（p 是上次對應的那一組）；比較輕的下降組維持上次
export function suggestSet(sug, p) {
  if (!sug || !p || p.isWarmup || p.kind === 'drop' || (sug.assisted && p.weight == null) || (p.weight || 0) !== sug.W) return null;
  if (sug.kind === 'up') return { weight: sug.newW, reps: sug.lo ?? p.reps };
  if (sug.kind === 'reps') return { weight: sug.W, reps: sug.hi && sug.W > 0 ? Math.min((p.reps || 0) + 1, sug.hi) : (p.reps || 0) + 1 };
  return { weight: sug.W, reps: sug.lo && (p.reps || 0) < sug.lo ? sug.lo : p.reps };
}

// ---------- 自動熱身組 ----------
// 槓鈴：空槓 ×10、50% ×5、70% ×3；其他器材：50% ×10、70% ×5（太輕或重複的就略過）
export function warmupSets(workKg, ex, barKg = 20) {
  const eq = exEquip(ex), step = exStep(ex) || 2.5;
  if (!(workKg > 0) || isNoLoad(eq) || ex?.assisted) return [];
  const plan = eq === 'barbell' ? [[barKg, 10, true], [0.5, 5], [0.7, 3]] : [[0.5, 10], [0.7, 5]];
  const out = [];
  for (const [p, reps, abs] of plan) {
    const w = abs ? p : roundTo(workKg * p, step);
    if (w <= 0 || w >= workKg - 1e-6) continue;
    if (eq === 'barbell' && w < barKg) continue;
    if (out.length && w <= out[out.length - 1].weight + 1e-6) continue;
    out.push({ weight: w, reps });
  }
  return out;
}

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
let lastResume = 0;
let speakingUntil = 0;
const speaking = () => Date.now() < speakingUntil || (typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending));
// iPhone 換聲音模式、語音講話、來電時會把網頁音訊暫停（state = 'interrupted' / 'suspended'），要再叫醒
export const resumeAudio = () => {
  try {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    // 語音講話時不要搶聲音通道，等講完再恢復（否則 iPhone 可能把語音切掉）
    if (speaking()) return;
    const now = Date.now();
    if (now - lastResume < 500) return;
    lastResume = now;
    ctx.resume().catch(() => {});
  } catch {}
};
export const unlockAudio = () => {
  try {
    if (!ctx || ctx.state === 'closed') {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.onstatechange = () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && document.visibilityState === 'visible') setTimeout(resumeAudio, 300); };
    }
    if (ctx.state !== 'running') { lastResume = 0; resumeAudio(); }
  } catch {}
};
try { document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && setTimeout(resumeAudio, 200)); } catch {}
export const audioCtx = () => { unlockAudio(); return ctx; };
// iPhone（Safari 16.4+）：'playback' 靜音模式也會響但會讓其他 App 的音樂暫停；
// 'ambient' 可以疊在 Spotify / Apple Music 上，但會被靜音模式關掉；'auto' 為預設
// 換模式時把舊的音訊通道關掉，下一次 unlockAudio（在點擊當下）重建，新的模式才會生效
export const setAudioSession = (type) => {
  try {
    if (!navigator.audioSession || navigator.audioSession.type === type) return;
    navigator.audioSession.type = type;
    if (ctx) { const old = ctx; ctx = null; old.onstatechange = null; old.close().catch(() => {}); }
  } catch {}
};
// 背景音樂在提示音響時自動壓低（music.js 註冊）
let duckFn = null;
export const setDuck = (f) => { duckFn = f; };
// 30 秒提示：兩聲上揚的音，和倒數、換段的嗶聲區分
export const chime = (freqs = [784, 1175], len = 0.13) => {
  try {
    unlockAudio();
    if (!ctx) return;
    duckFn?.(freqs.length * (len + 0.05) + 0.2);
    const t0 = ctx.currentTime + 0.02;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const st = t0 + i * (len + 0.05);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.5, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + len + 0.1);
      o.connect(g).connect(ctx.destination);
      o.start(st); o.stop(st + len + 0.15);
    });
  } catch {}
};
export const beep = (times = 3, freq = 880, len = 0.18) => {
  try {
    unlockAudio();
    if (!ctx) return;
    duckFn?.(times * (len + 0.12) + 0.15);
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
// ---------- 語音提示（瀏覽器內建語音，繁體中文優先） ----------
let voice;
const pickVoice = () => {
  try {
    const vs = speechSynthesis.getVoices();
    voice = vs.find((v) => v.lang === 'zh-TW') || vs.find((v) => /zh[-_]HK/i.test(v.lang)) || vs.find((v) => /^zh/i.test(v.lang)) || null;
  } catch {}
};
try { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); } catch {}
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
// iPhone 要在使用者點擊時先講過一次，之後才能自動講
export const unlockSpeech = () => {
  try { if (!canSpeak()) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {}
};
export const speak = (text, delay = 0) => {
  try {
    if (!canSpeak() || !text) return;
    const go = () => {
      // Safari：沒在講話時呼叫 cancel 再馬上 speak，有時新的那句會被吃掉
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (!voice) pickVoice();
      if (voice) u.voice = voice;
      u.lang = voice?.lang || 'zh-TW';
      u.rate = 1.05;
      const est = text.length * 0.28 + 0.8;
      speakingUntil = Date.now() + est * 1000;
      duckFn?.(est);
      u.onend = u.onerror = () => { speakingUntil = 0; setTimeout(resumeAudio, 150); setTimeout(resumeAudio, 800); };
      speechSynthesis.speak(u);
    };
    delay ? setTimeout(go, delay) : go();
  } catch {}
};
export const stopSpeech = () => { try { canSpeak() && speechSynthesis.cancel(); } catch {} };
export const vibrate = (p) => { try { navigator.vibrate?.(p); } catch {} };
export const alertDone = (settings) => {
  if (settings.sound) beep(3, 988);
  if (settings.vibrate) vibrate([250, 120, 250, 120, 400]);
};
// 準備倒數結束、正式開始：和自動循環的開始音一樣，一聲長高音
export const alertGo = (settings) => {
  if (settings.sound) beep(1, 1175, 0.5);
  if (settings.vibrate) vibrate(400);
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
    // 最好的一組：一般動作看最重，輔助動作看輔助最少；一樣時看次數
    // 輔助動作只看有填輔助重量、而且有做到次數的組
    const aSets = r.assisted ? sets.filter((s) => s.weight != null && (s.reps || 0) > 0) : sets;
    const better = (s, b) => (r.assisted ? (s.weight || 0) < (b.weight || 0) : (s.weight || 0) > (b.weight || 0)) || ((s.weight || 0) === (b.weight || 0) && (s.reps || 0) > (b.reps || 0));
    (aSets.length ? aSets : sets).forEach((s) => { if (!best || better(s, best)) best = s; });
    out.push({
      x: l.startedAt, log: l, record: r, best,
      maxW: Math.max(0, ...sets.map((s) => s.weight || 0)),
      minA: aSets.length ? Math.min(...aSets.map((s) => s.weight)) : null, // 輔助動作：最少的輔助（沒有有效的組就是 null）
      e1rm: Math.max(0, ...sets.map((s) => e1rm(s.weight, s.reps))),
      volume: sets.reduce((a, s) => a + setVolume(r, s), 0),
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
    if (r.assisted && (s.reps || 0) > 0 && s.weight != null) b.a = Math.min(b.a ?? Infinity, s.weight); // 輔助動作：做過的最少輔助
  })));
  return m;
}

// ---------- 訓練前狀態檢查 ----------
export const READINESS_ITEMS = [
  { id: 'sleep', label: '睡眠', lo: '很差', hi: '很好' },
  { id: 'energy', label: '精神體力', lo: '很累', hi: '充沛' },
  { id: 'soreness', label: '肌肉痠痛', lo: '很痠', hi: '不痠' },
];
export const readinessScore = (r) => READINESS_ITEMS.reduce((a, x) => a + (r?.[x.id] || 0), 0);
export function readinessAdvice(r) {
  const sc = readinessScore(r), anyOne = READINESS_ITEMS.some((x) => r?.[x.id] === 1);
  if (sc <= 7 || anyOne) return { level: 'low', title: '狀態偏差', text: '建議今天減量：每個動作少 1 組、重量降約 10%，或改做伸展、輕鬆有氧。哪裡痛（不只是痠）就先別練那個部位；持續痛請找醫師或物理治療師。' };
  if (sc <= 10) return { level: 'mid', title: '狀態普通', text: '照計畫練，但每組留 1～2 下餘力（RPE 8 以下），不要追求破 PR。' };
  return { level: 'high', title: '狀態不錯', text: '照計畫練，可以試著加重或多做幾下。' };
}

// ---------- 每週目標與連續週數 ----------
export const mondayYmd = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
// 以「訓練天數」計算（同一天練兩次算一天）
// 每週目標只算訓練：羽球不算，只有伸展動作的紀錄（例如打完球伸展）也不算；首頁本週日曆也用同一套
export const stretchIdsOf = (exercises = []) => new Set(exercises.filter((e) => e.category === '伸展').map((e) => e.id));
export const isGoalLog = (l, stretch) => l.mode !== 'sport' && !(l.records.length && l.records.every((r) => stretch.has(r.exerciseId)));
export function weekGoalStats(logs, goal, now = Date.now(), exercises = []) {
  const days = new Map(); // 週一 → Set(日期)
  const stretch = stretchIdsOf(exercises);
  logs = logs.filter((l) => isGoalLog(l, stretch));
  logs.forEach((l) => { const k = mondayYmd(l.startedAt); if (!days.has(k)) days.set(k, new Set()); days.get(k).add(l.date); });
  const n = (k) => days.get(k)?.size || 0;
  const cur = mondayYmd(now);
  const prevWeek = (k) => { const d = parseYmd(k); d.setDate(d.getDate() - 7); return ymd(d); };
  const thisWeek = n(cur);
  if (!goal) return { thisWeek, goal: 0, met: false, streak: 0, best: 0 };
  const met = thisWeek >= goal;
  let streak = 0;
  for (let k = prevWeek(cur); n(k) >= goal; k = prevWeek(k)) streak++;
  if (met) streak++;
  let best = 0;
  if (logs.length) {
    const first = mondayYmd(Math.min(...logs.map((l) => l.startedAt)));
    let run = 0;
    for (let d = parseYmd(first); ymd(d) <= cur; d.setDate(d.getDate() + 7)) {
      const k = ymd(d);
      if (n(k) >= goal) { run++; best = Math.max(best, run); } else if (k !== cur) run = 0;
    }
  }
  return { thisWeek, goal, met, streak, best: Math.max(best, streak) };
}

// ---------- 羽球練習與訓練負荷（session RPE × 分鐘）----------
export const SPORT_TYPES = [
  { value: 'practice', label: '練球' }, { value: 'match', label: '比賽' },
  { value: 'fitness', label: '體能／步法' }, { value: 'other', label: '其他' },
];
export const SRPE_HINT = { 1: '非常輕鬆', 2: '輕鬆', 3: '中等', 4: '有點吃力', 5: '吃力', 6: '吃力', 7: '很吃力', 8: '很吃力', 9: '接近極限', 10: '極限' };
export const isSport = (l) => l.mode === 'sport';
// 一次訓練的整體強度：羽球用填的；重訓優先用「整體強度」，沒填就用各組 RPE 平均
export function logRpe(l) {
  if (isSport(l)) return l.sport?.rpe ?? null;
  if (l.sessionRpe) return l.sessionRpe;
  const r = l.records.filter((x) => x.trackingType !== 'time').flatMap((x) => x.sets.filter((s) => !s.isWarmup).map(setRpe)).filter(Boolean);
  return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10 : null;
}
// 負荷 = 分鐘 × 整體強度；沒有任何強度資料時用 6 估計
export function logLoad(l) {
  const rpe = logRpe(l);
  return { load: Math.round(((l.durationSeconds || 0) / 60) * (rpe ?? 6)), rpe: rpe ?? 6, est: rpe == null, sport: isSport(l) };
}
// 最近 7 天（急性）對比最近 28 天的每週平均（慢性）
export function loadStats(logs, now = Date.now()) {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const DAYMS = 86400000, aFrom = d0.getTime() - 6 * DAYMS, cFrom = d0.getTime() - 27 * DAYMS;
  let acute = 0, acuteSport = 0, chronicSum = 0, est = false;
  logs.forEach((l) => {
    if (l.startedAt > now || l.startedAt < cFrom) return;
    const x = logLoad(l);
    chronicSum += x.load; if (x.est) est = true;
    if (l.startedAt >= aFrom) { acute += x.load; if (x.sport) acuteSport += x.load; }
  });
  const chronic = chronicSum / 4;
  const first = logs.length ? Math.min(...logs.map((l) => l.startedAt)) : null;
  const enough = first != null && first <= d0.getTime() - 21 * DAYMS;
  const ratio = enough && chronic > 0 ? acute / chronic : null;
  let level = null;
  if (ratio != null) level = ratio > 1.5 ? 'high' : ratio > 1.3 ? 'raised' : ratio < 0.8 ? 'low' : 'ok';
  return { acute, acuteSport, acuteGym: acute - acuteSport, chronic, ratio, level, enough, est };
}
export const LOAD_TEXT = {
  high: { title: '負荷暴增', text: '這 7 天的負荷比前 4 週平均高出 50% 以上，受傷風險會明顯上升。這週減少練球或重訓的量，安排休息日。' },
  raised: { title: '負荷偏高', text: '比平常高 30% 以上，注意睡眠和恢復；有痠痛或疲勞就減量。' },
  ok: { title: '負荷適中', text: '跟前 4 週的平均差不多，維持這個節奏。' },
  low: { title: '負荷偏低', text: '比平常少很多。如果是刻意休息或減量週沒問題；恢復訓練時慢慢加回去，不要一次補回來。' },
};

// ---------- 比賽行事曆 ----------
const dayDiff = (a, b) => Math.round((parseYmd(a) - parseYmd(b)) / 86400000); // a − b（天）
// 目前跟比賽的關係：day 比賽當天、taper 賽前 1～2 天、week 賽前 3～7 天、after 比賽隔天
export function matchPhase(matches = [], today = ymd()) {
  const list = [...matches].sort((a, b) => (a.date < b.date ? -1 : 1));
  const next = list.find((m) => m.date >= today);
  if (next) {
    const days = dayDiff(next.date, today);
    if (days === 0) return { match: next, days, phase: 'day' };
    if (days <= 2) return { match: next, days, phase: 'taper' };
    if (days <= 7) return { match: next, days, phase: 'week' };
  }
  const prev = [...list].reverse().find((m) => m.date < today);
  if (prev && dayDiff(today, prev.date) === 1) return { match: prev, days: -1, phase: 'after' };
  return next ? { match: next, days: dayDiff(next.date, today), phase: null } : null;
}
export const MATCH_TEXT = {
  day: { title: '今天比賽', text: '今天不要重訓。比賽前做 15～20 分鐘動態熱身，賽後補水、吃東西、伸展。' },
  taper: { title: '賽前 1～2 天', text: '不做腿部重訓、不追 PR。可以做上半身輕量或休息，練球以手感為主、不要練到很累。' },
  week: { title: '比賽週', text: '這 7 天的總負荷控制在平常的 70% 左右：每個動作少 1 組、重量不加，腿部最晚在賽前 3 天練完。' },
  after: { title: '比賽隔天', text: '以恢復為主：散步、伸展、輕鬆騎車都好，明天再恢復正常訓練。' },
};
// 腿部動作（賽前 1～2 天建議跳過）
// 賽前要跳過的腿部動作：目標肌群寫到下肢的都算，計時的步法也算；伸展與核心（例如躺床抬臀）不算
export const isLegExercise = (ex) => /腿|臀|小腿|股四|膕|下肢|步法/.test(ex?.targetMuscle || '') && !['伸展', '核心'].includes(ex?.category);

// ---------- 肌群熱力圖 ----------
export const MUSCLE_REGIONS = [
  { id: 'chest', label: '胸' }, { id: 'shoulders', label: '肩（前、側）' }, { id: 'rear', label: '後三角' },
  { id: 'biceps', label: '二頭' }, { id: 'triceps', label: '三頭' }, { id: 'forearms', label: '前臂' },
  { id: 'upperback', label: '上背' }, { id: 'lats', label: '背闊' }, { id: 'lowerback', label: '下背' },
  { id: 'abs', label: '腹肌' }, { id: 'obliques', label: '側腹（旋轉）' },
  { id: 'quads', label: '大腿前側' }, { id: 'glutes', label: '臀部' }, { id: 'hamstrings', label: '腿後側' }, { id: 'calves', label: '小腿' },
];
// 動作的目標肌群文字 → 熱力圖區塊
const MUSCLE_MAP = [
  [/胸/, ['chest']], [/後三角/, ['rear']], [/^(肩膀|三角|肩)$/, ['shoulders']], [/二頭/, ['biceps']], [/三頭/, ['triceps']], [/前臂|小臂|握力/, ['forearms']],
  [/肩袖|肩外旋/, ['rear']], [/^旋轉肌$/, []], // 「小臂/旋轉肌」的旋轉肌是前臂旋轉，已由「小臂」算到前臂，不能被當成側腹
  [/上背/, ['upperback']], [/^背部$|^背$/, ['lats', 'upperback']], [/背闊/, ['lats']], [/下背|腰部/, ['lowerback']],
  [/側腹|旋轉/, ['obliques']], [/核心|腹/, ['abs']],
  [/腿後/, ['hamstrings']], [/^腿部$|股四|大腿/, ['quads']], [/臀/, ['glutes']], [/小腿/, ['calves']],
];
export function exerciseRegions(ex) {
  const out = new Set();
  (ex?.targetMuscle || '').split(/[/、,，]/).map((s) => s.trim()).filter(Boolean).forEach((t) => {
    const hit = MUSCLE_MAP.find(([re]) => re.test(t));
    if (hit) hit[1].forEach((r) => out.add(r));
  });
  return [...out];
}
// 期間內各區塊的正式組數（不含熱身、伸展、有氧）；回傳每週平均
export function muscleSets(logs, exercises, fromTs, toTs, weeks = 1) {
  const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const m = {}, by = {};
  logs.forEach((l) => {
    if (l.startedAt < fromTs || l.startedAt > toTs) return;
    l.records.forEach((r) => {
      const ex = exMap[r.exerciseId] || { name: r.exerciseName, targetMuscle: '' };
      if (ex.category === '伸展' || ex.category === '有氧') return;
      const n = countSets(r.sets.filter((s) => !s.isWarmup));
      if (!n) return;
      exerciseRegions(ex).forEach((g) => { m[g] = (m[g] || 0) + n; (by[g] = by[g] || {})[ex.name] = (by[g][ex.name] || 0) + n; });
    });
  });
  const avg = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v / weeks]));
  return { sets: avg, by };
}
