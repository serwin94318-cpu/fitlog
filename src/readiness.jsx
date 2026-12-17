import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import { Sheet, Toggle, cx } from './ui.jsx';
import { READINESS_ITEMS, readinessScore, readinessAdvice } from './lib.js';

// 訓練前狀態檢查：睡眠、精神體力、肌肉痠痛（1～5 分，5 分最好）
export function ReadinessSheet({ title, onStart, onClose }) {
  const [v, setV] = useState({});
  const [reduce, setReduce] = useState(false);
  const done = READINESS_ITEMS.every((x) => v[x.id]);
  const adv = done ? readinessAdvice(v) : null;
  const [was, setWas] = useState(null);
  const lv = adv?.level ?? null;
  if (lv !== was) { setWas(lv); setReduce(lv === "low"); }
  return (
    <Sheet open onClose={onClose} title="今天狀態如何？" full={false}
      action={<button id="ready-skip" className="btn btn-ghost h-10 px-4 text-[14px]" onClick={() => onStart(null, false)}>略過</button>}>
      <div className="text-[13px] text-muted -mt-1 mb-3">{title} · 1 分最差、5 分最好</div>
      {READINESS_ITEMS.map((x) => (
        <div key={x.id} className="mb-4">
          <div className="flex items-baseline justify-between mb-1.5">
            <span className="text-[16px] font-medium">{x.label}</span>
            <span className="text-[12px] text-muted">1 {x.lo} → 5 {x.hi}</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} id={`ready-${x.id}-${n}`} onClick={() => setV({ ...v, [x.id]: n })}
                className={cx('h-12 rounded-xl font-semibold tabular-nums border', v[x.id] === n ? (n <= 2 ? 'bg-red-400 text-black border-red-400' : n === 3 ? 'bg-amber-400 text-black border-amber-400' : 'bg-accent text-black border-accent') : 'border-line bg-card')}>{n}</button>
            ))}
          </div>
        </div>
      ))}
      {adv && (
        <div id="ready-advice" className={cx('rounded-2xl border p-3 text-[14px] leading-relaxed', adv.level === 'low' ? 'border-red-400/40 bg-red-400/10' : adv.level === 'mid' ? 'border-amber-400/40 bg-amber-400/10' : 'border-accent/40 bg-accent/10')}>
          <div className="font-semibold flex items-center gap-1.5"><Activity size={16} /> 狀態 {readinessScore(v)} / 15 · {adv.title}</div>
          <div className="text-neutral-300 mt-0.5">{adv.text}</div>
        </div>
      )}
      {adv && adv.level !== 'high' && (
        <div className="card px-4 mt-3">
          <Toggle checked={reduce} onChange={setReduce} label="幫我減量" hint="每個重訓動作少 1 組，建議重量降約 10%" />
        </div>
      )}
      <button id="ready-start" className="btn btn-primary w-full h-14 mt-4 text-[17px]" disabled={!done} onClick={() => onStart(v, reduce && adv?.level !== 'high')}>
        {done ? '開始訓練' : '三項都選完就能開始'}
      </button>
      <div className="h-3" />
    </Sheet>
  );
}
