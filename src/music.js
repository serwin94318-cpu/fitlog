// 循環訓練的內建背景節拍：用 Web Audio 即時合成，不需要下載任何音檔。
// 動作時全開（大鼓、拍手、腳踏鈸、貝斯、琶音），休息／準備時只留和弦與輕的鈸，
// 音量在提示音響起時自動壓低。
import { audioCtx, setDuck, resumeAudio } from './lib.js';

const BPM = 124;
const STEP = 60 / BPM / 4; // 16 分音符
// 4 小節和弦循環：Am - F - C - G（根音 Hz 與和弦內音）
const CHORDS = [
  { root: 110.0, notes: [220.0, 261.63, 329.63] },
  { root: 87.31, notes: [174.61, 220.0, 261.63] },
  { root: 130.81, notes: [261.63, 329.63, 392.0] },
  { root: 98.0, notes: [196.0, 246.94, 293.66] },
];

let ctx, master, bus, noise, timer, nextTime = 0, step = 0;
let phase = 'work', volume = 0.5, playing = false;

const level = () => volume * 0.55;

function setup() {
  const c = audioCtx();
  if (!c) return false;
  if (c !== ctx) { ctx = c; bus = null; } // 音訊通道重建過（換聲音模式）
  if (!bus) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(ctx.destination);
    bus = comp;
    const len = ctx.sampleRate;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  return true;
}

const env = (g, t, peak, attack, decay) => {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

function kick(t, amt = 1) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  env(g, t, 0.9 * amt, 0.003, 0.32);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.4);
}

function noiseHit(t, { type, freq, q = 1, peak, decay }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, t, peak, 0.002, decay);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.5); s.stop(t + decay + 0.05);
}

function tone(t, freq, { type = 'sawtooth', peak = 0.2, decay = 0.2, cutoff = 1200, attack = 0.005 }) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  f.type = 'lowpass'; f.frequency.value = cutoff;
  env(g, t, peak, attack, decay);
  o.connect(f).connect(g).connect(master);
  o.start(t); o.stop(t + attack + decay + 0.05);
}

function schedule(i, t) {
  const s = i % 16, bar = Math.floor(i / 16) % CHORDS.length, ch = CHORDS[bar];
  if (phase === 'work') {
    if (s % 4 === 0) kick(t);
    if (s === 4 || s === 12) noiseHit(t, { type: 'bandpass', freq: 1500, q: 0.8, peak: 0.45, decay: 0.16 });
    if (s % 2 === 1) noiseHit(t, { type: 'highpass', freq: 7000, peak: s % 4 === 2 ? 0.22 : 0.1, decay: 0.04 });
    else if (s % 4 === 2) noiseHit(t, { type: 'highpass', freq: 6000, peak: 0.28, decay: 0.09 });
    if (s % 4 === 2 || s === 15) tone(t, ch.root, { peak: 0.32, decay: 0.16, cutoff: 600 });
    if (s % 2 === 0) tone(t, ch.notes[(s / 2) % 3] * 2, { type: 'triangle', peak: 0.07, decay: 0.12, cutoff: 3000 });
  } else {
    if (s === 0) ch.notes.forEach((n) => tone(t, n, { type: 'triangle', peak: 0.06, attack: 0.25, decay: STEP * 15, cutoff: 900 }));
    if (s % 4 === 2) noiseHit(t, { type: 'highpass', freq: 8000, peak: 0.06, decay: 0.04 });
    if (phase === 'prep' && s % 4 === 0) kick(t, 0.45);
    if (s === 0 || s === 10) tone(t, ch.root, { type: 'sine', peak: 0.18, decay: 0.5, cutoff: 400 });
  }
}

function pump() {
  if (!ctx) return;
  if (audioCtx() !== ctx) { const ph = phase, v = volume; stopMusic(); startMusic(ph, v); return; } // 通道被換掉了：接到新的上
  if (ctx.state !== 'running') { resumeAudio(); return; }
  const now = ctx.currentTime;
  // 畫面在背景時計時器會變慢：不要一次補一大串音
  if (nextTime < now - 0.05) nextTime = now + 0.05;
  while (nextTime < now + 0.12) {
    schedule(step, nextTime);
    nextTime += STEP;
    step++;
  }
}

let duckUntil = 0;
function duck(sec) {
  if (!playing || !master) return;
  const t = ctx.currentTime;
  duckUntil = Math.max(duckUntil, t + sec);
  master.gain.cancelScheduledValues(t);
  master.gain.setTargetAtTime(level() * 0.25, t, 0.02);
  master.gain.setTargetAtTime(level(), duckUntil, 0.15);
}

export function startMusic(ph = 'work', vol = volume) {
  phase = ph; volume = vol;
  if (playing && audioCtx() === ctx) { setMusicVolume(vol); return; }
  if (playing) stopMusic();
  if (!setup()) return;
  master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.setTargetAtTime(level(), ctx.currentTime, 0.1);
  master.connect(bus);
  playing = true;
  step = 0;
  nextTime = ctx.currentTime + 0.06;
  pump();
  timer = setInterval(pump, 25);
  setDuck(duck);
}

export function stopMusic() {
  if (!playing) return;
  playing = false;
  clearInterval(timer);
  setDuck(null);
  const m = master;
  master = null;
  try {
    m.gain.cancelScheduledValues(ctx.currentTime);
    m.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    setTimeout(() => { try { m.disconnect(); } catch {} }, 400);
  } catch {}
}

export function setMusicPhase(ph) { phase = ph; }

export function setMusicVolume(vol) {
  volume = vol;
  if (playing && master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
}

export const isMusicPlaying = () => playing;
