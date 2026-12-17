import React, { useState } from 'react';
import { CalendarPlus, Zap } from 'lucide-react';
import { useStore } from './store.jsx';
import { Sheet, Stepper, useDialog, cx } from './ui.jsx';
import { buildWorkout } from './workout.jsx';
import { ymd, parseYmd } from './lib.js';

// 補登過去的訓練：選日期、開始時間、總時間與課表，進入「補登模式」的訓練畫面
export function BackfillSetup({ open, onClose, initialDate }) {
  const { routines, settings, active, setActive, logs, exercises } = useStore();
  const { confirm, notify } = useDialog();
  const today = ymd();
  const [f, setF] = useState({ date: today, time: '18:00', minutes: 60, routineId: '' });
  const [was, setWas] = useState(false);
  if (open !== was) {
    setWas(open);
    if (open) setF((x) => ({ ...x, date: initialDate && initialDate <= today ? initialDate : today }));
  }

  const go = async () => {
    const [h, mi] = (f.time || '18:00').split(':').map(Number);
    const d = parseYmd(f.date); d.setHours(h || 0, mi || 0, 0, 0);
    if (d.getTime() > Date.now()) return notify('補登時間不能在未來', 'err');
    if (active && !(await confirm({ title: '已有進行中的訓練', message: `要放棄「${active.routineName}」並開始補登嗎？`, danger: true, okText: '放棄並補登' }))) return;
    const r = routines.find((x) => x.id === f.routineId) || null;
    setActive({ ...buildWorkout(r, settings, { logs, exercises, before: d.getTime() }), startedAt: d.getTime(), backfill: { durationSeconds: f.minutes * 60 } });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="補登過去的訓練" full={false}
      action={<button className="btn btn-primary h-10 px-5" onClick={go}>下一步</button>}>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="lbl">日期</span>
          <input id="bf-date" type="date" className="inp" value={f.date} max={today} onChange={(e) => setF({ ...f, date: e.target.value || today })} />
        </label>
        <label className="block"><span className="lbl">開始時間</span>
          <input id="bf-time" type="time" className="inp" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        </label>
      </div>
      <div className="card mt-3 px-4 py-3 flex items-center justify-between">
        <div><div className="text-[16px]">訓練總時間</div><div className="text-[12px] text-muted">會記成這次的訓練時長</div></div>
        <Stepper value={f.minutes} min={5} max={300} step={5} fmt={(v) => `${v} 分`} onChange={(v) => setF({ ...f, minutes: v })} label="訓練分鐘" />
      </div>
      <div className="lbl mt-5">課表</div>
      <div className="space-y-2">
        <button onClick={() => setF({ ...f, routineId: '' })}
          className={cx('w-full card p-3 flex items-center gap-3 text-left min-h-[56px]', !f.routineId && 'border-accent')}>
          <Zap size={18} className="text-blue" /> <span className="font-medium">空白（自己加動作）</span>
        </button>
        {routines.map((r) => (
          <button key={r.id} onClick={() => setF({ ...f, routineId: r.id })}
            className={cx('w-full card p-3 text-left min-h-[56px]', f.routineId === r.id && 'border-accent')}>
            <div className="font-medium truncate">{r.name}</div>
            <div className="text-[12px] text-muted">{r.exercises.length} 個動作</div>
          </button>
        ))}
      </div>
      <p className="text-[13px] text-muted mt-4 flex gap-2"><CalendarPlus size={16} className="shrink-0 mt-0.5" />下一步會打開訓練畫面，像平常一樣填重量、次數並勾選完成的組，最後按「儲存補登」。補登模式不會跳出休息倒數。</p>
      <div className="h-4" />
    </Sheet>
  );
}
