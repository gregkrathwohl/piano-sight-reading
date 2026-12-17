// Composes melodies for the Read ahead levels, one 4-bar line at a time.
//
// Each line follows a chord progression (one chord per bar). Notes on strong beats
// lean toward the bar's chord; notes between them mostly step. Lines come in pairs:
// the first ends "asking" (on the 5th or 2nd degree), the second starts with the same
// motif and "answers" by ending on the tonic. Rhythms come from the level's patterns,
// and bar 2 often repeats bar 1's rhythm so the tune has a recognizable shape.

import { makeNote } from './notes.js?v=dev';
import { seededComposer, drillComposer } from './tunes.js?v=dev';

// Chords as scale degrees (0 = tonic). Major keys use the upper-case-I set, minor keys
// (natural minor, so no accidentals) the lower-case-i set.
const CHORDS = {
  I: [0, 2, 4], ii: [1, 3, 5], IV: [3, 5, 0], V: [4, 6, 1], vi: [5, 0, 2],
  i: [0, 2, 4], III: [2, 4, 6], iv: [3, 5, 0], v: [4, 6, 1], VI: [5, 0, 2], VII: [6, 1, 3],
};
const MAJOR = {
  questions: [['I', 'IV', 'V', 'V'], ['I', 'vi', 'ii', 'V'], ['I', 'IV', 'I', 'V'], ['I', 'V', 'IV', 'V']],
  answerEnds: [['V', 'I'], ['IV', 'I'], ['ii', 'I'], ['V', 'I']],
};
const MINOR = {
  questions: [['i', 'iv', 'v', 'v'], ['i', 'VI', 'iv', 'v'], ['i', 'VII', 'VI', 'v'], ['i', 'III', 'iv', 'v']],
  answerEnds: [['v', 'i'], ['iv', 'i'], ['VII', 'i'], ['VI', 'i']],
};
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
    } else if (tok === 'ssss') {
      // Four sixteenths under one double beam: played as a run of steps.
      beam++;
      for (let k = 0; k < 4; k++) out.push({ t: t + k * 0.25, dur: 0.25, rest: false, beam, run: k });
      t += 1;
    } else if (tok === 'ttt') {
      // Three triplet eighths in one beat, under one beam: played as a run of steps.
      beam++;
      for (let k = 0; k < 3; k++) out.push({ t: t + k / 3, dur: 1 / 3, rest: false, beam, run: k });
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
// bars: how long the round is (a multiple of 4, or Infinity). A finite round ends with a
// small finale: the two bars before the last cadence are a little busier, and the rest a
// little calmer, so the round as a whole is no harder.
// Tune levels take their lines from the seed tunes (tunes.js); every other level uses
// the rules below.
export function lineComposer(level, bars = Infinity) {
  if (level.drill) return drillComposer(level);
  return level.tune ? seededComposer(level, bars, ruleComposer) : ruleComposer(level, bars);
}

function ruleComposer(level, bars) {
  const lo = level.lo - level.tonicStep; // range in degrees
  const hi = level.hi - level.tonicStep;
  const center = (lo + hi) / 2;
  const mode = level.minor ? MINOR : MAJOR;
  const style = level.style; // 'scale', 'arpeggio' or null
  // Degrees to leave out: notes in the key you haven't learned yet (the recorder learns
  // D, E, G, A, B, C before F♯, so its G major has a gap). The ends of the range are never skipped.
  const skip = new Set(level.skip || []);
  const ok = (d) => !skip.has(d);
  const toNote = (deg) => {
    const step = level.tonicStep + deg;
    return makeNote(step, level.keyAcc[mod7(step)]);
  };

  let prev = null; // last degree played
  let lastMove = 0;
  let question = null; // { prog, rhythms, bars } of the asking line, reused by the answer
  let lineNo = 0;
  let beamBase = 0;
  let played = 0; // notes played so far
  let runDir = 1; // direction of the current sixteenth run
  const lastUsed = {}; // degree -> when it was last played (in notes)

  // How busy the bars are. Each bar's rhythm is picked to keep the running count of notes
  // near the level's target, so one round isn't all half notes and the next all eighths.
  const noteCount = (pattern) => parseRhythm(pattern).filter((e) => !e.rest).length;
  const target = level.busy ?? level.patterns.reduce((a, p) => a + noteCount(p), 0) / level.patterns.length;
  const lines = bars / 4;
  const picked = lines * 3; // bars whose rhythm is picked; each line's last bar is a cadence
  const FINALE = 1.5; // extra notes per finale bar
  const finale = Number.isFinite(lines) && lines >= 2;
  const calm = finale ? (FINALE * 2) / (picked - 2) : 0;
  // Notes wanted by the end of picked bar k (0-based); the last two picked bars are the finale.
  const goal = (k) => target * (k + 1) - calm * Math.min(k + 1, picked - 2) + (finale ? FINALE * Math.max(0, k + 3 - picked) : 0);
  let barsSoFar = 0;
  let notesSoFar = 0;
  function pickPattern() {
    const want = goal(barsSoFar) - notesSoFar; // what this bar needs to stay on track
    const weights = level.patterns.map((p) => Math.exp(-((noteCount(p) - want) ** 2) / 2));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) <= 0) return level.patterns[i];
    return level.patterns[level.patterns.length - 1];
  }
  const countBar = (pattern) => { barsSoFar++; notesSoFar += noteCount(pattern); };

  // Weighted choice of the next degree.
  function choose(chord, strong, maxLeap) {
    const opts = [];
    for (let d = lo; d <= hi; d++) {
      if (!ok(d)) continue;
      const move = prev === null ? 0 : d - prev;
      if (Math.abs(move) > maxLeap) continue;
      const isChord = chord.includes(mod7(d));
      let w;
      if (prev === null) w = isChord ? 4 : 0.2;
      else if (style === 'arpeggio') w = isChord ? 4 : 0.08; // chord notes only, beat or not
      else if (strong) w = isChord ? 4 : 0.6;
      else w = Math.abs(move) === 1 ? 4 : isChord ? 1.5 : 0.4;
      if (move === 0) w *= 0.2;
      w /= 1 + (style === 'arpeggio' ? 0.1 : 0.35) * Math.abs(move);
      // Scale runs: steps, and keep going the same way.
      if (style === 'scale' && prev !== null) w *= Math.abs(move) === 1 ? (Math.sign(move) === Math.sign(lastMove) ? 6 : 2.5) : 0.25;
      // Arpeggios: climb or fall through the chord, rather than turning back each note.
      if (style === 'arpeggio' && prev !== null && Math.sign(move) === Math.sign(lastMove)) w *= 2;
      if (style !== 'arpeggio' && Math.abs(lastMove) >= 3 && Math.sign(move) === Math.sign(lastMove)) w *= 0.15; // step back after a leap
      const off = (d - center) / Math.max(2, hi - lo);
      w *= Math.exp(-1 * off * off); // a gentle pull toward the middle of the range
      // Notes that haven't come up in a while get more likely, so the whole range gets used.
      w *= 1 + Math.min(2, (played - (lastUsed[d] ?? -20)) / 10);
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
    lastUsed[d] = played++;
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
        for (let d = lo; d <= hi; d++) if (ok(d) && lastTarget.includes(mod7(d))) targets.push(d);
        targets.sort((a, b) => Math.abs(a - (prev ?? center)) - Math.abs(b - (prev ?? center)));
        return play(targets[0] ?? choose(chord, true, level.leap));
      }
      if (e.run > 0) {
        // A run: keep stepping the same way, turning around at the edge of the range.
        let next = prev + runDir;
        if (!ok(next)) next += runDir;
        if (next < lo || next > hi) { runDir = -runDir; next = prev + runDir; if (!ok(next)) next += runDir; }
        return play(next);
      }
      if (e.run === 0) {
        const start = play(choose(chord, true, 2));
        runDir = start + 3 > hi ? -1 : start - 3 < lo ? 1 : Math.random() < 0.5 ? 1 : -1;
        return start;
      }
      const strong = e.t % 2 === 0 || e.dur >= 2;
      // Keep eighth notes close together: they go by fast (arpeggios may skip through the chord).
      const short = style === 'arpeggio' ? Math.min(level.leap, 3) : Math.min(level.leap, 2);
      return play(choose(chord, strong, e.dur < 1 ? short : level.leap));
    });
  }

  // The same bar moved to fit a new chord (a sequence), if it stays in range and in reach.
  function sequence(degs, fromChord, toChord) {
    let shift = mod7(CHORDS[toChord][0] - CHORDS[fromChord][0]);
    if (shift > 3) shift -= 7;
    const out = degs.map((d) => (d === null ? null : d + shift));
    const real = out.filter((d) => d !== null);
    if (!real.length || real.some((d) => d < lo || d > hi || !ok(d))) return null;
    if (prev !== null && Math.abs(real[0] - prev) > level.leap) return null;
    for (const d of real) play(d);
    return out;
  }

  // Make sure the line reaches the lowest and highest notes of the level, so a level that
  // adds a note always uses it. Swaps in the missing note where both neighbors are in reach.
  // Leaves alone the answer's opening motif and the last note of the line.
  function reachEnds(bars, parsed, answer) {
    for (let b = 0; b < 4; b++) bars[b] = bars[b].slice();
    const refs = [];
    bars.forEach((degs, b) => degs.forEach((d, i) => { if (d !== null) refs.push({ b, i, dur: parsed[b][i].dur }); }));
    const deg = (r) => bars[r.b][r.i];
    const reach = (x, y) => (x.dur < 1 || y.dur < 1 ? Math.min(level.leap, 2) : level.leap);
    for (const target of [hi, lo]) {
      if (refs.some((r) => deg(r) === target)) continue;
      // Rewrite a stretch of notes as a walk from the note before it, up (or down) to the
      // target and back toward the note after it. Prefer the smallest change.
      let best = null;
      for (let len = 1; len <= 8; len++) {
        for (let k = 1; k + len < refs.length; k++) {
          if (answer && refs[k].b < 2) continue;
          const from = deg(refs[k - 1]);
          const to = deg(refs[k + len]);
          for (let p = 0; p < len; p++) {
            const seq = [];
            for (let j = 0; j < len; j++) {
              seq.push(j <= p
                ? Math.round(from + ((target - from) * (j + 1)) / (p + 1))
                : Math.round(target + ((to - target) * (j - p)) / (len - p)));
            }
            let fits = seq.every(ok);
            for (let j = 0; j <= len && fits; j++) {
              const x = j ? seq[j - 1] : from;
              const y = j < len ? seq[j] : to;
              if (Math.abs(y - x) > reach(refs[k + j - 1], refs[k + j])) fits = false;
            }
            if (!fits) continue;
            let cost = Math.random();
            for (let j = 0; j < len; j++) cost += Math.abs(deg(refs[k + j]) - seq[j]) + 0.5;
            if (!best || cost < best.cost) best = { k, seq, cost };
          }
        }
      }
      if (best) best.seq.forEach((d, j) => { bars[refs[best.k + j].b][refs[best.k + j].i] = d; });
    }
  }

  return function nextLine() {
    const answer = lineNo % 2 === 1 && question;
    const last = finale && lineNo === lines - 1;
    let prog, rhythms;
    if (answer) {
      prog = [question.prog[0], question.prog[1], ...pick(mode.answerEnds)];
      countBar(question.rhythms[0]);
      // On the last line the answer keeps only the question's first bar, so both finale bars are new.
      const r2 = last ? pickPattern() : question.rhythms[1];
      countBar(r2);
      const r3 = pickPattern();
      countBar(r3);
      rhythms = [question.rhythms[0], r2, r3, pick(level.cadences)];
    } else {
      prog = pick(mode.questions);
      const r1 = pickPattern();
      countBar(r1);
      const r2 = Math.random() < 0.6 ? r1 : pickPattern();
      countBar(r2);
      const r3 = pickPattern();
      countBar(r3);
      rhythms = [r1, r2, r3, pick(level.cadences)];
    }
    const parsed = rhythms.map(parseRhythm);

    const bars = [];
    for (let b = 0; b < 4; b++) {
      let degs = null;
      if (answer && b < 2 && rhythms[b] === question.rhythms[b]) {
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
    reachEnds(bars, parsed, answer);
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
