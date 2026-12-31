import React, { useEffect, useRef, useState } from 'react';
import { backupJson, downloadBackup, backupAge, requestPersist, BACKUP_REMIND_DAYS, runICloudBackup } from './backup.js';
import { Download, Upload, Copy, ClipboardPaste, Trash2, Scale, Smartphone, Bell, AlertTriangle, Plus, HeartPulse, ChevronDown, Cloud } from 'lucide-react';
import { useStore, validateBackup, storageOK } from './store.jsx';
import { Section, Segmented, Stepper, Toggle, Sheet, useDialog, cx } from './ui.jsx';
import { ChartCard } from './charts.jsx';
import { BUILD, canUpdate, checkUpdate, reloadApp } from './update.jsx';
import { ymd, parseYmd, fmtSec, fmtW, num, fromUnit, toUnit, round1, alertDone, unlockAudio } from './lib.js';

export function SettingsTab() {
  const store = useStore();
  const { settings, setSettings, bodyMetrics, soreness, addMetric, deleteMetric, markHealthSent, logs, exercises, routines, replaceAll, resetAll } = store;
  const { confirm, notify } = useDialog();
  const unit = settings.unit;
  const fileRef = useRef();
  const [m, setM] = useState({ date: ymd(), weight: '', bodyFat: '', waist: '' });
  const [paste, setPaste] = useState(null); // null | {mode:'export'|'import', text}

  const [persisted, setPersisted] = useState(null);
  useEffect(() => { requestPersist().then(setPersisted); }, []);
  const json = () => backupJson({ exercises, routines, logs, bodyMetrics, soreness, settings });
  const markBackup = () => setSettings({ lastBackupAt: Date.now(), backupSnoozeUntil: null });

  const exportFile = async () => {
    const text = json();
    const r = await downloadBackup(text);
    if (r === 'declined') return;
    if (r === 'failed') return setPaste({ mode: 'export', text });
    markBackup();
    notify(r === 'saved' ? '備份已匯出' : '已開始下載備份檔；若沒有反應，請改用「複製 JSON」');
  };
  const copyJson = async () => {
    const text = json();
    try { await navigator.clipboard.writeText(text); markBackup(); notify('備份 JSON 已複製到剪貼簿'); }
    catch { setPaste({ mode: 'export', text }); }
  };
  const age = backupAge(settings, logs);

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

  const icloud = settings.icloud;
  const setICloud = (p) => setSettings((s) => ({ icloud: { ...s.icloud, ...p } }));
  const icloudNow = async () => {
    const ok = await runICloudBackup({ exercises, routines, logs, bodyMetrics, soreness, settings }, icloud.shortcut);
    if (ok) { markBackup(); setICloud({ lastAt: Date.now() }); }
    else notify('無法複製資料，請改用「匯出 JSON」', 'err');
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
          <div className="flex items-center justify-between py-4 border-b border-line">
            <div><div className="text-[16px]">計時前準備</div><div className="text-[13px] text-muted">逐組記錄按 ▶ 或碼錶後，先倒數幾秒再開始</div></div>
            <Stepper value={settings.setPrep ?? 5} step={5} min={0} max={30} fmt={(v) => (v ? `${v} 秒` : '無')} onChange={(v) => setSettings({ setPrep: v })} label="計時前準備" />
          </div>
          <div className="flex items-center justify-between py-4 border-b border-line">
            <div><div className="text-[16px]">空槓重量</div><div className="text-[13px] text-muted">自動熱身組的第一組（槓鈴動作）</div></div>
            <Stepper value={settings.barWeight ?? 20} step={2.5} min={5} max={25} fmt={(v) => `${v} kg`} onChange={(v) => setSettings({ barWeight: v })} label="空槓重量" />
          </div>
          <div className="flex items-center justify-between py-4 border-b border-line">
            <div><div className="text-[16px]">每週目標</div><div className="text-[13px] text-muted">每週要練幾天；設 0 關閉</div></div>
            <Stepper value={settings.weeklyGoal ?? 2} step={1} min={0} max={7} fmt={(v) => (v ? `${v} 天` : '關閉')} onChange={(v) => setSettings({ weeklyGoal: v })} label="每週目標" />
          </div>
          <Toggle checked={settings.levels !== false} onChange={(v) => setSettings({ levels: v })} label="等級與經驗值" hint="首頁等級卡、每週任務與升級畫面；關掉不影響紀錄" />
          <Toggle checked={settings.askReadiness !== false} onChange={(v) => setSettings({ askReadiness: v })} label="開始訓練前檢查狀態" hint="睡眠、精神、痠痛各 1～5 分，狀態差時建議減量" />
          <Toggle checked={settings.askSore !== false} onChange={(v) => setSettings({ askSore: v })} label="練完隔天問痠痛" hint="很痠的部位下次先不加重，會痛的會提醒你跳過" />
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
            資料只存在這台裝置的瀏覽器裡：{logs.length} 筆訓練、{routines.length} 個課表、{exercises.length} 個動作、{bodyMetrics.length} 筆身體數據。刪掉主畫面的 App 圖示或換手機，資料就會消失，請定期匯出備份。
          </div>
          <div id="backup-status" className={cx('mt-3 rounded-xl px-3 py-2 text-[14px] border', age && age.days >= BACKUP_REMIND_DAYS ? 'border-amber-400/40 bg-amber-400/10 text-amber-200' : 'border-line bg-bg text-neutral-300')}>
            {settings.lastBackupAt
              ? <>上次備份：{new Date(settings.lastBackupAt).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}（{age.days ? `${age.days} 天前` : '今天'}）</>
              : '還沒有備份過'}
            <span className="block text-[12px] text-muted mt-0.5">
              超過 {BACKUP_REMIND_DAYS} 天沒備份，首頁會提醒你。{persisted === true ? '瀏覽器已同意長期保存這個 App 的資料。' : persisted === false ? '瀏覽器沒有承諾長期保存，備份更重要。' : ''}
            </span>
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

      <Section title="iCloud 備份（透過捷徑）">
        <div className="card px-4 py-2">
          <Toggle checked={icloud.enabled} onChange={(v) => setICloud({ enabled: v })} label="訓練存完自動備份" hint="每天第一次存完訓練（含補登、編輯、HIIT）時，把全部資料存到 iCloud Drive；同一天之後的訓練想備份，按下面的「立即備份」" />
          <label className="block py-3 border-t border-line">
            <span className="block text-[13px] text-muted mb-1">捷徑名稱（要和捷徑 App 裡的名稱一模一樣）</span>
            <input id="icloud-shortcut" className="inp text-left" value={icloud.shortcut} onChange={(e) => setICloud({ shortcut: e.target.value })} />
          </label>
          <button id="icloud-now" className="btn btn-ghost w-full mb-3" onClick={icloudNow}><Cloud size={18} className="text-blue" /> 立即備份到 iCloud</button>
        </div>
        <details className="card mt-2 group">
          <summary className="list-none cursor-pointer px-4 h-14 flex items-center justify-between text-[15px] font-medium">
            如何建立備份捷徑（一次就好）<ChevronDown size={18} className="text-muted transition group-open:rotate-180" />
          </summary>
          <ol className="px-4 pb-4 pl-9 list-decimal space-y-2 text-[14px] text-neutral-300 leading-relaxed">
            <li>打開「捷徑」App → 右上角 <b className="text-white">＋</b>，名稱取為 <b className="text-white">{icloud.shortcut || 'FitLog 備份'}</b>。</li>
            <li>加入動作「<b className="text-white">儲存檔案</b>」，第一個欄位選「<b className="text-white">捷徑輸入</b>」（沒看到就長按 →「選取變數」）。</li>
            <li>展開卡片：<b className="text-white">關掉</b>「詢問儲存位置」、子路徑輸入 <code className="text-accent">FitLog/fitlog-backup.json</code>、<b className="text-white">打開</b>「覆寫檔案」。若說找不到資料夾，先在「檔案」App 的 iCloud Drive →「捷徑」裡新增「FitLog」資料夾。</li>
            <li>回到 FitLog 按「立即備份到 iCloud」測試。第一次會問是否允許，選「允許」。捷徑跑完後，點左上角「◀ 返回」回到 FitLog。若存出來是空的，在最上面加「取得剪貼板」，並把「儲存檔案」改成存「剪貼板」。</li>
            <li>打開「檔案」App → iCloud Drive →「捷徑」→「FitLog」，看到 <code>fitlog-backup.json</code> 就成功了。</li>
          </ol>
          <p className="px-4 pb-4 text-[12px] text-muted">每次備份都會覆蓋同一個檔案，永遠是最新的資料。換手機或資料不見時：在上方「資料備份」按「匯入 JSON」，從 iCloud Drive 選這個檔案即可還原。</p>
        </details>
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
              <button className="btn btn-ghost w-full mb-3" disabled={!bodyMetrics.length} onClick={() => sendToHealth(bodyMetrics[0])}><HeartPulse size={18} className="text-pink-400" /> 傳送最新一筆測試</button>
            </>
          )}
        </div>
        <details className="card mt-2 group">
          <summary className="list-none cursor-pointer px-4 h-14 flex items-center justify-between text-[15px] font-medium">
            如何建立捷徑（一次就好）<ChevronDown size={18} className="text-muted transition group-open:rotate-180" />
          </summary>
          <ol className="px-4 pb-4 pl-9 list-decimal space-y-2 text-[14px] text-neutral-300 leading-relaxed">
            <li>打開 iPhone「捷徑」App → 右上角 <b className="text-white">＋</b> 新增捷徑，名稱取為 <b className="text-white">{health.shortcut || 'FitLog 身體數據'}</b>。</li>
            <li>加入動作「<b className="text-white">從輸入取得辭典</b>」，輸入選「<b className="text-white">捷徑輸入</b>」。</li>
            <li>加入「<b className="text-white">取得辭典值</b>」，鍵輸入 <code className="text-accent">date</code>（辭典選第 2 步的「辭典」）；再加入「<b className="text-white">從輸入取得日期</b>」，輸入選這個辭典值。這是紀錄的日期。</li>
            <li>加入「<b className="text-white">取得辭典值</b>」，鍵輸入 <code className="text-accent">weight</code>，辭典一樣選第 2 步的「辭典」。</li>
            <li>加入「<b className="text-white">如果</b>」→ 條件選「<b className="text-white">有任何值</b>」；在裡面加入「<b className="text-white">記錄健康樣本</b>」，類型選「體重」，單位選 <b className="text-white">kg</b>（App 一律以 kg 傳送）。數值欄長按 →「<b className="text-white">選取變數</b>」，點第 4 步那張卡片；「日期」欄同樣用選取變數點第 3 步的日期。</li>
            <li>重複第 4～5 步：鍵 <code className="text-accent">bodyFat</code> → 類型「體脂肪率」（單位 %）；鍵 <code className="text-accent">waist</code> → 類型「腰圍」（單位 cm）。不需要的可以省略。</li>
            <li>第一次執行時，iPhone 會問是否允許捷徑寫入健康資料，選「允許」。</li>
            <li>回到 FitLog 記錄一筆，按愛心或開啟自動傳送。捷徑跑完後，點左上角的「◀ 返回」回到 FitLog。</li>
          </ol>
          <p className="px-4 pb-4 text-[12px] text-muted">這個功能要從自己的網址（例如 GitHub Pages）開啟才可靠，在 claude.ai 預覽中點了可能沒反應。</p>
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
      <div className="text-center text-[13px] text-muted mt-8">
        <div id="build">FitLog 版本 {BUILD}</div>
        {canUpdate() && <button id="check-update" className="mt-1 h-10 px-4 text-accent font-medium" onClick={async () => {
          const u = await checkUpdate();
          if (u) reloadApp(); else notify(u === false ? '已經是最新版' : '查不到新版，請確認網路', u === false ? 'ok' : 'err');
        }}>檢查更新</button>}
      </div>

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
