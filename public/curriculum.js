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
  E: { name: 'E major', tonic: 'E', count: 4 },
  Ab: { name: 'A♭ major', tonic: 'A', count: -4 },
  B: { name: 'B major', tonic: 'B', count: 5 },
  Db: { name: 'D♭ major', tonic: 'D', count: -5 },
  Gb: { name: 'G♭ major', tonic: 'G', count: -6 },
  // Minor keys (natural minor): same key signature as the major key three half steps up.
  Am: { name: 'A minor', tonic: 'A', count: 0, minor: true },
  Em: { name: 'E minor', tonic: 'E', count: 1, minor: true },
  Dm: { name: 'D minor', tonic: 'D', count: -1, minor: true },
  Bm: { name: 'B minor', tonic: 'B', count: 2, minor: true },
  Gm: { name: 'G minor', tonic: 'G', count: -2, minor: true },
  Fsm: { name: 'F♯ minor', tonic: 'F', count: 3, minor: true },
  Cm: { name: 'C minor', tonic: 'C', count: -3, minor: true },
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

// Rhythm patterns for one 4/4 bar. q quarter, h half, w whole, e eighth (ee: a beamed pair),
// ttt three triplet eighths, ssss four beamed sixteenths, dh dotted half, dq dotted quarter, r quarter rest, hr half rest.
export const RHYTHMS = {
  quarters: ['q q q q'],
  halves: ['h q q', 'q q h', 'h h', 'q h q'],
  rests: ['q q q r', 'q r q q', 'h q r', 'q q r q', 'h hr'],
  eighths: ['ee q q q', 'q ee q q', 'q q ee q', 'ee ee q q', 'q q ee ee', 'ee q h', 'h ee q'],
  dottedHalf: ['dh q', 'q dh'],
  dottedQuarter: ['dq e q q', 'q dq e q', 'dq e h', 'h dq e'],
  syncopation: ['e q e q q', 'q e q e q', 'e q e h', 'q q e q e'],
  triplets: ['ttt q q q', 'q ttt q q', 'q q ttt q', 'h ttt q', 'ttt ttt h', 'q ttt h'],
  sixteenths: ['ssss q q q', 'q ssss q q', 'q q ssss q', 'h ssss q', 'ssss ssss h', 'q ee ssss q'],
};
// Last bar of a line: the final note is held, so the phrase feels finished.
export const CADENCES = {
  quarters: ['q q q q'],
  halves: ['q q h', 'h h', 'w'],
  dotted: ['dh q'],
};

// How each level is built. Ranges are scale degrees from the tonic (0 = tonic, 4 = the fifth note).
// leap: biggest jump in steps. rhythm: pattern sets in use. tip: shown on the level's intro card.
const Q = ['quarters'];
const QH = ['quarters', 'halves'];
const BASIC = ['quarters', 'halves', 'eighths', 'rests'];
const ALL = ['quarters', 'halves', 'rests', 'eighths', 'dottedHalf', 'dottedQuarter'];
const lv = (range, leap, rhythm, bpm, title, tip) => ({ range, leap, rhythm, bpm, title, tip });
// busy: how many notes a bar should have on average (the last bar of each line aside).
// Without it, a level aims for the average of its rhythms, so rounds don't swing from
// all half notes to all eighths. Reviews aim higher: mostly eighths and faster.
const busy = (st, notesPerBar) => ({ ...st, busy: notesPerBar });
// A tune level: the same notes and rhythms as the level before it, but the lines come
// from real tunes (seeds.js) instead of being made up note by note.
const tune = (st, title) => ({ ...st, title, tune: true, tip: 'tune' });

// Part 1: the key of C, one new thing at a time.
const C_LESSONS = [
  lv([0, 2], 1, Q, 60, 'Three notes', 'three'),
  lv([0, 3], 1, Q, 60, 'Four notes'),
  lv([0, 4], 1, Q, 65, 'Five-finger position', 'five'),
  lv([0, 4], 2, Q, 65, 'Skips', 'skip'),
  lv([0, 4], 2, QH, 65, 'Half notes', 'half'),
  lv([0, 4], 3, QH, 70, 'Bigger skips'),
  lv([0, 4], 2, ['quarters', 'halves', 'rests'], 70, 'Rests', 'rest'),
  lv([0, 4], 3, ['quarters', 'halves', 'rests'], 75, 'Five notes, all together'),
  lv([0, 5], 2, QH, 70, 'Six notes', 'move'),
  lv([0, 6], 2, QH, 70, 'Seven notes'),
  lv([0, 7], 2, QH, 70, 'The whole octave', 'octave'),
  lv([0, 7], 3, ['quarters', 'halves', 'rests'], 75, 'Octave with skips'),
  lv([0, 7], 4, ['quarters', 'halves', 'rests'], 75, 'Octave with leaps'),
  lv([0, 4], 2, ['quarters', 'eighths'], 65, 'Eighth notes', 'eighth'),
  lv([0, 4], 2, ['quarters', 'halves', 'eighths'], 70, 'Eighths and halves'),
  lv([0, 7], 2, ['quarters', 'halves', 'eighths'], 70, 'Eighths across the octave'),
  lv([0, 4], 2, ['quarters', 'halves', 'dottedHalf'], 70, 'Dotted half notes', 'dottedHalf'),
  lv([0, 4], 2, ['quarters', 'halves', 'dottedQuarter'], 65, 'Dotted quarter notes', 'dotted'),
  lv([0, 7], 3, ALL, 70, 'All the rhythms'),
  lv([-3, 4], 2, QH, 70, 'Below the tonic', 'below'),
  lv([-3, 7], 3, BASIC, 75, 'Low to high'),
  busy(lv([-3, 7], 4, ALL, 75, 'C major review'), 4.4),
];

// Scale degree (0 = tonic, 0–6) of the key's newest sharp or flat, or null for no accidentals.
function newestAccidentalDegree(key) {
  const k = KEYS[key];
  if (!k.count) return null;
  const letter = (k.count > 0 ? SHARP_ORDER : FLAT_ORDER)[Math.abs(k.count) - 1];
  return (LETTERS.indexOf(letter) - LETTERS.indexOf(k.tonic) + 7) % 7;
}

// Each new key replays the path through C, faster: five notes (always including the
// key's new sharp or flat), then skips, rests, the octave, rhythms and range, with a
// scale-run level and an arpeggio level mixed in. extras: skills learned so far (sixteenths,
// syncopation, triplets), which come back in the key's last two levels.
const keyLessons = (key, extras = []) => {
  const name = KEYS[key].name;
  const deg = newestAccidentalDegree(key);
  // Five notes from the tonic, stretched by one note if the new sharp or flat sits just outside.
  const first = deg === 6 ? [-1, 4] : deg === 5 ? [0, 5] : [0, 4];
  const R = ['quarters', 'halves', 'rests'];
  return [
    lv(first, 2, QH, 65, `${name}: first notes`, 'key'),
    lv(first, 3, R, 70, `${name}: skips and rests`),
    { ...lv([0, 7], 1, ['quarters', 'eighths'], 70, `${name}: scale runs`), style: 'scale' },
    lv([0, 7], 3, R, 70, `${name}: the octave`),
    lv([0, 7], 2, ['quarters', 'halves', 'eighths'], 70, `${name}: eighth notes`),
    { ...lv([-3, 7], 4, ['quarters', 'halves', 'eighths'], 70, `${name}: arpeggios`), style: 'arpeggio', tip: 'arpeggio' },
    lv([0, 7], 3, ALL, 75, `${name}: dotted rhythms`),
    busy(lv([-3, 7], 4, [...ALL, ...extras], 75, `${name}: low to high`), 4),
    busy(lv([-3, 7], 4, [...ALL, ...extras], 80, `${name} review`), 4.6),
  ].map((st) => ({ ...st, key }));
};

// After a key's review: a few levels of real tunes with everything learned in that key.
// Nothing new to learn here, just music; they're optional (the next key opens without them).
const tuneSet = (key, extras = []) => {
  const name = KEYS[key].name;
  return [
    tune(lv([0, 7], 3, ALL, 70), `${name} tunes: easy pace`),
    tune(lv([-3, 7], 4, [...ALL, ...extras], 75), `${name} tunes: full range`),
    tune(lv([-3, 7], 4, [...ALL, ...extras], 80), `${name} tunes: up to speed`),
  ].map((st) => ({ ...st, key }));
};

// Finger drills: not sight reading. The same written-out lines every round (they loop),
// so your fingers learn the run and your eyes can rest. Each line is 4 bars in the
// tune notation of tunes.js (scale degrees from the tonic; s = sixteenth, dh = dotted half).
// Drills are optional, like tune levels: they never block the way on.
const x4 = (bar) => [bar, bar, bar, bar].join(' | ');
const run = (from, dir = 1) => [0, 1, 2, 3].map((k) => `${from + dir * k}s`).join(' ');
const drill = (range, bpm, title, lines) => ({ range, leap: 1, rhythm: ['quarters', 'sixteenths'], bpm, title, drill: lines, tip: 'drill' });
const DRILLS = {
  five: drill([0, 4], 60, 'Drill: five-finger run', [
    x4(`${run(0)} 4dh`), // C D E F, hold G
    x4(`${run(4, -1)} 0dh`), // G F E D, hold C
  ]),
  upBack: drill([0, 4], 60, 'Drill: up and back', [
    x4(`${run(0)} ${run(4, -1)} 0h`), // C D E F G F E D, hold C
    x4(`${run(4, -1)} ${run(0)} 4h`), // G F E D C D E F, hold G
  ]),
  shift: drill([0, 8], 60, 'Drill: move your hand up', [
    [`${run(0)} 4dh`, `${run(4)} 8dh`, `${run(0)} 4dh`, `${run(4)} 8dh`].join(' | '), // C–G, then G–D
    [`${run(8, -1)} 4dh`, `${run(4, -1)} 0dh`, `${run(8, -1)} 4dh`, `${run(4, -1)} 0dh`].join(' | '),
  ]),
  ladder: drill([0, 7], 60, 'Drill: up the scale', [
    [0, 1, 2, 3].map((d) => `${run(d)} ${d + 4}dh`).join(' | '), // C–G, D–A, E–B, F–C
    [7, 6, 5, 4].map((d) => `${run(d, -1)} ${d - 4}dh`).join(' | '), // C–F, B–E, A–D, G–C
  ]),
  long: drill([0, 8], 60, 'Drill: long runs', [
    [1, 2, 3].map(() => `${run(0)} ${run(4, -1)} ${run(0)} 4q`).concat(`${run(4, -1)} 0dh`).join(' | '),
    [1, 2, 3].map(() => `${run(4)} ${run(8, -1)} ${run(4)} 8q`).concat(`${run(8, -1)} 4dh`).join(' | '),
  ]),
  chord: drill([0, 7], 60, 'Drill: broken chord', [
    x4('0s 2s 4s 2s 0dh'), // C E G E, hold C
    ['0s 2s 4s 7s 7dh', '7s 4s 2s 0s 0dh', '0s 2s 4s 7s 7dh', '7s 4s 2s 0s 0dh'].join(' | '), // up to the octave and back
  ]),
  chords: {
    ...drill([-1, 7], 60, 'Drill: arpeggios through the chords', [
      ['0s 2s 4s 2s 0dh', '0s 3s 5s 3s 0dh', '-1s 1s 4s 1s -1dh', '0s 2s 4s 2s 0dh'].join(' | '), // C, F, G, C
      ['0s 2s 4s 7s 4dh', '0s 3s 5s 7s 5dh', '-1s 1s 4s 6s 4dh', '0s 2s 4s 7s 0dh'].join(' | '),
    ]),
    // The usual chord fingerings, which the automatic fingering doesn't find on its own.
    fingers: {
      right: ['1 3 5 3 1  1 3 5 3 1  1 2 5 2 1  1 3 5 3 1', '1 2 3 5 3  1 2 3 5 3  1 2 3 5 3  1 2 3 5 1'],
      left: ['5 3 1 3 5  5 2 1 2 5  5 3 1 3 5  5 3 1 3 5', '5 4 2 1 2  5 3 2 1 2  5 4 2 1 2  5 4 2 1 5'],
    },
  },
};

// New skills, learned back in C, between the keys. The sixteenth levels take turns:
// a couple of drills, then sight reading with what they drilled.
const SIXTEENTHS = [
  DRILLS.five,
  DRILLS.upBack,
  lv([0, 4], 2, ['quarters', 'sixteenths'], 60, 'Sixteenth notes', 'sixteenth'),
  DRILLS.shift,
  DRILLS.ladder,
  DRILLS.long,
  lv([0, 7], 2, ['quarters', 'halves', 'eighths', 'sixteenths'], 65, 'Sixteenth runs'),
  DRILLS.chord,
  DRILLS.chords,
  lv([-3, 7], 3, [...ALL, 'sixteenths'], 70, 'Runs and rhythms'),
];
const TRIPLETS = [
  lv([0, 4], 2, ['quarters', 'triplets'], 60, 'Triplets', 'triplet'),
  lv([0, 7], 2, ['quarters', 'halves', 'eighths', 'triplets'], 65, 'Triplets and eighths', 'tripletVsEighth'),
  lv([-3, 7], 3, [...ALL, 'triplets'], 70, 'Triplets in the mix'),
];
const SCALES = [
  lv([0, 7], 1, ['quarters', 'eighths'], 70, 'Scale runs', 'scale'),
  lv([-3, 9], 1, ['quarters', 'eighths', 'sixteenths'], 70, 'Long scale runs'),
];
const RANGE = [
  lv([4, 12], 3, ['quarters', 'halves', 'eighths'], 70, 'Up high', 'high'),
  lv([-3, 11], 4, BASIC, 75, 'Big range'),
  lv([0, 7], 7, QH, 70, 'Octave jumps', 'leaps'),
];
const SYNCOPATION = [
  lv([0, 4], 2, ['quarters', 'eighths', 'syncopation'], 65, 'Off the beat', 'sync'),
  lv([0, 7], 3, ['quarters', 'halves', 'eighths', 'syncopation'], 70, 'Syncopation across the octave'),
  busy(lv([-3, 7], 4, [...ALL, 'syncopation', 'sixteenths'], 80, 'Everything in C, faster'), 4.6),
];

const MASTERY_KEYS = ['C', 'Am', 'G', 'Em', 'F', 'Dm', 'D', 'Bm', 'Bb', 'Gm', 'A', 'Fsm', 'Eb', 'Cm', 'E', 'Ab'];
const EVERYTHING = [...ALL, 'syncopation', 'sixteenths', 'triplets'];

// Keys and new skills take turns: a couple of keys, then something new to learn
// (back in an easy key), then a couple more keys.
// Every stage belongs to a unit, shown as a section heading on the all-levels screen.
const unit = (name, stages) => stages.map((st) => ({ ...st, unit: name }));
const keyUnit = (key, extras) => [
  ...unit(KEYS[key].name, keyLessons(key, extras)),
  ...unit(`Tunes in ${KEYS[key].name}`, tuneSet(key, extras)),
];
const S16 = ['sixteenths'];
const S16S = ['sixteenths', 'syncopation'];
const S16ST = ['sixteenths', 'syncopation', 'triplets'];

// Units before the keys: the path through C, then tunes in C.
const C_UNITS = [
  ...unit('First notes', C_LESSONS.slice(0, 8)),
  ...unit('The octave', C_LESSONS.slice(8, 13)),
  ...unit('Rhythm', C_LESSONS.slice(13, 19)),
  ...unit('Low and high', C_LESSONS.slice(19)),
  ...unit('Tunes in C major', tuneSet('C')),
];
const STAGES = [
  ...C_UNITS,
  ...keyUnit('G'), ...keyUnit('F'),
  ...unit('Sixteenth notes', SIXTEENTHS),
  ...keyUnit('Am', S16),
  ...unit('Range', RANGE),
  ...keyUnit('D', S16), ...keyUnit('Bb', S16),
  ...unit('Syncopation', SYNCOPATION),
  ...keyUnit('Em', S16S), ...keyUnit('Dm', S16S),
  ...unit('Triplets', TRIPLETS),
  ...keyUnit('A', S16ST), ...keyUnit('Eb', S16ST),
  ...unit('Scales', SCALES),
  ...keyUnit('Bm', S16ST), ...keyUnit('Gm', S16ST),
  ...keyUnit('E', S16ST), ...keyUnit('Ab', S16ST),
  ...keyUnit('Fsm', S16ST), ...keyUnit('Cm', S16ST),
];
// The lessons, then two rounds of every key with everything.
export const MAX_LEVEL = STAGES.length + 2 * MASTERY_KEYS.length;

// Saved progress from before the keys got longer (each key was 5 levels). Old level n
// maps to the matching place in the new path: same unit, same share of the way through it.
const OLD_UNITS = [
  ['G major', 5], ['F major', 5], ['Sixteenth notes', 3], ['A minor', 5], ['Range', 3], ['D major', 5], ['B♭ major', 5],
  ['Syncopation', 3], ['E minor', 5], ['D minor', 5], ['Triplets', 3], ['A major', 5], ['E♭ major', 5], ['Scales', 2],
  ['B minor', 5], ['G minor', 5], ['E major', 5], ['A♭ major', 5], ['F♯ minor', 5], ['C minor', 5],
];
// The layouts below (V3 to V5) are from before the drill levels; migrateLevelV6 adds them.
const V5_STAGES = STAGES.filter((st) => !st.drill);
// V3 numbers count the levels without the tune levels (added later; see migrateLevelV4).
const V3_STAGES = V5_STAGES.filter((st) => !st.tune);
const V3_C = C_UNITS.filter((st) => !st.tune).length;
const OLD_LESSONS = V3_C + OLD_UNITS.reduce((a, [, c]) => a + c, 0);
export function migrateLevelV3(n) {
  if (n <= V3_C) return n;
  if (n > OLD_LESSONS) return Math.min(V3_STAGES.length + 2 * MASTERY_KEYS.length, V3_STAGES.length + (n - OLD_LESSONS));
  let k = n - V3_C - 1;
  for (const [name, count] of OLD_UNITS) {
    if (k < count) {
      const start = V3_STAGES.findIndex((st) => st.unit === name);
      const size = V3_STAGES.filter((st) => st.unit === name).length;
      // The last old level maps to the last new one; earlier ones spread in between.
      return start + 1 + (count === 1 ? 0 : Math.round((k * (size - 1)) / (count - 1)));
    }
    k -= count;
  }
  return n;
}

// Tune levels were slotted in between existing levels. Level n from before them moves to
// where that same level is now (via the V4 layout, then migrateLevelV5).
const V4_STAGE_COUNT = V4_LAYOUT().length;
const V3_TO_V4 = V4_LAYOUT().map((st, i) => (st.tune ? 0 : i + 1)).filter(Boolean);
export function migrateLevelV4(n) {
  if (n <= V3_TO_V4.length) return V3_TO_V4[n - 1];
  return n + (V4_STAGE_COUNT - V3_TO_V4.length);
}

// The V4 layout: one tune level inside each key (before "low to high"), and two in C
// (after the octave and after the rhythms). Each listed as unit|title, or tune|key.
function V4_LAYOUT() {
  const ids = [];
  for (const st of V5_STAGES) {
    if (st.tune) continue;
    // (The mastery levels after these are numbered on from the end.)
    if (st.title === 'Octave with leaps' || st.title === 'All the rhythms') { ids.push({ id: `${st.unit}|${st.title}` }, { tune: 'C' }); continue; }
    if (st.key && st.title === `${KEYS[st.key].name}: low to high`) ids.push({ tune: st.key });
    ids.push({ id: `${st.unit}|${st.title}` });
  }
  return ids;
}
// Tune levels moved to a set at the end of each key. Level n from the V4 layout moves to
// where that same level is now; an old tune level moves to the first of its key's tunes.
const V5_INDEX = new Map(V5_STAGES.map((st, i) => [st.tune ? `tune|${st.key}` : `${st.unit}|${st.title}`, i + 1]).reverse());
export function migrateLevelV5(n) {
  const old = V4_LAYOUT();
  if (n > old.length) return n - old.length + V5_STAGES.length;
  const st = old[n - 1];
  return V5_INDEX.get(st.tune ? `tune|${st.tune}` : st.id) ?? n;
}
// Drill levels were slotted into the sixteenth-note unit. Level n from before them moves
// to where that same level is now; the drills start with no stars.
const V5_TO_V6 = STAGES.map((st, i) => (st.drill ? 0 : i + 1)).filter(Boolean);
export function migrateLevelV6(n) {
  if (n <= V5_TO_V6.length) return V5_TO_V6[n - 1];
  return Math.min(MAX_LEVEL, n + (STAGES.length - V5_TO_V6.length));
}
export const isTuneLevel = (n) => n <= STAGES.length && !!STAGES[n - 1].tune;
export const isDrillLevel = (n) => n <= STAGES.length && !!STAGES[n - 1].drill;
// The nearest level before n that isn't a tune or a drill (those don't block the way on).
export function prevCoreLevel(n) {
  let k = n - 1;
  while (k >= 1 && (isTuneLevel(k) || isDrillLevel(k))) k--;
  return k;
}

const TIPS = {
  three: 'Put your thumb on the first note and keep one finger on each key. Play one note on each click, and keep going even if you miss one.',
  five: 'Five-finger position: thumb on the tonic, one finger per key. Your hand never has to move, so keep your eyes on the music.',
  skip: 'A skip jumps over one key: line to line, or space to space, on the staff. Read the distance between notes instead of naming each one.',
  half: 'A half note (open, with a stem) lasts two clicks. Play it, then keep holding the key through the next click. A green bar shows how long you held.',
  rest: 'A rest is a beat of silence. Lift your hand, keep counting, and come back in on time.',
  move: 'More notes than fingers. The small numbers show one good fingering: watch for the thumb tucking under, or a finger crossing over, so your hand moves without looking.',
  octave: 'Eight notes, tonic to tonic. Crossing the thumb under (going up) and a finger over (coming down) is how you cover the octave smoothly.',
  eighth: 'Eighth notes come in pairs joined by a beam: two notes per click. Count "1 + 2 +" and play on both the number and the "+".',
  dottedHalf: 'A dot adds half the length. A dotted half note lasts three clicks: play on 1 and hold through 2 and 3.',
  dotted: 'A dotted quarter lasts one and a half clicks, so the eighth note after it lands on the "+". Count it out: "1 + 2 +", playing on 1 and the "+" of 2.',
  below: 'Now the melody can dip below the tonic. Start with your hand a little lower than usual, so there\'s room on both sides.',
  key: '',
  sixteenth: 'Sixteenth notes have two beams: four notes per click. They usually move in a run of steps, so let your fingers roll evenly. Count "1 e + a".',
  high: 'These notes sit high on the staff and above it. Count ledger lines up from the top line, and look for landmarks: the top line of the treble staff is F, of the bass staff is A.',
  leaps: 'Jumps of an octave or more. Look ahead to the next note and move your whole hand early, so you land on time.',
  triplet: 'Triplets: three notes squeezed evenly into one click, marked with a small 3. Count "1-trip-let, 2-trip-let" and keep them even, with no long-short.',
  tripletVsEighth: 'Now triplets and eighth notes both show up. Eighths split a click in two ("1 +"), triplets in three ("1-trip-let"). Check for the 3 before you play.',
  scale: 'Scale runs: long lines of steps, up and down the key. Use the fingering to keep going without running out of fingers: the thumb tucks under on the way up and a finger crosses over on the way down.',
  arpeggio: 'Arpeggios: the notes of a chord played one at a time, like 1-3-5 of the key. Your hand stretches over every other key, so read the shape: line-line-line or space-space-space on the staff.',
  tune: 'This level plays real tunes instead of lines made up note by note: phrases that ask and answer, and bars that come back. Look for the patterns. The second line often starts like the first, so once you\'ve read it, you know what\'s coming.',
  drill: 'A finger drill, not sight reading: the same notes every round, over and over. Learn the pattern, then let your eyes rest on the music and let your fingers run. Keep the four sixteenths even, like "1 e + a", and land right on the long note. If your hand slips off position, glance down at the held note to reset, then look back up.',
  sync: 'Syncopation: a note that starts on the "+" and holds across the beat. Keep counting "1 + 2 +" and feel where the beat is, even when you don\'t play on it.',
};

// What a new key means for your fingers.
function keyTip(key) {
  const k = KEYS[key];
  if (k.minor) {
    const rel = Object.values(KEYS).find((m) => !m.minor && m.count === k.count);
    const home = k.name.split(' ')[0];
    const sig = k.count === 0 ? 'no sharps or flats' : `the same key signature as ${rel.name}`;
    return `${k.name}: ${sig}, but now ${home} is home. Melodies circle around ${home} and end on it, which gives the darker, minor sound. ` +
      `We start again with a few notes around ${home}, then work back up through everything you learned in C.`;
  }
  const order = (k.count > 0 ? SHARP_ORDER : FLAT_ORDER).slice(0, Math.abs(k.count));
  const sign = k.count > 0 ? '♯' : '♭';
  const names = order.map((l) => l + sign);
  const list = names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return `${k.name} has ${list} in the key signature, right after the clef. Every ${order.join(', every ').replace(/, every ([^,]*)$/, ' and every $1')} you see is played as ${list}, in every octave. ` +
    `We start again with a few notes around ${k.name.split(' ')[0]}, including the new ${names[names.length - 1]}, then work back up through everything you learned in C, a little faster.`;
}

// The settings of level n, before they're turned into notes.
function stageFor(n) {
  if (n <= STAGES.length) return { key: 'C', ...STAGES[n - 1] };
  // After the lessons: every key with everything, a little faster each time around.
  const k = n - STAGES.length - 1;
  const round = Math.floor(k / MASTERY_KEYS.length);
  const key = MASTERY_KEYS[k % MASTERY_KEYS.length];
  return {
    key,
    range: round % 2 ? [-5, 10] : [-3, 9],
    leap: round % 2 ? 7 : 5,
    rhythm: EVERYTHING,
    busy: 4.6,
    bpm: Math.min(120, 80 + round * 5),
    title: `${KEYS[key].name}: ${round % 2 ? 'wide and fast' : 'everything'}`,
    unit: `Review, round ${round + 1}`,
  };
}

const RHYTHM_NAMES = {
  quarters: 'quarter notes', halves: 'half notes', rests: 'rests', eighths: 'eighth notes',
  dottedHalf: 'dotted halves', dottedQuarter: 'dotted quarters', syncopation: 'syncopation', sixteenths: 'sixteenth notes', triplets: 'triplets',
};
const ACC_SIGN = { 1: '♯', '-1': '♭', 0: '' };

// One line saying what level n adds to the level before it.
function whatsNew(n, st, tonicStep) {
  const name = (deg) => {
    const step = tonicStep + deg;
    const letter = ((step % 7) + 7) % 7;
    return LETTERS[letter] + ACC_SIGN[keyAccidentals(st.key)[letter]];
  };
  const list = (degs) => degs.map(name).join(', ').replace(/, ([^,]*)$/, ' and $1');
  if (n === 1) return `Notes ${list([0, 1, 2])}`;
  // Everything the earlier levels used.
  const seen = { keys: new Set(), rhythms: new Set(), leap: 0, bpm: 0, lo: 0, hi: 0 };
  for (let k = 1; k < n; k++) {
    const p = stageFor(k);
    if (p.drill) continue; // drills are optional, so they don't count as learned
    seen.keys.add(p.key);
    p.rhythm.forEach((r) => seen.rhythms.add(r));
    seen.leap = Math.max(seen.leap, p.leap);
    seen.bpm = Math.max(seen.bpm, p.bpm);
    if (p.key === st.key) {
      (seen.keyRhythms ??= new Set());
      p.rhythm.forEach((r) => seen.keyRhythms.add(r));
      seen.keyLeap = Math.max(seen.keyLeap ?? 0, p.leap);
      seen.lo = Math.min(seen.lo, p.range[0]);
      seen.hi = Math.max(seen.hi, p.range[1]);
    }
  }
  const news = [];
  if (!seen.keys.has(st.key)) {
    const c = KEYS[st.key].count;
    const accs = (c > 0 ? SHARP_ORDER : FLAT_ORDER).slice(0, Math.abs(c)).map((l) => l + ACC_SIGN[Math.sign(c)]);
    news.push(`New key: ${KEYS[st.key].name} (${accs.length ? accs.join(' ') : 'no sharps or flats'})`);
  } else {
    const up = [], down = [];
    for (let d = seen.hi + 1; d <= st.range[1]; d++) up.push(d);
    for (let d = st.range[0]; d < seen.lo; d++) down.push(d);
    if (up.length && down.length) news.push(`Wider range: ${name(st.range[0])} up to ${name(st.range[1])}`);
    else if (up.length) news.push(`New ${up.length > 1 ? 'notes' : 'note'}: ${list(up)} on top`);
    else if (down.length) news.push(`New ${down.length > 1 ? 'notes' : 'note'}: ${list(down)} below`);
  }
  const added = st.rhythm.filter((r) => !seen.rhythms.has(r)).map((r) => RHYTHM_NAMES[r]);
  if (added.length) news.push(`New: ${added.join(', ')}`);
  if (st.leap > seen.leap) news.push('Bigger jumps');
  if (!news.length && st.bpm > seen.bpm) news.push('Faster');
  // Nothing new overall: say what's new in this key.
  const inKey = KEYS[st.key].name;
  if (!news.length && seen.keyRhythms) {
    const fresh = st.rhythm.filter((r) => !seen.keyRhythms.has(r)).map((r) => RHYTHM_NAMES[r]);
    if (fresh.length) news.push(`Now with ${fresh.join(', ').replace(/, ([^,]*)$/, ' and $1')} in ${inKey}`);
    if (st.leap > seen.keyLeap) news.push(fresh.length ? 'bigger jumps' : `Bigger jumps in ${inKey}`);
  }
  if (!news.length) {
    const was = stageFor(n - 1);
    if (st.key !== was.key) news.push(`Back to ${KEYS[st.key].name}`);
    else if (st.range[1] - st.range[0] > was.range[1] - was.range[0]) news.push(`Now across ${st.range[1] - st.range[0] + 1} notes`);
  }
  if (st.tune) return 'Real tunes, with the notes and rhythms you know';
  if (st.drill) return 'Finger drill: the same sixteenth-note pattern every round';
  if (st.style === 'scale') news.unshift('Scale runs: long lines of steps');
  if (st.style === 'arpeggio') news.unshift('Arpeggios: the notes of each chord, one at a time');
  if (!news.length) news.push('Putting it together');
  return news.join(' · ');
}

// The bar rhythms a level picks from. Rests are good counting practice but get tiring,
// so a bar has a rest only about one time in five.
export function rhythmPatterns(sets) {
  const rests = sets.includes('rests') ? RHYTHMS.rests : [];
  const others = sets.filter((r) => r !== 'rests').flatMap((r) => RHYTHMS[r]);
  const copies = rests.length ? Math.max(1, Math.round((4 * rests.length) / others.length)) : 1;
  return [...Array(copies).fill(others).flat(), ...rests];
}

// Level n (1-based) on a path ('right' or 'left').
export function levelFor(path, n) {
  const st = stageFor(n);
  const left = path === 'left';
  const k = KEYS[st.key];
  // Right hand: tonic in octave 4. Left hand: tonic between C3 and F3, or G2 to B2, so it sits on the bass staff.
  const lowLetter = ['G', 'A', 'B'].includes(k.tonic);
  const tonicStep = stepOf(k.tonic + (left ? (lowLetter ? '2' : '3') : '4'));
  const cadence = st.rhythm.includes('dottedHalf') ? [...CADENCES.halves, ...CADENCES.dotted]
    : st.rhythm.includes('halves') ? CADENCES.halves : CADENCES.quarters;
  const span = st.range[1] - st.range[0];
  return {
    n,
    path,
    clef: left ? 'bass' : 'treble',
    key: st.key,
    keyName: k.name,
    minor: !!k.minor,
    keyAcc: keyAccidentals(st.key),
    tonicStep,
    lo: tonicStep + st.range[0],
    hi: tonicStep + st.range[1],
    leap: st.leap,
    patterns: rhythmPatterns(st.rhythm),
    busy: st.busy ?? null, // notes per bar to aim for (null: the average of the patterns)
    cadences: cadence,
    bpm: st.bpm,
    title: st.title,
    unit: st.unit,
    style: st.style || null, // 'scale' or 'arpeggio': the kind of melody
    tune: !!st.tune, // lines come from the seed tunes
    drill: st.drill || null, // a finger drill: these written-out lines, looped
    drillFingers: st.fingers?.[path] ?? null, // the drill's fingering, one string per line
    desc: whatsNew(n, st, tonicStep),
    tip: st.tip === 'key' ? keyTip(st.key) : st.tip ? TIPS[st.tip] : null,
    // A five-note range is played in one fixed position: thumb (right) or pinky (left) on the lowest note.
    fixedHand: span <= 4 ? { lo: tonicStep + st.range[0], side: path } : null,
  };
}
