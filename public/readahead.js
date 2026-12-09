// "Read ahead" mode: play a generated melody in time with a metronome.
// Two layouts:
//   page:   two lines of music stand still and a cursor moves along them, like sheet music.
//           While you play one line, the other one is replaced with what comes next.
//   scroll: the music slides past a fixed line.
// Graded on pitch and timing.
import { $, audioCtx, click, flashKey } from './ui.js?v=dev';
import * as S from './staff.js?v=dev';
import { composer, noteLabel, fingerFor } from './notes.js?v=dev';
import { fingerLine } from './fingering.js?v=dev';
import { midiName, pianoClick, hasOutput, prepareClick } from './midi.js?v=dev';

const LINE = 16; // notes per line: 4 bars of 4 beats

// Scroll layout
const SCROLL_W = 640;
const PLAY_X = 150; // where the playhead sits
const CLIP_X = 78; // notes disappear left of here, past the clef
const PX_PER_BEAT = 64;
const LOOK_AHEAD = 10; // beats of notes kept drawn ahead of the playhead

// Page layout
const PAGE_W = 800;
const PAGE_LEFT = 92; // first note area starts after the clef
const PAGE_PX = (PAGE_W - PAGE_LEFT - 16) / LINE;

const COUNT_IN = 4; // clicks before the first note
const WINDOW = 0.5; // a key press belongs to a note within half a beat of it
const ON_TIME = 0.2; // within a fifth of a beat counts as on the beat

const COLORS = { hit: '#1d7a3a', loose: '#c77700', wrong: '#b3261e', miss: '#b3261e' };

let run = null;

// bars: number of 4-beat bars, or Infinity. onFinish(stats) runs when the round ends.
// clickMode: 'tablet', 'piano', 'both' or 'off'. fingers: show finger numbers.
// layout: 'page' or 'scroll'. style: 'tunes' or 'wander'. dots: show the beat dots.
export function startReadAhead(level, opts) {
  const { bpm, bars, onFinish, clickMode = 'tablet', fingers = true, layout = 'page', style = 'tunes', dots = true } = opts;
  stopReadAhead();
  audioCtx(); // unlock sound inside the tap that started the round
  const spb = 60000 / bpm;
  const clef = level.clef;
  const [vy, vh] = S.VIEW_Y[clef];
  run = {
    level, bars, spb, onFinish, clickMode, fingers, layout, dots, vh,
    totalBeats: bars * 4,
    nextLine: composer(level, style),
    side: clef === 'bass' ? 'left' : 'right',
    lineCount: 0, // lines composed so far
    shownLine: 1, // page layout: highest line drawn
    lastFinger: null,
    notes: [], // { beat, note, finger, el, result }
    startMs: performance.now() + 800 + COUNT_IN * spb,
    lastClick: -COUNT_IN - 1,
    hits: 0, onTime: 0, judged: 0, extra: 0,
    offsets: [], missed: [],
    raf: 0,
  };

  const [staffTop, staffBottom] = staffSpan(clef);
  const top = staffTop - 18;
  const bottom = staffBottom + 18;
  const cursor =
    `<g id="raCursor">` +
    `<rect id="raHead" x="-14" y="${top}" width="28" height="${bottom - top}" rx="6" fill="#2b5fd9" opacity="0.12"/>` +
    `<line x1="0" x2="0" y1="${top}" y2="${bottom}" stroke="#2b5fd9" stroke-width="2" opacity="0.6"/>` +
    `</g>`;

  const svg = $('staff');
  svg.classList.add('wide');
  if (layout === 'page') {
    svg.setAttribute('viewBox', `0 ${vy} ${PAGE_W} ${vh * 2}`);
    svg.innerHTML =
      [0, 1].map((k) =>
        `<g transform="translate(0 ${k * vh})">` +
        S.staffLines(clef, 20, PAGE_W - 10) +
        `<line x1="${PAGE_W - 10}" x2="${PAGE_W - 10}" y1="${staffTop}" y2="${staffBottom}" stroke="#333" stroke-width="1.4"/>` +
        `<g id="sys${k}"></g></g>`
      ).join('') + cursor;
    drawPageLine(0);
    drawPageLine(1);
  } else {
    svg.setAttribute('viewBox', `0 ${vy} ${SCROLL_W} ${vh}`);
    svg.innerHTML =
      `<defs><clipPath id="raClip"><rect x="${CLIP_X}" y="${vy}" width="${SCROLL_W - CLIP_X}" height="${vh}"/></clipPath></defs>` +
      S.staffLines(clef, 20, SCROLL_W - 10) +
      `<g clip-path="url(#raClip)"><g id="raScroll"></g></g>` + cursor;
    $('raCursor').setAttribute('transform', `translate(${PLAY_X} 0)`);
  }

  if (clickMode === 'piano' || clickMode === 'both') prepareClick();
  $('bar').style.width = '0';
  $('beats').classList.toggle('hidden', !dots);
  run.raf = requestAnimationFrame(frame);
}

export function stopReadAhead() {
  if (run) cancelAnimationFrame(run.raf);
  run = null;
  $('beats').classList.add('hidden');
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

// y of the top and bottom staff lines.
const staffSpan = (clef) => (clef === 'bass' ? [S.yBass(26), S.yBass(18)] : [S.yTreble(38), S.yTreble(30)]);

// Compose line L (up to 16 notes) with fingering. Returns its notes, or null past the end.
function composeLine(L) {
  const start = L * LINE;
  const n = Math.min(LINE, run.totalBeats - start);
  if (n <= 0) return null;
  const notes = run.nextLine(n);
  const fingers = run.level.hand
    ? notes.map((nt) => fingerFor(run.level, nt.step))
    : fingerLine(notes.map((nt) => nt.step), run.side, run.lastFinger);
  run.lastFinger = { step: notes[n - 1].step, finger: fingers[n - 1] };
  run.lineCount = L + 1;
  const recs = notes.map((note, i) => ({ beat: start + i, note, finger: fingers[i], el: null, result: null }));
  run.notes.push(...recs);
  return recs;
}

function noteEl(rec, x) {
  const clef = run.level.clef;
  const y = S.noteY(clef, rec.note.step);
  const up = S.stemUp(clef, rec.note.step);
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.style.color = '#111';
  let html = S.ledgerLines(clef, rec.note.step, x) + S.quarterNote(x, y, up);
  if (run.fingers && rec.finger) html += S.fingering(x, y, up, rec.finger);
  g.innerHTML = html;
  rec.el = g;
  return g;
}

function barLine(x) {
  const [y1, y2] = staffSpan(run.level.clef);
  return `<line x1="${x}" x2="${x}" y1="${y1}" y2="${y2}" stroke="#333" stroke-width="1.4"/>`;
}

// Page layout: draw line L on its system (lines alternate between the two).
function drawPageLine(L) {
  const sys = $('sys' + (L % 2));
  sys.innerHTML = '';
  const recs = composeLine(L);
  if (!recs) return;
  let bars = '';
  for (let k = 4; k < recs.length; k += 4) bars += barLine(PAGE_LEFT + k * PAGE_PX);
  sys.innerHTML = bars;
  for (const rec of recs) sys.appendChild(noteEl(rec, PAGE_LEFT + (rec.beat - L * LINE + 0.5) * PAGE_PX));
}

// Scroll layout: compose and draw lines until there's enough music ahead.
function fillScroll(pos) {
  const scroll = $('raScroll');
  while (run.lineCount * LINE < Math.min(run.totalBeats, pos + LOOK_AHEAD + 1)) {
    const recs = composeLine(run.lineCount);
    if (!recs) break;
    for (const rec of recs) {
      const x = rec.beat * PX_PER_BEAT;
      const g = noteEl(rec, x);
      if (rec.beat > 0 && rec.beat % 4 === 0) g.insertAdjacentHTML('beforeend', barLine(x - PX_PER_BEAT / 2));
      scroll.appendChild(g);
    }
  }
}

// One click through the tablet, the piano, or both. Falls back to the tablet with no piano attached.
function metronome(atMs, accent) {
  const mode = run.clickMode;
  if (mode === 'off') return;
  const piano = (mode === 'piano' || mode === 'both') && hasOutput();
  if (piano) pianoClick(atMs, accent);
  if (mode === 'tablet' || mode === 'both' || !piano) click(atMs, accent);
}

// Flash the playhead on each beat (stronger on beat 1), and light the beat dots if shown.
function showBeat(pos) {
  const started = pos >= -COUNT_IN;
  const beat = ((Math.floor(pos) % 4) + 4) % 4;
  const onBeat = started && pos - Math.floor(pos) < 0.18;
  $('raHead').setAttribute('opacity', onBeat ? (beat === 0 ? 0.45 : 0.3) : 0.12);
  if (!run.dots) return;
  const dots = $('beats').children;
  for (let i = 0; i < 4; i++) {
    dots[i].classList.toggle('on', started && i === beat);
    dots[i].classList.toggle('flash', onBeat && i === beat);
  }
}

function frame() {
  if (!run) return;
  const pos = beatAt(performance.now());
  const lastBeat = run.totalBeats - 1;

  // Metronome: schedule each click a little before it's due.
  while (run.lastClick + 1 <= pos + 0.3 && run.lastClick + 1 <= lastBeat) {
    const b = ++run.lastClick;
    metronome(run.startMs + b * run.spb, ((b % 4) + 4) % 4 === 0);
  }

  if (run.layout === 'page') {
    const L = Math.max(0, Math.floor(pos / LINE));
    // Once you're under way on a line, the other system turns over to the next line.
    if (L >= 1 && pos - L * LINE > 0.6 && run.shownLine < L + 1) {
      run.shownLine = L + 1;
      drawPageLine(L + 1);
    }
    const x = Math.max(PAGE_LEFT - 6, PAGE_LEFT + (pos - L * LINE + 0.5) * PAGE_PX);
    $('raCursor').setAttribute('transform', `translate(${Math.min(x, PAGE_W - 12)} ${(L % 2) * run.vh})`);
  } else {
    fillScroll(pos);
    $('raScroll').setAttribute('transform', `translate(${PLAY_X - pos * PX_PER_BEAT} 0)`);
  }

  // Notes that went by without being played; forget old ones.
  for (const n of run.notes) {
    if (!n.result && pos > n.beat + WINDOW) judge(n, 'miss');
  }
  while (run.notes.length && run.notes[0].beat < pos - 4) {
    const old = run.notes.shift();
    if (run.layout === 'scroll') old.el.remove();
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
  if (n.el) n.el.style.color = COLORS[result];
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
