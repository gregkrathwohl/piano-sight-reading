// Hears single notes through the microphone and reports them like key presses.
// startMic(onNote, onRelease, onLevel, { lowest }):
//   onNote(midi, timeMs) when a new steady pitch starts (timeMs on the performance.now() clock,
//   back-dated to when the sound began); onRelease(midi, timeMs) when it stops or changes.
//   onLevel(0..1) about 60 times a second, for a level meter.
//   lowest: the lowest MIDI note to listen for; a higher floor means less work per check.
// Works for one note at a time (recorder, a guitar string, one piano key), not chords.
//
// How: every ~12 ms, take the last 2048 samples, halve the sample rate (averaging pairs),
// and find the repeating period with the
// McLeod "normalized square difference" method; a strong, clear period gives the pitch.
// A note counts once the same pitch is heard on 2 checks in a row, so a squeak or a
// pluck's first noisy moment doesn't count as a note.

let ctx = null;
let stream = null;
let timer = null;
let meterFrame = null;

const SIZE = 2048;
const MAX_HZ = 2400; // above a soprano recorder's high notes
const CLARITY = 0.85; // how clean the repetition must be (0..1)
const ON_LEVEL = 0.012; // RMS needed to start a note
const OFF_LEVEL = 0.006; // RMS below which a note has stopped
const CONFIRM = 2; // checks in a row with the same pitch

export const micRunning = () => !!stream;

export async function startMic(onNote, onRelease = () => {}, onLevel = () => {}, { lowest = 40 } = {}) {
  const minHz = 0.9 * 440 * Math.pow(2, (lowest - 69) / 12);
  if (stream) return { ok: true };
  if (!navigator.mediaDevices?.getUserMedia) return { ok: false, error: 'This browser can\'t use the microphone.' };
  try {
    // Turn off the phone-call processing: it fights steady musical tones.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (err) {
    stream = null;
    return { ok: false, error: err.name === 'NotAllowedError' ? 'Microphone access was blocked.' : 'No microphone found.' };
  }
  ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = SIZE;
  src.connect(an);
  const buf = new Float32Array(SIZE);
  const half = new Float32Array(SIZE / 2);

  let current = null; // midi being held
  let candidate = null;
  let count = 0;
  let firstHeard = 0;
  let level = 0;

  timer = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const now = performance.now();
    let sum = 0;
    for (let i = 0; i < SIZE; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / SIZE);
    level = rms;

    let hz = null;
    if (rms >= (current === null ? ON_LEVEL : OFF_LEVEL)) {
      for (let i = 0; i < half.length; i++) half[i] = (buf[2 * i] + buf[2 * i + 1]) / 2;
      hz = detect(half, ctx.sampleRate / 2, minHz);
    }
    const midi = hz ? Math.round(69 + 12 * Math.log2(hz / 440)) : null;

    if (midi === null) {
      candidate = null;
      count = 0;
      if (current !== null) { onRelease(current, now); current = null; }
      return;
    }
    if (midi === current) { candidate = null; count = 0; return; }
    if (midi !== candidate) { candidate = midi; count = 1; firstHeard = now; return; }
    if (++count < CONFIRM) return;
    if (current !== null) onRelease(current, firstHeard);
    current = midi;
    candidate = null;
    count = 0;
    onNote(midi, firstHeard);
  }, 12);

  const meter = () => { onLevel(Math.min(1, level * 12)); meterFrame = requestAnimationFrame(meter); };
  meter();
  return { ok: true };
}

export function stopMic() {
  clearInterval(timer);
  cancelAnimationFrame(meterFrame);
  timer = meterFrame = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  ctx?.close();
  ctx = null;
}

// The pitch in Hz of a buffer, or null if there's no clear one.
export function detect(buf, rate, minHz = 70) {
  const n = buf.length;
  const maxLag = Math.min(n >> 1, Math.floor(rate / minHz));
  const minLag = Math.floor(rate / MAX_HZ);
  const nsdf = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let ac = 0;
    let m = 0;
    for (let i = 0; i < n - lag; i++) {
      ac += buf[i] * buf[i + lag];
      m += buf[i] * buf[i] + buf[i + lag] * buf[i + lag];
    }
    nsdf[lag] = m ? (2 * ac) / m : 0;
  }
  // Peaks after each positive-going zero crossing; take the first one close to the best,
  // which avoids picking a period twice too long (an octave too low).
  const peaks = [];
  let lag = minLag;
  while (lag < maxLag && nsdf[lag] > 0) lag++; // skip the start, which is always high
  while (lag < maxLag) {
    while (lag < maxLag && nsdf[lag] <= 0) lag++;
    let best = lag;
    while (lag < maxLag && nsdf[lag] > 0) { if (nsdf[lag] > nsdf[best]) best = lag; lag++; }
    if (best < maxLag) peaks.push(best);
  }
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map((p) => nsdf[p]));
  if (top < CLARITY) return null;
  const p = peaks.find((q) => nsdf[q] >= 0.9 * top);
  // Refine between samples with a parabola through the peak and its neighbours.
  const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1];
  const shift = (a - 2 * b + c) ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
  return rate / (p + shift);
}
