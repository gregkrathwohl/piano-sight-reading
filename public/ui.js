// Shared screen helpers, sound, and the on-screen keyboard.
import { SEMITONES, stepOf } from './notes.js?v=dev';
import { getClickVolume } from './midi.js?v=dev';

export const $ = (id) => document.getElementById(id);
export const show = (id) => {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  for (const o of document.querySelectorAll('.overlay')) o.classList.add('hidden');
};
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// ---------- Sound ----------
let audio;
export function audioCtx() {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

// A short tone for taps on the on-screen keyboard.
export function playTone(midi) {
  const ctx = audioCtx();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 1);
}

// A metronome click heard at `atMs` (a performance.now() time), allowing for speaker delay.
export function click(atMs, accent) {
  const ctx = audioCtx();
  const latency = ctx.outputLatency || ctx.baseLatency || 0;
  const t = Math.max(ctx.currentTime, ctx.currentTime + (atMs - performance.now()) / 1000 - latency);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = accent ? 1600 : 1000;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime((accent ? 0.22 : 0.12) * getClickVolume(), t + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.06);
}

// A soft chord heard at `atMs`, for playing the key before a round when there's no piano.
export function chord(atMs, midis, durMs, level = 0.12) {
  const ctx = audioCtx();
  const latency = ctx.outputLatency || ctx.baseLatency || 0;
  const t = Math.max(ctx.currentTime, ctx.currentTime + (atMs - performance.now()) / 1000 - latency);
  const end = t + durMs / 1000;
  for (const m of midis) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(end + 0.02);
  }
}

// ---------- On-screen keyboard ----------
const keyEls = new Map(); // midi -> element

// Whole octaves covering the level, at least two octaves wide.
// onKey(midi, timeMs) fires on each tap; onKeyUp(midi, timeMs) when the finger lifts.
export function buildKeyboard(level, onKey, onKeyUp = () => {}) {
  let lo = Math.floor(stepOf(level.lo) / 7);
  let hi = Math.floor(stepOf(level.hi) / 7);
  while (hi - lo < 1) level.clef === 'bass' ? hi++ : lo--;

  const kb = $('keyboard');
  kb.innerHTML = '';
  keyEls.clear();
  const whiteCount = (hi - lo + 1) * 7;
  const width = 100 / whiteCount;
  let w = 0;
  for (let oct = lo; oct <= hi; oct++) {
    for (let l = 0; l < 7; l++) {
      const midi = 12 * (oct + 1) + SEMITONES[l];
      const white = document.createElement('div');
      white.className = 'white';
      if (l === 0) white.textContent = 'C' + oct;
      addKey(white, midi, onKey, onKeyUp);
      kb.appendChild(white);
      // Black key after C, D, F, G, A.
      if ([0, 1, 3, 4, 5].includes(l)) {
        const black = document.createElement('div');
        black.className = 'black';
        black.style.left = `${(w + 1) * width - width * 0.3}%`;
        black.style.width = `${width * 0.6}%`;
        addKey(black, midi + 1, onKey, onKeyUp);
        kb.appendChild(black);
      }
      w++;
    }
  }
}

function addKey(el, midi, onKey, onKeyUp) {
  keyEls.set(midi, el);
  let down = false;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    down = true;
    playTone(midi);
    onKey(midi, e.timeStamp || performance.now());
  });
  const up = (e) => {
    if (!down) return;
    down = false;
    onKeyUp(midi, e.timeStamp || performance.now());
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

export function flashKey(midi, cls) {
  const el = keyEls.get(midi);
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 350);
}
