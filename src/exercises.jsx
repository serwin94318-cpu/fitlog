import React, { useMemo, useState } from 'react';
import { Search, Plus, Check, Pencil, Trash2, Timer, Dumbbell, ChevronRight, Trophy, Library, StickyNote } from 'lucide-react';
import { useStore } from './store.jsx';
import { VideoButtons, VideoThumb, parseVideo } from './video.jsx';
import { Sheet, Chip, Segmented, Stepper, Toggle, useDialog, cx, Empty } from './ui.jsx';
import { CATEGORIES, CAT_COLOR, EQUIPMENT, exEquip, exStep, isNoLoad, guessEquipment, uid, setText, countSets, fmtW, fmtSec, parseYmd, round1, toUnit, exerciseSessions } from './lib.js';
import { ChartCard } from './charts.jsx';

export const CatTag = ({ c }) => (
  <span className={cx('inline-flex items-center h-6 px-2 rounded-md border text-[12px] font-medium', CAT_COLOR[c] || 'border-line text-muted')}>{c}</span>
);

function useFiltered(exercises) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('全部');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return exercises
      .filter((e) => (cat === '全部' || e.category === cat) && (!s || e.name.toLowerCase().includes(s) || (e.targetMuscle || '').toLowerCase().includes(s)))
      .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  }, [exercises, q, cat]);
  const bar = (
    <>
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="inp text-left pl-10" placeholder="搜尋動作或部位" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar mt-3 -mx-4 px-4">
        {['全部', ...CATEGORIES].map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{c}</Chip>)}
      </div>
    </>
  );
  return { list, bar };
}

// ---------- 動作選擇器（多選） ----------
export function ExercisePicker({ open, onClose, onPick }) {
  const { exercises } = useStore();
  const { list, bar } = useFiltered(exercises);
  const [sel, setSel] = useState([]);
  const [creating, setCreating] = useState(false);
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const done = () => { onPick(sel); setSel([]); onClose(); };
  return (
    <Sheet open={open} onClose={() => { setSel([]); onClose(); }} title="選擇動作"
      action={<button className="btn btn-primary h-10 px-4" disabled={!sel.length} onClick={done}>加入{sel.length ? ` (${sel.length})` : ''}</button>}>
      {bar}
      <button className="mt-3 w-full card flex items-center gap-3 p-3 text-blue" onClick={() => setCreating(true)}>
        <Plus size={20} /> 建立新動作
      </button>
      <div className="mt-3 space-y-2">
        {list.map((e) => {
          const on = sel.includes(e.id);
          return (
            <button key={e.id} onClick={() => toggle(e.id)} className={cx('w-full card flex items-center gap-3 p-3 text-left min-h-[60px]', on && 'border-accent')}>
              <span className={cx('w-7 h-7 rounded-full border flex items-center justify-center shrink-0', on ? 'bg-accent border-accent text-black' : 'border-line2')}>
                {on ? <Check size={16} strokeWidth={3} /> : sel.length ? null : null}
              </span>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{e.name}</div>
                <div className="text-[13px] text-muted truncate">{e.targetMuscle || '—'}</div>
              </div>
              {e.trackingType === 'time' && <Timer size={16} className="text-muted" />}
              <CatTag c={e.category} />
            </button>
          );
        })}
      </div>
      <ExerciseForm open={creating} onClose={() => setCreating(false)} onSaved={(id) => setSel((s) => [...s, id])} />
    </Sheet>
  );
}

// ---------- 新增 / 編輯動作 ----------
export function ExerciseForm({ open, onClose, initial, onSaved }) {
  const { saveExercise } = useStore();
  const { notify } = useDialog();
  const blank = { name: '', category: '重訓', trackingType: 'weight_reps', targetMuscle: '' };
  const [f, setF] = useState(initial || blank);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) { setLastOpen(open); if (open) setF(initial || blank); }
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const equip = exEquip(f);
  const save = () => {
    if (!f.name.trim()) return notify('請輸入動作名稱', 'err');
    const video = parseVideo(f.video);
    if (video === null) return notify('影片連結看不懂，請貼上完整網址', 'err');
    const ex = { ...f, video: video || undefined, name: f.name.trim(), targetMuscle: (f.targetMuscle || '').trim(), note: (f.note || '').trim() || undefined, id: f.id || uid('ex'), equipment: equip, unilateral: !!f.unilateral, splitSides: !!(f.unilateral && f.splitSides), assisted: f.trackingType === 'weight_reps' && !!f.assisted };
    saveExercise(ex);
    notify(initial ? '已更新動作' : '已新增動作');
    onSaved?.(ex.id);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={initial ? '編輯動作' : '新增動作'} full={false}
      action={<button className="btn btn-primary h-10 px-5" onClick={save}>儲存</button>}>
      <label className="lbl">動作名稱</label>
      <input className="inp text-left" value={f.name} onChange={(e) => set('name')(e.target.value)} placeholder="例如：啞鈴側平舉" autoFocus />
      <label className="lbl mt-4">分類</label>
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => <Chip key={c} active={f.category === c} onClick={() => set('category')(c)}>{c}</Chip>)}
      </div>
      <label className="lbl mt-4">紀錄方式</label>
      <Segmented value={f.trackingType} onChange={set('trackingType')}
        options={[{ value: 'weight_reps', label: '重量 × 次數' }, { value: 'time', label: '計時（秒）' }]} />
      <label className="lbl mt-4">目標肌群</label>
      <input className="inp text-left" value={f.targetMuscle} onChange={(e) => set('targetMuscle')(e.target.value)} placeholder="例如：三角肌中束" />
      <label className="lbl mt-4">固定備註（訓練時會顯示）</label>
      <textarea id="ex-note" className="inp text-left h-20 py-2 leading-relaxed" value={f.note || ''} onChange={(e) => set('note')(e.target.value)} placeholder="例如：座椅調第 4 格、用繩索把手" />
      <label className="lbl mt-4">示範影片連結（選填）</label>
      <input id="ex-video" className="inp text-left" inputMode="url" autoCapitalize="off" autoCorrect="off" value={f.video || ''} onChange={(e) => set('video')(e.target.value)} placeholder="貼上 YouTube、IG、抖音的分享連結" />
      <p className="text-[12px] text-muted mt-1.5">有填的話，「看示範」會打開這支影片；沒填就開 YouTube 搜尋這個動作的教學。</p>
      {f.trackingType === 'weight_reps' && (
        <>
          <label className="lbl mt-4">器材</label>
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT.map((q) => <Chip key={q.value} active={equip === q.value} onClick={() => setF((x) => ({ ...x, equipment: q.value, step: undefined }))}>{q.label}</Chip>)}
          </div>
          {!isNoLoad(equip) && (
            <div className="card mt-3 px-4 py-3 flex items-center justify-between">
              <div><div className="text-[16px]">每次加重</div><div className="text-[13px] text-muted">建議加重時一次加多少</div></div>
              <Stepper value={exStep({ ...f, equipment: equip })} step={0.5} min={0.5} max={20} fmt={(v) => `${v} kg`} onChange={set('step')} label="每次加重" />
            </div>
          )}
        </>
      )}
      <div className="card mt-3 px-4">
        <Toggle checked={!!f.unilateral} onChange={set('unilateral')} label="單側動作（左右分開做）" hint="沒標左右的組算兩邊，訓練量 ×2；也能在組號選單標成只做左或右" />
        {f.unilateral && (
          <Toggle checked={!!f.splitSides} onChange={set('splitSides')} label="每組分左、右記錄" hint="每組變成左、右兩列，可以各填重量和次數（例如持拍手比較強）；做完左邊直接換右邊，兩邊做完才休息，「上次」也是左對左、右對右" />
        )}
        {f.trackingType === 'weight_reps' && (
          <Toggle checked={!!f.assisted} label="輔助重量（數字越大越輕鬆）" hint="例如輔助引體向上機：進步時建議減少輔助，PR 是最少的輔助，不算訓練容量"
            onChange={(v) => setF((x) => ({ ...x, assisted: v,
              ...(v && exEquip(x) === 'bodyweight' ? { equipment: 'machine', step: undefined } : {}),
              // 關掉時，若當初是自動從徒手換成器械的（名稱看起來是徒手動作），換回徒手
              ...(!v && x.equipment === 'machine' && guessEquipment(x.name) === 'bodyweight' ? { equipment: 'bodyweight', step: undefined } : {}) }))} />
        )}
      </div>
      <div className="h-6" />
    </Sheet>
  );
}

// ---------- 動作詳情 ----------
function ExerciseDetail({ ex, onClose, onEdit }) {
  const { logs, settings, deleteExercise } = useStore();
  const { confirm, notify } = useDialog();
  const unit = settings.unit;
  const sess = useMemo(() => (ex ? exerciseSessions(logs, ex.id) : []), [logs, ex]);
  if (!ex) return null;
  const isTime = ex.trackingType === 'time';
  const hasW = sess.some((s) => s.maxW > 0);
  const top = (k) => sess.reduce((b, s) => (!b || s[k] > b[k] ? s : b), null);
  const dl = (s) => (s ? parseYmd(s.log.date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }) : '');
  const W = (kg, sign) => `${sign && kg > 0 ? '+' : ''}${round1(toUnit(kg, unit))} ${unit}`;
  const big = (kg) => Math.round(toUnit(kg, unit)).toLocaleString();

  let prs = [], metrics = [];
  if (isTime) {
    const a = top('maxDur'), b = top('totalDur');
    prs = [
      { label: '最長一組', value: a ? fmtSec(a.maxDur) : '—', sub: dl(a) },
      { label: '單次最長總時間', value: b ? fmtSec(b.totalDur) : '—', sub: dl(b) },
      { label: '訓練次數', value: sess.length, sub: sess.length ? `最近 ${dl(sess[sess.length - 1])}` : '' },
    ];
    metrics = [
      { id: 'maxDur', label: '最長一組', markMax: true, fmt: (v) => fmtSec(Math.round(v)), data: sess.map((s) => ({ x: s.x, y: s.maxDur })) },
      { id: 'totalDur', label: '總時間', markMax: true, fmt: (v) => fmtSec(Math.round(v)), data: sess.map((s) => ({ x: s.x, y: s.totalDur })) },
    ];
  } else if (ex.assisted) {
    // 輔助動作：輔助越少越好
    const low = (k) => sess.filter((s) => s[k] != null).reduce((b, s) => (!b || s[k] < b[k] ? s : b), null);
    const a = low('minA'), b = top('maxReps');
    prs = [
      { label: '最少輔助', value: a ? fmtW(a.minA, unit) : '—', unit, sub: a ? `× ${a.best.reps ?? 0} 下 · ${dl(a)}` : '' },
      { label: '單組最多次數', value: b ? b.maxReps : '—', unit: '下', sub: dl(b) },
      { label: '訓練次數', value: sess.length, sub: sess.length ? `最近 ${dl(sess[sess.length - 1])}` : '' },
    ];
    metrics = [
      { id: 'minA', label: '輔助重量（越低越好）', fmt: (v, full) => (full ? W(v, false) : String(round1(toUnit(v, unit)))), data: sess.filter((s) => s.minA != null).map((s) => ({ x: s.x, y: s.minA, sub: `${fmtW(s.best.weight, unit)}${unit} × ${s.best.reps ?? 0}` })) },
      { id: 'maxReps', label: '單組最多次數', markMax: true, fmt: (v) => `${Math.round(v)}`, data: sess.map((s) => ({ x: s.x, y: s.maxReps })) },
    ];
  } else if (hasW) {
    const a = top('maxW'), b = top('e1rm'), c = top('volume');
    prs = [
      { label: '最大重量', value: a ? fmtW(a.maxW, unit) : '—', unit, sub: a ? `× ${a.best.reps ?? 0} 下 · ${dl(a)}` : '' },
      { label: '預估 1RM', value: b ? fmtW(b.e1rm, unit) : '—', unit, sub: dl(b) },
      { label: '單次最大容量', value: c ? big(c.volume) : '—', unit, sub: dl(c) },
    ];
    metrics = [
      { id: 'maxW', label: '最大重量', markMax: true, fmt: (v, full) => (full ? W(v, false) : String(round1(toUnit(v, unit)))), data: sess.map((s) => ({ x: s.x, y: s.maxW, sub: `${fmtW(s.best.weight, unit)}${unit} × ${s.best.reps ?? 0}` })) },
      { id: 'e1rm', label: '預估 1RM', markMax: true, fmt: (v, full) => (full ? W(v, false) : String(Math.round(toUnit(v, unit)))), data: sess.map((s) => ({ x: s.x, y: s.e1rm })) },
      ...(sess.some((s) => s.rpe) ? [{ id: 'rpe', label: '平均 RPE', fmt: (v) => String(Math.round(v * 10) / 10), data: sess.filter((s) => s.rpe).map((s) => ({ x: s.x, y: s.rpe, sub: `${fmtW(s.best.weight, unit)}${unit} × ${s.best.reps ?? 0}` })) }] : []),
      { id: 'volume', label: '訓練容量', markMax: true, fmt: (v, full) => (full ? `${big(v)} ${unit}` : big(v)), data: sess.map((s) => ({ x: s.x, y: s.volume, sub: `${countSets(s.record.sets.filter((x) => !x.isWarmup))} 組` })) },
    ];
  } else {
    const a = top('maxReps'), b = top('totalReps');
    prs = [
      { label: '單組最多次數', value: a ? a.maxReps : '—', unit: '下', sub: dl(a) },
      { label: '單次最多總次數', value: b ? b.totalReps : '—', unit: '下', sub: dl(b) },
      { label: '訓練次數', value: sess.length, sub: sess.length ? `最近 ${dl(sess[sess.length - 1])}` : '' },
    ];
    metrics = [
      { id: 'maxReps', label: '單組最多次數', markMax: true, fmt: (v) => `${Math.round(v)}`, data: sess.map((s) => ({ x: s.x, y: s.maxReps })) },
      { id: 'totalReps', label: '總次數', markMax: true, fmt: (v) => `${Math.round(v)}`, data: sess.map((s) => ({ x: s.x, y: s.totalReps })) },
    ];
  }

  const del = async () => {
    if (await confirm({ title: `刪除「${ex.name}」？`, message: '會同時從所有課表移除。過去的訓練紀錄會保留。', danger: true, okText: '刪除' })) {
      deleteExercise(ex.id); notify('已刪除動作'); onClose();
    }
  };
  const recent = [...sess].reverse();
  return (
    <Sheet open onClose={onClose} title={ex.name}
      action={<button className="icon-btn" onClick={onEdit} aria-label="編輯"><Pencil size={20} /></button>}>
      <div className="flex items-center gap-2"><CatTag c={ex.category} />{ex.unilateral && <span className="inline-flex items-center h-6 px-2 rounded-md border border-blue/40 bg-blue/10 text-blue text-[12px] font-medium">{ex.splitSides ? '單側 · 分左右' : '單側 ×2'}</span>}{ex.assisted && <span className="inline-flex items-center h-6 px-2 rounded-md border border-amber-400/40 bg-amber-400/10 text-amber-300 text-[12px] font-medium">輔助重量</span>}<span className="text-muted text-[14px] truncate">{ex.targetMuscle}</span></div>
      {ex.note && <div className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/5 px-3 py-2 text-[14px] text-amber-200 flex items-start gap-1.5"><StickyNote size={15} className="shrink-0 mt-0.5" />{ex.note}</div>}

      <VideoButtons ex={ex} />

      <div className="flex items-center gap-1.5 mt-5 mb-2 px-1 text-[13px] font-semibold text-muted"><Trophy size={15} className="text-accent" /> 個人紀錄（PR）</div>
      <div className="grid grid-cols-3 gap-2">
        {prs.map((p, i) => (
          <div key={p.label} className={cx('card p-3', i === 0 && sess.length && 'border-accent/50')}>
            <div className="text-[12px] text-muted leading-tight">{p.label}</div>
            <div className={cx('text-[22px] font-bold tabular-nums mt-1 font-display leading-none', i === 0 && sess.length && 'text-accent')}>
              {p.value}{p.value !== '—' && p.unit && <span className="text-[12px] font-medium text-muted ml-0.5">{p.unit}</span>}
            </div>
            {p.sub && <div className="text-[11px] text-muted mt-1 truncate">{p.sub}</div>}
          </div>
        ))}
      </div>

      <div className="mt-4">
        {sess.length ? <ChartCard key={ex.id} metrics={metrics} />
          : <Empty icon={Trophy} title="還沒有紀錄" text="完成一次訓練後，這裡會顯示 PR 與進步曲線。" />}
      </div>
      {ex.assisted && <p className="text-[12px] text-muted mt-2 px-1">輔助重量是機器幫忙撐的重量，越低代表越強；這個動作不算訓練容量。</p>}
      {!isTime && hasW && !ex.assisted && <p className="text-[12px] text-muted mt-2 px-1">預估 1RM 以 Epley 公式（重量 × (1 + 次數 / 30)）計算；訓練容量 = 重量 × 次數加總，不含熱身組。</p>}

      {recent.length > 0 && (
        <>
          <div className="mt-5 text-[13px] font-semibold text-muted px-1 mb-2">最近紀錄</div>
          <div className="space-y-2">
            {recent.slice(0, 20).map((s) => (
              <div key={s.log.id} className="card p-3">
                <div className="flex justify-between text-[13px] text-muted"><span>{parseYmd(s.log.date).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'short' })}</span><span className="truncate ml-2">{s.log.routineName}</span></div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                  {s.record.sets.map((x, i) => <span key={i} className="text-[15px]">{setText(x, s.record.trackingType || ex.trackingType, unit)}</span>)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <button className="btn btn-ghost w-full mt-6 text-red-400" onClick={del}><Trash2 size={18} /> 刪除這個動作</button>
    </Sheet>
  );
}

export const Stat = ({ label, value, unit, accent }) => (
  <div className="card p-3">
    <div className="text-[12px] text-muted">{label}</div>
    <div className={cx('text-2xl font-bold tabular-nums mt-0.5 font-display', accent && 'text-accent')}>{value}<span className="text-[13px] font-medium text-muted ml-0.5">{unit}</span></div>
  </div>
);

// ---------- 分頁：動作庫 ----------
export function ExercisesTab() {
  const { exercises, logs } = useStore();
  const { list, bar } = useFiltered(exercises);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null); // null | 'new' | exercise
  const counts = useMemo(() => {
    const m = {};
    logs.forEach((l) => l.records.forEach((r) => { m[r.exerciseId] = (m[r.exerciseId] || 0) + 1; }));
    return m;
  }, [logs]);
  const ex = detail && exercises.find((e) => e.id === detail);
  return (
    <div>
      <header className="flex items-center justify-between pt-2 pb-4">
        <h1 className="text-3xl font-bold">動作庫</h1>
        <button className="btn btn-primary h-11 px-4" onClick={() => setForm('new')}><Plus size={20} /> 新增</button>
      </header>
      {bar}
      <div className="mt-4 space-y-2">
        {list.map((e) => (
          <button key={e.id} onClick={() => setDetail(e.id)} className="w-full card flex items-center gap-3 p-3 text-left min-h-[64px] active:bg-card2">
            <VideoThumb ex={e} fallback={(
              <div className="w-10 h-10 rounded-xl bg-card2 flex items-center justify-center shrink-0 text-muted">
                {e.trackingType === 'time' ? <Timer size={20} /> : <Dumbbell size={20} />}
              </div>
            )} />
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate">{e.name}</div>
              <div className="text-[13px] text-muted truncate">{e.targetMuscle || '—'}{counts[e.id] ? ` · 練過 ${counts[e.id]} 次` : ''}</div>
            </div>
            <CatTag c={e.category} />
            <ChevronRight size={18} className="text-line2" />
          </button>
        ))}
        {!list.length && <Empty icon={Library} title="找不到動作" text="換個關鍵字，或新增一個自訂動作。" />}
      </div>
      {ex && <ExerciseDetail ex={ex} onClose={() => setDetail(null)} onEdit={() => setForm(ex)} />}
      <ExerciseForm open={!!form} initial={form === 'new' ? null : form} onClose={() => setForm(null)} />
    </div>
  );
}
