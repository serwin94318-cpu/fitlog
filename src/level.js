// 等級系統：全部從訓練紀錄即時算出來，不另外存資料（改紀錄、刪紀錄、還原備份，等級都會跟著對）
// 規則刻意不鼓勵硬練：每天有上限、沒有斷掉懲罰、重量多少不影響、伸展與打球都有分
import { countSets, mondayYmd, ymd } from './lib.js';

export const MAX_LEVEL = 99;
export const DAY_CAP = 400;
const need = (lv) => 200 + 40 * (lv - 1); // 從 lv 升到下一級需要的 XP
export function levelOf(xp) {
  let lv = 1, left = xp;
  while (lv < MAX_LEVEL && left >= need(lv)) { left -= need(lv); lv++; }
  return { lv, into: lv === MAX_LEVEL ? need(lv) : left, need: need(lv), max: lv === MAX_LEVEL };
}

export const RANKS = [
  { lv: 1, name: '熱身新秀', color: '#A3A3A3' }, { lv: 5, name: '場邊挑戰者', color: '#22C55E' }, { lv: 10, name: '步法學徒', color: '#14B8A6' },
  { lv: 15, name: '網前獵手', color: '#3B82F6' }, { lv: 20, name: '後場重砲', color: '#8B5CF6' }, { lv: 30, name: '全場支配者', color: '#EC4899' },
  { lv: 40, name: '王牌選手', color: '#F97316' }, { lv: 50, name: '球場傳奇', color: '#EAB308' }, { lv: 75, name: '不敗神話', color: '#EF4444' },
];
export const rankIndex = (lv) => RANKS.reduce((a, r, i) => (lv >= r.lv ? i : a), 0);

export const STATS = [
  { id: 'str', label: '力量', hint: '重訓', color: '#22C55E' }, { id: 'fit', label: '體能', hint: '徒手、有氧、HIIT', color: '#F97316' },
  { id: 'core', label: '核心', hint: '核心動作', color: '#EAB308' }, { id: 'flex', label: '柔軟', hint: '伸展放鬆', color: '#8B5CF6' }, { id: 'ball', label: '球感', hint: '羽球、步法', color: '#3B82F6' },
];
const statNeed = (n) => 60 + 20 * (n - 1);
export function statLevel(p) {
  let n = 1, left = p;
  while (n < MAX_LEVEL && left >= statNeed(n)) { left -= statNeed(n); n++; }
  return { n, pct: n === MAX_LEVEL ? 1 : left / statNeed(n) };
}
const CAT_STAT = { 重訓: 'str', 徒手: 'fit', 有氧: 'fit', 核心: 'core', 伸展: 'flex' };
const statOf = (r, ex) => (/羽球步法/.test(ex?.targetMuscle || '') ? 'ball' : CAT_STAT[ex?.category] || (r.trackingType === 'time' ? 'fit' : 'str'));

export const QUESTS = [
  { id: 'train', label: '訓練 2 天', goal: 2, xp: 80 },
  { id: 'flex', label: '伸展放鬆 2 天', goal: 2, xp: 80 },
  { id: 'ball', label: '打羽球或練步法 1 天', goal: 1, xp: 60 },
];

// 單次紀錄的 XP（不含每日上限）
function scoreLog(l, exMap, best) {
  const stats = {}, add = (k, v) => { stats[k] = (stats[k] || 0) + v; };
  if (l.mode === 'sport') {
    const v = Math.min(240, Math.round((l.durationSeconds || 0) / 60) * 2);
    add('ball', v);
    return { base: 0, sets: v, pr: 0, stats, flex: false, ball: true, train: false };
  }
  let sets = 0, n = 0, pr = 0;
  l.records.forEach((r) => {
    const ex = exMap[r.exerciseId], k = statOf(r, ex), work = r.sets.filter((s) => !s.isWarmup);
    if (!work.length) return;
    const time = r.trackingType === 'time';
    const v = time ? work.reduce((a, s) => a + Math.min(10, Math.round((s.duration || 0) / 7.5)), 0) : countSets(work) * 8;
    sets += v; n += time ? work.length : countSets(work); add(k, v);
    if (time) return;
    // PR 只看有次數的動作，和之前的紀錄比
    const b = best[r.exerciseId], ok = work.filter((s) => (s.reps || 0) > 0);
    if (!ok.length) return;
    const w = Math.max(...ok.map((s) => s.weight || 0)), reps = Math.max(...ok.map((s) => s.reps || 0));
    const as = ok.filter((s) => s.weight != null).map((s) => s.weight), a = r.assisted && as.length ? Math.min(...as) : null;
    if (b && (r.assisted ? a != null && b.a != null && a < b.a - 1e-6 : w > 0 ? b.w > 0 && w > b.w + 1e-6 : b.w === 0 && b.reps > 0 && reps > b.reps)) pr++;
    best[r.exerciseId] = { w: Math.max(b?.w || 0, w), reps: Math.max(b?.reps || 0, reps), a: a == null ? b?.a ?? null : Math.min(b?.a ?? Infinity, a) };
  });
  const flexOnly = Object.keys(stats).length > 0 && Object.keys(stats).every((k) => k === 'flex');
  return { base: Math.min(flexOnly ? 40 : 60, n * 10), sets, pr: Math.min(3, pr) * 30, stats, flex: !!stats.flex, ball: !!stats.ball, train: n > 0 && !flexOnly };
}

export function progress(logs, exercises, now = Date.now()) {
  const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const best = {}, day = {}, weeks = {}, byLog = {}, stats = Object.fromEntries(STATS.map((s) => [s.id, 0]));
  let xp = 0;
  // logs 是新的在前；先反過來，同一時間的紀錄才會是先記的先算（每日上限算在後記的那筆）
  [...logs].reverse().sort((a, b) => a.startedAt - b.startedAt).forEach((l) => {
    const s = scoreLog(l, exMap, best), raw = s.base + s.sets + s.pr;
    const date = l.date || ymd(new Date(l.startedAt)), got = Math.max(0, Math.min(raw, DAY_CAP - (day[date] || 0)));
    day[date] = (day[date] || 0) + got; xp += got;
    byLog[l.id] = { ...s, raw, got };
    Object.entries(s.stats).forEach(([k, v]) => { stats[k] += v; });
    const w = (weeks[mondayYmd(l.startedAt)] ||= { train: new Set(), flex: new Set(), ball: new Set() });
    QUESTS.forEach((q) => { if (s[q.id]) w[q.id].add(date); });
  });
  let questXp = 0;
  Object.values(weeks).forEach((w) => QUESTS.forEach((q) => { if (w[q.id].size >= q.goal) questXp += q.xp; }));
  const cur = weeks[mondayYmd(now)];
  const quests = QUESTS.map((q) => { const n = Math.min(q.goal, cur?.[q.id].size || 0); return { ...q, n, done: n >= q.goal }; });
  return { xp: xp + questXp, questXp, byLog, stats, quests, today: day[ymd(new Date(now))] || 0, ...levelOf(xp + questXp) };
}
