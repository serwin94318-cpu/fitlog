import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Dumbbell, CalendarDays, Library, UserRound } from 'lucide-react';
import { StoreProvider, useStore } from './store.jsx';
import { DialogProvider, cx } from './ui.jsx';
import { WorkoutTab, ActiveWorkout } from './workout.jsx';
import { HistoryTab } from './history.jsx';
import { ExercisesTab } from './exercises.jsx';
import { SettingsTab } from './settings.jsx';
import { HiitPlayer } from './hiit.jsx';
import { requestPersist } from './backup.js';
import { UpdateBar } from './update.jsx';
import { LevelUpWatcher } from './levelui.jsx';

const TABS = [
  { id: 'workout', label: '訓練', icon: Dumbbell, C: WorkoutTab },
  { id: 'history', label: '歷史', icon: CalendarDays, C: HistoryTab },
  { id: 'exercises', label: '動作庫', icon: Library, C: ExercisesTab },
  { id: 'settings', label: '設定', icon: UserRound, C: SettingsTab },
];
const TAB_KEY = 'fitlog.tab';

function App() {
  const { active, hiit } = useStore();
  const [tab, setTab] = useState(() => { try { return localStorage.getItem(TAB_KEY) || 'workout'; } catch { return 'workout'; } });
  useEffect(() => { try { localStorage.setItem(TAB_KEY, tab); } catch {} window.scrollTo(0, 0); }, [tab]);
  const Cur = (TABS.find((t) => t.id === tab) || TABS[0]).C;
  return (
    <>
      <main className="max-w-xl mx-auto px-4 pt-safe-4 pb-nav">
        <Cur />
      </main>
      <nav className="fixed bottom-0 inset-x-0 z-20 bg-bg/90 backdrop-blur-xl border-t border-line pb-safe">
        <div className="max-w-xl mx-auto grid grid-cols-4">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={cx('h-16 flex flex-col items-center justify-center gap-1 text-[12px] font-medium transition', tab === id ? 'text-accent' : 'text-muted')}>
              <Icon size={24} strokeWidth={tab === id ? 2.4 : 1.8} />{label}
            </button>
          ))}
        </div>
      </nav>
      {active && <ActiveWorkout />}
      {hiit && <HiitPlayer />}
      <LevelUpWatcher />
      <UpdateBar busy={!!active || !!hiit} />
    </>
  );
}

// ---------- PWA：圖示 + manifest + service worker ----------
function setupPWA() {
  try {
    const draw = (size) => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'), s = size / 100;
      g.fillStyle = '#0A0A0A'; g.fillRect(0, 0, size, size);
      g.fillStyle = '#22C55E';
      const r = (x, y, w, h, rad) => { g.beginPath(); g.roundRect(x * s, y * s, w * s, h * s, rad * s); g.fill(); };
      r(14, 34, 10, 32, 3); r(26, 26, 10, 48, 3); r(64, 26, 10, 48, 3); r(76, 34, 10, 32, 3); r(36, 45, 28, 10, 2);
      return c.toDataURL('image/png');
    };
    const i192 = draw(192), i512 = draw(512);
    const link = (rel, href, extra = {}) => { const l = document.createElement('link'); l.rel = rel; l.href = href; Object.assign(l, extra); document.head.appendChild(l); };
    if (!document.querySelector('link[rel=apple-touch-icon]')) link('apple-touch-icon', draw(180));
    if (!document.querySelector('link[rel=icon]')) link('icon', i192);
    if (!document.querySelector('link[rel=manifest]')) {
      const manifest = {
        name: 'FitLog 健身紀錄', short_name: 'FitLog', start_url: location.href.split('#')[0], display: 'standalone',
        background_color: '#0A0A0A', theme_color: '#0A0A0A', orientation: 'portrait',
        icons: [{ src: i192, sizes: '192x192', type: 'image/png' }, { src: i512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
      };
      link('manifest', URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' })));
    }
    // 自行架站時（同資料夾放 sw.js）才會啟用離線快取；在預覽沙盒中會安靜失敗
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && window.top === window) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  } catch {}
}

setupPWA();
requestPersist();
createRoot(document.getElementById('root')).render(
  <StoreProvider><DialogProvider><App /></DialogProvider></StoreProvider>
);
