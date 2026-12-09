// Composes melodies for the Read ahead levels, one 4-bar line at a time.
//
// Each line follows a chord progression (one chord per bar). Notes on strong beats
// lean toward the bar's chord; notes between them mostly step. Lines come in pairs:
// the first ends "asking" (on the 5th or 2nd degree), the second starts with the same
// motif and "answers" by ending on the tonic. Rhythms come from the level's patterns,
// and bar 2 often repeats bar 1's rhythm so the tune has a recognizable shape.

import { makeNote } from './notes.js?v=dev';

// Chords as scale degrees (0 = tonic).
const CHORDS = { I: [0, 2, 4], ii: [1, 3, 5], IV: [3, 5, 0], V: [4, 6, 1], vi: [5, 0, 2] };
const QUESTIONS = [['I', 'IV', 'V', 'V'], ['I', 'vi', 'ii', 'V'], ['I', 'IV', 'I', 'V'], ['I', 'V', 'IV', 'V']];
const ANSWER_ENDS = [['V', 'I'], ['IV', 'I'], ['ii', 'I'], ['V', 'I']];
const DUR = { q: 1, h: 2, w: 4, e: 0.5, dh: 3, dq: 1.5, r: 1, hr: 2 };

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mod7 = (d) => ((d % 7) + 7) % 7;

// "q ee dq e" -> [{ t, dur, rest, beam }] with t in beats from the bar start.
function parseRhythm(pattern) {
  const out = [];
  let t = 0;
  let beam = 0;
  for (const tok of pattern.split(' ')) {
    if (tok === 'ee') {
      beam++;
      out.push({ t, dur: 0.5, rest: false, beam }, { t: t + 0.5, dur: 0.5, rest: false, beam });
      t += 1;
    } else {
      out.push({ t, dur: DUR[tok], rest: tok === 'r' || tok === 'hr', beam: 0 });
      t += DUR[tok];
    }
  }
  return out;
}

// level: from curriculum.levelFor. Returns nextLine() -> events for 16 beats:
// [{ t, dur, note (or null for a rest), beam }]. Beam ids pair up eighth notes.
export function lineComposer(level) {
  const lo = level.lo - level.tonicStep; // range in degrees
  const hi = level.hi - level.tonicStep;
  const center = (lo + hi) / 2;
  const toNote = (deg) => {
    const step = level.tonicStep + deg;
    return makeNote(step, level.keyAcc[mod7(step)]);
  };

  let prev = null; // last degree played
  let lastMove = 0;
  let question = null; // { prog, rhythms, bars } of the asking line, reused by the answer
  let lineNo = 0;
  let beamBase = 0;

  // Weighted choice of the next degree.
  function choose(chord, strong, maxLeap) {
    const opts = [];
    for (let d = lo; d <= hi; d++) {
      const move = prev === null ? 0 : d - prev;
      if (Math.abs(move) > maxLeap) continue;
      const isChord = chord.includes(mod7(d));
      let w;
      if (prev === null) w = isChord ? 4 : 0.2;
      else if (strong) w = isChord ? 4 : 0.6;
      else w = Math.abs(move) === 1 ? 4 : isChord ? 1.5 : 0.4;
      if (move === 0) w *= 0.2;
      w /= 1 + 0.35 * Math.abs(move);
      if (Math.abs(lastMove) >= 3 && Math.sign(move) === Math.sign(lastMove)) w *= 0.15; // step back after a leap
      const off = (d - center) / Math.max(2, hi - lo);
      w *= Math.exp(-2 * off * off); // pull toward the middle of the range
      opts.push([d, w]);
    }
    if (!opts.length) return prev;
    let r = Math.random() * opts.reduce((a, [, w]) => a + w, 0);
    for (const [d, w] of opts) if ((r -= w) <= 0) return d;
    return opts[opts.length - 1][0];
  }

  function play(d) {
    if (prev !== null) lastMove = d - prev;
    prev = d;
    return d;
  }

  // Degrees for one bar's rhythm over a chord. lastTarget forces the final note.
  function fillBar(rhythm, chordName, lastTarget = null) {
    const chord = CHORDS[chordName];
    const notes = rhythm.filter((e) => !e.rest);
    return rhythm.map((e) => {
      if (e.rest) return null;
      const isLast = e === notes[notes.length - 1];
      if (isLast && lastTarget !== null) {
        // Land on the target; if it's out of reach, step to it next time instead.
        const targets = [];
        for (let d = lo; d <= hi; d++) if (lastTarget.includes(mod7(d))) targets.push(d);
        targets.sort((a, b) => Math.abs(a - (prev ?? center)) - Math.abs(b - (prev ?? center)));
        return play(targets[0] ?? choose(chord, true, level.leap));
      }
      const strong = e.t % 2 === 0 || e.dur >= 2;
      // Keep eighth notes close together: they go by fast.
      return play(choose(chord, strong, e.dur < 1 ? Math.min(level.leap, 2) : level.leap));
    });
  }

  // The same bar moved to fit a new chord (a sequence), if it stays in range and in reach.
  function sequence(degs, fromChord, toChord) {
    let shift = mod7(CHORDS[toChord][0] - CHORDS[fromChord][0]);
    if (shift > 3) shift -= 7;
    const out = degs.map((d) => (d === null ? null : d + shift));
    const real = out.filter((d) => d !== null);
    if (!real.length || real.some((d) => d < lo || d > hi)) return null;
    if (prev !== null && Math.abs(real[0] - prev) > level.leap) return null;
    for (const d of real) play(d);
    return out;
  }

  return function nextLine() {
    const answer = lineNo % 2 === 1 && question;
    let prog, rhythms;
    if (answer) {
      prog = [question.prog[0], question.prog[1], ...pick(ANSWER_ENDS)];
      rhythms = [question.rhythms[0], question.rhythms[1], pick(level.patterns), pick(level.cadences)];
    } else {
      prog = pick(QUESTIONS);
      const r1 = pick(level.patterns);
      rhythms = [r1, Math.random() < 0.6 ? r1 : pick(level.patterns), pick(level.patterns), pick(level.cadences)];
    }
    const parsed = rhythms.map(parseRhythm);

    const bars = [];
    for (let b = 0; b < 4; b++) {
      let degs = null;
      if (answer && b < 2) {
        // The answer opens with the question's motif, note for note.
        degs = question.bars[b];
        const real = degs.filter((d) => d !== null);
        if (real.length && prev !== null && Math.abs(real[0] - prev) > level.leap) degs = null;
        else for (const d of real) play(d);
      } else if (b === 1 && rhythms[1] === rhythms[0]) {
        degs = sequence(bars[0], prog[0], prog[1]);
      }
      if (!degs) {
        const end = b === 3 ? (answer ? [0] : [4, 1]) : null;
        degs = fillBar(parsed[b], prog[b], end);
      }
      bars.push(degs);
    }
    if (!answer) question = { prog, rhythms, bars };
    lineNo++;

    const events = [];
    bars.forEach((degs, b) => {
      parsed[b].forEach((e, i) => {
        events.push({
          t: b * 4 + e.t,
          dur: e.dur,
          note: degs[i] === null ? null : toNote(degs[i]),
          beam: e.beam ? beamBase + b * 10 + e.beam : 0,
        });
      });
    });
    beamBase += 100;
    return events;
  };
}
