// 隔天痠痛紀錄的規則（資料在 data.soreness：[{ date, at, v: { 部位: 1 有點痠 | 2 很痠 | 3 會痛 } }]，一天一筆，沒寫的部位 = 不痠）
// 痠痛只用來「踩煞車」：很痠先不加重、少做一組；會痛就先跳過。不痠不會因此建議加重
import { exerciseRegions, ymd, parseYmd } from './lib.js';

export const LEVELS = { 1: '有點痠', 2: '很痠', 3: '會痛' };
// regions：痠的時候影響哪些肌群的動作；pain：痛的時候範圍放大（例如肩膀痛，推胸也要小心）
export const AREAS = [
  { id: 'chest', label: '胸', regions: ['chest'] },
  { id: 'shoulderL', label: '左肩', regions: ['shoulders', 'rear'], pain: ['shoulders', 'rear', 'chest', 'lats'] },
  { id: 'shoulderR', label: '右肩', regions: ['shoulders', 'rear'], pain: ['shoulders', 'rear', 'chest', 'lats'] },
  { id: 'back', label: '背部', regions: ['upperback', 'lats'] },
  { id: 'lowerback', label: '下背', regions: ['lowerback'], pain: ['lowerback', 'quads', 'glutes', 'hamstrings', 'obliques', 'abs'] },
  { id: 'biceps', label: '手臂前側', regions: ['biceps'] },
  { id: 'triceps', label: '手臂後側', regions: ['triceps'] },
  { id: 'forearms', label: '前臂', regions: ['forearms'] },
  { id: 'abs', label: '腹部、側腹', regions: ['abs', 'obliques'] },
  { id: 'quads', label: '大腿前側', regions: ['quads'] },
  { id: 'glutes', label: '臀部', regions: ['glutes'] },
  { id: 'hamstrings', label: '腿後側', regions: ['hamstrings'] },
  { id: 'calves', label: '小腿', regions: ['calves'] },
  // 關節不會「痠」，只記會不會痛
  { id: 'knee', label: '膝蓋', joint: true, pain: ['quads', 'glutes', 'hamstrings'] },
  { id: 'elbow', label: '手肘', joint: true, pain: ['biceps', 'triceps', 'forearms'] },
  { id: 'wrist', label: '手腕', joint: true, pain: ['forearms', 'chest', 'triceps'] },
  { id: 'ankle', label: '腳踝', joint: true, pain: ['calves', 'quads', 'glutes'] },
];
const AREA = Object.fromEntries(AREAS.map((a) => [a.id, a]));
export const areaLabel = (id) => AREA[id]?.label || id;

const DAY = 86400000;
const dayNo = (s) => Math.round(parseYmd(s).getTime() / DAY - new Date(2020, 0, 1).getTime() / DAY);
export const daysAgo = (date, now = Date.now()) => dayNo(ymd(new Date(now))) - dayNo(date);
const SPORT_AREAS = ['shoulderL', 'shoulderR', 'forearms', 'quads', 'glutes', 'calves'];

// 這次訓練練到哪些部位（伸展不算；打球算腿、肩、前臂）
export function logAreas(l, exMap) {
  if (l.mode === 'sport') return SPORT_AREAS;
  const rs = new Set();
  l.records.forEach((r) => {
    const ex = exMap[r.exerciseId];
    if (!ex || ex.category === '伸展' || !r.sets.some((s) => !s.isWarmup)) return;
    exerciseRegions(ex).forEach((x) => rs.add(x));
  });
  return AREAS.filter((a) => a.regions?.some((x) => rs.has(x))).map((a) => a.id);
}
const mapOf = (exercises) => Object.fromEntries(exercises.map((e) => [e.id, e]));
// 前 1～2 天練到的部位（排在問題最前面）
export function recentAreas(logs, exercises, now = Date.now()) {
  const exMap = mapOf(exercises), out = new Set();
  logs.forEach((l) => { const d = daysAgo(l.date, now); if (d === 1 || d === 2) logAreas(l, exMap).forEach((a) => out.add(a)); });
  return AREAS.filter((a) => out.has(a.id)).map((a) => a.id);
}
const latest = (soreness) => soreness.reduce((a, s) => (!a || s.date > a.date ? s : a), null);

// 首頁要不要問：今天還沒填，而且前 1～2 天有練，或上次填的還很痠／會痛
export function shouldAsk(soreness, logs, exercises, now = Date.now()) {
  if (soreness.some((s) => s.date === ymd(new Date(now)))) return false;
  if (recentAreas(logs, exercises, now).length) return true;
  const s = latest(soreness), d = s && daysAgo(s.date, now);
  return !!s && d <= 7 && Object.values(s.v).some((x) => x >= 2);
}

// 目前還有效的狀態：以最新一筆為準。很痠只看今天、昨天填的；會痛留 7 天，或直到下一筆沒有再標
export function soreNow(soreness, now = Date.now()) {
  const s = latest(soreness);
  if (!s) return {};
  const d = daysAgo(s.date, now);
  return Object.fromEntries(Object.entries(s.v).filter(([id, x]) => AREA[id] && d >= 0 && (x === 3 ? d <= 7 : d <= 1)));
}

// 這個動作會不會碰到還很痠或會痛的部位；沒有就回傳 null
export function soreFor(ex, state) {
  if (!ex) return null;
  const stretch = ex.category === '伸展';
  const rs = new Set(exerciseRegions(ex));
  if (stretch && /肩/.test(ex.targetMuscle || '')) rs.add('shoulders');
  const hit = (lv) => Object.entries(state).filter(([id, x]) => x === lv && ((lv === 3 && AREA[id].pain) || AREA[id].regions || []).some((r) => rs.has(r))).map(([id]) => areaLabel(id));
  const pain = hit(3);
  if (pain.length) return { level: 3, areas: pain, stretch };
  const sore = stretch ? [] : hit(2); // 痠的時候伸展沒關係
  return sore.length ? { level: 2, areas: sore } : null;
}
// 很痠或會痛：不加重、不加次數，維持上次
export const holdIfSore = (sug, so) => (sug && so && sug.kind !== 'hold'
  ? { ...sug, kind: 'hold', newW: sug.W, reason: `${so.areas.join('、')}${so.level === 3 ? '會痛' : '還很痠'}，先不加重` } : sug);

// 每個部位的「痠了幾天」：連續回報（中間最多隔 1 天）算同一段，中間又練到那個部位就重新算
export function soreRuns(soreness, logs, exercises) {
  const exMap = mapOf(exercises), out = {};
  const hits = logs.filter((l) => l.date).map((l) => ({ n: dayNo(l.date), a: new Set(logAreas(l, exMap)) }));
  const rows = [...soreness].sort((a, b) => (a.date < b.date ? -1 : 1));
  AREAS.filter((a) => !a.joint).forEach((a) => {
    const runs = [];
    let cur = null;
    rows.forEach((s) => {
      const n = dayNo(s.date), x = s.v[a.id] || 0;
      if (x !== 1 && x !== 2) { cur = null; return; }
      if (cur && n - cur.to <= 2 && !hits.some((h) => h.a.has(a.id) && h.n >= cur.to && h.n < n)) cur.to = n;
      else { cur = { from: n, to: n }; runs.push(cur); }
    });
    // 通常隔天才填，所以天數從練完那天算起
    if (runs.length) out[a.id] = runs.map((r) => ({ ...r, days: r.to - r.from + 1 }));
  });
  return out;
}
// 6 週內有 2 次以上痠超過 3 天的部位
export function oftenSore(soreness, logs, exercises, now = Date.now()) {
  const t = dayNo(ymd(new Date(now)));
  return Object.entries(soreRuns(soreness, logs, exercises))
    .map(([id, rs]) => ({ id, n: rs.filter((r) => r.days > 3 && t - r.to <= 42).length })).filter((x) => x.n >= 2);
}
export const soreText = (v) => {
  const by = (lv) => Object.keys(v).filter((k) => v[k] === lv).map(areaLabel);
  return [3, 2, 1].map((lv) => (by(lv).length ? `${LEVELS[lv]}：${by(lv).join('、')}` : '')).filter(Boolean).join('；') || '都不痠';
};
