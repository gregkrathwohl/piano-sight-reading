// Hears single notes through the microphone and reports them like key presses.
// startMic(onNote, onRelease, onLevel, { lowest }):
//   onNote(midi, timeMs) when a new steady pitch starts (timeMs on the performance.now() clock,
//   back-dated to when the sound began); onRelease(midi, timeMs, silent) when it stops or changes.
//   onLevel(0..1) about 60 times a second, for a level meter.
//   lowest: the lowest MIDI note to listen for; a higher floor means less work per check.
// Works for one note at a time (recorder, a guitar string, one piano key), not chords.
//
// How: every ~12 ms, take the last 2048 samples, halve the sample rate (averaging pairs),
// and find the repeating period with the
// McLeod "normalized square difference" method; a strong, clear period gives the pitch.
// A note counts once 2 checks in a row agree to within 25 cents, so a squeak or a
// pluck's first noisy moment doesn't count as a note. (At a note's start the window is
// part silence, part sound, and reads sharp: 926, 907, 891, then 889 Hz for an A of
// 889 Hz. Two of those rounded to A♯ and counted as a wrong note.)

let ctx = null;
let stream = null;
let timer = null;
let meterFrame = null;
let recorder = null; // records the round's sound, to check the detection afterwards
let chunks = [];
let log = []; // every check: [ms since start, rms, hz or 0, clarity]
let t0 = 0;
let heard = { hz: null, at: 0 }; // the latest clear pitch, for a tuner

const SIZE = 2048;
const MAX_HZ = 2400; // above a soprano recorder's high notes
const CLARITY = 0.85; // how clean the repetition must be (0..1)
const ON_LEVEL = 0.012; // RMS needed to start a note
const OFF_LEVEL = 0.006; // RMS below which a note has stopped
const CONFIRM = 2; // checks in a row with the same pitch
const AGREE_CENTS = 25; // how close those checks must be
const STAY = 0.75; // a held note stays that note until the pitch moves this many semitones
const MAX_OFFSET = 0.45; // the furthest the learned tuning can drift, in semitones
const LEARN = 0.03; // how fast it follows (per steady check)

export const micRunning = () => !!stream;

// Callbacks of the latest startMic: a second call while listening (a new round) replaces them.
let cb = { onNote() {}, onRelease() {}, onLevel() {} };
// The player's tuning in semitones from A = 440 (an instrument played softly or cold runs
// flat; one alto recorder sat 40 cents flat on every note). Notes are named relative to it,
// so a note 40 cents flat is still that note, not halfway to the one below. It's learned
// as you play, from steady notes.
let offset = 0;
export const tuningCents = () => Math.round(offset * 100);

export async function startMic(onNote, onRelease = () => {}, onLevel = () => {}, { lowest = 40, record = false, tuning = 0 } = {}) {
  const minHz = 0.9 * 440 * Math.pow(2, (lowest - 69) / 12);
  cb = { onNote, onRelease, onLevel };
  offset = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, tuning / 100));
  if (stream) { startRecording(record); return { ok: true }; }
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
  startRecording(record);
  const buf = new Float32Array(SIZE);
  const half = new Float32Array(SIZE / 2);

  let current = null; // midi being held
  let candidate = null;
  let count = 0;
  let firstHeard = 0;
  let lastHz = 0;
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
      if (recording) log.push([Math.round(now - t0), +rms.toFixed(4), Math.round((detect.raw || 0) * 10) / 10, +detect.clarity.toFixed(3)]);
    } else if (recording) log.push([Math.round(now - t0), +rms.toFixed(4), 0, 0]);
    if (hz) heard = { hz, at: now };
    const exact = hz ? 69 + 12 * Math.log2(hz / 440) - offset : 0;
    let midi = hz ? Math.round(exact) : null;
    // Hold on to the current note through small wobbles, so it doesn't flicker to a neighbour.
    if (hz && current !== null && Math.abs(exact - current) < STAY) midi = current;
    const steady = hz && lastHz && Math.abs(1200 * Math.log2(hz / lastHz)) < AGREE_CENTS;
    lastHz = hz || 0;

    if (midi === null) {
      candidate = null;
      count = 0;
      if (current !== null) { cb.onRelease(current, now, true); current = null; }
      return;
    }
    if (midi === current) {
      candidate = null;
      count = 0;
      // Learn the tuning from clean, steady notes.
      if (steady && detect.clarity >= 0.95) {
        offset += LEARN * (exact - midi);
        offset = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, offset));
      }
      return;
    }
    if (midi !== candidate) { candidate = midi; count = 1; firstHeard = now; return; }
    if (!steady) { count = 1; return; } // still gliding into the note
    if (++count < CONFIRM) return;
    if (current !== null) cb.onRelease(current, firstHeard, false);
    current = midi;
    candidate = null;
    count = 0;
    cb.onNote(midi, firstHeard);
  }, 12);

  const meter = () => { cb.onLevel(Math.min(1, level * 12)); meterFrame = requestAnimationFrame(meter); };
  meter();
  return { ok: true };
}

// A fresh log (and sound recording, if asked) for a new round.
let recording = false;
function startRecording(record) {
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recording = record;
  log = [];
  chunks = [];
  t0 = performance.now();
  recorder = null;
  if (record && window.MediaRecorder) {
    try {
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.start(1000);
    } catch { recorder = null; }
  }
}

// The latest clear pitch in Hz, or null if nothing clear in the last 150 ms.
export const heardPitch = () => (performance.now() - heard.at < 150 ? heard.hz : null);

// What the microphone heard since startMic (when recording): the check log, and the sound
// as a base64 string. Stops the recording.
export async function takeRecording() {
  const out = { startedAt: t0, checksEveryMs: 12, log: log.slice(), sampleRate: ctx?.sampleRate, tuningCents: tuningCents() };
  if (recorder && recorder.state !== 'inactive') {
    await new Promise((res) => { recorder.onstop = res; recorder.stop(); });
    const blob = new Blob(chunks, { type: recorder.mimeType });
    out.mime = recorder.mimeType;
    out.audio = await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1]);
      r.readAsDataURL(blob);
    });
  }
  recorder = null;
  return out;
}

export function stopMic() {
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recorder = null;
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
  detect.raw = null;
  detect.clarity = 0;
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map((p) => nsdf[p]));
  const p = peaks.find((q) => nsdf[q] >= 0.9 * top);
  // Refine between samples with a parabola through the peak and its neighbours.
  const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1];
  const shift = (a - 2 * b + c) ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
  // Kept for the recording log, even when not clear enough to count.
  detect.raw = rate / (p + shift);
  detect.clarity = top;
  return top < CLARITY ? null : detect.raw;
}
