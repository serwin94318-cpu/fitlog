import React, { useState } from 'react';
import { Trophy, Trash2, Plus } from 'lucide-react';
import { useStore } from './store.jsx';
import { Sheet, useDialog, cx } from './ui.jsx';
import { uid, ymd, parseYmd, matchPhase, MATCH_TEXT } from './lib.js';

const md = (d) => parseYmd(d).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' });

// 比賽行事曆：新增、刪除比賽日期
export function MatchSheet({ onClose }) {
  const { settings, setSettings } = useStore();
  const { confirm, notify } = useDialog();
  const today = ymd();
  const matches = settings.matches || [];
  const [f, setF] = useState({ date: today, name: '' });
  const up = matches.filter((m) => m.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const past = matches.filter((m) => m.date < today).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
  const add = () => {
    if (!f.date) return notify('請選擇日期', 'err');
    const m = { id: uid('m'), date: f.date, name: f.name.trim() || '比賽' };
    setSettings((s) => ({ matches: [...(s.matches || []), m] }));
    setF({ date: today, name: '' });
    notify(`已加入 ${md(m.date)} ${m.name}`);
  };
  const del = async (m) => {
    if (!(await confirm({ title: `刪除「${m.name}」？`, message: md(m.date), danger: true, okText: '刪除' }))) return;
    setSettings((s) => ({ matches: (s.matches || []).filter((x) => x.id !== m.id) }));
  };
  const Row = ({ m, past: p }) => {
    const days = Math.round((parseYmd(m.date) - parseYmd(today)) / 86400000);
    return (
      <div className="flex items-center gap-3 py-2.5 border-b border-line last:border-b-0">
        <Trophy size={18} className={p ? 'text-muted' : 'text-orange-400'} />
        <div className="flex-1 min-w-0">
          <div className={cx('font-medium truncate', p && 'text-muted')}>{m.name}</div>
          <div className="text-[13px] text-muted">{md(m.date)}{!p && (days === 0 ? ' · 今天' : ` · 還有 ${days} 天`)}</div>
        </div>
        <button className="icon-btn text-muted -mr-2" aria-label={`刪除${m.name}`} onClick={() => del(m)}><Trash2 size={18} /></button>
      </div>
    );
  };
  return (
    <Sheet open onClose={onClose} title="比賽行事曆" full={false}>
      <div className="grid grid-cols-[1fr_1.3fr] gap-2">
        <label className="block"><span className="lbl">日期</span>
          <input id="match-date" type="date" className="inp" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
        <label className="block"><span className="lbl">名稱</span>
          <input id="match-name" className="inp text-left" placeholder="例如：市長盃" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
      </div>
      <button id="match-add" className="btn btn-primary w-full mt-3" onClick={add}><Plus size={18} /> 加入比賽</button>
      <div className="lbl mt-5">接下來的比賽</div>
      <div className="card px-4">{up.length ? up.map((m) => <Row key={m.id} m={m} />) : <div className="py-4 text-[14px] text-muted">還沒有排比賽</div>}</div>
      {past.length > 0 && (<><div className="lbl mt-5">最近的比賽</div><div className="card px-4">{past.map((m) => <Row key={m.id} m={m} past />)}</div></>)}
      <p className="text-[12px] text-muted mt-4 leading-relaxed">比賽前 7 天起，首頁會提醒你怎麼調整；開始訓練時也會建議減量，賽前 1～2 天會建議跳過腿部動作。</p>
      <div className="h-4" />
    </Sheet>
  );
}

// 首頁的比賽卡片：30 天內有比賽、或比賽隔天才顯示
export function MatchCard({ matches, onOpen }) {
  const mp = matchPhase(matches);
  if (!mp || (mp.phase == null && mp.days > 30)) return null;
  const t = mp.phase && MATCH_TEXT[mp.phase];
  const hot = mp.phase === 'day' || mp.phase === 'taper';
  return (
    <button id="match-card" onClick={onOpen} className={cx('card w-full mt-4 p-4 text-left', hot ? 'border-orange-400/60' : mp.phase ? 'border-orange-400/30' : '')}>
      <div className="flex items-center gap-2">
        <Trophy size={20} className="text-orange-400 shrink-0" />
        <div className="flex-1 min-w-0 font-semibold truncate">{mp.match.name}</div>
        <div className="text-[13px] text-muted shrink-0">{md(mp.match.date)}</div>
      </div>
      <div className="mt-1 text-[15px]">
        {mp.phase === 'after' ? '比賽隔天' : mp.days === 0 ? <b className="text-orange-400">就是今天！</b> : <>還有 <b className="text-orange-400 font-display text-xl">{mp.days}</b> 天</>}
        {t && <span className="text-muted"> · {t.title}</span>}
      </div>
      {t && <div className="text-[13px] text-neutral-300 mt-1 leading-relaxed">{t.text}</div>}
    </button>
  );
}
