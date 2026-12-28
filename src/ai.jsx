import React, { useMemo, useRef } from 'react';
import { Copy, ExternalLink, Sparkles, CalendarDays } from 'lucide-react';
import { useStore, DEFAULT_AI } from './store.jsx';
import { soreText } from './sore.js';
import { Sheet, Chip, Segmented, useDialog, Empty } from './ui.jsx';
import {
  ymd, round1, toUnit, fmtW, fmtSec, fmtDur, logVolume, e1rm, suggestNext, sugLabel, exStep, exEquip, EQUIPMENT, SIDE_LABEL,
  readinessScore, isSport, logLoad, logRpe, loadStats, LOAD_TEXT, countSets,
} from './lib.js';

const DAY = 86400000;
const WD = '日一二三四五六';

export const AI_TOPICS = [
  { id: 'review', label: '整體檢討', q: '整體檢討：這段期間進步了什麼、哪裡需要加強' },
  { id: 'stall', label: '卡關的動作', q: '哪些動作卡住或退步了，可能的原因，以及下一步怎麼做（換次數範圍、減量、換動作）' },
  { id: 'balance', label: '部位平衡', q: '各部位的訓練量平不平均（推與拉、上半身與下半身），哪裡練太少或太多' },
  { id: 'fatigue', label: '訓練量與減量', q: '最近的訓練量和頻率是太多還是太少，需不需要安排減量週' },
  { id: 'routine', label: '調整課表', q: '課表要怎麼調整（換動作、組數、次數範圍、休息、超級組），請直接給我改好的版本' },
  { id: 'body', label: '體重與體態', q: '體重、體脂、腰圍的變化，和訓練的方向是否一致' },
];

const monday = (ts) => { const t = new Date(ts); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t.getTime(); };
const md = (ts) => { const t = new Date(ts); return `${t.getMonth() + 1}/${t.getDate()}`; };

// 把連續相同的組合併：60×8、60×8、60×8 → 60×8（3 組）
const compress = (list) => {
  const out = [];
  list.forEach((s) => { const last = out[out.length - 1]; if (last && last.s === s) last.n += 1; else out.push({ s, n: 1 }); });
  return out.map((x) => (x.n > 1 ? `${x.s}（${x.n} 組）` : x.s)).join('、');
};

const parseYmdLocal = (s) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd).getTime(); };

// 把紀錄整理成一段給 AI 看的文字；這段期間沒有訓練就回傳 null
export function buildAiPrompt(d, opt, now = Date.now()) {
  const unit = d.settings.unit;
  const W = (kg) => fmtW(kg, unit);
  const today0 = new Date(now); today0.setHours(0, 0, 0, 0);
  const from = today0.getTime() - (opt.weeks * 7 - 1) * DAY;
  const logs = d.logs.filter((l) => l.startedAt >= from && l.startedAt <= now).sort((a, b) => a.startedAt - b.startedAt);
  if (!logs.length) return null;
  const exMap = Object.fromEntries(d.exercises.map((e) => [e.id, e]));
  const exOf = (r) => exMap[r.exerciseId] || { name: r.exerciseName, trackingType: r.trackingType };
  const work = (r) => r.sets.filter((s) => !s.isWarmup);
  const isTime = (r) => (exMap[r.exerciseId]?.trackingType || r.trackingType) === 'time';
  const spanWeeks = Math.max(1, (now - logs[0].startedAt) / (7 * DAY));
  const L = [];

  // ---- 要問的事 ----
  const topics = AI_TOPICS.filter((t) => opt.topics.includes(t.id));
  L.push('請你當我的肌力與體能教練，根據下面從 FitLog（我的健身紀錄 App）整理出來的資料幫我分析，用繁體中文回答。', '');
  L.push('我想知道：');
  (topics.length ? topics : AI_TOPICS.slice(0, 1)).forEach((t, i) => L.push(`${i + 1}. ${t.q}`));
  if (opt.note?.trim()) L.push('', `我的補充：${opt.note.trim()}`);
  L.push('', '回答方式：',
    '- 先用 3～5 點講結論，再逐項說明，理由要引用下面紀錄裡的數字。',
    '- 最後列出「下次訓練可以直接照做」的調整。',
    '- 資料不夠就直接說，不要猜。你看不到我的動作姿勢，不用評論姿勢。',
    '- 如果看到可能受傷或過度疲勞的跡象，提醒我先休息或找醫師、物理治療師。');

  // ---- 基本資料 ----
  L.push('', '== 基本資料 ==',
    `期間：${ymd(new Date(from))} ～ ${ymd(new Date(now))}（最近 ${opt.weeks} 週），第一筆在 ${ymd(new Date(logs[0].startedAt))}`,
    `訓練 ${logs.length} 次（其中羽球 ${logs.filter(isSport).length} 次），共 ${fmtDur(logs.reduce((a, l) => a + (l.durationSeconds || 0), 0))}`,
    '訓練負荷 = 分鐘 × 整體強度（session RPE，1～10）。重訓沒填整體強度時用各組 RPE 平均，都沒有就以 6 估計。',
    `重量單位：${unit}。「60×8」是 60 ${unit} 做 8 下，「@8」是 RPE 8（10 = 力竭）。熱身組已省略；「D」是遞減組（做完一組立刻減重繼續做），「F」是做到力竭的組。`,
    '標「單側」的動作，記的是單邊的重量與次數；沒標左右的組代表兩邊各做一次，訓練量算兩次。',
    'App 的加重規則：課表有目標次數範圍時，每組都做到上限且 RPE 沒到 9.5 就加重；沒有範圍時要每組 RPE 都在 8 以下才加重；其餘維持重量、多做一下。');

  if (d.exercises.some((e) => e.assisted)) L.push('標「輔助重量」的動作（例如輔助引體向上機），記的是機器幫忙撐的重量：數字越小代表越強，這類動作不算訓練量。');

  // ---- 訓練日期 ----
  L.push('', '== 每次訓練 ==');
  logs.forEach((l) => L.push(`${md(l.startedAt)}（${WD[new Date(l.startedAt).getDay()]}）${l.routineName}，${Math.round((l.durationSeconds || 0) / 60)} 分${isSport(l) ? `，強度 ${l.sport?.rpe}${l.sport?.note ? `，${l.sport.note}` : ''}` : logRpe(l) ? `，整體強度 ${logRpe(l)}` : ''}，負荷 ${logLoad(l).load}${l.readiness ? `，訓練前狀態 ${readinessScore(l.readiness)}/15（睡眠 ${l.readiness.sleep}、精神 ${l.readiness.energy}、痠痛 ${l.readiness.soreness}；5 分最好）` : ''}`));

  // ---- 隔天痠痛 ----
  const so = (d.soreness || []).filter((s) => s.date >= ymd(new Date(from)) && s.date <= ymd(new Date(now))).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (so.length) {
    L.push('', '== 痠痛紀錄（通常是練完隔天填的）==');
    so.forEach((s) => L.push(`${s.date.slice(5).replace('-', '/')}：${soreText(s.v)}`));
  }

  // ---- 比賽 ----
  const ms = (d.settings.matches || []).filter((m) => m.date >= ymd(new Date(from)) && m.date <= ymd(new Date(now + 28 * DAY))).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (ms.length) {
    L.push('', '== 比賽（期間內與接下來 4 週）==');
    ms.forEach((m) => L.push(`${md(parseYmdLocal(m.date))}（${WD[new Date(parseYmdLocal(m.date)).getDay()]}）${m.name}${m.date > ymd(new Date(now)) ? '（還沒比）' : ''}`));
  }

  // ---- 每週概況 ----
  const weeks = new Map();
  logs.forEach((l) => {
    const k = monday(l.startedAt), w = weeks.get(k) || { n: 0, min: 0, sets: 0, vol: 0, load: 0, sload: 0 };
    const x = logLoad(l); w.load += x.load; if (x.sport) w.sload += x.load;
    w.n += 1; w.min += (l.durationSeconds || 0) / 60; w.vol += logVolume(l);
    w.sets += l.records.reduce((a, r) => a + (isTime(r) ? 0 : countSets(work(r))), 0);
    weeks.set(k, w);
  });
  L.push('', '== 每週概況（週一開始；組數只算重量訓練的正式組）==');
  for (const t = new Date(monday(from)); t.getTime() <= monday(now); t.setDate(t.getDate() + 7)) {
    const w = weeks.get(t.getTime());
    L.push(`${md(t.getTime())} 那週：${w ? `${w.n} 次、${Math.round(w.min)} 分、${w.sets} 組、訓練量 ${Math.round(toUnit(w.vol, unit)).toLocaleString()} ${unit}、負荷 ${w.load}（重訓 ${w.load - w.sload}、羽球 ${w.sload}）` : '沒有訓練'}`);
  }
  const ls = loadStats(d.logs, now);
  if (ls.ratio != null) L.push(`最近 7 天負荷 ${ls.acute}，前 4 週平均每週 ${Math.round(ls.chronic)}，比值 ${round1(ls.ratio)}（App 判斷：${LOAD_TEXT[ls.level].title}）`);

  // ---- 各部位組數 ----
  const mus = {};
  logs.forEach((l) => l.records.forEach((r) => {
    const n = isTime(r) ? 0 : countSets(work(r));
    if (!n) return;
    (exOf(r).targetMuscle || '未分類').split(/[/、,，]/).map((s) => s.trim()).filter(Boolean).forEach((m) => { mus[m] = (mus[m] || 0) + n; });
  }));
  const musList = Object.entries(mus).sort((a, b) => b[1] - a[1]);
  if (musList.length) {
    L.push('', '== 各部位的重量訓練正式組數（依動作的目標肌群統計，一個動作可能同時算到幾個部位）==');
    musList.forEach(([m, n]) => L.push(`${m}：平均每週 ${round1(n / spanWeeks)} 組（共 ${n} 組）`));
  }

  // ---- 課表 ----
  L.push('', '== 我的課表 ==');
  d.routines.forEach((rt) => {
    const parts = rt.exercises.map((x, i) => {
      const ex = exMap[x.exerciseId];
      if (!ex) return null;
      const body = ex.trackingType === 'time' ? `${x.defaultSets} 組 × ${x.defaultDuration || 30} 秒` : `${x.defaultSets} 組${x.targetReps ? ` × ${x.targetReps}` : ''}`;
      return `${ex.name} ${body}，休息 ${x.defaultRestSeconds} 秒${x.ssNext && i < rt.exercises.length - 1 ? '（和下一個動作是超級組）' : ''}`;
    }).filter(Boolean);
    L.push(`${rt.name}：${parts.join('；') || '（沒有動作）'}`);
  });

  // ---- 各動作 ----
  const byEx = new Map();
  logs.forEach((l) => l.records.forEach((r) => {
    if (!countSets(work(r))) return;
    const a = byEx.get(r.exerciseId) || [];
    a.push({ l, r }); byEx.set(r.exerciseId, a);
  }));
  const targetOf = (id) => { for (const rt of d.routines) { const x = rt.exercises.find((y) => y.exerciseId === id && y.targetReps); if (x) return x.targetReps; } return ''; };
  const setStr = (s) => `${SIDE_LABEL[s.side] || ''}${s.weight ? `${W(s.weight)}×${s.reps ?? 0}` : `${s.reps ?? 0} 下`}${s.rpe ? ` @${s.rpe}` : ''}`;
  const all = [...byEx].sort((a, b) => b[1].length - a[1].length);
  const weightEx = all.filter(([, a]) => !isTime(a[0].r));
  const timeEx = all.filter(([, a]) => isTime(a[0].r));

  if (weightEx.length) {
    L.push('', '== 重量訓練動作（每次的正式組，舊 → 新，最多列最近 8 次）==');
    weightEx.forEach(([id, a]) => {
      const ex = exMap[id] || { name: a[0].r.exerciseName };
      const tg = targetOf(id);
      const meta = [exMap[id] && EQUIPMENT.find((q) => q.value === exEquip(ex))?.label, ex.unilateral && '單側', ex.assisted && '輔助重量，數字越小越強', tg && `目標 ${tg}`].filter(Boolean).join('，');
      L.push('', `【${ex.name}】${meta ? `（${meta}）` : ''}共 ${a.length} 次`);
      a.slice(-8).forEach(({ l, r }) => L.push(`- ${md(l.startedAt)}：${compress(work(r).map(setStr))}${r.note ? `（備註：${r.note}）` : ''}`));
      const es = a.map(({ r }) => Math.max(0, ...work(r).map((s) => e1rm(s.weight, s.reps))));
      if (!ex.assisted && a.length >= 2 && es[0] > 0) L.push(`  估算 1RM：${W(es[0])} → ${W(es[es.length - 1])} ${unit}（最高 ${W(Math.max(...es))}）`);
      const sug = exMap[id] && suggestNext(a[a.length - 1].r, tg, exStep(ex), ex.assisted);
      if (sug) L.push(`  App 給下次的建議：${sugLabel(sug, unit)}（${sug.reason}）`);
    });
  }
  if (timeEx.length) {
    L.push('', '== 計時類動作（核心、伸展、有氧）==');
    timeEx.forEach(([id, a]) => {
      const ds = a.flatMap(({ r }) => work(r).map((s) => s.duration || 0)).filter(Boolean);
      const name = exMap[id]?.name || a[0].r.exerciseName;
      L.push(ds.length
        ? `${name}：${a.length} 次，每次平均 ${round1(ds.length / a.length)} 組、每組平均 ${fmtSec(Math.round(ds.reduce((x, y) => x + y, 0) / ds.length))}，最長 ${fmtSec(Math.max(...ds))}`
        : `${name}：${a.length} 次`);
    });
  }

  // ---- 身體數據 ----
  const bm = d.bodyMetrics.filter((m) => m.date >= ymd(new Date(from))).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-20);
  L.push('', '== 身體數據 ==');
  if (!bm.length) L.push('這段期間沒有記錄');
  bm.forEach((m) => L.push(`${m.date.slice(5).replace('-', '/')}：${[
    m.weight != null && `體重 ${W(m.weight)} ${unit}`, m.bodyFat != null && `體脂 ${m.bodyFat}%`, m.waist != null && `腰圍 ${m.waist} cm`,
  ].filter(Boolean).join('、')}`));

  return L.join('\n');
}

// ---------- 畫面 ----------
export function AiSheet({ open, onClose }) {
  const store = useStore();
  const { settings, setSettings } = store;
  const { notify } = useDialog();
  const taRef = useRef();
  const ai = { ...DEFAULT_AI, ...(settings.ai || {}) };
  // 以最新的設定為基礎更新，連續快速點選也不會互相蓋掉
  const save = (fn) => setSettings((cur) => {
    const a = { ...DEFAULT_AI, ...(cur.ai || {}) };
    return { ai: { ...a, ...(typeof fn === 'function' ? fn(a) : fn) } };
  });
  const toggle = (id) => save((a) => ({ topics: a.topics.includes(id) ? a.topics.filter((x) => x !== id) : [...a.topics, id] }));

  const text = useMemo(() => (open ? buildAiPrompt(store, ai) : null),
    [open, store.logs, store.exercises, store.routines, store.bodyMetrics, store.soreness, settings.unit, ai.weeks, ai.topics.join(), ai.note]); // eslint-disable-line

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); notify('已複製！打開 Claude 貼上送出就好'); }
    catch {
      const t = taRef.current;
      if (t) { t.focus(); t.select(); t.setSelectionRange(0, text.length); }
      notify('無法自動複製，請在下方文字框按住 → 全選 → 拷貝', 'err');
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="請 AI 分析我的訓練">
      <p className="text-[14px] text-muted leading-relaxed">把你的紀錄整理成一段文字，複製後貼到 Claude 問。App 不會自己把資料傳出去，貼上送出之後，內容才會傳給 Claude。</p>

      <div className="lbl mt-5">分析期間</div>
      <Segmented value={ai.weeks} onChange={(v) => save({ weeks: v })} options={[{ value: 4, label: '4 週' }, { value: 8, label: '8 週' }, { value: 12, label: '12 週' }]} />

      <div className="lbl mt-5">想問什麼（可複選）</div>
      <div className="flex flex-wrap gap-2">
        {AI_TOPICS.map((t) => <Chip key={t.id} active={ai.topics.includes(t.id)} onClick={() => toggle(t.id)}>{t.label}</Chip>)}
      </div>

      <label className="lbl mt-5 block" htmlFor="ai-note">補充（會記住，下次不用重打）</label>
      <textarea id="ai-note" className="inp text-left h-24 py-2 leading-relaxed" value={ai.note} onChange={(e) => save({ note: e.target.value })}
        placeholder="例如：目標是增肌、一週練 2～3 次、身高 175 cm、右膝偶爾會痠" />

      {text ? (
        <>
          <div className="grid grid-cols-2 gap-2 mt-5">
            <button id="ai-copy" className="btn btn-primary" onClick={copy}><Copy size={18} /> 複製</button>
            <a className="btn btn-ghost" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer"><ExternalLink size={18} /> 開啟 Claude</a>
          </div>
          <p className="text-[12px] text-muted mt-2">「開啟 Claude」如果打開的是瀏覽器，直接切到 Claude App 貼上也可以。</p>
          <div className="lbl mt-5 flex items-center justify-between"><span>會複製的內容</span><span className="text-muted font-normal">約 {text.length.toLocaleString()} 字</span></div>
          <textarea id="ai-text" ref={taRef} readOnly value={text} className="inp text-left h-64 py-2 text-[12px] leading-relaxed font-mono" />
        </>
      ) : (
        <div className="mt-5"><Empty icon={CalendarDays} title="這段期間沒有訓練紀錄" text="換長一點的期間，或先記錄幾次訓練。" /></div>
      )}
      <div className="h-6" />
    </Sheet>
  );
}

export const AiButton = ({ onClick }) => (
  <button id="ai-open" onClick={onClick} className="w-full h-12 mt-1 rounded-2xl text-muted text-[14px] flex items-center justify-center gap-2 active:bg-card">
    <Sparkles size={18} className="text-accent" /> 請 AI 分析我的訓練
  </button>
);
