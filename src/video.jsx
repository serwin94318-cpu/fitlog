// 動作示範影片：videos.js 是每個動作挑好的 YouTube 影片，在 App 裡直接播；沒有的開 YouTube 搜尋；也可以存自己的影片連結（exercise.video）
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { PlayCircle, X } from 'lucide-react';
import { VIDEOS } from './videos.js';
import { cx, Sheet } from './ui.jsx';

// 預設動作的搜尋關鍵字；常見動作用中文，冷門的用英文比較搜得到對的影片
const QUERY = {
  bw_reverse_lunge: '後跨步 弓箭步 徒手 教學', sl_glute_bridge: '單腳臀橋 教學', sl_calf_raise: '單腳提踵 教學',
  knee_push_up: '跪姿伏地挺身 教學',
  prone_shoulder_ext: 'prone shoulder extension how to', band_upper_trap_stretch: '上斜方肌 彈力帶 伸展', roller_thoracic_ext: '胸椎伸展 滾筒 教學',
  bird_dog: '鳥狗式 教學', side_plank_l: '側棒式 教學', side_plank_r: '側棒式 教學', bear_hold: 'bear plank hold how to',
  side_lying_db_ir: 'side lying dumbbell shoulder internal rotation how to',
  pec_minor_release: '胸小肌 放鬆 按摩球', serratus_release: '前鋸肌 放鬆 按摩球', band_row: 'standing resistance band row how to',
  barbell_curl: '槓鈴二頭彎舉 教學', barbell_squat: '槓鈴深蹲 教學', bulgarian_split_squat: '啞鈴 保加利亞分腿蹲 教學',
  seated_cable_row: '坐姿划船 教學', single_arm_db_bench: 'single arm dumbbell bench press how to', standing_calf_raise: 'standing barbell calf raise how to',
  barbell_lunge: '槓鈴 弓箭步 教學', lat_pulldown: '滑輪下拉 教學', seated_sa_db_ohp: 'seated single arm dumbbell shoulder press how to',
  db_romanian_deadlift: '啞鈴 羅馬尼亞硬舉 教學', cable_face_pull: '臉拉 face pull 教學', cable_woodchop: 'cable woodchop how to',
  romanian_deadlift: '槓鈴 羅馬尼亞硬舉 教學', pull_up: '引體向上 教學 輔助', seated_db_ohp: '坐姿 啞鈴肩推 教學', seated_leg_curl: '坐姿腿後勾 教學', lying_leg_curl: '趴姿腿後勾 教學',
  db_goblet_squat: '高腳杯深蹲 教學', db_bent_over_row: '啞鈴 俯身划船 教學', db_floor_press: '啞鈴 地板臥推 教學', db_thruster: 'dumbbell thruster how to',
  db_russian_twist: '俄羅斯轉體 教學', slider_leg_curl: 'towel slider hamstring curl how to', sa_db_row: '單臂啞鈴划船 教學', db_biceps_curl: '啞鈴二頭彎舉 教學',
  sa_db_calf_raise: 'single leg dumbbell calf raise how to', db_reverse_lunge: 'dumbbell reverse lunge how to', db_reverse_fly: '啞鈴 俯身反向飛鳥 教學', db_woodchop: 'dumbbell woodchop how to',
  bed_knee_touch_crunch: 'knee touch crunch exercise how to', bed_alt_leg_raise: 'alternating leg raise lying abs how to', bed_heel_touch_crunch: 'heel touch crunch how to', bed_glute_bridge: '臀橋 教學',
  bed_bent_leg_crunch_l: 'cross body crunch bent leg how to', bed_bent_leg_crunch_r: 'cross body crunch bent leg how to', bed_bicycle_crunch: '腳踏車捲腹 教學', bed_reverse_crunch: '反向捲腹 教學',
  bed_side_crunch_l: 'side crunch lying how to', bed_side_crunch_r: 'side crunch lying how to', bed_clasped_glute_bridge: '臀橋 教學',
  plank: '平板支撐 教學', dead_bug: '死蟲式 教學', cat_cow: '貓牛式 教學', child_pose: '嬰兒式 教學', hip_flexor_stretch: '髂腰肌 伸展 跪姿',
  band_external_rotation: '彈力帶 肩外旋 教學', prone_ytw: 'prone YTW shoulder exercise how to', band_pull_apart: 'band pull apart how to', side_lying_db_er: 'side lying dumbbell external rotation how to',
  squat_jump: '深蹲跳 教學', skater_jump: 'skater jump exercise how to', split_jump: 'split jump lunge how to', footwork_shadow: '羽球 六點步法 米字步 教學',
  jumping_jack: '開合跳 教學', jumping_jack_reps: '開合跳 教學', walking_lunge_twist: 'walking lunge with twist warm up how to', calf_stretch: '小腿 伸展 靠牆', pigeon_stretch: '鴿式 伸展 教學',
  open_book: 'open book stretch thoracic how to', cross_body_stretch: 'cross body shoulder stretch how to', hamstring_stretch: '坐姿 腿後側 伸展', forearm_stretch: '前臂 伸展 手腕',
  db_forearm_rotation: 'dumbbell forearm pronation supination how to', db_wrist_curl: 'dumbbell wrist curl how to', db_reverse_wrist_curl: 'dumbbell reverse wrist curl how to', db_hammer_curl: '錘式彎舉 教學',
  sa_db_overhead_triceps_ext: 'single arm overhead dumbbell triceps extension how to', db_external_rotation: 'dumbbell shoulder external rotation rotator cuff how to', hand_gripper: '握力器 正確 訓練 教學',
  push_up: '伏地挺身 教學', bw_squat: '徒手深蹲 教學', mountain_climber: '登山者 核心 教學', high_knees: '原地 高抬腿 教學',
  ball_pec_r: 'pec massage ball release how to', doorway_pec_stretch: 'doorway pec stretch how to', ball_rear_r: 'infraspinatus massage ball release wall', cross_body_stretch_r: 'cross body shoulder stretch how to',
  overhead_triceps_stretch_l: 'overhead triceps stretch how to', towel_behind_back_r: 'towel stretch behind back shoulder internal rotation',
  bed_chest_open: 'supine chest opener stretch floor cactus arms', bed_ir_r: 'supine shoulder internal rotation stretch', thread_needle_r: 'thread the needle stretch shoulder how to', bed_hand_back_r: 'hand behind back stretch shoulder internal rotation',
};

const strip = (n) => (n || '').replace(/\s*[（(][^）)]*[）)]/g, '').trim() || n;
export const searchUrl = (ex) => (!ex || ex.id === 'hiit_interval' ? null
  : `https://www.youtube.com/results?search_query=${encodeURIComponent(QUERY[ex.id] || `${strip(ex.name)} 教學`)}`);

// 從貼上的文字（App 分享常會帶說明文字）找出網址；只收 http/https。空白 = 沒有，null = 看不懂
export function parseVideo(text) {
  const t = (text || '').trim();
  if (!t) return '';
  const m = t.match(/https?:\/\/[^\s<>"']+/i) || t.match(/(?:[\w-]+\.)+[a-z]{2,}\/[^\s<>"']+/i);
  if (!m) return null;
  try { const u = new URL(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`); return u.href; } catch { return null; }
}
const safe = (v) => (v && /^https?:\/\//i.test(v) ? v : null);
// 從 YouTube 網址取出影片編號（一般網址、youtu.be、Shorts、embed）
export const youtubeId = (url) => (url || '').match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/)?.[1] || null;
// 網址裡的開始時間：t=376、t=6m16s、start=376
const startOf = (url) => {
  const m = (url || '').match(/[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=&|#|$)/);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
};
// YouTube 內嵌要從 https 網站開才會播；Claude 的預覽、直接開檔案時改用外開
const canEmbed = () => { try { return /^https?:$/.test(location.protocol) && window.top === window; } catch { return false; } };

// 這個動作要放哪支影片：自己貼的優先，再來是挑好的
export function videoOf(ex, routineId) {
  if (!ex) return null;
  const own = safe(ex.video), search = searchUrl(ex);
  const [vid, at] = (VIDEOS[`${routineId}/${ex.id}`] || VIDEOS[ex.id] || '').split('@'); // 「編號@秒數」= 從那一秒開始播
  const id = own ? youtubeId(own) : vid || null;
  const start = own ? startOf(own) : Number(at) || 0;
  const url = own || (id ? `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}` : search);
  return url ? { id, start, url, search, own: !!own } : null;
}

const Frame = ({ id, start, title }) => (
  <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
    <iframe className="absolute inset-0 w-full h-full" title={title} src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0${start ? `&start=${start}` : ''}`}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
  </div>
);
const Out = ({ v }) => (
  <div className="flex items-center justify-between gap-3 mt-2 text-[13px] text-muted">
    <a className="underline underline-offset-2 py-1" href={v.url} target="_blank" rel="noopener noreferrer">播不出來？在 YouTube 開</a>
    {v.search && <a className="underline underline-offset-2 py-1" href={v.search} target="_blank" rel="noopener noreferrer">找其他影片</a>}
  </div>
);
const Thumb = ({ id, className, icon }) => (
  <span className={cx('relative block overflow-hidden bg-card2', className)}>
    <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
    <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white"><PlayCircle size={icon} /></span>
  </span>
);

// 訓練中、循環計時用的「看示範」：有影片就在 App 裡跳出播放，沒有才外開
export function VideoLink({ ex, routineId, onOpen, className, thumb }) {
  const [open, setOpen] = useState(false);
  const v = videoOf(ex, routineId);
  if (!v) return null;
  const embed = v.id && canEmbed();
  const body = thumb && v.id ? <Thumb id={v.id} icon={24} className="w-[88px] h-[50px] rounded-lg" /> : <><PlayCircle size={15} /> 看示範</>;
  const p = {
    'aria-label': `看示範：${ex.name}`,
    className: cx('video-link shrink-0', thumb && v.id ? 'block' : 'inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[13px] font-medium', !(thumb && v.id) && 'border border-line active:bg-line', className),
  };
  if (!embed) return <a {...p} href={v.url} target="_blank" rel="noopener noreferrer" onClick={onOpen}>{body}</a>;
  return (
    <>
      <button type="button" {...p} onClick={() => { onOpen?.(); setOpen(true); }}>{body}</button>
      {open && createPortal(
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 text-white" role="dialog" aria-label={`示範影片：${ex.name}`}>
          <div className="absolute inset-0 bg-black/85" onClick={() => setOpen(false)} />
          <div className="relative w-full max-w-xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="flex-1 min-w-0 truncate text-[17px] font-semibold">{ex.name}</div>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="關閉影片"><X size={24} /></button>
            </div>
            <Frame id={v.id} start={v.start} title={ex.name} />
            {ex.note && <p className="mt-3 text-[14px] leading-relaxed text-amber-200">{ex.note}</p>}
            <Out v={v} />
          </div>
        </div>, document.body)}
    </>
  );
}

// 動作詳細頁：大縮圖，按下去直接在原地播放
export function VideoButtons({ ex }) {
  const [play, setPlay] = useState(false);
  const v = videoOf(ex);
  if (!v) return null;
  if (!v.id) {
    return (
      <div className={cx('mt-3 grid gap-2', v.own && 'grid-cols-2')}>
        {v.own && <a id="video-own" className="btn btn-primary h-11" href={v.url} target="_blank" rel="noopener noreferrer"><PlayCircle size={18} /> 我存的影片</a>}
        {v.search && <a id="video-search" className="btn btn-ghost h-11" href={v.search} target="_blank" rel="noopener noreferrer"><PlayCircle size={18} /> 找教學影片</a>}
      </div>
    );
  }
  const big = <Thumb id={v.id} icon={56} className="w-full aspect-video rounded-xl" />;
  return (
    <div className="mt-3">
      {play ? <Frame id={v.id} start={v.start} title={ex.name} />
        : canEmbed() ? <button id="video-play" type="button" className="block w-full" onClick={() => setPlay(true)} aria-label={`播放示範：${ex.name}`}>{big}</button>
          : <a id="video-play" className="block" href={v.url} target="_blank" rel="noopener noreferrer" aria-label={`播放示範：${ex.name}`}>{big}</a>}
      <Out v={v} />
    </div>
  );
}

// 動作庫清單的小縮圖（整列點下去進動作頁，所以這裡不是按鈕）
export function VideoThumb({ ex, fallback }) {
  const v = videoOf(ex);
  return v?.id ? <Thumb id={v.id} icon={20} className="w-16 h-10 rounded-lg shrink-0" /> : fallback;
}

// 首頁課表的「動作影片」：整份課表的示範放在一起，開始前先看
export function RoutineVideos({ routine, exercises, onClose }) {
  const list = [...new Set((routine?.exercises || []).map((x) => x.exerciseId))].map((id) => exercises.find((e) => e.id === id)).filter((e) => videoOf(e));
  return (
    <Sheet open={!!routine} onClose={onClose} title="動作影片">
      <div className="text-[13px] text-muted mb-3">{routine?.name} · 點縮圖播放</div>
      <div className="space-y-2 pb-4">
        {list.map((e) => (
          <div key={e.id} className="card flex items-center gap-3 p-3">
            <VideoLink ex={e} routineId={routine?.id} thumb />
            <div className="flex-1 min-w-0">
              <div className="font-medium">{e.name}</div>
              <div className="text-[13px] text-muted truncate">{e.targetMuscle || ''}</div>
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
