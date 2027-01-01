import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { uid, parseRepRange, ymd, exEquip } from './lib.js';
import { runICloudBackup } from './backup.js';

// ---------- 預設動作庫 ----------
// 左右分開做的預設動作（訓練量 ×2）
const UNILATERAL_IDS = ['side_lying_db_ir', 'bw_reverse_lunge', 'sl_glute_bridge', 'sl_calf_raise', 'bulgarian_split_squat', 'single_arm_db_bench', 'seated_sa_db_ohp', 'barbell_lunge', 'cable_woodchop', 'band_external_rotation', 'side_lying_db_er',
  'db_forearm_rotation', 'sa_db_overhead_triceps_ext', 'db_external_rotation', 'sa_db_row', 'sa_db_calf_raise', 'db_reverse_lunge', 'db_woodchop', 'hand_gripper'];
// 單側的手臂動作：預設每組分左、右記錄（持拍手和非持拍手常常不一樣強）
const SPLIT_IDS = ['side_lying_db_ir', 'single_arm_db_bench', 'seated_sa_db_ohp', 'sa_db_row', 'sa_db_overhead_triceps_ext', 'db_forearm_rotation', 'db_external_rotation', 'side_lying_db_er', 'band_external_rotation', 'hand_gripper'];
// 用輔助機做的預設動作：記的重量是機器幫忙的重量，越小越強
const ASSISTED_IDS = ['pull_up'];
// v29（使用者要求）：健身房 Day A / Day B 的動作備註，每次訓練都會顯示；使用者自己寫過的不蓋掉
const GYM_NOTES = {
  prone_ytw: '趴著、額頭朝下，大拇指朝天花板。手臂依序擺成 Y、T、W 往上抬，肩胛往後往下夾，停 1 秒。不要聳肩；右手做 Y 會卡就抬低一點。',
  dead_bug: '下背全程貼住地板，肚子繃緊。對側的手和腳慢慢放低、吐氣，再收回換邊。下背快要拱起來就不要再放低；右手過頭會卡就放到不卡的高度。',
  barbell_squat: '腳與肩同寬、腳尖微微朝外。吸氣繃緊肚子再蹲，膝蓋對準腳尖、腳跟踩穩。手握寬一點，肩膀比較不會卡。',
  bulgarian_split_squat: '後腳背放椅子上，重心放前腳。直直往下蹲，前腳跟踩穩、膝蓋不要往內夾；想多練臀，上身微微前傾。',
  seated_cable_row: '先把肩胛往後夾，再用手肘往後拉到肚子旁，停 1 秒。不要聳肩、不要靠身體往後甩，放回去要慢。',
  single_arm_db_bench: '肩胛往後夾、貼住椅子。手肘離身體約 45 度，不要打到跟肩膀一樣高；繃緊肚子，身體不要被啞鈴帶歪。',
  barbell_curl: '手肘固定在身體兩側，不要往前跑，身體不要前後晃。放下 2～3 秒；手腕不舒服就改用 W 槓。',
  standing_calf_raise: '踮到最高停 1 秒，再慢慢放到最低。膝蓋打直但不要鎖死，不要用彈的。',
  barbell_lunge: '步伐跨大一點，後膝往下、快碰到地就起來。前膝對準腳尖，身體保持直立；站不穩就改拿啞鈴。',
  pull_up: '先把肩膀往下壓，再用手肘往下拉，胸口靠近握把。放下 2～3 秒，手臂伸直但肩膀不要整個鬆掉。輔助重量越少越強。',
  seated_sa_db_ohp: '手肘在身體前面一點，不要往兩側打開。往上推時不要聳肩、不要拱腰。右肩夾痛就減重，或先跳過。',
  db_romanian_deadlift: '膝蓋微彎固定，屁股往後推，啞鈴貼著腿往下。腿後側有拉緊感就停，背全程打平，再夾臀站直。',
  cable_face_pull: '繩索拉到眼睛高度，手肘往外、往後，最後拳頭朝後轉，停 1 秒。重量輕一點，感覺在肩膀後側，不要聳肩。',
  cable_woodchop: '手臂幾乎不出力，用腰腹帶著轉，後腳跟跟著轉起來。回程放慢，不要被重量拉回去。',
};
const E = (id, name, category, trackingType, targetMuscle) => ({
  ...(GYM_NOTES[id] ? { note: GYM_NOTES[id] } : {}),
  id, name, category, trackingType, targetMuscle, builtin: true, ...(UNILATERAL_IDS.includes(id) ? { unilateral: true } : {}), ...(SPLIT_IDS.includes(id) ? { splitSides: true } : {}),
  ...(ASSISTED_IDS.includes(id) ? { assisted: true, equipment: 'machine' } : {}),
});
export const SEED_EXERCISES = [
  // 健身房 Day A / Day B
  { ...E('barbell_curl', '槓鈴二頭彎舉', '重訓', 'weight_reps', '二頭肌'), step: 2.5 }, // 小肌群：每次加 2.5 kg
  E('barbell_squat', '槓鈴深蹲', '重訓', 'weight_reps', '腿部/臀部'),
  E('bulgarian_split_squat', '啞鈴保加利亞分腿蹲', '重訓', 'weight_reps', '腿部/臀部'),
  E('seated_cable_row', '坐姿划船（器械插銷）', '重訓', 'weight_reps', '背部'),
  E('single_arm_db_bench', '啞鈴單臂臥推', '重訓', 'weight_reps', '胸部/核心'),
  E('standing_calf_raise', '槓鈴站姿提踵', '重訓', 'weight_reps', '小腿'),
  E('barbell_lunge', '槓鈴跨步弓箭步', '重訓', 'weight_reps', '腿部/臀部'),
  E('lat_pulldown', '滑輪下拉', '重訓', 'weight_reps', '背部'),
  E('seated_sa_db_ohp', '坐姿單臂啞鈴肩推', '重訓', 'weight_reps', '肩膀'),
  E('db_romanian_deadlift', '啞鈴羅馬尼亞硬舉（RDL）', '重訓', 'weight_reps', '腿後側/下背'),
  E('cable_face_pull', '滑輪臉拉（Face Pull）', '重訓', 'weight_reps', '後三角/上背'),
  E('cable_woodchop', '滑輪轉體伐木', '核心', 'weight_reps', '旋轉核心'),
  // 其他健身房動作（替代用）
  E('romanian_deadlift', '槓鈴羅馬尼亞硬舉', '重訓', 'weight_reps', '腿後側/下背'),
  E('pull_up', '引體向上', '重訓', 'weight_reps', '背部/二頭肌'),
  E('seated_db_ohp', '坐姿啞鈴肩推', '重訓', 'weight_reps', '肩膀'),
  // 居家啞鈴循環
  E('db_goblet_squat', '啞鈴高腳杯深蹲', '重訓', 'weight_reps', '腿部/核心'),
  E('db_bent_over_row', '啞鈴俯身划船', '重訓', 'weight_reps', '背部'),
  E('db_floor_press', '啞鈴地板臥推', '重訓', 'weight_reps', '胸部/三頭肌'),
  E('db_thruster', '啞鈴推舉深蹲 (Thruster)', '有氧', 'time', '全身燃脂'),
  E('db_russian_twist', '啞鈴俄羅斯轉體', '核心', 'time', '側腹/核心'),
  // 躺床核心訓練
  E('bed_knee_touch_crunch', '觸膝捲腹', '核心', 'time', '上腹'),
  E('bed_alt_leg_raise', '交替直腿', '核心', 'time', '下腹'),
  E('bed_heel_touch_crunch', '捲腹觸踝', '核心', 'time', '側腹'),
  E('bed_glute_bridge', '抬臀', '核心', 'time', '臀部/下背'),
  E('bed_bent_leg_crunch_l', '曲腿捲腹（左/單邊）', '核心', 'time', '全身核心'),
  E('bed_bent_leg_crunch_r', '曲腿捲腹（右/換邊）', '核心', 'time', '全身核心'),
  E('bed_bicycle_crunch', '捲腹腳踏車', '核心', 'time', '腹直肌/側腹'),
  E('bed_reverse_crunch', '反向捲腹', '核心', 'time', '下腹'),
  E('bed_side_crunch_l', '側體捲腹（左/單邊）', '核心', 'time', '側腹'),
  E('bed_side_crunch_r', '側體捲腹（右/換邊）', '核心', 'time', '側腹'),
  E('bed_clasped_glute_bridge', '手交握抬臀', '核心', 'time', '臀部/核心穩定'),
  // 間歇
  E('hiit_interval', '間歇訓練（HIIT）', '有氧', 'time', '全身'),
  // 睡前核心與伸展
  E('plank', '平板支撐', '核心', 'time', '核心'),
  E('dead_bug', '死蟲式 (Dead Bug)', '核心', 'time', '深層核心/下腹'),
  E('cat_cow', '貓牛式伸展', '伸展', 'time', '脊椎/下背'),
  E('child_pose', '嬰兒式放鬆', '伸展', 'time', '背部/肩頸/放鬆'),
  E('hip_flexor_stretch', '跪姿髂腰肌伸展', '伸展', 'time', '髖屈肌/腰部'),
  // 羽球專項（v13）：肩膀保養、爆發與步法、賽前啟動、打完球伸展
  // 目標肌群的文字會對到肌群熱力圖；肩外旋寫「後三角」（寫「旋轉」會被算成側腹）
  { ...E('band_external_rotation', '彈力帶肩外旋', '重訓', 'weight_reps', '後三角（肩外旋）'), equipment: 'band' },
  { ...E('prone_ytw', '俯臥 Y-T-W 舉', '徒手', 'weight_reps', '上背/後三角'), equipment: 'bodyweight' },
  { ...E('band_pull_apart', '彈力帶拉開', '重訓', 'weight_reps', '後三角/上背'), equipment: 'band' },
  { ...E('side_lying_db_er', '側臥啞鈴外旋', '重訓', 'weight_reps', '後三角（肩外旋）'), step: 1, note: '2～3 kg 為主，手肘貼著身體，動作穩定、不要用身體甩' }, // 很輕的啞鈴，每次加 1 kg
  { ...E('squat_jump', '蹲跳', '徒手', 'weight_reps', '腿部/臀部'), equipment: 'bodyweight' },
  { ...E('skater_jump', '側向滑冰跳', '徒手', 'weight_reps', '臀部/腿部'), equipment: 'bodyweight' },
  { ...E('split_jump', '弓步交換跳', '徒手', 'weight_reps', '腿部/臀部'), equipment: 'bodyweight' },
  E('footwork_shadow', '六點步法（空拍）', '有氧', 'time', '羽球步法'),
  E('jumping_jack', '開合跳', '有氧', 'time', '全身熱身'),
  E('walking_lunge_twist', '弓步走＋轉體', '伸展', 'time', '髖部/胸椎（動態）'),
  E('calf_stretch', '靠牆小腿伸展', '伸展', 'time', '小腿/跟腱'),
  E('pigeon_stretch', '鴿式伸展', '伸展', 'time', '臀部/梨狀肌'),
  E('open_book', '側躺開書式', '伸展', 'time', '胸椎/胸口'),
  // v15：腿後勾（Day A 補後側鏈）；伸展換掉 sleeper、補腿後側與前臂
  E('seated_leg_curl', '坐姿腿後勾（器械）', '重訓', 'weight_reps', '腿後側'),
  { ...E('lying_leg_curl', '趴姿腿後勾（器械）', '重訓', 'weight_reps', '腿後側'), note: '膝蓋骨剛好超出椅墊邊緣、對齊機器轉軸，滾輪靠在腳跟上方。髖部貼住椅墊不要翹起來，勾到底停 1 秒，慢慢放 2～3 秒。' },
  E('cross_body_stretch', '抱臂肩後伸展', '伸展', 'time', '後肩'),
  E('hamstring_stretch', '坐姿腿後側伸展', '伸展', 'time', '腿後側'),
  E('forearm_stretch', '前臂伸展（掌心朝上、朝下各一次）', '伸展', 'time', '前臂'),
  // v16（使用者要求）：羽球手臂與小臂專項（啞鈴）；小臂、肩外旋用很輕的啞鈴，每次加 1 kg
  { ...E('db_forearm_rotation', '啞鈴前臂旋轉（內旋/外旋）', '重訓', 'weight_reps', '小臂/旋轉肌'), step: 1 },
  { ...E('db_wrist_curl', '啞鈴腕屈肌彎舉（掌心朝上）', '重訓', 'weight_reps', '小臂前側'), step: 1 },
  { ...E('db_reverse_wrist_curl', '啞鈴腕伸肌彎舉（掌心朝下）', '重訓', 'weight_reps', '小臂後側'), step: 1 },
  E('db_hammer_curl', '啞鈴錘式彎舉（Hammer Curl）', '重訓', 'weight_reps', '二頭肌/小臂'),
  E('sa_db_overhead_triceps_ext', '單臂啞鈴過頭三頭伸展', '重訓', 'weight_reps', '三頭肌'),
  { ...E('db_external_rotation', '啞鈴肩外旋（旋轉肌防傷）', '重訓', 'weight_reps', '肩袖穩定'), step: 1 },
  // v17（使用者要求）：沒辦法去健身房時，在家用啞鈴替代 Day A / Day B 的動作
  { ...E('slider_leg_curl', '毛巾滑步腿後勾', '徒手', 'weight_reps', '腿後側'), equipment: 'bodyweight', note: '仰躺、腳跟踩毛巾（或穿襪子）在光滑地板上，抬臀後腳跟往外滑到腿快打直，再勾回來；全程臀部不要掉下來。太簡單就改單腳。' },
  { ...E('sa_db_row', '單臂啞鈴划船（扶椅子）', '重訓', 'weight_reps', '背部'), note: '一手一膝撐在椅子或沙發上，背打平，手肘往後口袋的方向拉，頂端停 1 秒。' },
  { ...E('db_biceps_curl', '啞鈴二頭彎舉', '重訓', 'weight_reps', '二頭肌'), note: '手肘貼著身體不要往前，放下時慢 2～3 秒。' },
  { ...E('sa_db_calf_raise', '單腳啞鈴提踵', '重訓', 'weight_reps', '小腿'), note: '同側手拿啞鈴、另一手扶牆，前腳掌站在階梯邊緣，腳跟放到最低再踮到最高，頂端停 1 秒。' },
  { ...E('db_reverse_lunge', '啞鈴反向弓箭步', '重訓', 'weight_reps', '腿部/臀部'), note: '兩手各拿一個啞鈴往後跨步，前腳膝蓋對準腳尖，前腳跟發力站回來；比往前跨更不傷膝蓋。' },
  { ...E('db_reverse_fly', '啞鈴俯身反向飛鳥', '重訓', 'weight_reps', '後三角/上背'), step: 1, note: '用很輕的啞鈴；俯身背打平、手肘微彎，往兩側打開到與身體同高，肩胛往後夾。' },
  { ...E('db_woodchop', '啞鈴伐木（斜向轉體）', '核心', 'weight_reps', '旋轉核心'), note: '雙手拿一個啞鈴，從一側膝蓋外側斜向舉到另一側肩膀上方，用軀幹轉、腳跟著轉，手臂只是延伸。' },
  // v18（使用者要求）：早晨燃脂階梯 10→60（徒手，算次數）
  // v33：徒手全身
  { ...E('bw_reverse_lunge', '徒手後跨弓箭步', '徒手', 'weight_reps', '腿部/臀部'), equipment: 'bodyweight', note: '往後跨一步，後膝往下、快碰到地就起來。重心放前腳、前腳跟踩穩，前膝對準腳尖。站不穩就一手扶牆。' },
  { ...E('sl_glute_bridge', '單腳臀橋', '徒手', 'weight_reps', '臀部/腿後側'), equipment: 'bodyweight', note: '仰躺、一腳踩地，另一腳抬起來。踩地的腳跟出力把臀部推高，停 1 秒慢慢放，骨盆不要歪、腰不要拱。太難就改雙腳。' },
  { ...E('sl_calf_raise', '徒手單腳提踵', '徒手', 'weight_reps', '小腿'), equipment: 'bodyweight', note: '扶牆，前腳掌站在階梯邊緣（沒有階梯就站平地）。踮到最高停 1 秒，腳跟慢慢放到最低，不要用彈的。' },
  { ...E('knee_push_up', '跪姿伏地挺身', '徒手', 'weight_reps', '胸部/三頭肌'), equipment: 'bodyweight', note: '膝蓋著地，從頭到膝蓋一直線，屁股不要翹、腰不要塌。手肘離身體約 45 度，胸口下到離地一個拳頭。' },
  { ...E('push_up', '伏地挺身', '徒手', 'weight_reps', '胸部/三頭肌'), equipment: 'bodyweight', note: '身體從頭到腳跟一直線，胸口下到離地一個拳頭。撐不住就按右上角 ⋯ 改成跪姿，兩種分開記錄。' },
  { ...E('bw_squat', '徒手深蹲', '徒手', 'weight_reps', '腿部/臀部'), equipment: 'bodyweight', note: '腳與肩同寬、膝蓋對準腳尖，蹲到大腿約與地面平行，腳跟不要離地。' },
  { ...E('mountain_climber', '登山跑', '徒手', 'weight_reps', '核心'), equipment: 'bodyweight', note: '手在肩膀正下方，臀部不要翹高，左右腳輪流往胸口帶；左右各算一下。' },
  { ...E('jumping_jack_reps', '開合跳（算次數）', '有氧', 'weight_reps', '全身燃脂'), equipment: 'bodyweight', note: '用前腳掌輕跳落地；樓下有鄰居可以改成不跳的「踏步開合」。' },
  { ...E('high_knees', '原地高抬腿', '有氧', 'weight_reps', '全身燃脂'), equipment: 'bodyweight', note: '膝蓋抬到腰的高度，手臂跟著擺；左右各算一下。' },
  // v21（使用者要求，參考影片）：左上右下摸不到背後的手，放鬆前胸、肩後，再練伸手的方向；括號裡的左右會由語音唸出來
  { ...E('ball_pec_r', '按摩球放鬆前胸（右邊）', '伸展', 'time', '胸部'), note: '球放在鎖骨下方、靠近肩膀的肉上，用手或靠牆壓住，找到痠的點停住，手臂慢慢往外張開再收回。不要壓骨頭；手麻就換位置。' },
  { ...E('doorway_pec_stretch', '門框擴胸伸展', '伸展', 'time', '胸部'), note: '兩手扶門框、手肘約與肩同高，身體慢慢往前，前胸有拉開的感覺就停住，不要拱腰、不要聳肩。' },
  { ...E('ball_rear_r', '按摩球放鬆肩膀後側（右邊）', '伸展', 'time', '後肩'), note: '側身靠牆，球放在肩胛骨外側的肉上（骨頭橫槓下面那塊）或肩膀後面，慢慢滾，找到痠的點停 10～15 秒。' },
  { ...E('cross_body_stretch_r', '抱臂肩後伸展（右手）', '伸展', 'time', '後肩'), note: '右手橫過胸前，左手扣住右手肘往身體拉；右肩往下沉不要聳肩，要拉在肩膀後面，不是前面夾痛。' },
  { ...E('overhead_triceps_stretch_l', '過頭三頭伸展（左手）', '伸展', 'time', '三頭肌'), note: '左手肘舉到頭旁邊、手往背後放，右手輕推左手肘往後；肋骨收好、不要拱腰。' },
  { ...E('towel_behind_back_r', '彈力帶背後伸展（左上右下）', '伸展', 'time', '後肩'), note: '用最輕的彈力帶，對折後左手在上、右手在下抓短一點。左手慢慢往上帶，右手跟著往上，到緊就停住、正常呼吸；結束時左手先慢慢放低再鬆手，不要讓它彈回去。右肩前面刺痛就放鬆。沒有彈力帶可以用毛巾。' },
  // v23（使用者要求）：右肩後側緊，只用床就能做的版本
  { ...E('bed_chest_open', '平躺張手開胸', '伸展', 'time', '胸部'), note: '平躺屈膝，兩手往旁邊打開、手肘彎 90 度、手背朝床，讓手臂的重量自己往下沉；慢慢吐氣，腰不要拱起來。手背碰不到床沒關係，下面墊枕頭。' },
  { ...E('bed_ir_r', '平躺內旋放鬆（右手）', '伸展', 'time', '後肩'), note: '平躺，右上臂平放床上、離身體約 45 度，手肘彎 90 度、手指朝天花板。右手掌往腳的方向慢慢倒下去，左手可以輕輕幫忙壓；右肩要貼著床不要翹起來。肩膀前面會夾痛就少壓一點。' },
  { ...E('thread_needle_r', '穿針式（右手穿過去）', '伸展', 'time', '後肩'), note: '四足跪姿，右手從左手下面穿過去，右肩和頭側輕輕放到床上，屁股留在膝蓋上方，感覺右肩後面和上背拉開。' },
  { ...E('bed_hand_back_r', '側躺摸背（右手）', '伸展', 'time', '後肩'), note: '躺左側、右手在上面，右手背貼著後腰，沿著脊椎慢慢往上滑，到緊就停住呼吸，再往上一點點。用右手自己的力氣，不要硬扯。' },
  // v24（使用者要求）：羽球手臂與小臂專項加握力器
  // v31：下摸背改善
  { ...E('prone_shoulder_ext', '趴姿手臂後抬（大圓肌）', '徒手', 'weight_reps', '大圓肌/背闊'), equipment: 'bodyweight', note: '趴著、手臂伸直放身體兩側，掌心朝天花板。肩胛往後往下收，手臂抬到跟身體同高就好，停 1 秒慢慢放。不要抬過頭，肩膀前面會往前頂。' },
  { ...E('band_upper_trap_stretch', '彈力帶上斜方肌伸展', '伸展', 'time', '上斜方肌'), equipment: 'band', note: '站著，腳踩彈力帶、同側手拉住，讓肩膀被輕輕往下帶。頭慢慢往另一邊側倒，脖子側邊有拉緊感就停，正常呼吸。手麻就放鬆。' },
  { ...E('roller_thoracic_ext', '滾筒胸椎伸展', '伸展', 'weight_reps', '胸椎'), equipment: 'bodyweight', note: '仰躺、膝蓋彎，滾筒橫放在肩胛骨的高度，雙手抱頭。吐氣時上背慢慢往後彎過滾筒，再回來。屁股不離地、腰不要拱。沒有滾筒就用捲緊的大毛巾。' },
  // v30：居家核心穩定
  { ...E('bird_dog', '鳥狗式 (Bird Dog)', '核心', 'time', '核心/臀部'), note: '四足跪姿，手在肩膀下、膝蓋在髖部下。對側的手和腳慢慢伸直，停 2～3 秒再換邊。腰不要塌、骨盆不要歪，腳不用抬太高。' },
  { ...E('side_plank_l', '側棒式（左手撐）', '核心', 'time', '側腹'), note: '手肘在肩膀正下方，把地板推開、不要塌肩，身體成一直線。太吃力就膝蓋彎曲著地。' },
  { ...E('side_plank_r', '側棒式（右手撐）', '核心', 'time', '側腹'), note: '先從膝蓋著地開始，手肘在肩膀正下方，把地板推開、不要塌肩。右肩前面會痛就停，跳過這一項。' },
  { ...E('bear_hold', '熊式支撐', '核心', 'time', '核心'), note: '四足跪姿，膝蓋離地約 3～5 公分停住。背打平、雙手推地，正常呼吸不要憋氣。' },
  // v27：肱骨前移與圓肩改善
  { ...E('pec_minor_release', '胸小肌放鬆與伸展', '伸展', 'time', '胸部'), note: '用按摩球或手指，壓在鎖骨下方、靠近肩膀的肉上，慢慢呼吸。力道到痠就好；手麻或刺痛就換位置。' },
  { ...E('side_lying_db_ir', '側躺啞鈴內旋（下側手）', '重訓', 'weight_reps', '肩袖（肩胛下肌）'), step: 1, note: '1～2 kg 開始。側躺、頭墊高，下面那隻手拿啞鈴，手肘彎 90 度撐在地上，另一手扶住上臂。啞鈴慢慢往頭的方向放低，再轉回前臂直立。全程放慢，肩膀不要往前頂。' },
  { ...E('serratus_release', '前鋸肌放鬆與伸展', '伸展', 'time', '前鋸肌'), note: '用按摩球或手掌，放在腋下往下的側邊肋骨上，輕輕慢慢推，配合呼吸。這裡肉薄，不要用力壓骨頭。' },
  { ...E('band_row', '彈力帶划船（後拉）', '重訓', 'weight_reps', '上背/背部'), equipment: 'band', note: '彈力帶固定在與手肘同高的地方，手肘貼著身體往後拉，肩胛往後夾停 1 秒，再慢慢放。不要聳肩，手肘不要拉到身體後面太多。' },
  { ...E('hand_gripper', '握力器', '重訓', 'weight_reps', '前臂/握力'), equipment: 'machine', note: '快速握到底、停 1～2 秒，再慢慢放開 2～3 秒，手腕保持打直。可調式就填刻度的公斤數；固定磅數的 kg 留空，只記次數。手肘內外側會痛就先停。' },
];

// [exerciseId, defaultSets, defaultRestSeconds, 選項：{ duration: 計時類每組秒數, target: 目標次數/備註, ss: 和下一個動作組成超級組 }]
const R = (id, name, list) => ({
  id, name, builtin: true,
  exercises: list.map(([exerciseId, defaultSets, defaultRestSeconds, o = {}]) => ({
    exerciseId, defaultSets, defaultRestSeconds,
    ...(o.duration ? { defaultDuration: o.duration } : {}),
    ...(o.target ? { targetReps: o.target } : {}),
    ...(o.ss ? { ssNext: true } : {}),
  })),
});
export const SEED_ROUTINES = [
  // v15（使用者要求）：二頭彎舉移到多關節動作之後；Day A 加腿後勾；引體向上目標 8~15 下
  // v20（使用者要求）：槓鈴二頭彎舉目標 8~12 下
  R('rt_gym_day_a', '週一｜健身房 Day A', [
    ['barbell_squat', 4, 90, { target: '6~8 下' }],
    ['bulgarian_split_squat', 3, 60, { target: '每邊 8~12 下' }],
    ['lying_leg_curl', 3, 60, { target: '10~12 下' }],
    ['seated_cable_row', 3, 90, { target: '10~12 下' }],
    ['single_arm_db_bench', 3, 60, { target: '每邊 8~12 下' }],
    ['barbell_curl', 3, 60, { target: '8~12 下' }],
    ['standing_calf_raise', 3, 60, { target: '15 下 · 可改徒手/啞鈴' }],
  ]),
  R('rt_gym_day_b', '週四｜健身房 Day B', [
    ['barbell_lunge', 3, 60, { target: '每邊 8~12 下 · 可改啞鈴版' }],
    ['pull_up', 4, 90, { target: '8~15 下' }],
    ['seated_sa_db_ohp', 3, 60, { target: '每邊 8~12 下' }],
    ['db_romanian_deadlift', 3, 90, { target: '10 下' }],
    ['cable_face_pull', 3, 60, { target: '15 下' }],
    ['barbell_curl', 3, 60, { target: '8~12 下' }],
    ['cable_woodchop', 3, 45, { target: '每邊 12~15 下' }],
  ]),
  // v17（使用者要求）：沒辦法去健身房時，在家用啞鈴練到 Day A / Day B 一樣的肌群
  R('rt_home_day_a', '居家｜啞鈴 Day A（替代健身房 A）', [
    ['db_goblet_squat', 4, 90, { target: '10~15 下 · 下去 3 秒' }],
    ['bulgarian_split_squat', 3, 60, { target: '每邊 8~12 下 · 後腳放椅子' }],
    ['slider_leg_curl', 3, 60, { target: '8~12 下 · 太輕改單腳' }],
    ['sa_db_row', 3, 60, { target: '每邊 10~12 下' }],
    ['db_floor_press', 3, 60, { target: '8~12 下' }],
    ['db_biceps_curl', 3, 60, { target: '10~12 下' }],
    ['sa_db_calf_raise', 3, 45, { target: '每邊 12~15 下' }],
  ]),
  R('rt_home_day_b', '居家｜啞鈴 Day B（替代健身房 B）', [
    ['db_reverse_lunge', 3, 60, { target: '每邊 8~12 下' }],
    ['db_bent_over_row', 4, 90, { target: '10~12 下 · 頂端停 1 秒' }],
    ['seated_sa_db_ohp', 3, 60, { target: '每邊 8~12 下' }],
    ['db_romanian_deadlift', 3, 90, { target: '10~12 下 · 下去 3 秒' }],
    ['db_reverse_fly', 3, 60, { target: '15 下' }],
    ['db_hammer_curl', 3, 60, { target: '10~12 下' }],
    ['db_woodchop', 3, 45, { target: '每邊 12~15 下' }],
  ]),
  // v33（使用者要求）：懶得拿啞鈴時用，完全不用器材；兩兩輪流做省時間，約 20 分鐘
  R('rt_bodyweight', '居家｜徒手全身（約 20 分鐘）', [
    ['bw_reverse_lunge', 3, 15, { target: '每邊 10~15 下', ss: true }],
    ['push_up', 3, 45, { target: '8~15 下' }],
    ['sl_glute_bridge', 3, 15, { target: '每邊 10~15 下', ss: true }],
    ['prone_ytw', 3, 45, { target: 'Y、T、W 各 8 下' }],
    ['sl_calf_raise', 2, 15, { target: '每邊 15~20 下', ss: true }],
    ['dead_bug', 2, 30, { duration: 40, target: '40 秒 · 左右輪流，慢慢做' }],
  ]),
  R('rt_home_db_circuit', '居家啞鈴循環', [
    ['db_goblet_squat', 3, 45], ['db_bent_over_row', 3, 45], ['db_floor_press', 3, 45],
    ['db_thruster', 3, 45, { duration: 45 }], ['db_russian_twist', 3, 30, { duration: 45 }],
  ]),
  // v18（使用者要求，來自影片）：6 個動作 10→20→30→40→50 下、最後平板 60 秒，串成一個循環，做完一輪才休息
  R('rt_morning_ladder', '早晨燃脂階梯（10→60）', [
    ['push_up', 3, 15, { target: '10 下', ss: true }],
    ['bw_squat', 3, 15, { target: '20 下', ss: true }],
    ['mountain_climber', 3, 15, { target: '30 下（左右各算一下）', ss: true }],
    ['jumping_jack_reps', 3, 15, { target: '40 下', ss: true }],
    ['high_knees', 3, 15, { target: '50 下（左右各算一下）', ss: true }],
    ['plank', 3, 60, { duration: 60, target: '60 秒 · 做完休息 1 分鐘再下一輪' }],
  ]),
  R('rt_bed_core_10min', '躺床核心訓練（10分鐘）', [
    ...['bed_knee_touch_crunch', 'bed_alt_leg_raise', 'bed_heel_touch_crunch', 'bed_glute_bridge',
      'bed_bent_leg_crunch_l', 'bed_bent_leg_crunch_r', 'bed_bicycle_crunch', 'bed_reverse_crunch',
      'bed_side_crunch_l', 'bed_side_crunch_r'].map((id) => [id, 1, 10, { duration: 45 }]),
    ['bed_clasped_glute_bridge', 1, 0, { duration: 45 }],
  ]),
  // v30（使用者要求）：像死蟲式那種「軀幹不動、手腳動」的核心，10～15 分鐘、不用器材；全部計時，可以自動循環（合計 12 分 35 秒）
  R('rt_home_core', '居家核心穩定（約 13 分鐘）', [
    ['dead_bug', 3, 20, { duration: 40, target: '40 秒 · 左右輪流，慢慢做' }],
    ['bird_dog', 3, 20, { duration: 40, target: '40 秒 · 左右輪流，每下停 2～3 秒' }],
    ['side_plank_l', 2, 15, { duration: 25, target: '25 秒' }],
    ['side_plank_r', 2, 15, { duration: 25, target: '25 秒 · 可以膝蓋著地' }],
    ['bear_hold', 3, 25, { duration: 20, target: '20 秒' }],
    ['bed_glute_bridge', 2, 20, { duration: 40, target: '40 秒 · 最高點停 1 秒' }],
  ]),
  R('rt_bedtime_core', '睡前核心與助眠伸展', [
    ['plank', 2, 30, { duration: 60 }], ['dead_bug', 2, 30, { duration: 60 }], ['cat_cow', 1, 15, { duration: 60 }],
    ['hip_flexor_stretch', 2, 15, { duration: 60, target: '左右各 60 秒' }], ['child_pose', 1, 0, { duration: 90 }],
  ]),
  // ---- 羽球專項（v13）----
  // 肩膀保養：殺球、高遠球都靠肩外旋減速，練後肩與上背降低肩傷；在家用彈力帶與輕啞鈴，一週 2～3 次
  { light: true, ...R('rt_shoulder_care', '羽球肩膀保養（10 分鐘）', [
    ['band_external_rotation', 2, 30, { target: '每邊 15 下' }],
    ['prone_ytw', 2, 30, { target: 'Y、T、W 各 8 下' }],
    ['band_pull_apart', 2, 30, { target: '15~20 下' }],
    ['side_lying_db_er', 2, 30, { target: '每邊 12~15 下' }],
  ]) }, // 保養動作固定輕量：照課表次數、不建議加重
  // v27（使用者要求）：動作與組數來自使用者整理的影片；死蟲式、貓牛式的秒數、阻力帶的組數次數、休息是查資料補的。固定輕量
  { light: true, ...R('rt_shoulder_posture', '肱骨前移與圓肩改善（約 25 分鐘）', [
    ['dead_bug', 5, 20, { duration: 30, target: '30 秒 · 每邊約 4～5 下，慢慢做' }],
    ['cat_cow', 5, 10, { duration: 30, target: '30 秒 · 來回約 4～5 次，配合呼吸' }],
    ['pec_minor_release', 2, 10, { duration: 60, target: '左右各 30 秒' }],
    ['cross_body_stretch', 2, 10, { duration: 60, target: '後三角肌 · 左右各 30 秒' }],
    ['serratus_release', 2, 10, { duration: 60, target: '左右各 30 秒' }],
    ['side_lying_db_ir', 2, 45, { target: '每邊 10 下 · 慢慢做' }],
    ['band_row', 3, 45, { target: '8~12 下' }],
    ['band_external_rotation', 3, 30, { target: '每邊 8~12 下' }],
  ]) },
  // v31（使用者要求）：動作、次數與秒數來自使用者整理的影片（每項 2～3 組，先排 2 組）；休息是補的。固定輕量
  { light: true, ...R('rt_shoulder_thoracic', '下摸背改善（約 15 分鐘）', [
    ['prone_shoulder_ext', 2, 30, { target: '12~15 下' }],
    ['side_lying_db_er', 2, 30, { target: '每邊 12~15 下' }],
    ['band_upper_trap_stretch', 2, 15, { duration: 60, target: '左右各 30 秒' }],
    ['roller_thoracic_ext', 2, 30, { target: '12~15 下' }],
    ['side_lying_db_ir', 2, 30, { target: '每邊 10~12 下 · 慢慢做' }],
  ]) },
  // 爆發與步法：每下都要全力、品質優先，組間休息足；比賽前 2 天內不要做
  R('rt_badminton_power', '羽球爆發與步法', [
    ['jumping_jack', 1, 30, { duration: 120, target: '熱身 2 分鐘' }],
    ['squat_jump', 4, 90, { target: '5 下 · 每下全力跳' }],
    ['skater_jump', 3, 90, { target: '每邊 6 下' }],
    ['split_jump', 3, 90, { target: '每邊 5 下' }],
    ['footwork_shadow', 6, 45, { duration: 15, target: '六個角落全速移動' }],
  ]),
  // 賽前啟動：比賽當天或前一天，讓身體醒過來但不累；固定輕量（不推進次數、賽前不刪動作）
  { light: true, ...R('rt_match_primer', '賽前啟動（15 分鐘）', [
    ['jumping_jack', 1, 15, { duration: 120 }],
    ['walking_lunge_twist', 1, 15, { duration: 60 }],
    ['band_external_rotation', 1, 15, { target: '每邊 10 下 · 輕' }],
    ['squat_jump', 2, 60, { target: '3 下 · 輕快不要累' }],
    ['footwork_shadow', 4, 30, { duration: 20, target: '步法節奏 20 秒' }],
  ]) },
  // 打完球恢復伸展：小腿、腿後側、髖、臀、後肩、胸椎、前臂
  // v16（使用者要求）：羽球手臂與小臂專項（啞鈴）
  R('rt_badminton_arm_forearm', '羽球手臂與小臂專項（啞鈴）', [
    ['db_forearm_rotation', 3, 45, { target: '每邊 12~15 下' }],
    ['db_wrist_curl', 3, 45, { target: '15 下' }],
    ['db_reverse_wrist_curl', 3, 45, { target: '15 下' }],
    ['db_hammer_curl', 3, 60, { target: '12 下' }],
    ['sa_db_overhead_triceps_ext', 3, 60, { target: '每邊 12 下' }],
    ['db_external_rotation', 2, 45, { target: '每邊 15 下' }],
    ['hand_gripper', 3, 45, { target: '每邊 10~15 下' }], // 放最後：先練握力會抓不住啞鈴
  ]),
  // v23（使用者要求）：取代 v21 的「肩膀放鬆：左上右下摸背」，全部在床上做、不用器材；全部計時，可以用自動循環
  R('rt_shoulder_bed', '床上肩膀放鬆（右肩）', [
    ['bed_chest_open', 1, 10, { duration: 60, target: '60 秒' }],
    ['cross_body_stretch_r', 3, 10, { duration: 30, target: '30 秒 · 平躺做，右肩胛骨壓在床上' }],
    ['bed_ir_r', 2, 10, { duration: 30, target: '30 秒 · 右肩貼床' }],
    ['thread_needle_r', 1, 10, { duration: 45, target: '45 秒' }],
    ['open_book', 2, 10, { duration: 45, target: '左右各 45 秒' }],
    ['bed_hand_back_r', 2, 10, { duration: 30, target: '30 秒 · 到緊就停' }],
  ]),
  R('rt_post_badminton_stretch', '打完球恢復伸展', [
    ['calf_stretch', 2, 10, { duration: 45, target: '左右各 45 秒' }],
    ['hamstring_stretch', 2, 10, { duration: 45, target: '左右各 45 秒' }],
    ['hip_flexor_stretch', 2, 10, { duration: 45, target: '左右各 45 秒' }],
    ['pigeon_stretch', 2, 10, { duration: 60, target: '左右各 60 秒' }],
    ['cross_body_stretch', 2, 10, { duration: 45, target: '左右各 45 秒（打球那隻手可以多做）' }],
    ['open_book', 2, 10, { duration: 45, target: '左右各 45 秒' }],
    ['forearm_stretch', 2, 10, { duration: 30, target: '左右各 30 秒' }],
    ['child_pose', 1, 0, { duration: 90 }],
  ]),
];

// 各版本新增的預設（升級時只補新加的，不會把你刪掉的舊預設加回來）
const NEW_BY_VERSION = {
  // 課表會用到的舊動作也列進來：使用者刪掉過的話要補回，不然課表會缺動作
  33: { exercises: ['bw_reverse_lunge', 'push_up', 'knee_push_up', 'sl_glute_bridge', 'prone_ytw', 'sl_calf_raise', 'dead_bug'], routines: ['rt_bodyweight'] },
  32: { exercises: ['knee_push_up'], routines: [] },
  31: { exercises: ['prone_shoulder_ext', 'side_lying_db_er', 'band_upper_trap_stretch', 'roller_thoracic_ext', 'side_lying_db_ir'], routines: ['rt_shoulder_thoracic'] },
  30: { exercises: ['dead_bug', 'bird_dog', 'side_plank_l', 'side_plank_r', 'bear_hold', 'bed_glute_bridge'], routines: ['rt_home_core'] },
  28: { exercises: ['side_lying_db_ir'], routines: [] },
  27: { exercises: ['pec_minor_release', 'serratus_release', 'band_row', 'dead_bug', 'cat_cow', 'cross_body_stretch', 'band_external_rotation'], routines: ['rt_shoulder_posture'] },
  25: { exercises: ['lying_leg_curl'], routines: [] },
  24: { exercises: ['hand_gripper'], routines: [] },
  23: { exercises: ['bed_chest_open', 'cross_body_stretch_r', 'bed_ir_r', 'thread_needle_r', 'open_book', 'bed_hand_back_r'], routines: ['rt_shoulder_bed'] },
  21: { exercises: ['ball_pec_r', 'doorway_pec_stretch', 'ball_rear_r', 'cross_body_stretch_r', 'overhead_triceps_stretch_l', 'towel_behind_back_r', 'open_book'], routines: [] },
  18: { exercises: ['push_up', 'bw_squat', 'mountain_climber', 'jumping_jack_reps', 'high_knees', 'plank'], routines: ['rt_morning_ladder'] },
  17: { exercises: ['slider_leg_curl', 'sa_db_row', 'db_biceps_curl', 'sa_db_calf_raise', 'db_reverse_lunge', 'db_reverse_fly', 'db_woodchop', 'db_goblet_squat', 'bulgarian_split_squat', 'db_floor_press', 'db_bent_over_row', 'seated_sa_db_ohp', 'db_romanian_deadlift', 'db_hammer_curl'], routines: ['rt_home_day_a', 'rt_home_day_b'] },
  16: { exercises: ['db_forearm_rotation', 'db_wrist_curl', 'db_reverse_wrist_curl', 'db_hammer_curl', 'sa_db_overhead_triceps_ext', 'db_external_rotation'], routines: ['rt_badminton_arm_forearm'] },
  15: { exercises: ['seated_leg_curl', 'cross_body_stretch', 'hamstring_stretch', 'forearm_stretch'], routines: [] },
  13: {
    exercises: ['band_external_rotation', 'prone_ytw', 'band_pull_apart', 'side_lying_db_er', 'squat_jump', 'skater_jump', 'split_jump', 'footwork_shadow', 'jumping_jack', 'walking_lunge_twist', 'calf_stretch', 'pigeon_stretch', 'open_book', 'hip_flexor_stretch', 'child_pose'],
    routines: ['rt_shoulder_care', 'rt_badminton_power', 'rt_match_primer', 'rt_post_badminton_stretch'],
  },
  12: { exercises: ['pull_up'], routines: [] },
  5: { exercises: ['hiit_interval'], routines: [] },
  4: {
    exercises: ['bed_knee_touch_crunch', 'bed_alt_leg_raise', 'bed_heel_touch_crunch', 'bed_glute_bridge', 'bed_bent_leg_crunch_l', 'bed_bent_leg_crunch_r', 'bed_bicycle_crunch', 'bed_reverse_crunch', 'bed_side_crunch_l', 'bed_side_crunch_r', 'bed_clasped_glute_bridge'],
    routines: ['rt_bed_core_10min'],
  },
};
const NEW_IN_V3 = {
  exercises: ['barbell_curl', 'seated_cable_row', 'standing_calf_raise', 'barbell_lunge', 'lat_pulldown', 'seated_sa_db_ohp', 'db_romanian_deadlift', 'cable_face_pull', 'cable_woodchop'],
  routines: ['rt_gym_day_a', 'rt_gym_day_b'],
};
const RENAMED_IN_V3 = ['bulgarian_split_squat', 'single_arm_db_bench'];

// 第一版的舊預設 id，用來在升級時清掉沒用過的舊預設
const OLD_SEED_EX = /^ex_(bb_squat|bss|rdl|hip_thrust|bench|sa_db_press|db_ohp|db_row|lat_pd|db_curl|goblet|pushup|pullup|bw_squat|lunge|glute_bridge|plank|side_plank|deadbug|crunch|catcow|pigeon|hipflexor|child|jj|climber|rope)$/;
const OLD_SEED_RT = ['rt_legs', 'rt_home_db', 'rt_night'];

export const DEFAULT_HEALTH = { enabled: false, auto: false, shortcut: 'FitLog 身體數據' };
export const DEFAULT_HIIT = { work: 20, rest: 10, rounds: 8, roundRest: 0, prep: 10, exercises: [], music: 'beat', musicVol: 0.5, cue30: 'every', voice: true };
export const DEFAULT_ICLOUD = { enabled: false, shortcut: 'FitLog 備份' };
export const DEFAULT_AI = { weeks: 8, topics: ['review', 'stall', 'balance'], note: '' };
export const DEFAULT_SETTINGS = {
  unit: 'kg', defaultRest: 90, sound: true, vibrate: true, askRpe: true, askReadiness: true, weeklyGoal: 2, matches: [], barWeight: 20,
  setPrep: 5, // 逐組計時按 ▶ 後的準備秒數，0 = 直接開始
  lastBackupAt: null, backupSnoozeUntil: null, hiit: DEFAULT_HIIT, health: DEFAULT_HEALTH, icloud: DEFAULT_ICLOUD, ai: DEFAULT_AI,
};

const KEY = 'fitlog.data.v1';
const ACTIVE_KEY = 'fitlog.active.v1';
const HIIT_KEY = 'fitlog.hiit.v1';

export const storageOK = (() => {
  try { const k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch { return false; }
})();
const read = (k) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const DATA_VERSION = 33; // v26：加上 soreness（隔天痠痛紀錄），舊資料由 normalize 補空陣列

// v15（使用者要求，依 Gemini 審查）：
// - Day A / Day B：二頭彎舉從第一個移到多關節動作之後；Day A 在分腿蹲後加腿後勾；引體向上目標 8~12 → 8~15 下
// - 羽球爆發：滑冰跳、弓步跳休息 60 → 90 秒；六點步法 30 秒／休 40 → 15 秒／休 45
// - 打完球伸展：側躺肩後伸展換成抱臂肩後伸展，補腿後側與前臂伸展
// - 賽前啟動、肩膀保養標成固定輕量；側臥啞鈴外旋加上固定備註
// 只改還是預設值的部分；使用者自己改過的（例如動了彎舉的位置、設了超級組）就不動
const insertAfter = (list, afterId, item) => {
  let i = list.findIndex((x) => x.exerciseId === afterId);
  if (i < 0) i = list.length - 1;
  while (i < list.length - 1 && list[i].ssNext) i++; // 不拆開超級組
  const head = list.slice(0, i + 1);
  // 最後一個動作殘留的超級組標記，不能把新加的動作串進去
  if (i === list.length - 1 && head[i]?.ssNext) head[i] = { ...head[i], ssNext: false };
  return [...head, item, ...list.slice(i + 1)];
};
const moveCurlBack = (list, afterId) => (list[0]?.exerciseId === 'barbell_curl' && !list[0].ssNext ? insertAfter(list.slice(1), afterId, list[0]) : list);
const hasEx = (list, id) => list.some((x) => x.exerciseId === id);
// v33：Y-T-W 補上備註（空白才補）；徒手全身放在居家啞鈴 Day B 後面，想偷懶時好找，沒有那張就留在最後
function upgradeV33(d) {
  const n = { ...d, exercises: d.exercises.map((e) => (e.id === 'prone_ytw' && !e.note?.trim() ? { ...e, note: GYM_NOTES.prone_ytw } : e)) };
  const rt = n.routines.find((r) => r.id === 'rt_bodyweight'), rest = n.routines.filter((r) => r !== rt);
  const at = rest.findIndex((r) => r.id === 'rt_home_day_b');
  return !rt || at < 0 ? n : { ...n, routines: [...rest.slice(0, at + 1), rt, ...rest.slice(at + 1)] };
}
// v32（使用者要求）：跪姿伏地挺身分成獨立動作；標準版的備註還是舊預設才換
const OLD_PUSH_NOTE = '身體從頭到腳跟一直線，胸口下到離地一個拳頭；做不到 10 下就改跪姿。';
const upgradeV32 = (n) => ({ ...n, exercises: n.exercises.map((e) => (e.id === 'push_up' && e.note === OLD_PUSH_NOTE ? { ...e, note: SEED_EXERCISES.find((x) => x.id === 'push_up').note } : e)) });
// v30：死蟲式補上備註（空白才補；不重跑 v29，免得把使用者刪掉的備註加回來）
const upgradeV30 = (n) => ({ ...n, exercises: n.exercises.map((e) => (e.id === 'dead_bug' && !e.note?.trim() ? { ...e, note: GYM_NOTES.dead_bug } : e)) });
const upgradeV29 = (n) => ({ ...n, exercises: n.exercises.map((e) => (GYM_NOTES[e.id] && !e.note?.trim() ? { ...e, note: GYM_NOTES[e.id] } : e)) });
// v28（使用者提供影片截圖）：圓肩改善課表的啞鈴動作其實是下側手內旋，把 v27 猜的側臥外旋原位換掉；其他課表的外旋不動
function upgradeV28(n) {
  return { ...n, routines: n.routines.map((r) => (r.id === 'rt_shoulder_posture' && !r.exercises.some((e) => e.exerciseId === 'side_lying_db_ir')
    ? { ...r, exercises: r.exercises.map((e) => (e.exerciseId === 'side_lying_db_er' ? { ...e, exerciseId: 'side_lying_db_ir', targetReps: e.targetReps === '每邊 10 下' ? '每邊 10 下 · 慢慢做' : e.targetReps } : e)) } : r)) };
}
// v25（使用者要求）：學校健身房只有趴姿腿後勾，課表裡的坐姿腿後勾原位換成趴姿，組數、次數、休息照舊；坐姿的動作與紀錄保留
function upgradeV25(n) {
  return { ...n, routines: n.routines.map((r) => (r.exercises.some((e) => e.exerciseId === 'seated_leg_curl') && !r.exercises.some((e) => e.exerciseId === 'lying_leg_curl')
    ? { ...r, exercises: r.exercises.map((e) => (e.exerciseId === 'seated_leg_curl' ? { ...e, exerciseId: 'lying_leg_curl' } : e)) } : r)) };
}
// v24（使用者要求）：羽球手臂與小臂專項最後加上握力器；課表其他內容（含自己改過的）不動
function upgradeV24(n) {
  const x = SEED_ROUTINES.find((r) => r.id === 'rt_badminton_arm_forearm').exercises.find((e) => e.exerciseId === 'hand_gripper');
  return { ...n, routines: n.routines.map((r) => (r.id === 'rt_badminton_arm_forearm' && !r.exercises.some((e) => e.exerciseId === 'hand_gripper') ? { ...r, exercises: [...r.exercises, { ...x }] } : r)) };
}
// v23（使用者要求）：床上版取代 v21 的肩膀課表，放在同一個位置；舊課表自己改過的就留著
const V21_REACH = 'ball_pec_r:1,doorway_pec_stretch:2,ball_rear_r:1,cross_body_stretch_r:4,overhead_triceps_stretch_l:2,open_book:2,towel_behind_back_r:3';
function upgradeV23(n) {
  const at = n.routines.findIndex((r) => r.id === 'rt_shoulder_reach');
  const bed = n.routines.find((r) => r.id === 'rt_shoulder_bed');
  if (at < 0 || !bed) return n;
  const old = n.routines[at];
  const same = old.name === '肩膀放鬆：左上右下摸背' && old.exercises.map((x) => `${x.exerciseId}:${x.defaultSets}`).join(',') === V21_REACH;
  return { ...n, routines: n.routines.filter((r) => r !== bed).flatMap((r) => (r !== old ? [r] : same ? [bed] : [r, bed])) };
}
// v22（使用者要求）：毛巾背後伸展改成彈力帶版；名稱或備註自己改過的不動
function upgradeV22(n) {
  const seed = SEED_EXERCISES.find((e) => e.id === 'towel_behind_back_r');
  return { ...n, exercises: n.exercises.map((e) => (e.id !== seed.id ? e : {
    ...e,
    ...(e.name === '毛巾背後伸展（左上右下）' ? { name: seed.name } : {}),
    ...(!e.note || e.note.startsWith('左手在上抓毛巾，右手在下抓住另一端') ? { note: seed.note } : {}),
  })) };
}
// v20（使用者要求）：槓鈴二頭彎舉最高 12 下，課表裡沒填目標的補上 8~12 下（做滿 12 下才建議加 2.5 kg）；已經填了目標的不動
function upgradeV20(n) {
  return { ...n, routines: n.routines.map((r) => ({ ...r, exercises: r.exercises.map((x) => (x.exerciseId === 'barbell_curl' && !x.targetReps?.trim() ? { ...x, targetReps: '8~12 下' } : x)) })) };
}
// v19（使用者要求）：單側的手臂動作預設每組分左、右記錄；使用者自己設過、或已經取消單側的不動
function upgradeV19(n) {
  return { ...n, exercises: n.exercises.map((e) => (e.builtin && SPLIT_IDS.includes(e.id) && e.unilateral && e.splitSides === undefined ? { ...e, splitSides: true } : e)) };
}
// v17：新加的居家 Day A / Day B 放在使用者的健身房 Day B 後面，方便找
function upgradeV17(n) {
  const ids = ['rt_home_day_a', 'rt_home_day_b'];
  const added = n.routines.filter((r) => ids.includes(r.id));
  const at = n.routines.findIndex((r) => r.id === 'rt_gym_day_b');
  if (!added.length || at < 0) return n;
  const rest = n.routines.filter((r) => !ids.includes(r.id));
  const j = rest.findIndex((r) => r.id === 'rt_gym_day_b') + 1;
  return { ...n, routines: [...rest.slice(0, j), ...added, ...rest.slice(j)] };
}
function upgradeV15(n) {
  const routines = n.routines.map((r) => {
    let ex = r.exercises;
    if (r.id === 'rt_gym_day_a') {
      ex = moveCurlBack(ex, 'single_arm_db_bench');
      if (!hasEx(ex, 'seated_leg_curl')) ex = insertAfter(ex, 'bulgarian_split_squat', { exerciseId: 'seated_leg_curl', defaultSets: 3, defaultRestSeconds: 60, targetReps: '10~12 下' });
    }
    if (r.id === 'rt_gym_day_b') {
      ex = moveCurlBack(ex, 'cable_face_pull');
      ex = ex.map((x) => (x.exerciseId === 'pull_up' && x.targetReps === '8~12 下' ? { ...x, targetReps: '8~15 下' } : x));
    }
    if (r.id === 'rt_badminton_power') {
      ex = ex.map((x) => {
        if (['skater_jump', 'split_jump'].includes(x.exerciseId) && x.defaultRestSeconds === 60) return { ...x, defaultRestSeconds: 90 };
        if (x.exerciseId === 'footwork_shadow' && x.defaultDuration === 30 && x.defaultRestSeconds === 40) return { ...x, defaultDuration: 15, defaultRestSeconds: 45, targetReps: '六個角落全速移動' };
        return x;
      });
    }
    if (r.id === 'rt_post_badminton_stretch') {
      ex = ex.map((x) => (x.exerciseId === 'sleeper_stretch' ? { ...x, exerciseId: 'cross_body_stretch', targetReps: '左右各 45 秒（打球那隻手可以多做）' } : x));
      if (!hasEx(ex, 'hamstring_stretch')) ex = insertAfter(ex, 'calf_stretch', { exerciseId: 'hamstring_stretch', defaultSets: 2, defaultRestSeconds: 10, defaultDuration: 45, targetReps: '左右各 45 秒' });
      if (!hasEx(ex, 'forearm_stretch')) ex = insertAfter(ex, 'open_book', { exerciseId: 'forearm_stretch', defaultSets: 2, defaultRestSeconds: 10, defaultDuration: 30, targetReps: '左右各 30 秒' });
    }
    const out = ex === r.exercises ? r : { ...r, exercises: ex };
    return ['rt_match_primer', 'rt_shoulder_care'].includes(r.id) && r.light === undefined ? { ...out, light: true } : out;
  });
  const exercises = n.exercises.map((e) => (e.id === 'side_lying_db_er' && !e.note ? { ...e, note: '2～3 kg 為主，手肘貼著身體，動作穩定、不要用身體甩' } : e));
  return { ...n, routines, exercises };
}

// v14（使用者要求）：引體向上（用輔助機做）的分類從「徒手」改成「重訓」；使用者自己改成別的分類就不動
function upgradeV14(n) {
  return { ...n, exercises: n.exercises.map((e) => (e.id === 'pull_up' && e.category === '徒手' ? { ...e, category: '重訓' } : e)) };
}

// v13（使用者要求）：加入羽球專項的 4 個課表與需要的動作（NEW_BY_VERSION[13]，已經有的動作不會重複加）

// v12（使用者要求）：課表裡的滑輪下拉直接換成引體向上（組數、休息照舊，拿掉「可改引體向上」）；動作庫與過去紀錄的滑輪下拉都保留
const dropPullUpNote = (t) => (t ? t.replace(/\s*[·・]\s*可改引體向上/, '').trim() : t);
function upgradeV12(n) {
  return { ...n, routines: n.routines.map((r) => ({ ...r, exercises: r.exercises.map((x) => {
    if (x.exerciseId !== 'lat_pulldown') return x;
    const { autoWarmup, ...rest } = x;
    const t = dropPullUpNote(x.targetReps);
    return { ...rest, exerciseId: 'pull_up', ...(t ? { targetReps: t } : { targetReps: undefined }) };
  }) })) };
}

// v11（使用者要求）：引體向上是用輔助機做的，重量越大越輕鬆；名稱有「輔助」的動作也一起標上（使用者自己設過的不動）
const isAssistedEx = (e) => e.trackingType === 'weight_reps' && e.assisted === undefined && (e.id === 'pull_up' || (/輔助/.test(e.name || '') && ['machine', 'bodyweight'].includes(exEquip(e))));
function upgradeV11(n) {
  const exercises = n.exercises.map((e) => (isAssistedEx(e) ? { ...e, assisted: true, ...(exEquip(e) === 'bodyweight' ? { equipment: 'machine' } : {}) } : e));
  return { ...n, exercises, logs: markAssisted(n.logs, exercises) };
}

// v10（使用者要求）：槓鈴二頭彎舉每次加重 2.5 kg（使用者自己設過別的值就不動）
function upgradeV10(n) {
  return { ...n, exercises: n.exercises.map((e) => (e.id === 'barbell_curl' && e.step == null ? { ...e, step: 2.5 } : e)) };
}

// v9（使用者要求）：槓鈴每次加重改成 5 kg；把之前存成 2.5 kg 的槓鈴動作改回跟著預設
function upgradeV9(n) {
  return { ...n, exercises: n.exercises.map((e) => (exEquip(e) === 'barbell' && e.step === 2.5 ? (({ step, ...rest }) => rest)(e) : e)) };
}

// v8（使用者要求）：伐木改成「每邊 12~15 下」；只改 v7 自動補上的值，使用者自己改過的不動
function upgradeV8(n) {
  return { ...n, routines: n.routines.map((r) => ({ ...r, exercises: r.exercises.map((x) => (x.exerciseId === 'cable_woodchop' && x.targetReps === '每邊 8~12 下' ? { ...x, targetReps: '每邊 12~15 下' } : x)) })) };
}

// v7（使用者要求）：課表裡只寫「每邊」、沒有次數範圍的，改成「每邊 8~12 下」，加重建議才有依據
const fillPerSide = (t) => (t && t.includes('每邊') && !parseRepRange(t) ? t.replace('每邊', '每邊 8~12 下') : t);
function upgradeV7(n) {
  return { ...n, routines: n.routines.map((r) => ({ ...r, exercises: r.exercises.map((x) => (x.targetReps ? { ...x, targetReps: fillPerSide(x.targetReps) } : x)) })) };
}

// v6：預設的單側動作標上 unilateral，舊紀錄也跟著標，讓訓練量 ×2（使用者自己改過的不動）
function upgradeV6(n) {
  const exercises = n.exercises.map((e) => (e.builtin && UNILATERAL_IDS.includes(e.id) && e.unilateral === undefined ? { ...e, unilateral: true } : e));
  return { ...n, exercises, logs: markUnilateral(n.logs, exercises) };
}
const markUnilateral = (logs, exercises) => {
  const uni = new Set(exercises.filter((e) => e.unilateral).map((e) => e.id));
  return logs.map((l) => ({ ...l, records: l.records.map((r) => ({ ...r, unilateral: uni.has(r.exerciseId) ? true : undefined })) }));
};
const markAssisted = (logs, exercises) => {
  const a = new Set(exercises.filter((e) => e.assisted).map((e) => e.id));
  return logs.map((l) => ({ ...l, records: l.records.map((r) => ({ ...r, assisted: a.has(r.exerciseId) ? true : undefined })) }));
};
export const freshData = () => ({
  version: DATA_VERSION,
  exercises: SEED_EXERCISES,
  routines: SEED_ROUTINES,
  logs: [],
  bodyMetrics: [],
  soreness: [],
  settings: { ...DEFAULT_SETTINGS },
});

export const normalize = (d) => ({
  version: DATA_VERSION,
  exercises: Array.isArray(d.exercises) ? d.exercises : [],
  routines: Array.isArray(d.routines) ? d.routines : [],
  logs: Array.isArray(d.logs) ? d.logs : [],
  bodyMetrics: Array.isArray(d.bodyMetrics) ? d.bodyMetrics : [],
  soreness: Array.isArray(d.soreness) ? d.soreness.filter((s) => s?.date && s.v) : [],
  settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}), hiit: { ...DEFAULT_HIIT, ...(d.settings?.hiit || {}) }, health: { ...DEFAULT_HEALTH, ...(d.settings?.health || {}) }, icloud: { ...DEFAULT_ICLOUD, ...(d.settings?.icloud || {}) }, ai: { ...DEFAULT_AI, ...(d.settings?.ai || {}) } },
});

// 舊資料升級：換成新版預設動作/課表，但保留使用者自訂的與用過的
export function migrate(d) {
  const v = d.dataVersion || d.version || 1; // 備份檔的 version 固定是 1，真正的資料版本在 dataVersion
  if (v >= DATA_VERSION) return normalize(d);
  const n = normalize(d);
  const usedNames = new Set(n.logs.map((l) => l.routineName));
  const usedEx = () => {
    const u = new Set(n.logs.flatMap((l) => l.records.map((r) => r.exerciseId)));
    n.routines.forEach((r) => r.exercises.forEach((x) => u.add(x.exerciseId)));
    return u;
  };
  let addEx = [], addRt = [];
  const add = (x) => { addEx = [...addEx, ...x.exercises]; addRt = [...addRt, ...x.routines]; };
  if (v < 3) add(NEW_IN_V3);
  Object.entries(NEW_BY_VERSION).forEach(([ver, x]) => { if (v < Number(ver)) add(x); });
  if (v < 2) {
    // v1 → 清掉沒用過的第一版預設，補上全部新預設
    n.routines = n.routines.filter((r) => !OLD_SEED_RT.includes(r.id) || usedNames.has(r.name));
    const u = usedEx();
    n.exercises = n.exercises.filter((e) => !OLD_SEED_EX.test(e.id) || u.has(e.id));
    addEx = SEED_EXERCISES.map((e) => e.id); addRt = SEED_ROUTINES.map((r) => r.id);
  }
  if (v < 3) {
    // v2 → 舊的「健身房專項重訓」換成 Day A / Day B（練過的就保留）
    n.routines = n.routines.filter((r) => r.id !== 'rt_gym_badminton' || usedNames.has(r.name));
    n.exercises = n.exercises.map((e) => {
      const s = RENAMED_IN_V3.includes(e.id) && e.builtin && SEED_EXERCISES.find((x) => x.id === e.id);
      return s ? { ...e, name: s.name, targetMuscle: s.targetMuscle } : e;
    });
  }
  const has = new Set(n.exercises.map((e) => e.id));
  const hasRt = new Set(n.routines.map((r) => r.id));
  const out = {
    ...n,
    exercises: [...SEED_EXERCISES.filter((e) => addEx.includes(e.id) && !has.has(e.id)), ...n.exercises],
    routines: [...n.routines, ...SEED_ROUTINES.filter((r) => addRt.includes(r.id) && !hasRt.has(r.id))],
  };
  let res = out;
  if (v < 6) res = upgradeV6(res);
  if (v < 7) res = upgradeV7(res);
  if (v < 8) res = upgradeV8(res);
  if (v < 9) res = upgradeV9(res);
  if (v < 10) res = upgradeV10(res);
  if (v < 11) res = upgradeV11(res);
  if (v < 12) res = upgradeV12(res);
  if (v < 14) res = upgradeV14(res);
  if (v < 15) res = upgradeV15(res);
  if (v < 17) res = upgradeV17(res);
  if (v < 19) res = upgradeV19(res);
  if (v < 20) res = upgradeV20(res);
  if (v < 22) res = upgradeV22(res);
  if (v < 23) res = upgradeV23(res);
  if (v < 24) res = upgradeV24(res);
  if (v < 25) res = upgradeV25(res);
  if (v < 28) res = upgradeV28(res);
  if (v < 29) res = upgradeV29(res);
  if (v < 30) res = upgradeV30(res);
  if (v < 32) res = upgradeV32(res);
  if (v < 33) res = upgradeV33(res);
  return res;
}

export const validateBackup = (d) =>
  d && typeof d === 'object' && Array.isArray(d.exercises) && Array.isArray(d.routines) && Array.isArray(d.logs);

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }) {
  const [data, setData] = useState(() => { const d = read(KEY); return d ? migrate(d) : freshData(); });
  const [active, setActive] = useState(() => read(ACTIVE_KEY));

  useEffect(() => write(KEY, data), [data]);
  useEffect(() => write(ACTIVE_KEY, active), [active]);
  const [hiit, setHiit] = useState(() => { const h = read(HIIT_KEY); return h ? { ...h, running: false, remain: h.running ? Math.max(0, h.endAt - Date.now()) : h.remain } : null; });
  useEffect(() => write(HIIT_KEY, hiit), [hiit]);

  const patch = useCallback((fn) => setData((d) => ({ ...d, ...fn(d) })), []);

  const api = useMemo(() => ({
    ...data,
    active,
    setActive,
    hiit,
    setHiit,
    replaceAll: (d) => setData(migrate(d)),
    resetAll: () => { setData(freshData()); setActive(null); setHiit(null); },
    // 可傳物件，或傳 (目前設定) => 要改的欄位（連續快速修改時不會互相蓋掉）
    setSettings: (s) => patch((d) => ({ settings: { ...d.settings, ...(typeof s === 'function' ? s(d.settings) : s) } })),

    saveExercise: (ex) => patch((d) => {
      const old = d.exercises.find((e) => e.id === ex.id);
      const exercises = old ? d.exercises.map((e) => (e.id === ex.id ? ex : e)) : [...d.exercises, { ...ex, id: ex.id || uid('ex') }];
      // 改了「單側」設定時，過去的紀錄也一起更新，訓練量才會一致
      // 改了「輔助重量」也一樣
      let logs = d.logs;
      if (old && !!old.unilateral !== !!ex.unilateral) logs = markUnilateral(logs, exercises);
      if (old && !!old.assisted !== !!ex.assisted) logs = markAssisted(logs, exercises);
      return logs === d.logs ? { exercises } : { exercises, logs };
    }),
    deleteExercise: (id) => patch((d) => ({
      exercises: d.exercises.filter((e) => e.id !== id),
      routines: d.routines.map((r) => ({ ...r, exercises: r.exercises.filter((x) => x.exerciseId !== id) })),
    })),

    saveRoutine: (rt) => patch((d) => {
      const exists = d.routines.some((r) => r.id === rt.id);
      return { routines: exists ? d.routines.map((r) => (r.id === rt.id ? rt : r)) : [...d.routines, { ...rt, id: rt.id || uid('rt') }] };
    }),
    deleteRoutine: (id) => patch((d) => ({ routines: d.routines.filter((r) => r.id !== id) })),

    // 存完訓練後自動備份到 iCloud（透過捷徑）；nextLogs 是存檔後的全部紀錄
    autoBackup: (nextLogs) => {
      const b = data.settings.icloud;
      if (!b?.enabled) return;
      // 一天最多自動備份一次（手動「立即備份」不受限）
      if (b.lastAt && ymd(new Date(b.lastAt)) === ymd()) return;
      runICloudBackup({ ...data, logs: nextLogs }, b.shortcut).then((ok) => {
        if (ok) patch((d) => ({ settings: { ...d.settings, lastBackupAt: Date.now(), backupSnoozeUntil: null, icloud: { ...d.settings.icloud, lastAt: Date.now() } } }));
      });
    },
    addLog: (log) => patch((d) => ({ logs: [log, ...d.logs].sort((a, b) => b.startedAt - a.startedAt) })),
    updateLog: (log) => patch((d) => ({ logs: d.logs.map((l) => (l.id === log.id ? log : l)).sort((a, b) => b.startedAt - a.startedAt) })),
    deleteLog: (id) => patch((d) => ({ logs: d.logs.filter((l) => l.id !== id) })),

    addMetric: (m) => patch((d) => ({ bodyMetrics: [...d.bodyMetrics.filter((x) => x.date !== m.date), m].sort((a, b) => (a.date < b.date ? 1 : -1)) })),
    markHealthSent: (ids) => patch((d) => ({ bodyMetrics: d.bodyMetrics.map((m) => (ids.includes(m.id) ? { ...m, healthSentAt: Date.now() } : m)) })),
    saveSoreness: (s) => patch((d) => ({ soreness: [...d.soreness.filter((x) => x.date !== s.date), s].sort((a, b) => (a.date < b.date ? 1 : -1)) })),
    deleteSoreness: (date) => patch((d) => ({ soreness: d.soreness.filter((x) => x.date !== date) })),
    deleteMetric: (id) => patch((d) => ({ bodyMetrics: d.bodyMetrics.filter((m) => m.id !== id) })),
  }), [data, active, hiit, patch]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

// 找某動作最近一次的紀錄（logs 已依時間新→舊排序）
export function lastRecord(logs, exerciseId) {
  for (const l of logs) {
    const r = l.records.find((x) => x.exerciseId === exerciseId);
    if (r && r.sets.length) return { log: l, record: r };
  }
  return null;
}

// 每 250ms 更新的時鐘（只有需要時才開）
export function useNow(on = true, ms = 250) {
  const [now, setNow] = useState(Date.now());
  const ref = useRef();
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    ref.current = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(ref.current);
  }, [on, ms]);
  return now;
}
