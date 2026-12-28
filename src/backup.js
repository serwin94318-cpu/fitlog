import { ymd } from './lib.js';
import { DATA_VERSION } from './store.jsx';

export const BACKUP_REMIND_DAYS = 30;
const DAY = 86400000;

export const backupJson = (d) => JSON.stringify({
  app: 'fitlog', version: 1, dataVersion: DATA_VERSION, exportedAt: new Date().toISOString(),
  exercises: d.exercises, routines: d.routines, logs: d.logs, bodyMetrics: d.bodyMetrics, soreness: d.soreness || [], settings: d.settings,
}, null, 2);
export const backupName = () => `fitlog-backup-${ymd()}.json`;

// 下載備份檔。回傳 'saved'（claude.ai 下載）、'started'（瀏覽器開始下載）、'declined'（使用者取消）或 'failed'
export async function downloadBackup(json) {
  try {
    const dl = window.claude?.use ? await window.claude.use('downloads') : null;
    if (dl) {
      try { await dl.save({ filename: backupName(), data: json }); return 'saved'; }
      catch (e) { if (e?.code === 'declined') return 'declined'; }
    }
  } catch {}
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = backupName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'started';
  } catch { return 'failed'; }
}

// 距離上次備份幾天；從沒備份過就從最早的一筆訓練算起。沒有訓練紀錄時回傳 null
export function backupAge(settings, logs) {
  if (!logs.length) return null;
  const since = settings.lastBackupAt || Math.min(...logs.map((l) => l.startedAt));
  return { days: Math.floor((Date.now() - since) / DAY), never: !settings.lastBackupAt };
}
export const needsBackupReminder = (settings, logs, now = Date.now()) => {
  const a = backupAge(settings, logs);
  return !!a && a.days >= BACKUP_REMIND_DAYS && !(settings.backupSnoozeUntil > now);
};
export const snoozeUntil = (days = 7) => Date.now() + days * DAY;

// 請瀏覽器把這個網站的資料列為「持久保存」，降低空間不足時被自動清掉的機會
export async function requestPersist() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}

// ---------- iCloud 備份：把整份資料放到剪貼簿，再打開 iPhone 捷徑存成 iCloud Drive 裡的檔案 ----------
const openUrl = (url) => {
  try {
    const a = document.createElement('a'); a.href = url; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  } catch { try { location.href = url; } catch {} }
};
const TEXT_LIMIT = 60000; // 剪貼簿不能用時，改用網址傳送的上限

// 回傳 true 代表已把資料交給捷徑
export async function runICloudBackup(d, shortcut) {
  const json = JSON.stringify(JSON.parse(backupJson(d)));
  const name = encodeURIComponent(shortcut || 'FitLog 備份');
  try {
    await navigator.clipboard.writeText(json);
    openUrl(`shortcuts://run-shortcut?name=${name}&input=clipboard`);
    return true;
  } catch {}
  if (json.length <= TEXT_LIMIT) { openUrl(`shortcuts://run-shortcut?name=${name}&input=text&text=${encodeURIComponent(json)}`); return true; }
  return false;
}
