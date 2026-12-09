// The level paths for Read ahead: one for the right hand (treble), one for the left (bass).
// Each level changes one thing at a time: more notes, then new rhythms, then new keys,
// then wider jumps and faster tempos. Past the hand-written list, levels keep going
// by cycling keys and raising the tempo.

import { stepOf, LETTERS } from './notes.js?v=dev';

// Keys: tonic letter and its sharps (+) or flats (-).
export const KEYS = {
  C: { name: 'C major', tonic: 'C', count: 0 },
  G: { name: 'G major', tonic: 'G', count: 1 },
  F: { name: 'F major', tonic: 'F', count: -1 },
  D: { name: 'D major', tonic: 'D', count: 2 },
  Bb: { name: 'B♭ major', tonic: 'B', count: -2 },
  A: { name: 'A major', tonic: 'A', count: 3 },
  Eb: { name: 'E♭ major', tonic: 'E', count: -3 },
};
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

// +1 / -1 / 0 for each letter index (0 = C) in a key.
export function keyAccidentals(key) {
  const acc = [0, 0, 0, 0, 0, 0, 0];
  const k = KEYS[key];
  const order = k.count > 0 ? SHARP_ORDER : FLAT_ORDER;
  for (let i = 0; i < Math.abs(k.count); i++) acc[LETTERS.indexOf(order[i])] = Math.sign(k.count);
  return acc;
}

// Rhythm patterns for one 4/4 bar. q quarter, h half, w whole, e eighth (always in beamed pairs: ee),
// dh dotted half, dq dotted quarter, r quarter rest, hr half rest.
export const RHYTHMS = {
  quarters: ['q q q q'],
  halves: ['h q q', 'q q h', 'h h', 'q h q'],
  rests: ['q q q r', 'q r q q', 'h q r', 'q q r q', 'h hr'],
  eighths: ['ee q q q', 'q ee q q', 'q q ee q', 'ee ee q q', 'q q ee ee', 'ee q h', 'h ee q'],
  dotted: ['dq e q q', 'dh q', 'q dq e q', 'dq e h', 'q dh'],
};
// Last bar of a line: the final note is held, so the phrase feels finished.
export const CADENCES = {
  quarters: ['q q q q'],
  halves: ['q q h', 'h h', 'w'],
  dotted: ['dh q'],
};

// Hand-written start of each path. Ranges are scale degrees from the tonic (0 = tonic, 4 = fifth note).
// leap: biggest jump in steps. rhythm: pattern sets in use. tip: shown when the level starts.
const STAGES = [
  { range: [0, 2], leap: 1, rhythm: ['quarters'], bpm: 50, title: 'Three notes', tip: 'three' },
  { range: [0, 3], leap: 1, rhythm: ['quarters'], bpm: 50, title: 'Four notes' },
  { range: [0, 4], leap: 1, rhythm: ['quarters'], bpm: 55, title: 'Five-finger position', tip: 'five' },
  { range: [0, 4], leap: 2, rhythm: ['quarters'], bpm: 55, title: 'Skips' },
  { range: [0, 4], leap: 2, rhythm: ['quarters', 'halves'], bpm: 60, title: 'Half notes', tip: 'half' },
  { range: [0, 4], leap: 3, rhythm: ['quarters', 'halves'], bpm: 60, title: 'Bigger skips' },
  { range: [0, 4], leap: 2, rhythm: ['quarters', 'halves', 'rests'], bpm: 60, title: 'Rests', tip: 'rest' },
  { range: [0, 5], leap: 2, rhythm: ['quarters', 'halves'], bpm: 60, title: 'Six notes', tip: 'move' },
  { range: [0, 6], leap: 2, rhythm: ['quarters', 'halves'], bpm: 60, title: 'Seven notes' },
  { range: [0, 7], leap: 2, rhythm: ['quarters', 'halves'], bpm: 60, title: 'Full octave' },
  { range: [0, 7], leap: 4, rhythm: ['quarters', 'halves', 'rests'], bpm: 65, title: 'Octave with leaps' },
  { range: [0, 4], leap: 2, rhythm: ['quarters', 'eighths'], bpm: 55, title: 'Eighth notes', tip: 'eighth' },
  { range: [0, 7], leap: 2, rhythm: ['quarters', 'halves', 'eighths'], bpm: 60, title: 'Eighths across the octave' },
  { range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'dotted'], bpm: 60, title: 'Dotted rhythms', tip: 'dotted' },
  { range: [-3, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths', 'rests'], bpm: 65, title: 'Below the tonic' },
  { key: 'G', range: [0, 4], leap: 2, rhythm: ['quarters', 'halves'], bpm: 60, title: 'G major', tip: 'key' },
  { key: 'G', range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths'], bpm: 60, title: 'G major octave' },
  { key: 'F', range: [0, 4], leap: 2, rhythm: ['quarters', 'halves'], bpm: 60, title: 'F major', tip: 'key' },
  { key: 'F', range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths', 'dotted'], bpm: 60, title: 'F major octave' },
  { range: [-3, 9], leap: 5, rhythm: ['quarters', 'halves', 'eighths', 'dotted', 'rests'], bpm: 70, title: 'Wide range' },
  { key: 'D', range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths'], bpm: 60, title: 'D major', tip: 'key' },
  { key: 'Bb', range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths'], bpm: 60, title: 'B♭ major', tip: 'key' },
  { key: 'A', range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths', 'dotted'], bpm: 60, title: 'A major', tip: 'key' },
  { key: 'Eb', range: [0, 7], leap: 3, rhythm: ['quarters', 'halves', 'eighths', 'dotted'], bpm: 60, title: 'E♭ major', tip: 'key' },
];
const ALL_RHYTHMS = ['quarters', 'halves', 'eighths', 'dotted', 'rests'];
const CYCLE = ['C', 'G', 'F', 'D', 'Bb', 'A', 'Eb'];
export const MAX_LEVEL = 100;

const TIPS = {
  three: 'Thumb on the first note, one finger per key. Play each note on a click.',
  five: 'Five-finger position: one finger per key, thumb on the tonic. Your hand never has to move.',
  half: 'A half note (open, with a stem) lasts two clicks. Play it, then hold through the next click.',
  rest: 'A rest means silence: don\'t play on that click. Keep counting.',
  move: 'More notes than fingers. The small numbers show one good fingering: watch for the thumb tucking under or a finger crossing over.',
  eighth: 'Eighth notes come in pairs joined by a beam: two notes per click. Count "1-and-2-and", playing on each.',
  dotted: 'A dot adds half the note\'s length. A dotted half lasts three clicks; a dotted quarter lasts one and a half, so its eighth lands on the "and".',
  key: 'The key signature after the clef applies to every note with that letter, in every octave. Watch for the black keys.',
};

// Level n (1-based) on a path ('right' or 'left').
export function levelFor(path, n) {
  let st;
  if (n <= STAGES.length) st = { key: 'C', ...STAGES[n - 1] };
  else {
    const k = n - STAGES.length - 1;
    st = {
      key: CYCLE[k % CYCLE.length],
      range: [-3, 9],
      leap: 5,
      rhythm: ALL_RHYTHMS,
      bpm: Math.min(120, 70 + Math.floor(k / CYCLE.length) * 6),
    };
    st.title = `${KEYS[st.key].name} at ${st.bpm} BPM`;
  }
  const left = path === 'left';
  const k = KEYS[st.key];
  // Right hand: tonic in octave 4. Left hand: tonic between C3 and F3, or G2 to B2, so it sits on the bass staff.
  const lowLetter = ['G', 'A', 'B'].includes(k.tonic);
  const tonicStep = stepOf(k.tonic + (left ? (lowLetter ? '2' : '3') : '4'));
  const cadence = st.rhythm.includes('dotted') ? [...CADENCES.halves, ...CADENCES.dotted]
    : st.rhythm.includes('halves') ? CADENCES.halves : CADENCES.quarters;
  const span = st.range[1] - st.range[0];
  return {
    n,
    path,
    clef: left ? 'bass' : 'treble',
    key: st.key,
    keyName: k.name,
    keyAcc: keyAccidentals(st.key),
    tonicStep,
    lo: tonicStep + st.range[0],
    hi: tonicStep + st.range[1],
    leap: st.leap,
    patterns: st.rhythm.flatMap((r) => RHYTHMS[r]),
    cadences: cadence,
    bpm: st.bpm,
    title: st.title,
    desc: `${k.name} · ${st.bpm} BPM`,
    tip: st.tip ? TIPS[st.tip] : span > 4 ? TIPS.move : null,
    // A five-note range is played in one fixed position: thumb (right) or pinky (left) on the lowest note.
    fixedHand: span <= 4 ? { lo: tonicStep + st.range[0], side: path } : null,
  };
}
