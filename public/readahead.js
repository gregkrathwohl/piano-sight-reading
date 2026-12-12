// "Read ahead" mode: play a generated melody in time with a metronome.
// Layouts:
//   page:   two lines of music stand still and a cursor moves along them, like sheet music.
//           While you play one line, the other one is replaced with what comes next.
//   whole:  the same, with up to four lines (16 bars) on the page at once.
//   scroll: the music slides past a fixed line.
// Notes can be any length (whole to eighth) and lines can have rests and key signatures.
// Graded on pitch and on when each note starts.
import { $, audioCtx, click, chord, flashKey } from './ui.js?v=dev';
import * as S from './staff.js?v=dev';
import { noteLabel, makeNote } from './notes.js?v=dev';
import { lineComposer } from './compose.js?v=dev';
import { fingerLine } from './fingering.js?v=dev';
import { KEYS } from './curriculum.js?v=dev';
import { midiName, pianoClick, sendNote, hasOutput, prepareClick, midiTimingStats, resetMidiTimingStats } from './midi.js?v=dev';

const LINE = 16; // beats per line: 4 bars of 4/4
const BAR_PAD = 0.3; // space inside each bar line, in beats

// Scroll layout
const SCROLL_W = 640;
const PLAY_X = 150; // where the playhead sits
const CLIP_X = 78; // music disappears left of here, past the clef
const PX_PER_BEAT = 64;
const LOOK_AHEAD = 10; // beats of music kept drawn ahead of the playhead

// Page layout
const PAGE_W = 840;
// Page layout, spaced like printed music: every bar the same width, notes inside a bar
// spaced by length (not strictly in time). A bar's first note sits PAGE_PAD past its bar
// line; the cursor runs the same distance past the final bar line (STAFF_END) before the
// next line starts, so every bar takes the same time from bar line to bar line.
const PAGE_PAD = 18;
const STAFF_END = PAGE_W - 10 - PAGE_PAD;

const COUNT_IN = 4; // clicks before the first note
// The cursor line reaches a note's left edge (not its center) on the beat: the moment the
// line touches the note is the moment to play. HEAD is half a note head's width.
const HEAD = 7;
// hit: on the beat (green). loose: clearly early or late (orange). late: outside the window.
const COLORS = { hit: '#1d7a3a', loose: '#e07b00', late: '#e07b00', short: '#e07b00', wrong: '#d0675f', miss: '#d0675f' };

// Rhythm grading. Each right note scores for how far off the beat it was:
//   within 15 ms: 100 · green up to 90 ms, sliding to 88 · orange beyond, falling fast:
//   150 ms → 65, 250 ms → 40, 400 ms → 0.
// So all green lands around 88–100 (100 only with professional precision, ~20 ms 95+),
// and all orange lands around 50–65. Long notes (half and longer) also score for being held.
const GREEN_MS = 90;
const CURVE = [[0, 1], [15, 1], [GREEN_MS, 0.88], [150, 0.65], [250, 0.4], [400, 0]];
function timingScore(errMs) {
  const e = Math.abs(errMs);
  if (!Number.isFinite(e)) return 0;
  for (let i = 1; i < CURVE.length; i++) {
    const [x0, y0] = CURVE[i - 1], [x1, y1] = CURVE[i];
    if (e <= x1) return y0 + ((e - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0;
}
const timingClass = (errMs) => (Math.abs(errMs) <= GREEN_MS ? 'hit' : 'loose');
// Held long enough: most of the note's length (a little gap before the next note is fine).
const fullHold = (dur) => dur - Math.min(0.4, dur * 0.3);
const holdScore = (heldBeats, dur) => {
  const full = fullHold(dur);
  return Math.max(0, Math.min(1, (heldBeats - 0.4 * full) / (0.6 * full)));
};

let run = null;

// Hearing the key: during the count-in the piano plays I – IV – V – I, one chord per click,
// so the home note is in your ear before you start. Chords sit in the hand's own register.
function keyChords(level) {
  const up = level.path === 'left' ? 7 : 0; // left hand: chords an octave above the low tonic
  const base = level.tonicStep + up;
  const midi = (deg, raise = 0) => {
    const step = base + deg;
    return makeNote(step, level.keyAcc[((step % 7) + 7) % 7]).midi + raise;
  };
  // In a minor key the V chord borrows the raised seventh, which pulls hardest toward home.
  const lead = level.minor ? 1 : 0;
  return [
    [midi(-7), midi(0), midi(2), midi(4)],
    [midi(-4), midi(0), midi(3), midi(5)],
    [midi(-3), midi(-1, lead), midi(1), midi(4)],
    [midi(-7), midi(0), midi(2), midi(4)],
  ];
}

// level: from curriculum.levelFor. onFinish(stats) runs when the round ends.
// bars: number of 4-beat bars, or Infinity. clickMode: 'tablet', 'piano', 'both' or 'off'.
// fingers: show finger numbers. layout: 'page', 'whole' or 'scroll'. dots: show the beat dots.
export function startReadAhead(level, opts) {
  const { bars, onFinish, clickMode = 'tablet', fingers = true, dots = true, test = false, guide = 'cursor', hearKey = true } = opts;
  // 'whole' is the page layout with more lines on it.
  const systems = opts.layout === 'whole' ? Math.max(2, Math.min(4, Math.ceil(bars / 4))) : 2;
  const layout = opts.layout === 'whole' ? 'page' : opts.layout ?? 'page';
  stopReadAhead();
  resetMidiTimingStats();
  audioCtx(); // unlock sound inside the tap that started the round
  const spb = 60000 / level.bpm;
  const clef = level.clef;
  const [vy, vh] = S.VIEW_Y[clef];
  const keyCount = KEYS[level.key].count;
  const sigX = 20 + 46; // key signature starts after the clef
  const pageLeft = sigX + Math.abs(keyCount) * 10 + 14;
  run = {
    guide: layout === 'page' ? guide : 'cursor', // 'count': 1 + 2 + 3 + 4 + under each bar instead of a cursor
    level, bars, spb, onFinish, clickMode, fingers: fingers && !test, layout, dots, test, vh, keyCount, sigX, pageLeft,
    pageBarW: (STAFF_END - pageLeft) / 4,
    totalBeats: bars * 4,
    nextLine: lineComposer(level),
    side: clef === 'bass' ? 'left' : 'right',
    lineCount: 0, // lines composed so far
    systems, // page layout: lines on the page at once
    shownLine: systems - 1, // page layout: highest line drawn
    lastFinger: null,
    notes: [], // notes to grade: { beat, dur, note, finger, el, result, window, onTime }
    startMs: 0, // set once the music is drawn
    lastPianoClick: -COUNT_IN - 1,
    lastTabletClick: -COUNT_IN - 1,
    countLit: null,
    keyChords: hearKey ? keyChords(level) : [],
    lastChord: -1,
    timing: [], // each right note: { beat, errMs } (negative = early)
    hits: 0, onTime: 0, judged: 0, extra: 0,
    scored: [], // right notes, for the Rhythm score
    held: new Map(), // midi -> the right note it's still holding down
    offsets: [], missed: [],
    lines: [], // every line's events, for the review
    presses: [], // every key press: { midi, beat, up } (beats from the first note)
    raf: 0,
  };

  const [staffTop, staffBottom] = staffSpan(clef);
  const top = staffTop - 18;
  const bottom = staffBottom + 18;
  run.countY = staffBottom + 38;
  const cursor =
    `<g id="raCursor"${run.guide === 'count' ? ' display="none"' : ''}>` +
    // The glow trails behind the line, so the line is the first thing to reach a note: on the beat.
    `<rect id="raHead" x="-26" y="${top}" width="26" height="${bottom - top}" rx="6" fill="#1cb0f6" opacity="0.12"/>` +
    `<line x1="0" x2="0" y1="${top}" y2="${bottom}" stroke="#1cb0f6" stroke-width="2" opacity="0.6"/>` +
    `</g>`;
  const sig = S.keySignature(clef, keyCount, sigX).html;

  const svg = $('staff');
  svg.classList.add('wide');
  svg.classList.toggle('whole', systems > 2);
  if (layout === 'page') {
    svg.setAttribute('viewBox', `0 ${vy} ${PAGE_W} ${vh * systems}`);
    svg.innerHTML =
      [...Array(systems).keys()].map((k) =>
        `<g transform="translate(0 ${k * vh})">` +
        S.staffLines(clef, 20, STAFF_END) + sig +
        `<line x1="${STAFF_END}" x2="${STAFF_END}" y1="${staffTop}" y2="${staffBottom}" stroke="#333" stroke-width="1.4"/>` +
        `<g id="sys${k}"></g></g>`
      ).join('') + cursor;
    for (let L = 0; L < systems; L++) drawPageLine(L);
  } else {
    svg.setAttribute('viewBox', `0 ${vy} ${SCROLL_W} ${vh}`);
    svg.innerHTML =
      `<defs><clipPath id="raClip"><rect x="${CLIP_X + Math.abs(keyCount) * 10}" y="${vy}" width="${SCROLL_W}" height="${vh}"/></clipPath></defs>` +
      S.staffLines(clef, 20, SCROLL_W - 10) + sig +
      `<g clip-path="url(#raClip)"><g id="raScroll"></g></g>` + cursor;
    $('raCursor').setAttribute('transform', `translate(${PLAY_X} 0)`);
  }

  if (clickMode === 'piano' || clickMode === 'both') prepareClick();
  // Start the clock only now that the music is drawn, so a slow first draw (fonts loading)
  // can't eat into the count-in.
  run.startMs = performance.now() + 800 + COUNT_IN * spb;
  run.firstFrame = true;
  $('bar').style.width = '0';
  $('game').classList.toggle('test', test); // hides the right/wrong messages
  $('beats').classList.toggle('hidden', !dots || run.guide === 'count'); // not twice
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
const middleStep = () => (run.level.clef === 'bass' ? 22 : 34);

// x of beat t, where bars are barW wide starting at left. Notes sit inside the bar lines.
function beatX(t, left, barW) {
  const bar = Math.floor(t / 4);
  return left + bar * barW + BAR_PAD * (barW / 4) + (t - bar * 4) * (barW * (1 - BAR_PAD / 2)) / 4;
}
const scrollX = (t) => beatX(t, 0, PX_PER_BEAT * 4);

// Compose line L, add fingering and timing windows. Returns its events (notes and rests).
function composeLine(L) {
  const start = L * LINE;
  if (start >= run.totalBeats) return null;
  const events = run.nextLine().map((e) => ({ ...e, beat: start + e.t, el: null, result: null }));
  const notes = events.filter((e) => e.note);

  const fh = run.level.fixedHand;
  const fingers = fh
    ? notes.map((e) => (fh.side === 'right' ? e.note.step - fh.lo + 1 : 5 - (e.note.step - fh.lo)))
    : fingerLine(notes.map((e) => e.note.step), run.side, run.lastFinger);
  notes.forEach((e, i) => {
    e.finger = fingers[i];
    // A press belongs to a note if it's within half the gap to its neighbors (at most half a beat).
    const gap = Math.min(i > 0 ? e.beat - notes[i - 1].beat : 1, i < notes.length - 1 ? notes[i + 1].beat - e.beat : 1);
    e.window = Math.min(0.5, gap / 2);
    e.onTime = Math.min(0.2, e.window * 0.6); // only for the "Early"/"Late" message
  });
  if (notes.length) run.lastFinger = { step: notes[notes.length - 1].note.step, finger: fingers[fingers.length - 1] };
  run.notes.push(...notes);
  run.lines[L] = events; // kept for the review
  run.lineCount = L + 1;
  return events;
}

// Draw a line's events. xOf(event) gives each event's x.
function drawEvents(events, xOf) {
  const clef = run.level.clef;
  const els = [];
  // Beamed groups (eighth pairs, sixteenth fours) share a stem direction and tip.
  const groups = new Map();
  for (const e of events) if (e.beam) (groups.get(e.beam) || groups.set(e.beam, []).get(e.beam)).push(e);
  const beamOf = new Map();
  for (const group of groups.values()) {
    if (group.length < 2 || group.some((e) => !e.note)) continue;
    const steps = group.map((e) => e.note.step);
    const ys = steps.map((st) => S.noteY(clef, st));
    const up = steps.reduce((a, b) => a + b, 0) / steps.length < middleStep();
    const sixteenths = group[0].dur === 0.25;
    const len = sixteenths ? 44 : 36; // room for a second beam
    const tip = up ? Math.min(...ys) - len : Math.max(...ys) + len;
    const triplet = group.length === 3 && Math.abs(group[0].dur - 1 / 3) < 0.01;
    group.forEach((e, i) => beamOf.set(e, { up, tip, last: group[group.length - 1], first: i === 0, levels: sixteenths ? 2 : 1, triplet }));
  }

  for (const e of events) {
    const x = xOf(e);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.style.color = '#111';
    if (!e.note) {
      g.innerHTML = S.rest(x, clef, e.dur);
    } else {
      const step = e.note.step;
      const y = S.noteY(clef, step);
      const b = beamOf.get(e);
      const up = b ? b.up : S.stemUp(clef, step);
      const onLine = (step - (clef === 'bass' ? 18 : 30)) % 2 === 0;
      const shape = S.noteShape(x, y, up, e.dur, { stemTo: b?.tip ?? null, flag: !b, onLine });
      let html = S.ledgerLines(clef, step, x) + shape.html;
      if (b?.first) {
        const x2 = xOf(b.last);
        const sx = (xx) => (up ? xx + 6.8 : xx - 6.8);
        for (let k = 0; k < b.levels; k++) html += S.beam(sx(x) - 0.8, sx(x2) + 0.8, b.tip, up, k);
        // A small 3 over (or under) the beam marks a triplet.
        if (b.triplet) html += `<text x="${(sx(x) + sx(x2)) / 2}" y="${up ? b.tip - (run.fingers ? 22 : 6) : b.tip + 16}" text-anchor="middle" class="tuplet">3</text>`;
      }
      if (run.fingers && e.finger) html += S.fingering(x, y, up, e.finger, shape.tip);
      g.innerHTML = html;
      e.el = g;
    }
    els.push(g);
  }
  return els;
}

const barLine = (x) => {
  const [y1, y2] = staffSpan(run.level.clef);
  return `<line x1="${x}" x2="${x}" y1="${y1}" y2="${y2}" stroke="#333" stroke-width="1.4"/>`;
};

// Room each note gets on the page, like printed music: longer notes get more,
// but not in proportion, so eighth notes aren't squeezed.
const noteRoom = (dur) => 0.55 + 0.45 * dur;

// Page layout: draw line L on its system (lines alternate between the two).
// Records the line's (beat, x) anchors so the cursor can follow the notes.
// Sets each event's x for line L and returns the line's cursor anchors: [beat in line, x].
function layoutLine(events, L, pageLeft, barW) {
  const pad = PAGE_PAD;
  for (let b = 0; b < 4; b++) {
    const inBar = events.filter((e) => Math.floor((e.beat - L * LINE) / 4) === b);
    const total = inBar.reduce((a, e) => a + noteRoom(e.dur), 0);
    let used = 0;
    for (const e of inBar) {
      e.x = pageLeft + b * barW + pad + (used / total) * (barW - pad);
      used += noteRoom(e.dur);
    }
  }
  return [...events.map((e) => [e.beat - L * LINE, e.x - HEAD]), [LINE, STAFF_END + PAGE_PAD - HEAD]];
}

function drawPageLine(L) {
  const sys = $('sys' + (L % run.systems));
  sys.innerHTML = '';
  const events = composeLine(L);
  run.anchors = run.anchors || {};
  if (!events) return;
  const barW = run.pageBarW;
  run.anchors[L] = layoutLine(events, L, run.pageLeft, barW);
  let bars = '';
  for (let k = 1; k < 4; k++) bars += barLine(run.pageLeft + k * barW);
  // Beat guide: "1 + 2 + 3 + 4 +" under each bar, each count where its beat falls.
  if (run.guide === 'count') {
    for (let i = 0; i < LINE * 2; i++) {
      const x = pageCursorX(L, i / 2).toFixed(1);
      const label = i % 2 ? '+' : String(((i / 2) % 4) + 1);
      bars += `<text class="cnt${i % 2 ? ' plus' : ''}" data-i="${i}" x="${x}" y="${run.countY}" text-anchor="middle">${label}</text>`;
    }
  }
  sys.innerHTML = bars;
  for (const g of drawEvents(events, (e) => e.x)) sys.appendChild(g);
}

// Page cursor: slides between the notes of line L in time with the beat.
function pageCursorX(L, t, anchors = run.anchors) {
  const a = anchors[L];
  if (!a) return run.pageLeft;
  if (t <= a[0][0]) return a[0][1] + (t - a[0][0]) * (a[1][1] - a[0][1]) / Math.max(0.5, a[1][0] - a[0][0]);
  for (let i = 0; i < a.length - 1; i++) {
    const [t0, x0] = a[i];
    const [t1, x1] = a[i + 1];
    if (t < t1) return x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
  }
  return a[a.length - 1][1];
}

// Scroll layout: compose and draw lines until there's enough music ahead.
function fillScroll(pos) {
  const scroll = $('raScroll');
  while (run.lineCount * LINE < Math.min(run.totalBeats, pos + LOOK_AHEAD + 4)) {
    const L = run.lineCount;
    const events = composeLine(L);
    if (!events) break;
    let bars = '';
    for (let k = 0; k < 4; k++) if (L + k > 0) bars += barLine((L * 4 + k) * PX_PER_BEAT * 4);
    scroll.insertAdjacentHTML('beforeend', `<g data-line="${L}">${bars}</g>`);
    for (const g of drawEvents(events, (e) => scrollX(e.beat))) {
      g.dataset.line = L;
      scroll.appendChild(g);
    }
  }
  // Drop lines that are well behind.
  const old = Math.floor((pos - 8) / LINE);
  for (const g of scroll.querySelectorAll('[data-line]')) if (+g.dataset.line < old) g.remove();
}

// Cursor x moves smoothly from beat to beat, skipping the space around bar lines.
function cursorX(pos, xOf, beatW, endX) {
  if (pos < 0) return xOf(0) + pos * beatW;
  const b = Math.floor(pos);
  const x0 = xOf(b);
  const x1 = endX !== null && b + 1 >= LINE ? endX : xOf(b + 1);
  return x0 + (pos - b) * (x1 - x0);
}

// One click through the tablet, the piano, or both. Falls back to the tablet with no piano attached.
// Beat guide: light the count we're on (the number on the beat, the "+" halfway).
function lightCount(L, pos) {
  const i = pos < 0 ? -1 : Math.floor(pos * 2) - L * LINE * 2;
  const key = `${L}:${i}`;
  if (key === run.countLit) return;
  run.countLit = key;
  for (const el of $('staff').querySelectorAll('.cnt.on')) el.classList.remove('on');
  if (i >= 0) $('sys' + (L % run.systems)).querySelector(`.cnt[data-i="${i}"]`)?.classList.add('on');
}

// Which clicks this round uses: the piano, the tablet, or both (the tablet if no piano).
function clickSources() {
  const mode = run.clickMode;
  if (mode === 'off') return { piano: false, tablet: false };
  const piano = (mode === 'piano' || mode === 'both') && hasOutput();
  return { piano, tablet: mode === 'tablet' || mode === 'both' || !piano };
}

// Flash the playhead on each beat (stronger on beat 1), and light the beat dots if shown.
function showBeat(pos) {
  const started = pos >= -COUNT_IN;
  const beat = ((Math.floor(pos) % 4) + 4) % 4;
  const onBeat = started && pos - Math.floor(pos) < 0.18;
  $('raHead').setAttribute('opacity', onBeat ? (beat === 0 ? 0.45 : 0.3) : 0.12);
  if (!run.dots) return;
  // Counting "1 + 2 + 3 + 4 +": each part of the beat lights up as it arrives. Numbers land
  // with a hard pulse (beat 1 hardest), the "+" with a soft one, like counting out loud.
  if (!started) return;
  const step = Math.floor(pos * 2);
  if (step === run.countStep) return;
  run.countStep = step;
  const half = ((step % 8) + 8) % 8;
  const spans = $('beats').children;
  for (let i = 0; i < 8; i++) spans[i].classList.remove('on');
  spans[half].classList.add('on');
}

function frame() {
  if (!run) return;
  // If the tablet was busy and the first frame comes after the count-in should have started,
  // start the count-in again from now.
  if (run.firstFrame) {
    run.firstFrame = false;
    if (performance.now() > run.startMs - COUNT_IN * run.spb - 100) run.startMs = performance.now() + 400 + COUNT_IN * run.spb;
  }
  const pos = beatAt(performance.now());
  const lastBeat = run.totalBeats - 1;

  // Metronome. Piano clicks go out only ~25 ms ahead: some devices play MIDI the moment
  // it's sent, ignoring the timestamp, so a click sent early would sound early. Tablet clicks
  // are scheduled further ahead, so the sound can start early enough to make up for the
  // tablet's own audio delay and still come out on the beat.
  const src = clickSources();
  const due = (b, ahead) => b <= lastBeat && run.startMs + b * run.spb <= performance.now() + ahead;
  // A sound that's already more than 40 ms late (the tablet stalled) is skipped, so sounds
  // never pile up and play all at once.
  const stale = (b) => run.startMs + b * run.spb < performance.now() - 40;
  while (src.piano && due(run.lastPianoClick + 1, 25)) {
    const b = ++run.lastPianoClick;
    if (!stale(b)) pianoClick(run.startMs + b * run.spb, ((b % 4) + 4) % 4 === 0);
  }
  while (src.tablet && due(run.lastTabletClick + 1, 300)) {
    const b = ++run.lastTabletClick;
    if (!stale(b)) click(run.startMs + b * run.spb, ((b % 4) + 4) % 4 === 0);
  }
  // The key's chords, on the count-in clicks: through the piano if it's connected, else the tablet.
  const viaPiano = hasOutput();
  while (run.lastChord + 1 < run.keyChords.length && due(run.lastChord + 1 - COUNT_IN, viaPiano ? 25 : 300)) {
    const i = ++run.lastChord;
    if (stale(i - COUNT_IN)) continue;
    const at = run.startMs + (i - COUNT_IN) * run.spb;
    const durMs = run.spb * 0.85;
    if (viaPiano) for (const m of run.keyChords[i]) sendNote(m, { velocity: i === 3 ? 58 : 48, atMs: at, durMs });
    else chord(at, run.keyChords[i], durMs);
  }

  if (run.layout === 'page') {
    const L = Math.max(0, Math.floor(pos / LINE));
    if (run.guide === 'count') lightCount(L, pos);
    // Once you're under way on a line, the line you just finished turns over to what's next.
    if (L >= 1 && pos - L * LINE > 0.6 && run.shownLine < L + run.systems - 1) {
      run.shownLine = L + run.systems - 1;
      drawPageLine(run.shownLine);
    }
    const x = pageCursorX(L, pos - L * LINE);
    $('raCursor').setAttribute('transform', `translate(${Math.max(run.pageLeft - 8, x)} ${(L % run.systems) * run.vh})`);
  } else {
    fillScroll(pos);
    $('raScroll').setAttribute('transform', `translate(${PLAY_X + HEAD - cursorX(pos, scrollX, PX_PER_BEAT, null)} 0)`);
  }

  // Notes that went by without being played; forget old ones.
  for (const n of run.notes) {
    if (!n.result && pos > n.beat + n.window) judge(n, 'miss');
  }
  while (run.notes.length && run.notes[0].beat < pos - 4) run.notes.shift();

  for (const n of run.held.values()) drawHold(n, pos);
  showBeat(pos);

  const fb = $('feedback');
  if (pos < 0) {
    fb.className = 'feedback';
    fb.textContent = pos >= -COUNT_IN ? `${Math.floor(pos) + COUNT_IN + 1}` : 'Get ready…';
  }
  const bar = Math.max(1, Math.floor(Math.max(0, pos) / 4) + 1);
  $('progress').textContent = run.bars === Infinity ? `Bar ${bar}` : `Bar ${Math.min(bar, run.bars)} / ${run.bars}`;
  if (run.bars !== Infinity) $('bar').style.width = `${Math.min(100, (Math.max(0, pos) / run.totalBeats) * 100)}%`;

  if (pos > lastBeat + 1.2) {
    finish();
    return;
  }
  run.raf = requestAnimationFrame(frame);
}

function judge(n, result, offsetBeats = 0) {
  n.result = result;
  if (n.el) paint(n.el, COLORS[result]);
  run.judged++;
  const fb = $('feedback');
  if (result === 'late') {
    run.hits++;
  } else if (result === 'hit' || result === 'loose') {
    run.hits++;
    if (result === 'hit') run.onTime++;
    run.offsets.push(offsetBeats * run.spb);
    fb.className = result === 'hit' ? 'feedback good' : 'feedback warn';
    const way = offsetBeats < 0 ? 'early' : 'late';
    fb.textContent = result === 'hit' ? '✓' : way[0].toUpperCase() + way.slice(1);
  } else {
    run.missed.push(noteLabel(n.note));
    if (result === 'miss') {
      fb.className = 'feedback bad';
      fb.textContent = `Missed ${noteLabel(n.note)}`;
    }
  }
}

// A key press from the piano or the on-screen keyboard.
// x of a beat on the music, for the hold bars.
function xOfBeat(n, beat) {
  if (run.layout !== 'page') return scrollX(beat) - HEAD;
  const L = Math.floor(n.beat / LINE);
  return pageCursorX(L, Math.min(LINE, beat - L * LINE));
}

// Color a note to show how it went (not in a test: there you find out at the end).
function paint(el, color) {
  if (el && !run.test) el.style.color = color;
}

// A bar through the note showing when the key went down and how long it stayed down.
function drawHold(n, pos) {
  if (run.test || !n.el?.parentNode) return;
  if (!n.bar) {
    n.bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    n.bar.setAttribute('height', 10);
    n.bar.setAttribute('rx', 5);
    n.bar.setAttribute('y', S.noteY(run.level.clef, n.note.step) - 5);
    n.bar.setAttribute('fill', '#58cc02');
    n.bar.setAttribute('opacity', 0.35);
    n.el.parentNode.insertBefore(n.bar, n.el);
  }
  const x0 = xOfBeat(n, n.pressBeat);
  n.bar.setAttribute('x', x0);
  n.bar.setAttribute('width', Math.max(4, xOfBeat(n, pos) - x0));
}

// A key came up: if it was holding a right note, see whether it was held long enough.
export function readAheadRelease(midi, timeMs) {
  if (!run) return;
  const pos = beatAt(timeMs);
  for (let i = run.presses.length - 1; i >= 0; i--) {
    const p = run.presses[i];
    if (p.midi === midi) { if (p.up == null) p.up = pos; break; }
  }
  const n = run.held.get(midi);
  if (!n) return;
  run.held.delete(midi);
  n.releaseBeat = pos;
  drawHold(n, pos);
  if (n.dur >= 1.5 && holdScore(pos - n.pressBeat, n.dur) < 0.9) {
    if (n.el) paint(n.el, COLORS.short);
    if (n.bar) n.bar.setAttribute('fill', '#ff9600');
    const fb = $('feedback');
    fb.className = 'feedback warn';
    fb.textContent = `Hold it for ${n.dur} beats`;
  }
}

export function readAheadNote(midi, timeMs) {
  if (!run) return;
  const pos = beatAt(timeMs);
  if (pos < -0.5) return; // ignore noodling during the count-in
  run.presses.push({ midi, beat: pos, up: null });

  let target = null;
  for (const n of run.notes) {
    if (n.result || Math.abs(n.beat - pos) > n.window) continue;
    if (!target || Math.abs(n.beat - pos) < Math.abs(target.beat - pos)) target = n;
  }
  const fb = $('feedback');

  if (target && midi === target.note.midi) {
    const off = pos - target.beat;
    flashKey(midi, run.test ? 'down' : 'right');
    target.pressBeat = pos;
    target.claimed = true;
    target.errMs = off * run.spb;
    run.timing.push({ beat: target.beat, errMs: Math.round(target.errMs) });
    const before = run.held.get(midi); // a press with no release seen: it ends here
    if (before && before.releaseBeat == null) before.releaseBeat = pos;
    run.held.set(midi, target);
    run.scored.push(target);
    judge(target, timingClass(target.errMs), off);
    return;
  }

  // The right key for a note you were late for (a hesitation), or early for when nothing
  // else is due: it still counts as the right note, and scores nothing for rhythm.
  let near = null;
  for (const n of run.notes) {
    if (n.note.midi !== midi || n.claimed || Math.abs(n.beat - pos) > 1.25) continue;
    const late = n.beat < pos && (n.result === 'miss' || (!n.result && pos > n.beat + n.window));
    const early = !target && !n.result && n.beat > pos;
    if (!late && !early) continue;
    if (!near || Math.abs(n.beat - pos) < Math.abs(near.beat - pos)) near = n;
  }
  if (near) {
    near.claimed = true;
    if (near.result === 'miss') {
      near.result = 'late';
      run.hits++;
      if (near.el) paint(near.el, COLORS.late);
    } else {
      judge(near, 'late');
    }
    near.pressBeat = pos;
    near.errMs = Infinity;
    run.held.set(midi, near);
    run.scored.push(near);
    flashKey(midi, run.test ? 'down' : 'right');
    fb.className = 'feedback warn';
    fb.textContent = pos < near.beat ? 'Too early' : 'Too late';
    return;
  }

  if (target) {
    flashKey(midi, run.test ? 'down' : 'wrong');
    judge(target, 'wrong');
    fb.className = 'feedback bad';
    fb.textContent = `That was ${midiName(midi)}, not ${noteLabel(target.note)}`;
    return;
  }
  // Nothing due right now: a second key, a note played twice, or a rest.
  run.extra++;
  flashKey(midi, run.test ? 'down' : 'wrong');
  fb.className = 'feedback bad';
  fb.textContent = `Extra note: ${midiName(midi)}`;
}

function finish() {
  const r = run;
  stopReadAhead();
  // Average signed offset: tells a steady delay (always late) apart from unsteady timing.
  const avgOff = r.offsets.length ? r.offsets.reduce((a, b) => a + b, 0) / r.offsets.length : 0;
  // Rhythm: each right note scores for timing; long notes also for how well they were held.
  const end = (performance.now() - r.startMs) / r.spb; // keys still down count as held until now
  let sum = 0;
  for (const n of r.scored) {
    const held = (n.releaseBeat ?? end) - n.pressBeat;
    const hold = n.dur >= 1.5 ? 0.7 + 0.3 * holdScore(held, n.dur) : 1;
    sum += timingScore(n.errMs) * hold;
  }
  const rhythm = r.scored.length ? Math.round((100 * sum) / r.scored.length) : 0;
  r.onFinish({
    total: r.judged,
    beats: Math.min(r.totalBeats, end), // how much of the round was played
    hits: r.hits,
    onTime: r.onTime,
    extra: r.extra,
    avgOffsetMs: avgOff,
    timing: r.timing,
    bpm: r.level.bpm,
    clickMode: r.clickMode,
    midi: midiTimingStats(),
    rhythm,
    missed: r.missed,
    review: {
      level: r.level, spb: r.spb, end, fingers: r.fingers, keyCount: r.keyCount, sigX: r.sigX, pageLeft: r.pageLeft,
      lines: r.lines.filter(Boolean), presses: r.presses,
    },
  });
}

// ---------- Review: the whole round on one page, and a replay of what you played ----------
// Each note keeps the color it got. Blue dots are your key presses, placed where the cursor
// was when the key went down (a dot left of the note's edge was early), with a line for
// how long the key stayed down. Red dots are wrong keys. Small numbers under the notes
// say how early (−) or late (+) each note was, in ms.
let review = null;

// The staff step of a MIDI note, spelled in the level's key where possible.
function stepOfMidi(midi, level) {
  for (let step = Math.floor(midi / 12) * 7 - 14; step < Math.floor(midi / 12) * 7 + 7; step++) {
    if (makeNote(step, level.keyAcc[((step % 7) + 7) % 7]).midi === midi) return step;
  }
  for (let step = Math.floor(midi / 12) * 7 - 14; step < Math.floor(midi / 12) * 7 + 7; step++) {
    if (makeNote(step, 0).midi === midi || makeNote(step, 1).midi === midi) return step;
  }
  return null;
}

export function showReview(data) {
  stopReview();
  const { level } = data;
  const clef = level.clef;
  const [vy, vh] = S.VIEW_Y[clef];
  const lines = data.lines.filter((ev) => ev.length && ev[0].beat - (ev[0].beat % LINE) < data.end + 0.5);
  const barW = (STAFF_END - data.pageLeft) / 4;
  const anchors = {};
  const [staffTop, staffBottom] = staffSpan(clef);
  const sig = S.keySignature(clef, data.keyCount, data.sigX).html;
  const prevRun = run;
  run = { level, fingers: data.fingers }; // what drawEvents and barLine need
  const svg = $('reviewStaff');
  svg.setAttribute('viewBox', `0 ${vy} ${PAGE_W} ${vh * lines.length}`);
  let html = '';
  const groups = [];
  lines.forEach((events, k) => {
    const L = Math.floor(events[0].beat / LINE);
    anchors[L] = layoutLine(events, L, data.pageLeft, barW);
    let g = S.staffLines(clef, 20, STAFF_END) + sig +
      `<line x1="${STAFF_END}" x2="${STAFF_END}" y1="${staffTop}" y2="${staffBottom}" stroke="#333" stroke-width="1.4"/>`;
    for (let b = 1; b < 4; b++) g += barLine(data.pageLeft + b * barW);
    // Small ticks above the staff where each beat falls.
    for (let t = 0; t < LINE; t++) {
      const x = pageCursorX(L, t, anchors).toFixed(1);
      g += `<line x1="${x}" x2="${x}" y1="${staffTop - 16}" y2="${staffTop - 9}" stroke="#1cb0f6" stroke-width="${t % 4 ? 1 : 2}" opacity=".6"/>`;
    }
    for (const e of events) {
      if (!e.note) continue;
      const y = S.noteY(clef, e.note.step);
      // How long the key was held, as a bar through the note.
      if (e.pressBeat != null) {
        const x0 = pageCursorX(L, e.pressBeat - L * LINE, anchors);
        const x1 = pageCursorX(L, Math.min(LINE, (e.releaseBeat ?? data.end) - L * LINE), anchors);
        g += `<rect x="${x0}" y="${y - 5}" width="${Math.max(4, x1 - x0)}" height="10" rx="5" fill="${e.result === 'hit' ? '#58cc02' : '#ff9600'}" opacity=".3"/>`;
      }
      if (Number.isFinite(e.errMs)) {
        const ms = Math.round(e.errMs);
        g += `<text x="${e.x}" y="${staffBottom + 30}" text-anchor="middle" class="ms ${Math.abs(ms) <= GREEN_MS ? 'ok' : 'off'}">${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(ms)}</text>`;
      }
    }
    // Your presses on this line.
    for (const p of data.presses) {
      if (Math.floor(Math.max(0, p.beat) / LINE) !== L) continue;
      const step = stepOfMidi(p.midi, level);
      if (step == null) continue;
      const y = S.noteY(clef, step);
      const x = pageCursorX(L, p.beat - L * LINE, anchors);
      const right = events.some((e) => e.note && e.note.midi === p.midi && e.pressBeat === p.beat);
      const color = right ? '#1cb0f6' : '#d0675f';
      const x1 = pageCursorX(L, Math.min(LINE, (p.up ?? data.end) - L * LINE), anchors);
      g += `<line x1="${x}" x2="${Math.max(x, x1)}" y1="${y}" y2="${y}" stroke="${color}" stroke-width="2" opacity=".7"/>` +
        `<circle cx="${x}" cy="${y}" r="3.6" fill="${color}"/>`;
      // A wrong key says which key it was.
      if (!right) g += `<text x="${x}" y="${y - 7}" text-anchor="middle" class="wrongName">${noteLabel(makeNote(step, makeNote(step).midi === p.midi ? 0 : p.midi - makeNote(step).midi))}</text>`;
    }
    html += `<g transform="translate(0 ${k * vh})">${g}<g class="sysNotes" data-k="${k}"></g></g>`;
    groups.push(events);
  });
  html += `<g id="rvCursor" display="none"><line x1="0" x2="0" y1="${staffTop - 18}" y2="${staffBottom + 18}" stroke="#1cb0f6" stroke-width="2"/></g>`;
  svg.innerHTML = html;
  groups.forEach((events, k) => {
    const sys = svg.querySelector(`.sysNotes[data-k="${k}"]`);
    for (const gEl of drawEvents(events, (e) => e.x)) {
      const e = events.find((ev) => ev.el === gEl);
      if (e?.result) gEl.style.color = COLORS[e.result];
      sys.appendChild(gEl);
    }
  });
  run = prevRun;
  review = { data, anchors, lines, vh, raf: 0, playing: false };
}

// Replay the round, through the piano if it's connected, with the keys lighting up on the
// keyboard and the cursor moving along. which: 'mine' plays your presses as you played
// them; 'correct' plays the music as written. Options: a click on each beat, half speed.
export function playReview({ which = 'mine', clickOn = true, half = false } = {}) {
  if (!review) return;
  stopPlayback();
  const { data, anchors, lines, vh } = review;
  const spb = data.spb * (half ? 2 : 1);
  const startBeat = -1;
  const t0 = performance.now() + 300 - startBeat * spb;
  const at = (beat) => t0 + beat * spb;
  const piano = hasOutput();
  const queue = [];
  if (which === 'mine') for (const p of data.presses) queue.push({ beat: p.beat, kind: 'press', p });
  else for (const ev of lines) for (const e of ev) if (e.note) queue.push({ beat: e.beat, kind: 'note', e });
  const lastBeat = Math.min(data.end, lines.length * LINE + Math.floor(lines[0][0].beat / LINE) * LINE);
  if (clickOn) for (let b = 0; b <= Math.floor(lastBeat); b++) queue.push({ beat: b, kind: 'click' });
  queue.sort((a, b) => a.beat - b.beat);
  let qi = 0;
  const cursor = $('reviewStaff').querySelector('#rvCursor');
  cursor.removeAttribute('display');
  const firstL = Math.floor(lines[0][0].beat / LINE);
  const wrap = $('reviewWrap');
  review.playing = true;
  const step = () => {
    if (!review?.playing) return;
    const now = performance.now();
    const pos = (now - t0) / spb;
    while (qi < queue.length && at(queue[qi].beat) <= now + (piano ? 25 : 200)) {
      const q = queue[qi++];
      const when = at(q.beat);
      if (when < now - 60) continue;
      if (q.kind === 'click') click(when, q.beat % 4 === 0);
      else if (q.kind === 'note') {
        const dur = Math.max(80, q.e.dur * spb * 0.92);
        if (piano) sendNote(q.e.note.midi, { velocity: 70, atMs: when, durMs: dur });
        else chord(when, [q.e.note.midi], dur);
        setTimeout(() => flashKey(q.e.note.midi, 'right'), Math.max(0, when - now));
      }
      else {
        const dur = Math.max(80, ((q.p.up ?? q.p.beat + 0.5) - q.p.beat) * spb);
        if (piano) sendNote(q.p.midi, { velocity: 70, atMs: when, durMs: dur });
        else chord(when, [q.p.midi], dur);
        const right = lines.some((ev) => ev.some((e) => e.note && e.note.midi === q.p.midi && e.pressBeat === q.p.beat));
        setTimeout(() => flashKey(q.p.midi, right ? 'right' : 'wrong'), Math.max(0, when - now));
      }
    }
    const L = Math.max(firstL, Math.floor(Math.max(0, pos) / LINE));
    const k = L - firstL;
    if (k >= lines.length || pos > lastBeat + 1) { stopPlayback(); return; }
    const x = pageCursorX(L, pos - L * LINE, anchors);
    cursor.setAttribute('transform', `translate(${x} ${k * vh})`);
    // Keep the line being played in view.
    const svgEl = $('reviewStaff');
    const lineH = svgEl.clientHeight / lines.length;
    const want = k * lineH - 20;
    if (Math.abs(wrap.scrollTop - want) > lineH * 0.6) wrap.scrollTop = want;
    review.raf = requestAnimationFrame(step);
  };
  review.raf = requestAnimationFrame(step);
  return true;
}

export function stopPlayback() {
  if (!review) return;
  review.playing = false;
  cancelAnimationFrame(review.raf);
  $('reviewStaff').querySelector('#rvCursor')?.setAttribute('display', 'none');
  review.onStop?.();
}

export function stopReview() {
  stopPlayback();
  review = null;
}

export const onReviewStop = (fn) => { if (review) review.onStop = fn; };
export const reviewPlaying = () => !!review?.playing;
