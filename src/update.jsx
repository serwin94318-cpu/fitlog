// 自動更新：手機上從主畫面打開的 App 會一直停在舊畫面，所以打開或切回來時自己問網站有沒有新版
import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

export const BUILD = __BUILD__; // build.js 填入，例如 2026/12/27 16:40
const KEY = 'fitlog.updating';
export const canUpdate = () => { try { return /^https?:$/.test(location.protocol) && window.top === window; } catch { return false; } };

// 回傳 true = 有新版、false = 已是最新、null = 查不到（離線或預覽環境）
export async function checkUpdate() {
  if (!canUpdate()) return null;
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    return r.ok ? (await r.json()).build !== BUILD : null;
  } catch { return null; }
}
export function reloadApp() {
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch {}
  location.reload();
}
// 剛重新載入過就不再自動載入，避免網站還沒同步好時一直重整
const justReloaded = () => { try { return Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 120000; } catch { return true; } };

// busy：訓練中或循環計時中只提示，不自動重新載入
export function UpdateBar({ busy }) {
  const [has, setHas] = useState(false);
  useEffect(() => {
    let last = 0;
    const run = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 30000) return;
      last = Date.now();
      if (!(await checkUpdate())) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (busy || typing || document.querySelector('.fixed.inset-0') || justReloaded()) setHas(true);
      else reloadApp();
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [busy]);
  if (!has || busy) return null;
  return (
    <button id="update-bar" onClick={reloadApp} className="fixed left-4 right-4 bottom-24 z-30 max-w-xl mx-auto btn btn-primary h-12"><RefreshCw size={18} /> 有新版本，點這裡更新</button>
  );
}
