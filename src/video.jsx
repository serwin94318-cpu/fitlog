// 動作示範影片：每個動作都能開 YouTube 搜尋（關鍵字依動作挑過），也可以存自己的影片連結（exercise.video）
import React from 'react';
import { PlayCircle } from 'lucide-react';
import { cx } from './ui.jsx';

// 預設動作的搜尋關鍵字；常見動作用中文，冷門的用英文比較搜得到對的影片
const QUERY = {
  barbell_curl: '槓鈴二頭彎舉 教學', barbell_squat: '槓鈴深蹲 教學', bulgarian_split_squat: '啞鈴 保加利亞分腿蹲 教學',
  seated_cable_row: '坐姿划船 教學', single_arm_db_bench: 'single arm dumbbell bench press how to', standing_calf_raise: 'standing barbell calf raise how to',
  barbell_lunge: '槓鈴 弓箭步 教學', lat_pulldown: '滑輪下拉 教學', seated_sa_db_ohp: 'seated single arm dumbbell shoulder press how to',
  db_romanian_deadlift: '啞鈴 羅馬尼亞硬舉 教學', cable_face_pull: '臉拉 face pull 教學', cable_woodchop: 'cable woodchop how to',
  romanian_deadlift: '槓鈴 羅馬尼亞硬舉 教學', pull_up: '引體向上 教學 輔助', seated_db_ohp: '坐姿 啞鈴肩推 教學', seated_leg_curl: '坐姿腿後勾 教學',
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
export const videoUrl = (ex) => safe(ex?.video) || searchUrl(ex);

export function VideoLink({ ex, onOpen, className }) {
  const url = videoUrl(ex);
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={onOpen} aria-label={`看示範：${ex.name}`}
      className={cx('video-link inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[13px] font-medium shrink-0', className || 'border border-line text-neutral-200 active:bg-line')}>
      <PlayCircle size={15} /> 看示範
    </a>
  );
}

// 動作詳細頁：自己的影片與 YouTube 搜尋
export function VideoButtons({ ex }) {
  const own = safe(ex.video), s = searchUrl(ex);
  if (!own && !s) return null;
  return (
    <div className={cx('mt-3 grid gap-2', own && s && 'grid-cols-2')}>
      {own && <a id="video-own" className="btn btn-primary h-11" href={own} target="_blank" rel="noopener noreferrer"><PlayCircle size={18} /> 我存的影片</a>}
      {s && <a id="video-search" className="btn btn-ghost h-11" href={s} target="_blank" rel="noopener noreferrer"><PlayCircle size={18} /> {own ? 'YouTube 教學' : '看示範（YouTube）'}</a>}
    </div>
  );
}
