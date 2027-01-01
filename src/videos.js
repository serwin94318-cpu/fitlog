// 每個預設動作的示範影片（YouTube 影片編號）。都確認過影片還在、允許嵌入播放；新增預設動作時要補一筆。
export const VIDEOS = {
  bw_reverse_lunge: 'raQl44N_REc', // ScottHermanFitness｜How To: Bodyweight Reverse Lunge
  sl_glute_bridge: 'fUOB9VcyvYo', // Hinge Health｜How to Do a Single-Leg Bridge: A Guide from Physical Therapists
  sl_calf_raise: 'qPd73snQfUs', // Hospital for Special Surgery｜Single-Leg Calf Raise (HSS)
  knee_push_up: 'lFR1GWy1Dcs', // Dr. Carl Baird｜The Knee Push Up | How To Perform Without Shoulder Pain
  // 使用者提供：飞特那斯（Fitness Center）｜2分钟学会下摸背受限训练，办公族必练（2:01）
  prone_shoulder_ext: 'MNJZYh2qrwM@49',
  band_upper_trap_stretch: 'MNJZYh2qrwM@79',
  roller_thoracic_ext: 'MNJZYh2qrwM@96',
  // 「課表/動作」= 只有在這張課表裡才播這支；同一個動作在別張課表照舊
  'rt_shoulder_thoracic/side_lying_db_er': 'MNJZYh2qrwM@64',
  'rt_shoulder_thoracic/side_lying_db_ir': 'MNJZYh2qrwM@106',
  bird_dog: 'xEDnlOxeJH4', // Hinge Health｜How to Do the Bird Dog Exercise: A Guide from Physical Therapists
  side_plank_l: 'XeN4pEZZJNI', // Well+Good｜How To Do A Side Plank | The Right Way
  side_plank_r: 'XeN4pEZZJNI',
  bear_hold: 'XqH46t5TD98', // Well+Good｜How To Do A Bear Plank with Traci Copeland | The Right Way
  // 使用者提供的影片，編號後面的 @ 是開始秒數（06:16、05:11、05:32）
  side_lying_db_ir: 'LIxZfkVYz04@376', // shuaisoserious｜我成功纠正了31年的"圆肩驼背"
  pec_minor_release: 'LIxZfkVYz04@311',
  serratus_release: 'LIxZfkVYz04@332',
  band_row: 'db43OS-4ruY', // Health e-University｜How to Do a Standing Row with Band
  barbell_curl: 'N5x5M1x1Gd0', // PureGym｜How To Do A Barbell Bicep Curl
  barbell_squat: 'rrJIyZGlK8c', // PureGym｜How To Do A Barbell Back Squat
  bulgarian_split_squat: 'Fmjj7wFJWRE', // The Active Life｜Bulgarian Split Squat with Dumbbells
  seated_cable_row: 'vwHG9Jfu4sw', // Max Euceda｜How to do the SEATED CABLE ROW! | 2 Minute Tutorial
  single_arm_db_bench: 'd6Ba29xFBnw', // Tiger Fitness｜How to do a Single Arm Dumbbell Bench Press | Tiger Fitness
  standing_calf_raise: '3UWi44yN-wM', // ScottHermanFitness｜How To: Standing Barbell Calf Raise
  barbell_lunge: 'hm3zBA8_Iak', // Live Lean TV Daily Exercises｜How To Do A BARBELL WALKING LUNGE | Exercise Demonstration Video and Guide
  lat_pulldown: 'AOpi-p0cJkc', // SilverSneakers｜Beginner's Guide: Lat Pulldown
  seated_sa_db_ohp: 'PcnGI6qe5OA', // Get Strong with Emily｜Dumbbell Seated Single Arm Shoulder Press
  db_romanian_deadlift: '5WxMW-Fu5KU', // Denvyr | Tall Girl Nutritionist｜How to do a Dumbbell RDL / Romanian Deadlift
  cable_face_pull: 'eTCBSFlCJ_s', // National Academy of Sports Medicine (NASM)｜How to do a Face Pull | Proper Form & Technique | NASM
  cable_woodchop: 'ZDt4MCvjMAA', // Goodlife Health Clubs｜HOW TO: Cable Wood Chop
  romanian_deadlift: '7j-2w4-P14I', // Nuffield Health｜Romanian Deadlift | Nuffield Health
  pull_up: 'wFj808u2HWU', // PureGym｜How To Use The Assisted Pull Up Machine
  seated_db_ohp: 'rO_iEImwHyo', // Max Euceda｜How to do the SEATED DUMBBELL SHOULDER PRESS! | 2 Minute Tutorial
  lying_leg_curl: 'QjNFk4F5dAs', // PureGym｜How To Use The Prone Leg Curl Machine
  seated_leg_curl: 't9sTSr-JYSs', // SilverSneakers｜Beginner's Guide: Seated Leg Curl
  db_goblet_squat: 'Xjo_fY9Hl9w', // Live Lean TV Daily Exercises｜How To Do A DUMBBELL GOBLET SQUAT | Exercise Demonstration Video and Guide
  db_bent_over_row: '6gvmcqr226U', // PureGym｜How To Do A Dumbbell Bent Over Row
  db_floor_press: 'T0Y3OBF1bNI', // PureGym｜How To Do A Dumbbell Floor Press
  db_thruster: '1KYPZ-Jzo3w', // Rogue Fitness｜Movement Demo - The Dumbbell Thruster
  db_russian_twist: 'pzMWYoeSCzw', // Jenny Larsen｜Russian twists with dumbbell
  slider_leg_curl: 'DVui7aGNaT4', // COR｜Towel Hamstrings Curl
  sa_db_row: 'dFzUjzfih7k', // Max Euceda｜How to do the SINGLE ARM DUMBBELL ROW! | 2 Minute Tutorial
  db_biceps_curl: '6DeLZ6cbgWQ', // Chris McCarthy｜How to Perform Standing Dumbbell Bicep Curls
  sa_db_calf_raise: 'uhLjADhUxFM', // LivestrongWoman｜Single Leg Dumbbell Calf Raise
  db_reverse_lunge: 'RZKXLMxPF_I', // FITTR｜Dumbbell Reverse Lunges | How To | Proper Form & Technique
  db_reverse_fly: '3MKmYlhxgOo', // Runna｜Reverse Fly Tutorial - Proper Form and Technique
  db_woodchop: 'Rf-2l8Z40dg', // Live Lean TV Daily Exercises｜How To Do A DUMBBELL WOODCHOPPER | Exercise Demonstration Video and Guide
  bed_knee_touch_crunch: '7O7yr4xY_1g', // ACT Fitness Academy｜How To Knee Touch (Crunch)
  bed_alt_leg_raise: 'nzTIqycEV4U', // fitlopedia｜Lying Alternate Leg Raise
  bed_heel_touch_crunch: '9bR-elyolBQ', // Leap Fitness｜How to Do: HEEL TOUCH
  bed_glute_bridge: 'L9KZfxT654Y', // Runna｜Glute Bridge Tutorial - Proper Form and Technique
  bed_bent_leg_crunch_l: 'ArPeDeGsZEA', // FX Studios｜Cross Leg Oblique Crunch
  bed_bent_leg_crunch_r: 'ArPeDeGsZEA', // FX Studios｜Cross Leg Oblique Crunch
  bed_bicycle_crunch: 'HWX93vAoLvw', // Hinge Health｜How to Do Bicycle Crunches: A Guide from Physical Therapists
  bed_reverse_crunch: 'XY8KzdDcMFg', // PureGym｜How To Do A Reverse Crunch
  bed_side_crunch_l: 'w0OWFjfI3zM', // Leap Fitness｜How to Do: SIDE CRUNCHES
  bed_side_crunch_r: 'w0OWFjfI3zM', // Leap Fitness｜How to Do: SIDE CRUNCHES
  bed_clasped_glute_bridge: 'sh63qy5EV_8', // Redefined Health｜Glute Bridge Exercise Demo
  plank: 'mH5Sfb_KTGg', // Well+Good｜How to do a Forearm Plank | The Right Way | Well+Good
  dead_bug: 'GbSC02oU3To', // Hinge Health｜How to Do a Dead Bug: A Guide from Physical Therapists
  cat_cow: '1Y0YjXS9sKI', // Hinge Health｜How to Do a Cat Cow Stretch: A Guide from Physical Therapists
  child_pose: 'kH12QrSGedM', // Baptist Health｜Child Pose
  hip_flexor_stretch: 'gqoPYLUgP48', // [P]rehab｜Bulletproof Step-by-step Guide to the Half Kneeling Hip Flexor Stretch" [stretching advice]
  band_external_rotation: 'sf5lfdkavtA', // Myles Methner｜Band External Rotation - Elbow at Side
  prone_ytw: 'QdGTI4Lshg4', // The Active Life｜Prone Y T W
  band_pull_apart: 'bYsgk9SrJ48', // Hinge Health｜How to Do Band Pull Aparts: A Guide from Physical Therapists
  side_lying_db_er: 'af3Qy82vjRg', // Champion Physical Therapy and Performance｜How To Perform A Side Lying DB External Rotation
  squat_jump: 'BRfxI2Es2lE', // PureGym｜How To Jump Squat
  skater_jump: '5gtLC5BgN7Q', // Leap Fitness｜How to Do：SKATER JUMP
  split_jump: 'G93T5c40S4w', // LIVESTRONG｜How to Do a Lunge Split Jump
  footwork_shadow: 'S6BumK0A5TM', // Dk badminton｜SHADOW Footwork 🔴 6 Corner Footwork 🔴 Badminton Footwork Training
  jumping_jack: 'nGaXj3kkmrU', // Babylon｜How to Do Jumping Jacks Properly [Exercise At Home]
  jumping_jack_reps: 'nGaXj3kkmrU', // Babylon｜How to Do Jumping Jacks Properly [Exercise At Home]
  walking_lunge_twist: '3hQEQIWgF9E', // Therapeutic Associates Physical Therapy｜Lunge and Twist - Dynamic Warm-Up for Runners
  calf_stretch: 'tUA4MO1kXV8', // The Running PTs｜Wall calf stretch for calf pain
  pigeon_stretch: 'lqCqETr7Q0g', // Hinge Health｜How to Do a Pigeon Pose: A Guide from Physical Therapists
  open_book: 'YMswmjk7Qj4', // Momentum Physical Therapy｜Thoracic Rotation  Open Book
  cross_body_stretch: 'aIq0fLi8iak', // React Physical Therapy｜Shoulder Crossbody Stretch
  hamstring_stretch: 'u55F2jOzBVI', // MassGeneralHospital｜How to do a seated hamstring stretch
  forearm_stretch: 'rDqYtzYE-n8', // BeaconOrtho｜Wrist Flexion and Extension Stretches for Athletes
  db_forearm_rotation: '9XVf_yGLXNk', // Pure Physiotherapy | Expert Physiotherapists｜Wrist Strengthening - Pronation and Supination with Dumbbell
  db_wrist_curl: '7ac_qmBjkFI', // LIVESTRONG｜How to Do Dumbbell Wrist Curls
  db_reverse_wrist_curl: 'krZ6pWGZ8xo', // LIVESTRONG｜How to Do Dumbbell Reverse Wrist Curls
  db_hammer_curl: 'OPqe0kCxmR8', // One Minute Tutorial｜Dumbbell Hammer Curls Tutorial | CORRECT TECHNIQUE (!)
  sa_db_overhead_triceps_ext: 'jTQWYdWLvys', // ScottHermanFitness｜How To: Single-Arm Dumbbell Overhead Extension
  db_external_rotation: 'X_ssXl7trVM', // Rehab My Patient｜Supported Rotator Cuff - External Rotation with DB
  hand_gripper: 'YAWTMzZnIM4', // ehowhealth｜How to Use Grippers
  push_up: 'WDIpL0pjun0', // National Academy of Sports Medicine (NASM)｜How to do a Push-Up | Proper Form & Technique | NASM
  bw_squat: 'P-yaD24bUE8', // Runna｜Bodyweight Squat Tutorial - Proper Form and Technique
  mountain_climber: 'CQk4MHY2_Tc', // Runna｜Mountain Climber Tutorial - Proper Form and Technique
  high_knees: 'FvjmPRU3zn4', // Forever Living Products UK ｜How to do High Knees | Forever Living UK & Ireland
  ball_pec_r: 'b2P0ZB9ASME', // Pursuit Physical Therapy｜Pec Release With Lacrosse Ball | Pursuit Physical Therapy
  doorway_pec_stretch: 'M850sCj9LHQ', // Medbridge｜How to Do a Doorway Pec Stretch Exercise | 90 Degrees Abduction | MedBridge
  ball_rear_r: 'SKwxlJAmTdI', // Juniper Strength & Recovery Studio｜Massage Ball Release: Back of Shoulder (Rotator Cuff Focus)
  cross_body_stretch_r: 'aIq0fLi8iak', // React Physical Therapy｜Shoulder Crossbody Stretch
  overhead_triceps_stretch_l: '_IOHtPSYGbk', // React Physical Therapy｜Tricep Stretch
  towel_behind_back_r: 'omeww85Mhkw', // Baptist Health｜Towel Stretch for Internal Rotation
  bed_chest_open: 'acFMb71yuF8', // Paramount Barbell Club｜Supine Chest Opener
  bed_ir_r: '9c2Ef9vQ3Qg', // Crossover Physical Therapy｜Supine Shoulder Internal Rotation at 90
  thread_needle_r: 'SkQhKf74nZk', // Hinge Health｜How to Do a Thread the Needle Stretch: A Guide from Physical Therapists
  bed_hand_back_r: 'C5ZnTFMA8I0', // BSR Physical Therapy｜Hand Behind the Back Stretch
};
