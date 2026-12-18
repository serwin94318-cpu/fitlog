import React, { useState } from 'react';
import { Activity, Trophy } from 'lucide-react';
import { Sheet, Toggle, cx } from './ui.jsx';
import { READINESS_ITEMS, readinessScore, readinessAdvice, MATCH_TEXT } from './lib.js';

// 開始訓練前：狀態檢查（睡眠、精神體力、肌肉痠痛，1～5 分，5 分最好）＋比賽提醒
// ask：要不要問三題；match：matchPhase() 的結果（比賽週才會傳）
// light：固定輕量的課表（賽前啟動），不提供減量與跳過腿部
export function ReadinessSheet({ title, ask = true, match, light = false, onStart, onClose }) {
  const [v, setV] = useState({});
  const matchWeek = !light && !!match && ['day', 'taper', 'week'].includes(match.phase);
  const nearMatch = !light && !!match && ['day', 'taper'].includes(match.phase);
  const [reduce, setReduce] = useState(matchWeek);
  const [skipLegs, setSkipLegs] = useState(nearMatch);
  const done = !ask || READINESS_ITEMS.every((x) => v[x.id]);
  const adv = ask && READINESS_ITEMS.every((x) => v[x.id]) ? readinessAdvice(v) : null;
  const lv = adv?.level ?? null;
  const [was, setWas] = useState(null);
  if (lv !== was) { setWas(lv); if (lv === 'low') setReduce(true); }
  const showReduce = !light && (matchWeek || (adv && adv.level !== 'high'));
  const mt = match?.phase && MATCH_TEXT[match.phase];
  return (
    <Sheet open onClose={onClose} title={ask ? '今天狀態如何？' : '開始訓練'} full={false}
      action={<button id="ready-skip" className="btn btn-ghost h-10 px-4 text-[14px]" onClick={() => onStart(null, false, false)}>略過</button>}>
      <div className="text-[13px] text-muted -mt-1 mb-3">{title}{ask ? ' · 1 分最差、5 分最好' : ''}</div>
      {light && <div id="ready-light" className="text-[13px] text-muted -mt-1 mb-3">這是固定輕量的課表，照課表做就好，不會減量或跳過動作。</div>}
      {mt && (
        <div id="ready-match" className={cx('rounded-2xl border p-3 mb-4 text-[14px] leading-relaxed', nearMatch ? 'border-orange-400/60 bg-orange-400/10' : 'border-orange-400/30 bg-orange-400/5')}>
          <div className="font-semibold flex items-center gap-1.5"><Trophy size={16} className="text-orange-400" /> {match.match.name} · {match.days === 0 ? '今天' : `${match.days} 天後`} · {mt.title}</div>
          <div className="text-neutral-300 mt-0.5">{mt.text}</div>
        </div>
      )}
      {ask && READINESS_ITEMS.map((x) => (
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
      {(showReduce || nearMatch) && (
        <div className="card px-4 mt-3">
          {showReduce && <Toggle checked={reduce} onChange={setReduce} label="幫我減量" hint="每個重訓動作少 1 組，建議重量降約 10%（輔助動作改成多一格輔助）" />}
          {nearMatch && <Toggle checked={skipLegs} onChange={setSkipLegs} label="跳過腿部動作" hint="深蹲、弓箭步、硬舉、提踵等先不做" />}
        </div>
      )}
      <button id="ready-start" className="btn btn-primary w-full h-14 mt-4 text-[17px]" disabled={!done} onClick={() => onStart(ask ? v : null, reduce && showReduce, skipLegs && nearMatch)}>
        {done ? '開始訓練' : '三項都選完就能開始'}
      </button>
      <div className="h-3" />
    </Sheet>
  );
}
