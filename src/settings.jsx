import React, { useRef, useState } from 'react';
import { Download, Upload, Copy, ClipboardPaste, Trash2, Scale, Smartphone, Bell, AlertTriangle, Plus, HeartPulse, ChevronDown } from 'lucide-react';
import { useStore, validateBackup, storageOK } from './store.jsx';
import { Section, Segmented, Stepper, Toggle, Sheet, useDialog, cx } from './ui.jsx';
import { ChartCard } from './charts.jsx';
import { ymd, parseYmd, fmtSec, fmtW, num, fromUnit, toUnit, round1, alertDone, unlockAudio } from './lib.js';

export function SettingsTab() {
  const store = useStore();
  const { settings, setSettings, bodyMetrics, addMetric, deleteMetric, markHealthSent, logs, exercises, routines, replaceAll, resetAll } = store;
  const { confirm, notify } = useDialog();
  const unit = settings.unit;
  const fileRef = useRef();
  const [m, setM] = useState({ date: ymd(), weight: '', bodyFat: '', waist: '' });
  const [paste, setPaste] = useState(null); // null | {mode:'export'|'import', text}

  const backupJson = () => JSON.stringify({
    app: 'fitlog', version: 1, exportedAt: new Date().toISOString(),
    exercises, routines, logs, bodyMetrics, settings,
  }, null, 2);
  const fname = () => `fitlog-backup-${ymd()}.json`;

  const exportFile = async () => {
    const json = backupJson();
    try {
      const dl = window.claude?.use ? await window.claude.use('downloads') : null;
      if (dl) {
        try { await dl.save({ filename: fname(), data: json }); notify('備份已匯出'); return; }
        catch (e) { if (e?.code === 'declined') return; }
      }
    } catch {}
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = fname();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      notify('已開始下載備份檔；若沒有反應，請改用「複製 JSON」');
    } catch { setPaste({ mode: 'export', text: json }); }
  };
  const copyJson = async () => {
    const json = backupJson();
    try { await navigator.clipboard.writeText(json); notify('備份 JSON 已複製到剪貼簿'); }
    catch { setPaste({ mode: 'export', text: json }); }
  };

  const restore = async (text) => {
    let d;
    try { d = JSON.parse(text); } catch { return notify('不是有效的 JSON 檔', 'err'); }
    if (!validateBackup(d)) return notify('格式不符：缺少 exercises / routines / logs', 'err');
    const ok = await confirm({
      title: '用備份覆蓋目前資料？',
      message: `備份內含 ${d.logs.length} 筆訓練、${d.routines.length} 個課表、${d.exercises.length} 個動作。目前手機上的資料會被取代。`,
      danger: true, okText: '還原',
    });
    if (!ok) return;
    replaceAll(d); setPaste(null); notify('資料已還原');
  };
  const onFile = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    const r = new FileReader();
    r.onload = () => restore(String(r.result));
    r.onerror = () => notify('讀取檔案失敗', 'err');
    r.readAsText(f);
  };

  const health = settings.health;
  const [showAll, setShowAll] = useState(false);
  const toPayload = (x) => ({
    date: x.date,
    ...(x.weight != null ? { weight: round1(x.weight) } : {}),
    ...(x.bodyFat != null ? { bodyFat: x.bodyFat } : {}),
    ...(x.waist != null ? { waist: x.waist } : {}),
  });
  const runShortcut = (name, data) => {
    const url = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(JSON.stringify(data))}`;
    try {
      const a = document.createElement('a'); a.href = url; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
    } catch { try { location.href = url; } catch {} }
  };
  const sendToHealth = (x) => { runShortcut(health.shortcut, toPayload(x)); markHealthSent([x.id]); };
  const BATCH = 60;
  const unsent = bodyMetrics.filter((x) => !x.healthSentAt);
  const bulkSend = async () => {
    let list = unsent;
    if (!list.length) {
      if (!(await confirm({ title: '全部都傳過了', message: `要把全部 ${bodyMetrics.length} 筆重新傳一次嗎？健康 App 裡可能會出現重複的資料。`, okText: '全部重傳' }))) return;
      list = bodyMetrics;
    }
    const batch = [...list].reverse().slice(0, BATCH); // 由舊到新
    const more = list.length - batch.length;
    if (!(await confirm({ title: `補傳 ${batch.length} 筆到健康？`, message: `會開啟捷徑「${health.bulkShortcut}」一次寫入 ${batch[0].date} ～ ${batch[batch.length - 1].date} 的資料。${more ? `還剩 ${more} 筆，傳完回來再按一次。` : ''}`, okText: '開始補傳' }))) return;
    runShortcut(health.bulkShortcut, { items: batch.map(toPayload) });
    markHealthSent(batch.map((x) => x.id));
  };
  const saveMetric = () => {
    const w = num(m.weight), bf = num(m.bodyFat), ws = num(m.waist);
    if (w == null && bf == null && ws == null) return notify('至少填寫一項數據', 'err');
    const rec = { id: `bm_${m.date}`, date: m.date, weight: w == null ? null : fromUnit(w, unit), bodyFat: bf, waist: ws };
    addMetric(rec);
    setM({ date: ymd(), weight: '', bodyFat: '', waist: '' });
    if (health.enabled && health.auto) { runShortcut(health.shortcut, toPayload(rec)); markHealthSent([rec.id]); notify('已記錄，正在開啟捷徑寫入健康'); }
    else notify('已記錄身體數據');
  };
  const latest = bodyMetrics.find((x) => x.weight != null);
  const prevW = latest && bodyMetrics.find((x) => x.weight != null && x.date < latest.date);
  const diff = latest && prevW ? round1(toUnit(latest.weight - prevW.weight, unit)) : null;

  return (
    <div>
      <header className="pt-2 pb-2"><h1 className="text-3xl font-bold">設定與數據</h1></header>
      {!storageOK && (
        <div className="card border-amber-500/50 bg-amber-500/10 p-3 mt-3 flex gap-2 text-[14px] text-amber-200">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" /> 這個瀏覽器目前無法使用 localStorage，資料在關閉頁面後會消失。請記得匯出備份。
        </div>
      )}

      {/* 身體數據 */}
      <Section title="身體數據">
        <div className="card p-4">
          <div className="flex items-end gap-3">
            <Scale size={22} className="text-accent mb-1" />
            <div className="flex-1">
              <div className="text-[12px] text-muted">目前體重</div>
              <div className="font-display text-4xl font-bold tabular-nums leading-none mt-1">{latest ? fmtW(latest.weight, unit) : '—'}<span className="text-base text-muted ml-1 font-medium">{latest ? unit : ''}</span></div>
            </div>
            {diff != null && <div className={cx('text-[14px] font-semibold tabular-nums', diff > 0 ? 'text-orange-400' : diff < 0 ? 'text-accent' : 'text-muted')}>{diff > 0 ? '+' : ''}{diff} {unit}</div>}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <Field label="日期"><input type="date" className="inp" value={m.date} max={ymd()} onChange={(e) => setM({ ...m, date: e.target.value || ymd() })} /></Field>
            <Field label={`體重 (${unit})`}><input className="inp" inputMode="decimal" placeholder={latest ? fmtW(latest.weight, unit) : '0'} value={m.weight} onChange={(e) => setM({ ...m, weight: e.target.value })} /></Field>
            <Field label="體脂 (%)"><input className="inp" inputMode="decimal" placeholder="選填" value={m.bodyFat} onChange={(e) => setM({ ...m, bodyFat: e.target.value })} /></Field>
            <Field label="腰圍 (cm)"><input className="inp" inputMode="decimal" placeholder="選填" value={m.waist} onChange={(e) => setM({ ...m, waist: e.target.value })} /></Field>
          </div>
          <button className="btn btn-primary w-full mt-3" onClick={saveMetric}><Plus size={18} /> 記錄</button>
        </div>
        {(() => {
          const asc = [...bodyMetrics].reverse();
          const pt = (k, f = (v) => v) => asc.filter((x) => x[k] != null).map((x) => ({ x: parseYmd(x.date).getTime(), y: f(x[k]) }));
          const ms = [
            { id: 'w', label: '體重', neutral: true, fmt: (v, full) => `${round1(v)}${full ? ` ${unit}` : ''}`, data: pt('weight', (v) => toUnit(v, unit)) },
            { id: 'bf', label: '體脂', neutral: true, fmt: (v, full) => `${round1(v)}${full ? ' %' : ''}`, data: pt('bodyFat') },
            { id: 'ws', label: '腰圍', neutral: true, fmt: (v, full) => `${round1(v)}${full ? ' cm' : ''}`, data: pt('waist') },
          ].filter((m) => m.data.length);
          return ms.length ? <div className="mt-2"><ChartCard key={unit} metrics={ms} /></div> : null;
        })()}
        {bodyMetrics.length > 0 && (
          <div className="card mt-2 divide-y divide-line">
            {bodyMetrics.slice(0, showAll ? undefined : 8).map((x) => (
              <div key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-[15px]">
                <span className="text-muted w-20 shrink-0 tabular-nums">{parseYmd(x.date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}</span>
                <span className="flex-1 tabular-nums truncate">
                  {x.weight != null && <b className="font-semibold">{fmtW(x.weight, unit)} {unit}</b>}
                  {x.bodyFat != null && <span className="text-muted"> · {x.bodyFat}%</span>}
                  {x.waist != null && <span className="text-muted"> · 腰 {x.waist}cm</span>}
                </span>
                {health.enabled && <button className={cx('icon-btn', x.healthSentAt ? 'text-pink-400' : 'text-muted')} aria-label={x.healthSentAt ? '已傳送，再傳一次到 Apple 健康' : '傳送到 Apple 健康'} onClick={() => sendToHealth(x)}><HeartPulse size={18} fill={x.healthSentAt ? 'currentColor' : 'none'} /></button>}
                <button className="icon-btn text-muted -mr-2" aria-label="刪除" onClick={async () => { if (await confirm({ title: '刪除這筆身體數據？', danger: true, okText: '刪除' })) deleteMetric(x.id); }}><Trash2 size={17} /></button>
              </div>
            ))}
            {bodyMetrics.length > 8 && (
              <button className="w-full h-12 text-[14px] text-muted" onClick={() => setShowAll(!showAll)}>{showAll ? '收起' : `顯示全部 ${bodyMetrics.length} 筆`}</button>
            )}
          </div>
        )}
      </Section>

      {/* 偏好 */}
      <Section title="訓練偏好">
        <div className="card px-4 py-3">
          <div className="text-[16px] mb-2">重量單位</div>
          <Segmented value={unit} onChange={(v) => setSettings({ unit: v })} options={[{ value: 'kg', label: '公斤 kg' }, { value: 'lb', label: '磅 lb' }]} />
          <div className="flex items-center justify-between py-4 border-b border-line">
            <div><div className="text-[16px]">預設組間休息</div><div className="text-[13px] text-muted">新加入的動作使用此秒數</div></div>
            <Stepper value={settings.defaultRest} step={15} min={0} max={600} fmt={fmtSec} onChange={(v) => setSettings({ defaultRest: v })} label="預設休息" />
          </div>
          <Toggle checked={settings.askRpe} onChange={(v) => setSettings({ askRpe: v })} label="完成一組後詢問 RPE" hint="自覺強度 6~10，可略過；也能點組號再補" />
          <Toggle checked={settings.sound} onChange={(v) => setSettings({ sound: v })} label="提示音效" hint="休息結束與計時結束時響鈴" />
          <Toggle checked={settings.vibrate} onChange={(v) => setSettings({ vibrate: v })} label="震動" hint="iPhone Safari 不支援網頁震動" />
          <button className="btn btn-ghost w-full mt-1 mb-1" onClick={() => { unlockAudio(); alertDone(settings); }}><Bell size={18} /> 測試提醒</button>
        </div>
      </Section>

      {/* 備份 */}
      <Section title="資料備份">
        <div className="card p-4">
          <div className="text-[14px] text-muted">
            資料只存在這台裝置的瀏覽器裡：{logs.length} 筆訓練、{routines.length} 個課表、{exercises.length} 個動作、{bodyMetrics.length} 筆身體數據。建議定期匯出備份。
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button className="btn btn-primary" onClick={exportFile}><Download size={18} /> 匯出 JSON</button>
            <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}><Upload size={18} /> 匯入 JSON</button>
            <button className="btn btn-ghost" onClick={copyJson}><Copy size={18} /> 複製 JSON</button>
            <button className="btn btn-ghost" onClick={() => setPaste({ mode: 'import', text: '' })}><ClipboardPaste size={18} /> 貼上還原</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
        </div>
      </Section>

      <Section title="Apple 健康（透過捷徑）">
        <div className="card px-4 py-2">
          <Toggle checked={health.enabled} onChange={(v) => setSettings({ health: { ...health, enabled: v } })} label="啟用「傳送到健康」" hint="把體重、體脂、腰圍寫入 iPhone 健康 App" />
          {health.enabled && (
            <>
              <Toggle checked={health.auto} onChange={(v) => setSettings({ health: { ...health, auto: v } })} label="記錄後自動傳送" hint="關閉時，可在每筆紀錄旁按愛心手動傳送" />
              <label className="block py-3 border-t border-line">
                <span className="block text-[13px] text-muted mb-1">捷徑名稱（要和捷徑 App 裡的名稱一模一樣）</span>
                <input id="health-shortcut" className="inp text-left" value={health.shortcut} onChange={(e) => setSettings({ health: { ...health, shortcut: e.target.value } })} />
              </label>
              <button className="btn btn-ghost w-full" disabled={!bodyMetrics.length} onClick={() => sendToHealth(bodyMetrics[0])}><HeartPulse size={18} className="text-pink-400" /> 傳送最新一筆測試</button>
              <label className="block py-3 mt-3 border-t border-line">
                <span className="block text-[13px] text-muted mb-1">補傳用的捷徑名稱</span>
                <input id="health-bulk-shortcut" className="inp text-left" value={health.bulkShortcut} onChange={(e) => setSettings({ health: { ...health, bulkShortcut: e.target.value } })} />
              </label>
              <button className="btn btn-primary w-full mb-3" disabled={!bodyMetrics.length} onClick={bulkSend}>
                <HeartPulse size={18} /> {unsent.length ? `補傳尚未傳送的 ${unsent.length} 筆` : '全部重新補傳'}
              </button>
            </>
          )}
        </div>
        <details className="card mt-2 group">
          <summary className="list-none cursor-pointer px-4 h-14 flex items-center justify-between text-[15px] font-medium">
            如何建立捷徑（一次就好）<ChevronDown size={18} className="text-muted transition group-open:rotate-180" />
          </summary>
          <ol className="px-4 pb-4 pl-9 list-decimal space-y-2 text-[14px] text-neutral-300 leading-relaxed">
            <li>打開 iPhone「捷徑」App → 右上角 <b className="text-white">＋</b> 新增捷徑，名稱取為 <b className="text-white">{health.shortcut || 'FitLog 身體數據'}</b>。</li>
            <li>加入動作「<b className="text-white">取得字典</b>」（Get Dictionary from Input），輸入選「<b className="text-white">捷徑輸入</b>」。</li>
            <li>加入「<b className="text-white">取得字典值</b>」，鍵輸入 <code className="text-accent">date</code>，再加入「<b className="text-white">從輸入取得日期</b>」（輸入選這個字典值）。這是紀錄的日期。</li>
            <li>加入「<b className="text-white">取得字典值</b>」，鍵輸入 <code className="text-accent">weight</code>。</li>
            <li>加入「<b className="text-white">如果</b>」→ 條件選「<b className="text-white">有任何值</b>」；在裡面加入「<b className="text-white">記錄健康樣本</b>」，類型選「體重」，數值選上一步的字典值，單位選 <b className="text-white">kg</b>（App 一律以 kg 傳送）；點開「日期」欄，改成第 3 步取得的日期。</li>
            <li>重複第 4～5 步：鍵 <code className="text-accent">bodyFat</code> → 類型「體脂肪率」（單位 %）；鍵 <code className="text-accent">waist</code> → 類型「腰圍」（單位 cm）。</li>
            <li>第一次執行時，iPhone 會問是否允許捷徑寫入健康資料，選「允許」。</li>
            <li>回到 FitLog 記錄一筆，按愛心或開啟自動傳送。捷徑跑完後，點左上角的「◀ 返回」回到 FitLog。</li>
          </ol>
          <p className="px-4 pb-4 text-[12px] text-muted">這個功能要從自己的網址（例如 GitHub Pages）開啟才可靠，在 claude.ai 預覽中點了可能沒反應。</p>
        </details>
        <details className="card mt-2 group">
          <summary className="list-none cursor-pointer px-4 h-14 flex items-center justify-between text-[15px] font-medium">
            如何建立「補傳」捷徑（一次傳很多筆）<ChevronDown size={18} className="text-muted transition group-open:rotate-180" />
          </summary>
          <ol className="px-4 pb-4 pl-9 list-decimal space-y-2 text-[14px] text-neutral-300 leading-relaxed">
            <li>最快的做法：在捷徑 App 長按「{health.shortcut || 'FitLog 身體數據'}」→ <b className="text-white">複製</b>，把複本改名為 <b className="text-white">{health.bulkShortcut || 'FitLog 補傳'}</b>。</li>
            <li>在複本最上面「取得字典」的下面，加入「<b className="text-white">取得字典值</b>」，鍵輸入 <code className="text-accent">items</code>。</li>
            <li>加入「<b className="text-white">重複執行每個項目</b>」，項目選上一步的字典值。</li>
            <li>把原本後面所有動作（取得 <code>date</code>／<code>weight</code>／<code>bodyFat</code>／<code>waist</code> 和各個「如果」）拖進「重複執行」裡面，並把每個「取得字典值」的字典改成「<b className="text-white">重複項目</b>」。</li>
            <li>回到 FitLog 按「補傳尚未傳送的 N 筆」。每次最多 {BATCH} 筆，捷徑跑完點左上角「◀ 返回」，還有剩就再按一次。</li>
          </ol>
          <p className="px-4 pb-4 text-[12px] text-muted">App 會記住哪些已傳過（列表上的愛心會變實心），避免重複寫入。</p>
        </details>
      </Section>

      <Section title="加入手機主畫面">
        <div className="card p-4 flex gap-3 text-[14px] text-neutral-300 leading-relaxed">
          <Smartphone size={22} className="text-blue shrink-0 mt-0.5" />
          <div>
            <b className="text-white">iPhone：</b>用 Safari 開啟 → 分享 → 加入主畫面。<br />
            <b className="text-white">Android：</b>用 Chrome 開啟 → 右上選單 → 安裝應用程式／加到主畫面。
          </div>
        </div>
      </Section>

      <Section title="危險區域">
        <button className="btn btn-ghost w-full text-red-400" onClick={async () => {
          if (await confirm({ title: '清除所有資料？', message: '訓練紀錄、自訂動作與課表都會刪除並恢復成預設值。建議先匯出備份。', danger: true, okText: '全部清除' })) { resetAll(); notify('已恢復預設資料'); }
        }}><Trash2 size={18} /> 清除所有資料</button>
      </Section>
      <div className="text-center text-[12px] text-line2 mt-8">FitLog v1.0 · 第一階段 MVP</div>

      <Sheet open={!!paste} onClose={() => setPaste(null)} title={paste?.mode === 'export' ? '備份 JSON' : '貼上備份 JSON'}
        action={paste?.mode === 'import' && <button className="btn btn-primary h-10 px-5" onClick={() => restore(paste.text)}>還原</button>}>
        <p className="text-[14px] text-muted mb-2">{paste?.mode === 'export' ? '全選下方文字並複製，存到備忘錄或雲端硬碟。' : '把之前匯出的 JSON 內容整段貼上。'}</p>
        <textarea className="w-full h-[60dvh] bg-card border border-line rounded-2xl p-3 text-[13px] font-mono text-neutral-200 outline-none focus:border-accent"
          value={paste?.text || ''} readOnly={paste?.mode === 'export'} onFocus={(e) => paste?.mode === 'export' && e.target.select()}
          onChange={(e) => setPaste({ ...paste, text: e.target.value })} spellCheck={false} />
      </Sheet>
    </div>
  );
}

const Field = ({ label, children }) => (
  <label className="block"><span className="block text-[12px] text-muted mb-1">{label}</span>{children}</label>
);
