import React, { useState } from 'react';
import { Activity, Feather } from 'lucide-react';
import { useStore } from './store.jsx';
import { Sheet, Stepper, useDialog, cx } from './ui.jsx';
import { uid, ymd, parseYmd, hm, SPORT_TYPES, SRPE_HINT, loadStats, LOAD_TEXT, matchPhase } from './lib.js';

const pad = (n) => String(n).padStart(2, '0');

// 記錄（或編輯）一次羽球練習
export function SportSheet({ log, initialDate, onClose }) {
  const { addLog, updateLog, logs, autoBackup } = useStore();
  const { notify } = useDialog();
  const today = ymd();
  const t0 = log ? new Date(log.startedAt) : null;
  const [f, setF] = useState(() => ({
    date: log?.date || (initialDate && initialDate <= today ? initialDate : today),
    time: t0 ? `${pad(t0.getHours())}:${pad(t0.getMinutes())}` : `${pad(new Date().getHours())}:00`,
    minutes: log ? Math.max(5, Math.round(log.durationSeconds / 60)) : 90,
    type: log?.sport?.type || 'practice',
    rpe: log?.sport?.rpe || null,
    note: log?.sport?.note || '',
  }));
  const save = () => {
    if (!f.rpe) return notify('請選擇整體強度', 'err');
    const [h, mi] = (f.time || '00:00').split(':').map(Number);
    const d = parseYmd(f.date); d.setHours(h || 0, mi || 0, 0, 0);
    if (d.getTime() > Date.now() + 60000) return notify('時間不能在未來', 'err');
    const label = SPORT_TYPES.find((x) => x.value === f.type)?.label || '練球';
    const next = {
      ...(log || {}), id: log?.id || uid('log'), date: f.date, startedAt: d.getTime(), routineName: `羽球（${label}）`,
      durationSeconds: f.minutes * 60, records: [], mode: 'sport', sport: { type: f.type, rpe: f.rpe, note: f.note.trim() || undefined },
    };
    if (log) { updateLog(next); autoBackup(logs.map((l) => (l.id === next.id ? next : l))); notify('已更新羽球紀錄'); }
    else { addLog(next); autoBackup([next, ...logs]); notify(`已記錄羽球 ${f.minutes} 分 · 負荷 ${f.minutes * f.rpe}`); }
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={log ? '編輯羽球紀錄' : '記錄羽球'} full={false}
      action={<button id="sport-save" className="btn btn-primary h-10 px-5" onClick={save}>儲存</button>}>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="lbl">日期</span>
          <input id="sport-date" type="date" className="inp" value={f.date} max={today} onChange={(e) => setF({ ...f, date: e.target.value || f.date })} />
        </label>
        <label className="block"><span className="lbl">開始時間</span>
          <input id="sport-time" type="time" className="inp" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        </label>
      </div>
      <div className="card mt-3 px-4 py-3 flex items-center justify-between">
        <div className="text-[16px]">時間</div>
        <Stepper value={f.minutes} min={5} max={300} step={15} fmt={(v) => `${v} 分`} onChange={(v) => setF({ ...f, minutes: v })} label="羽球分鐘" />
      </div>
      <div className="lbl mt-4">類型</div>
      <div className="grid grid-cols-4 gap-2">
        {SPORT_TYPES.map((x) => (
          <button key={x.value} onClick={() => setF({ ...f, type: x.value })}
            className={cx('h-11 rounded-xl text-[14px] border', f.type === x.value ? 'bg-white text-black border-white font-semibold' : 'border-line bg-card')}>{x.label}</button>
        ))}
      </div>
      <div className="lbl mt-4">整體強度（打完後回想整場有多累）{f.rpe ? <span className="text-white"> · {f.rpe}（{SRPE_HINT[f.rpe]}）</span> : ''}</div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <button key={n} id={`sport-rpe-${n}`} onClick={() => setF({ ...f, rpe: n })}
            className={cx('h-11 rounded-xl font-semibold tabular-nums border', f.rpe === n ? 'bg-blue text-white border-blue' : 'border-line bg-card')}>{n}</button>
        ))}
      </div>
      <label className="block mt-4"><span className="lbl">備註（選填）</span>
        <input id="sport-note" className="inp text-left" placeholder="例如：多拍練習、雙打比賽 3 場" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </label>
      {f.rpe && <p className="text-[13px] text-muted mt-3">訓練負荷 = {f.minutes} 分 × 強度 {f.rpe} = <b className="text-white">{f.minutes * f.rpe}</b></p>}
      <div className="h-4" />
    </Sheet>
  );
}

// 訓練負荷卡片：最近 7 天 vs 前 4 週平均
export function LoadCard({ logs, matches, compact = false }) {
  const s = loadStats(logs);
  const mp = matchPhase(matches);
  const matchWeek = mp && ['taper', 'week'].includes(mp.phase) && s.chronic > 0;
  const t = s.level && LOAD_TEXT[s.level];
  if (compact) {
    if (!t || (s.level !== 'high' && s.level !== 'raised')) return null;
    return (
      <div id="load-warning" className={cx('card mt-4 p-4', s.level === 'high' ? 'border-red-400/50' : 'border-amber-400/50')}>
        <div className="font-semibold flex items-center gap-1.5"><Activity size={18} className={s.level === 'high' ? 'text-red-400' : 'text-amber-400'} /> {t.title}：最近 7 天是平常的 {Math.round(s.ratio * 100)}%</div>
        <div className="text-[13px] text-muted mt-1 leading-relaxed">{t.text}</div>
      </div>
    );
  }
  const color = { high: 'text-red-400', raised: 'text-amber-400', ok: 'text-accent', low: 'text-muted' }[s.level] || 'text-muted';
  return (
    <div id="load-card" className="card p-4">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold text-muted flex items-center gap-1.5"><Activity size={15} /> 訓練負荷（最近 7 天）</div>
        {s.ratio != null && <div className={cx('text-[13px] font-semibold', color)}>{t.title} · {Math.round(s.ratio * 100)}%</div>}
      </div>
      <div className="flex items-end gap-4 mt-2">
        <div className="font-display text-4xl font-bold tabular-nums leading-none">{s.acute.toLocaleString()}</div>
        <div className="text-[13px] text-muted pb-0.5">重訓 {s.acuteGym.toLocaleString()} · 羽球 {s.acuteSport.toLocaleString()}<br />前 4 週平均每週 {Math.round(s.chronic).toLocaleString()}</div>
      </div>
      <p className="text-[12px] text-muted mt-3 leading-relaxed">
        {s.enough ? t?.text || '前 4 週沒有負荷資料。' : '負荷 = 分鐘 × 整體強度（1～10）。紀錄滿 3 週後，才會跟你平常的負荷比較。'}
        {s.est && ' 部分重訓沒有填強度，以 6 估計。'}
      </p>
      {matchWeek && (
        <div id="load-match" className="mt-2 rounded-xl border border-orange-400/40 bg-orange-400/10 px-3 py-2 text-[13px]">
          {mp.match.name} 在 {mp.days} 天後：這 7 天建議控制在 <b>{Math.round(s.chronic * 0.7).toLocaleString()}</b> 以內（平常的 70%），目前 {s.acute.toLocaleString()}{s.acute > s.chronic * 0.7 ? '，已經超過了，接下來以輕鬆為主' : ''}。
        </div>
      )}
    </div>
  );
}

export const SportIcon = Feather;
