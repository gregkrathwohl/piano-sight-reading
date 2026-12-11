// Timing check: the metronome clicks, and you play middle C (any key works) on every beat,
// as close to the click as you can. No reading and no other notes, so the result shows how
// your timing lines up with the click itself, plus how the piano's timestamps behave.

import { $ } from './ui.js?v=dev';
import { click } from './ui.js?v=dev';
import { pianoClick, hasOutput, prepareClick, midiTimingStats, resetMidiTimingStats } from './midi.js?v=dev';

const BPM = 80;
const COUNT_IN = 4;
const BEATS = 16;

let check = null;

// clickMode: 'tablet', 'piano', 'both' or 'off'. onDone(result) runs when the last beat has passed.
export function startCheck(clickMode, onDone) {
  stopCheck();
  resetMidiTimingStats();
  const spb = 60000 / BPM;
  const piano = (clickMode === 'piano' || clickMode === 'both') && hasOutput();
  const tablet = clickMode === 'tablet' || clickMode === 'both' || (!piano && clickMode !== 'off');
  if (piano) prepareClick();
  check = {
    spb, piano, tablet, onDone, clickMode,
    startMs: performance.now() + 1200 + COUNT_IN * spb, // beat 0 is the first measured beat
    lastPiano: -COUNT_IN - 1,
    lastTablet: -COUNT_IN - 1,
    presses: new Map(), // beat -> offset in ms
    extra: 0,
    shown: null,
  };
  $('checkResult').classList.add('hidden');
  $('checkBeat').classList.remove('hidden');
  check.raf = requestAnimationFrame(tick);
}

export function stopCheck() {
  if (check) cancelAnimationFrame(check.raf);
  check = null;
}

export const checkRunning = () => !!check;

function tick() {
  const c = check;
  if (!c) return;
  const now = performance.now();
  const pos = (now - c.startMs) / c.spb;
  const last = BEATS - 1;
  const due = (b, ahead) => b <= last && c.startMs + b * c.spb <= now + ahead;
  // Same timing as a round: piano clicks sent just in time, tablet clicks a little ahead.
  while (c.piano && due(c.lastPiano + 1, 25)) {
    const b = ++c.lastPiano;
    pianoClick(c.startMs + b * c.spb, ((b % 4) + 4) % 4 === 0);
  }
  while (c.tablet && due(c.lastTablet + 1, 300)) {
    const b = ++c.lastTablet;
    click(c.startMs + b * c.spb, ((b % 4) + 4) % 4 === 0);
  }

  // The beat number, shown exactly on the beat: count-in "get ready", then 1-16.
  const b = Math.floor(pos);
  const label = pos < -COUNT_IN ? '…' : b < 0 ? `${b + COUNT_IN + 1}` : b <= last ? `${b + 1}` : '';
  if (label !== c.shown) {
    c.shown = label;
    $('checkBeat').textContent = label;
    $('checkBeat').classList.toggle('countIn', b < 0);
  }
  $('checkHint').textContent = b < 0 ? 'Get ready: play on the next beat after the count' : b <= last ? 'Play middle C on every click' : '';

  if (pos > last + 0.6) return finish();
  c.raf = requestAnimationFrame(tick);
}

// A key press: matched to the nearest beat. Only the first press per beat counts.
export function checkNote(midi, timeMs) {
  const c = check;
  if (!c) return;
  const pos = (timeMs - c.startMs) / c.spb;
  const b = Math.round(pos);
  if (b < 0 || b >= BEATS || c.presses.has(b)) {
    if (pos > -0.5) c.extra++;
    return;
  }
  c.presses.set(b, Math.round((pos - b) * c.spb));
}

function finish() {
  const c = check;
  stopCheck();
  const offsets = [...c.presses.entries()].sort((a, b) => a[0] - b[0]).map(([, ms]) => ms);
  const n = offsets.length;
  const mean = n ? offsets.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n ? Math.sqrt(offsets.reduce((a, b) => a + (b - mean) ** 2, 0) / n) : 0;
  const result = {
    kind: 'timing check',
    bpm: BPM,
    clickMode: c.clickMode,
    clicks: { piano: c.piano, tablet: c.tablet },
    beatsPlayed: n,
    missedBeats: BEATS - n,
    extraPresses: c.extra,
    avgOffsetMs: Math.round(mean),
    spreadMs: Math.round(sd),
    offsetsMs: offsets,
    midi: midiTimingStats(),
  };
  $('checkBeat').classList.add('hidden');
  $('checkHint').textContent = '';
  const r = $('checkResult');
  r.classList.remove('hidden');
  const way = mean < 0 ? 'early' : 'late';
  const m = result.midi;
  $('checkSummary').innerHTML = n < 4
    ? 'Not enough beats played to measure. Try again?'
    : `<b>${Math.abs(result.avgOffsetMs)} ms ${way}</b> on average, give or take <b>${result.spreadMs} ms</b>` +
      `<small>${n} of ${BEATS} beats · click: ${c.piano && c.tablet ? 'piano and tablet' : c.piano ? 'piano' : 'tablet'}` +
      (m ? ` · piano timestamps ${m.medianLagMs} ms behind, ${m.ignored} of ${m.presses} ignored` : ' · on-screen keys') +
      `</small>`;
  $('checkNotes').textContent = offsets.map((ms) => (ms > 0 ? `+${ms}` : `${ms}`)).join('  ');
  c.onDone(result);
}
