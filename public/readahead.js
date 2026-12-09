// "Read ahead" mode: a melody scrolls past a fixed playhead to a metronome.
// Play each note as it crosses the line; graded on pitch and timing.
import { $, audioCtx, click, flashKey } from './ui.js?v=dev';
import * as S from './staff.js?v=dev';
import { melody, noteLabel, fingerFor } from './notes.js?v=dev';
import { midiName, pianoClick, hasOutput } from './midi.js?v=dev';

const WIDTH = 640; // viewBox width
const PLAY_X = 150; // where the playhead sits
const CLIP_X = 78; // notes disappear left of here, past the clef
const PX_PER_BEAT = 64;
const COUNT_IN = 4; // clicks before the first note
const WINDOW = 0.5; // a key press belongs to a note within half a beat of it
const ON_TIME = 0.2; // within a fifth of a beat counts as on the beat
const LOOK_AHEAD = 10; // beats of notes kept drawn ahead of the playhead

const COLORS = { hit: '#1d7a3a', loose: '#c77700', wrong: '#b3261e', miss: '#b3261e' };

let run = null;

// bars: number of 4-beat bars, or Infinity. onFinish(stats) runs when the round ends.
// clickMode: 'tablet', 'piano', 'both' or 'off'. fingers: draw finger numbers when the level has a hand position.
export function startReadAhead(level, { bpm, bars, onFinish, clickMode = 'tablet', fingers = true }) {
  stopReadAhead();
  audioCtx(); // unlock sound inside the tap that started the round
  const spb = 60000 / bpm;
  run = {
    level, bars, spb, onFinish, clickMode, fingers,
    totalBeats: bars * 4,
    next: melody(level),
    notes: [], // { beat, note, el, result }
    startMs: performance.now() + 800 + COUNT_IN * spb,
    lastClick: -COUNT_IN - 1,
    hits: 0, onTime: 0, judged: 0, extra: 0,
    offsets: [], missed: [],
    raf: 0,
  };

  const clef = level.clef;
  const [vy, vh] = S.VIEW_Y[clef];
  const top = S.noteY(clef, clef === 'bass' ? 26 : 38) - 18;
  const bottom = S.noteY(clef, clef === 'bass' ? 18 : 30) + 18;
  const svg = $('staff');
  svg.setAttribute('viewBox', `0 ${vy} ${WIDTH} ${vh}`);
  svg.classList.add('wide');
  svg.innerHTML =
    `<defs><clipPath id="raClip"><rect x="${CLIP_X}" y="${vy}" width="${WIDTH - CLIP_X}" height="${vh}"/></clipPath></defs>` +
    S.staffLines(clef, 20, WIDTH - 10) +
    `<rect id="raHead" x="${PLAY_X - 14}" y="${top}" width="28" height="${bottom - top}" rx="6" fill="#2b5fd9" opacity="0.12"/>` +
    `<line x1="${PLAY_X}" x2="${PLAY_X}" y1="${top}" y2="${bottom}" stroke="#2b5fd9" stroke-width="2" opacity="0.6"/>` +
    `<g clip-path="url(#raClip)"><g id="raScroll"></g></g>`;

  $('bar').style.width = '0';
  $('beats').classList.remove('hidden');
  run.raf = requestAnimationFrame(frame);
}

export function stopReadAhead() {
  if (run) cancelAnimationFrame(run.raf);
  $('beats').classList.add('hidden');
  run = null;
}

// Ends the round now (the ✕ button). Returns false if nothing was played yet.
export function quitReadAhead() {
  if (!run) return false;
  if (run.judged === 0) {
    stopReadAhead();
    return false;
  }
  finish();
  return true;
}

export const readAheadRunning = () => run !== null;

const beatAt = (ms) => (ms - run.startMs) / run.spb;

// One click through the tablet, the piano, or both. Falls back to the tablet with no piano attached.
function metronome(atMs, accent) {
  const mode = run.clickMode;
  if (mode === 'off') return;
  const piano = (mode === 'piano' || mode === 'both') && hasOutput();
  if (piano) pianoClick(atMs, accent);
  if (mode === 'tablet' || mode === 'both' || !piano) click(atMs, accent);
}

// Light the beat's dot (1-2-3-4) and flash the playhead right on the beat.
function showBeat(pos) {
  const dots = $('beats').children;
  const started = pos >= -COUNT_IN;
  const beat = ((Math.floor(pos) % 4) + 4) % 4;
  const onBeat = started && pos - Math.floor(pos) < 0.18;
  for (let i = 0; i < 4; i++) {
    dots[i].classList.toggle('on', started && i === beat);
    dots[i].classList.toggle('flash', onBeat && i === beat);
  }
  $('raHead').setAttribute('opacity', onBeat ? (beat === 0 ? 0.45 : 0.3) : 0.12);
}

function addNote(beat) {
  const note = run.next();
  const clef = run.level.clef;
  const x = beat * PX_PER_BEAT;
  const y = S.noteY(clef, note.step);
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.style.color = '#111';
  let html = S.ledgerLines(clef, note.step, x) + S.quarterNote(x, y, S.stemUp(clef, note.step));
  const finger = run.fingers && fingerFor(run.level, note.step);
  if (finger) {
    const fy = (clef === 'bass' ? S.yBass(26) : S.yTreble(38)) - 22;
    html += `<text x="${x}" y="${fy}" class="finger" text-anchor="middle">${finger}</text>`;
  }
  // Bar line before every 4th beat.
  if (beat > 0 && beat % 4 === 0) {
    const [y1, y2] = clef === 'bass' ? [S.yBass(26), S.yBass(18)] : [S.yTreble(38), S.yTreble(30)];
    html += `<line x1="${x - PX_PER_BEAT / 2}" x2="${x - PX_PER_BEAT / 2}" y1="${y1}" y2="${y2}" stroke="#333" stroke-width="1.4"/>`;
  }
  g.innerHTML = html;
  $('raScroll').appendChild(g);
  run.notes.push({ beat, note, el: g, result: null });
}

function frame() {
  if (!run) return;
  const pos = beatAt(performance.now());

  // Metronome: schedule each click a little before it's due.
  const lastBeat = run.totalBeats - 1;
  while (run.lastClick + 1 <= pos + 0.3 && run.lastClick + 1 <= lastBeat) {
    const b = ++run.lastClick;
    metronome(run.startMs + b * run.spb, ((b % 4) + 4) % 4 === 0);
  }

  // Keep notes drawn ahead; drop ones well past the playhead.
  const drawn = run.notes.length ? run.notes[run.notes.length - 1].beat + 1 : 0;
  for (let b = drawn; b <= Math.min(lastBeat, pos + LOOK_AHEAD); b++) addNote(b);
  while (run.notes.length && run.notes[0].beat < pos - 4) run.notes.shift().el.remove();

  $('raScroll').setAttribute('transform', `translate(${PLAY_X - pos * PX_PER_BEAT} 0)`);

  // Notes that slid past without being played.
  for (const n of run.notes) {
    if (!n.result && pos > n.beat + WINDOW) judge(n, 'miss');
  }

  showBeat(pos);

  const fb = $('feedback');
  if (pos < 0) {
    fb.className = 'feedback';
    fb.textContent = pos >= -COUNT_IN ? `${Math.floor(pos) + COUNT_IN + 1}` : 'Get ready…';
  }
  const bar = Math.max(1, Math.floor(Math.max(0, pos) / 4) + 1);
  $('progress').textContent = run.bars === Infinity ? `Bar ${bar}` : `Bar ${Math.min(bar, run.bars)} / ${run.bars}`;
  $('streak').textContent = `✓ ${run.hits}`;
  if (run.bars !== Infinity) $('bar').style.width = `${Math.min(100, (Math.max(0, pos) / run.totalBeats) * 100)}%`;

  if (pos > lastBeat + WINDOW + 0.3) {
    finish();
    return;
  }
  run.raf = requestAnimationFrame(frame);
}

function judge(n, result, offsetBeats = 0) {
  n.result = result;
  n.el.style.color = COLORS[result];
  run.judged++;
  const fb = $('feedback');
  if (result === 'hit' || result === 'loose') {
    run.hits++;
    if (result === 'hit') run.onTime++;
    run.offsets.push(Math.abs(offsetBeats * run.spb));
    fb.className = result === 'hit' ? 'feedback good' : 'feedback warn';
    fb.textContent = result === 'hit' ? '✓' : offsetBeats < 0 ? 'Early' : 'Late';
  } else {
    run.missed.push(noteLabel(n.note));
    if (result === 'miss') {
      fb.className = 'feedback bad';
      fb.textContent = `Missed ${noteLabel(n.note)}`;
    }
  }
}

// A key press from the piano or the on-screen keyboard.
export function readAheadNote(midi, timeMs) {
  if (!run) return;
  const pos = beatAt(timeMs);
  if (pos < -WINDOW) return; // ignore noodling during the count-in

  let target = null;
  for (const n of run.notes) {
    if (n.result || Math.abs(n.beat - pos) > WINDOW) continue;
    if (!target || Math.abs(n.beat - pos) < Math.abs(target.beat - pos)) target = n;
  }
  const fb = $('feedback');
  if (!target) {
    // Nothing due right now: a second key, or a note played twice.
    run.extra++;
    flashKey(midi, 'wrong');
    fb.className = 'feedback bad';
    fb.textContent = `Extra note: ${midiName(midi)}`;
    return;
  }
  if (midi === target.note.midi) {
    const off = pos - target.beat;
    flashKey(midi, 'right');
    judge(target, Math.abs(off) <= ON_TIME ? 'hit' : 'loose', off);
  } else {
    flashKey(midi, 'wrong');
    judge(target, 'wrong');
    fb.className = 'feedback bad';
    fb.textContent = `That was ${midiName(midi)}, not ${noteLabel(target.note)}`;
  }
}

function finish() {
  const r = run;
  stopReadAhead();
  const avgOff = r.offsets.length ? r.offsets.reduce((a, b) => a + b, 0) / r.offsets.length : 0;
  r.onFinish({
    total: r.judged,
    hits: r.hits,
    onTime: r.onTime,
    extra: r.extra,
    avgOffsetMs: avgOff,
    missed: r.missed,
  });
}
