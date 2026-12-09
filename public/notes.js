// Note names, and the generators that pick which notes to show.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
export const stepOf = (name) => Number(name.slice(1)) * 7 + LETTERS.indexOf(name[0]);

export function makeNote(step, acc = 0) {
  const letter = ((step % 7) + 7) % 7;
  const octave = Math.floor(step / 7);
  return { step, letter, octave, acc, midi: 12 * (octave + 1) + SEMITONES[letter] + acc };
}

export const noteLabel = (n) =>
  LETTERS[n.letter] + (n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : '') + n.octave;

// Finger number (1 = thumb) for a level played in a fixed five-finger position, else null.
// level.hand = { base: 'C4', side: 'right' } puts the thumb (right) or pinky (left) on base.
export function fingerFor(level, step) {
  if (!level.hand) return null;
  const d = step - stepOf(level.hand.base);
  if (d < 0 || d > 4) return null;
  return level.hand.side === 'right' ? d + 1 : 5 - d;
}

// A random note in the level's range, never the same note twice in a row.
export function randomNote(level, previous) {
  const lo = stepOf(level.lo);
  const hi = stepOf(level.hi);
  let note;
  do {
    const step = lo + Math.floor(Math.random() * (hi - lo + 1));
    let acc = 0;
    if (level.acc && Math.random() < 0.4) acc = Math.random() < 0.5 ? 1 : -1;
    note = makeNote(step, acc);
  } while (previous && note.midi === previous.midi);
  return note;
}

// How a melody may move, as chances of each interval size (in steps).
const MOTION = {
  steps: { repeat: 0.1, step: 0.9, skip: 0, leap: 0, max: 1 },
  skips: { repeat: 0.05, step: 0.6, skip: 0.35, leap: 0, max: 2 },
  leaps: { repeat: 0.05, step: 0.5, skip: 0.3, leap: 0.15, max: 5 },
};
const PHRASE = 8; // notes per phrase; each phrase heads home to C

// Returns a function that gives the next note of an endless, singable melody in C major:
// mostly steps, some skips, a step back after a leap, a pull toward the middle of the range,
// and each 8-note phrase ending on C.
export function melody(level) {
  const lo = stepOf(level.lo);
  const hi = stepOf(level.hi);
  const w = MOTION[level.motion];
  const center = (lo + hi) / 2;
  let prev = null;
  let lastMove = 0;
  let i = 0;

  const nearestC = (from) => {
    let best = null;
    for (let s = lo; s <= hi; s++) {
      if (s % 7 === 0 && (best === null || Math.abs(s - from) < Math.abs(best - from))) best = s;
    }
    return best;
  };

  return function next() {
    let s;
    const pos = i % PHRASE;
    const home = prev === null ? null : nearestC(prev);

    if (prev === null) {
      // Start on C, E or G near the middle of the range.
      const choices = [];
      for (let x = lo; x <= hi; x++) if ([0, 2, 4].includes(x % 7)) choices.push(x);
      choices.sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
      s = choices[Math.floor(Math.random() * Math.min(2, choices.length))];
    } else if (pos >= PHRASE - 2 && home !== null) {
      // End of the phrase: walk toward C, landing on it on the last note.
      const d = home - prev;
      if (d === 0 && pos === PHRASE - 2) s = prev + 1 <= hi ? prev + 1 : prev - 1;
      else s = prev + Math.sign(d) * Math.min(Math.abs(d), w.max);
    } else {
      const r = Math.random();
      let size;
      if (r < w.repeat) size = 0;
      else if (r < w.repeat + w.step) size = 1;
      else if (r < w.repeat + w.step + w.skip) size = 2;
      else size = 3 + Math.floor(Math.random() * 3);

      let dir;
      if (Math.abs(lastMove) >= 3) dir = -Math.sign(lastMove);
      else {
        const pUp = Math.min(0.85, Math.max(0.15, 0.5 + (center - prev) / (hi - lo + 1)));
        dir = Math.random() < pUp ? 1 : -1;
      }
      s = prev + dir * size;
      if (s < lo || s > hi) s = prev - dir * size;
      s = Math.min(hi, Math.max(lo, s));
    }

    lastMove = prev === null ? 0 : s - prev;
    prev = s;
    i++;
    return makeNote(s);
  };
}
