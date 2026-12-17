// Melodies from a library of seed tunes (seeds.js), varied so the same seed rarely looks
// the same twice. Used by compose.js for tune levels: seededComposer(level, bars, fallback)
// returns nextLine() -> 16 beats of events [{ t, dur, note (null for a rest), beam }].
// fallback(level, bars) is the rule-based composer, used when no seed fits.
//
// For each pair of lines (8 bars) it:
//   1. picks a seed that suits the level: right mode, fits the range (moved by an octave
//      if need be), no jump bigger than the level allows; seeds that reach the level's
//      lowest and highest notes are favored, and recently used seeds are skipped.
//   2. varies the tune a little: moves a note to its neighbor in the chord, turns bar 2
//      into a sequence of bar 1, or changes a passing note. (Swapping in whole bars from
//      other seeds was tried and dropped: it broke the line that holds a tune together.)
//   3. fits the rhythm to the level: rhythms the level hasn't taught are simplified
//      (eighths -> quarter, half -> two quarters with a passing note, ...).
//   4. makes it as busy as the level wants: quarters become eighth pairs with a passing
//      or neighbor note (or sixteenth runs, triplets), or pairs merge into half notes.
//      Bars that were the same in the seed stay the same, so the tune keeps its shape.
//   5. checks the result (range, jumps, ends on the tonic) and tries again if it fails.
// If no seed fits the level (or it's a scale or arpeggio drill), the rule-based composer is used.

import { makeNote } from './notes.js?v=dev';
import { SEEDS } from './seeds.js?v=dev';

const LEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 1 / 3, dh: 3, dq: 1.5 };
const EPS = 1e-6;
const mod7 = (d) => ((d % 7) + 7) % 7;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const near = (a, b) => Math.abs(a - b) < EPS;

// '0q 1e 2e r | ...' -> bars of [{ d, dur }] (d null for a rest).
export function parseTune(tune) {
  return tune.split(/\|\|?/).map((bar) => bar.trim().split(/\s+/).map((tok) => {
    if (tok === 'r') return { d: null, dur: 1 };
    if (tok === 'hr') return { d: null, dur: 2 };
    const m = tok.match(/^(-?\d+)(dh|dq|w|h|q|e|s|t)$/);
    if (!m) throw new Error('Bad token ' + tok);
    return { d: Number(m[1]), dur: LEN[m[2]] };
  }));
}
// 4 bars of [{ d, dur }] -> events for a line. Eighth pairs on the beat, and each beat of
// sixteenths or triplets, share a beam.
function barsToEvents(level, bars4, beamBase) {
  const events = [];
  let beam = 0;
  bars4.forEach((bar, b) => {
    const timed = withTimes(bar);
    for (let i = 0; i < timed.length; i++) {
      const n = timed[i];
      let id = 0;
      const onBeat = near(n.t % 1, 0);
      if (n.d !== null && onBeat && near(n.dur, 0.5) && timed[i + 1] && near(timed[i + 1].dur, 0.5) && timed[i + 1].d !== null) id = ++beam;
      else if (onBeat && (near(n.dur, 0.25) || near(n.dur, 1 / 3))) id = ++beam;
      const size = id ? (near(n.dur, 0.25) ? 4 : near(n.dur, 1 / 3) ? 3 : 2) : 1;
      for (let k = 0; k < size; k++) {
        const m = timed[i + k];
        const step = m.d === null ? null : level.tonicStep + m.d;
        events.push({ t: b * 4 + m.t, dur: m.dur, note: step === null ? null : makeNote(step, level.keyAcc[mod7(step)]), beam: id ? beamBase + id : 0 });
      }
      i += size - 1;
    }
  });
  return events;
}

// A finger drill (level.drill: lines in the notation above) plays its lines in order,
// over and over, exactly as written.
export function drillComposer(level) {
  const lines = level.drill.map(parseTune);
  let i = 0;
  let beamBase = 0;
  function nextLine() {
    const events = barsToEvents(level, lines[i++ % lines.length], beamBase);
    beamBase += 100;
    return events;
  }
  nextLine.info = { seed: 'drill', notes: [] };
  return nextLine;
}
const PARSED = SEEDS.map((s) => ({ ...s, bars: parseTune(s.tune) }));

// What rhythms the level has taught.
function vocab(level) {
  const toks = new Set(level.patterns.flatMap((p) => p.split(' ')));
  const cad = new Set(level.cadences.flatMap((p) => p.split(' ')));
  return {
    h: toks.has('h'), e: toks.has('ee'), dq: toks.has('dq'), dh: toks.has('dh'),
    r: toks.has('r') || toks.has('hr'), s: toks.has('ssss'), t: toks.has('ttt'),
    sync: level.patterns.some((p) => /(^| )e q e( |$)/.test(p)),
    cadW: cad.has('w'), cadH: cad.has('h'), cadDh: cad.has('dh'),
  };
}

const withTimes = (bar) => { let t = 0; return bar.map((n) => { const o = { ...n, t }; t += n.dur; return o; }); };
const strip = (bar) => bar.map(({ d, dur }) => ({ d, dur }));
const barKey = (bar) => bar.map((n) => `${n.d}:${n.dur.toFixed(3)}`).join(' ');
const pitches = (bars) => bars.flat().filter((n) => n.d !== null).map((n) => n.d);
const countNotes = (bars) => bars.reduce((a, b) => a + b.filter((n) => n.d !== null).length, 0);

export function seededComposer(level, bars = Infinity, fallbackComposer) {
  const lo = level.lo - level.tonicStep;
  const hi = level.hi - level.tonicStep;
  const V = vocab(level);
  const noteCount = (p) => p.split(' ').reduce((a, tok) => a + (tok === 'ee' ? 2 : tok === 'ssss' ? 4 : tok === 'ttt' ? 3 : tok === 'r' || tok === 'hr' ? 0 : 1), 0);
  const target = level.busy ?? level.patterns.reduce((a, p) => a + noteCount(p), 0) / level.patterns.length;
  let fallback = null;
  const recent = [];
  let pending = []; // lines composed but not handed out yet
  let lastDeg = null; // last note of the previous seed, for the jump into the next one
  let beamBase = 0;
  const info = { seed: null, notes: [] };

  const maxMove = (a, b) => (a.dur < 1 || b.dur < 1 ? Math.min(level.leap, 2) : level.leap);

  // n notes that lead from a toward b (either may be null), weighted toward steps.
  // short: the notes go by fast, so keep moves to a step or a skip.
  function fillPath(a, b, n, short = false) {
    const cap = short ? Math.min(level.leap, 2) : level.leap;
    const moveCost = (m) => {
      const x = Math.abs(m);
      if (x > cap) return Infinity;
      return [1.6, 0, 0.9, 2, 2.8, 3.5, 4, 4.5][x] ?? 5;
    };
    const paths = [];
    const walk = (prev, acc, cost, dir) => {
      if (acc.length === n) {
        let c = cost;
        if (b !== null && prev !== null) {
          const m = b - prev;
          c += moveCost(m) + (dir && m && Math.sign(m) !== dir ? 0.3 : 0);
        }
        if (Number.isFinite(c)) paths.push([acc, c]);
        return;
      }
      for (let d = lo; d <= hi; d++) {
        const m = prev === null ? 0 : d - prev;
        const mc = prev === null ? 0 : moveCost(m);
        if (!Number.isFinite(mc)) continue;
        const turn = dir && m && Math.sign(m) !== dir ? 0.3 : 0;
        walk(d, [...acc, d], cost + mc + turn, m ? Math.sign(m) : dir);
      }
    };
    walk(a, [], 0, 0);
    if (!paths.length) return null;
    const ws = paths.map(([, c]) => Math.exp(-1.6 * c));
    let r = Math.random() * ws.reduce((x, y) => x + y, 0);
    for (let i = 0; i < paths.length; i++) if ((r -= ws[i]) <= 0) return paths[i][0];
    return paths[paths.length - 1][0];
  }

  // The first note of the bar after bar b, or null.
  const nextPitch = (tune, b) => {
    for (let k = b + 1; k < tune.length; k++) for (const n of tune[k]) if (n.d !== null) return n.d;
    return null;
  };
  const prevPitch = (tune, b) => {
    for (let k = b - 1; k >= 0; k--) for (let i = tune[k].length - 1; i >= 0; i--) if (tune[k][i].d !== null) return tune[k][i].d;
    return lastDeg;
  };
  // The next note after index i in bar b.
  const after = (tune, b, i) => {
    for (let j = i + 1; j < tune[b].length; j++) if (tune[b][j].d !== null) return tune[b][j].d;
    return nextPitch(tune, b);
  };
  const before = (tune, b, i) => {
    for (let j = i - 1; j >= 0; j--) if (tune[b][j].d !== null) return tune[b][j].d;
    return prevPitch(tune, b);
  };

  // ---- 2. Melodic variations ----
  function vary(tune, seed, log) {
    // A note moved to its neighbor in the chord (a third up or down), on a strong beat
    // in the middle of a phrase. Bars that repeat get the same change.
    const thirds = [];
    tune.forEach((bar, b) => {
      if ([0, 3, 4, 7].includes(b)) return;
      withTimes(bar).forEach((n, i) => { if (n.d !== null && near(n.t % 2, 0)) thirds.push([b, i]); });
    });
    for (let k = 0; k < 2 && thirds.length; k++) {
      if (Math.random() > 0.6) continue;
      const [b, i] = thirds.splice(Math.floor(Math.random() * thirds.length), 1)[0];
      const n = tune[b][i];
      const p = before(tune, b, i), q = after(tune, b, i);
      const opts = [n.d + 2, n.d - 2].filter((d) => d >= lo && d <= hi
        && (p === null || Math.abs(d - p) <= level.leap) && (q === null || Math.abs(q - d) <= level.leap));
      if (!opts.length) continue;
      const d = pick(opts);
      const key = barKey(tune[b]);
      tune.forEach((bar, k2) => { if (barKey(bar) === key) bar[i] = { ...bar[i], d }; });
      log.push(`chord note moved in bar ${b + 1}`);
    }
    // Sequence: bar 2 repeats bar 1's shape a step or two higher or lower.
    if (Math.random() < 0.25) {
      for (const k of [1, -1, 2, -2].sort(() => Math.random() - 0.5)) {
        const bar = tune[0].map((n) => ({ ...n, d: n.d === null ? null : n.d + k }));
        const ds = bar.filter((n) => n.d !== null).map((n) => n.d);
        if (ds.some((d) => d < lo || d > hi)) continue;
        if (Math.abs(ds[0] - prevPitch(tune, 1)) > level.leap || Math.abs(nextPitch(tune, 1) - ds[ds.length - 1]) > level.leap) continue;
        tune[1] = bar;
        if (barKey(tune[4]) === barKey(tune[0])) tune[5] = bar.map((n) => ({ ...n }));
        log.push(`bar 2 a sequence (${k > 0 ? 'up' : 'down'} ${Math.abs(k)})`);
        break;
      }
    }
    // A passing note changed, on a weak beat away from the phrase ends.
    if (Math.random() < 0.5) {
      const spots = [];
      tune.forEach((bar, b) => {
        if (b === 0 || b === 4 || b === 3 || b === 7) return;
        withTimes(bar).forEach((n, i) => { if (n.d !== null && n.dur <= 1 && !near(n.t % 2, 0)) spots.push([b, i]); });
      });
      if (spots.length) {
        const [b, i] = pick(spots);
        const x = fillPath(before(tune, b, i), after(tune, b, i), 1);
        if (x && x[0] !== tune[b][i].d) { tune[b][i] = { ...tune[b][i], d: x[0] }; log.push(`new note in bar ${b + 1}`); }
      }
    }
  }

  // ---- 3. Fit the rhythm to what the level has taught ----
  function fitBar(tune, b, cadence, log) {
    const bar = withTimes(tune[b]);
    const out = [];
    const prevOut = () => { for (let j = out.length - 1; j >= 0; j--) if (out[j].d !== null) return out[j].d; return prevPitch(tune, b); };
    const nextIn = (i) => after(tune, b, i);
    const fill = (a, z, n, short) => fillPath(a, z, n, short) ?? Array(n).fill(a ?? z);
    let changed = false;
    for (let i = 0; i < bar.length; i++) {
      const n = bar[i];
      const final = cadence && i === bar.length - 1;
      if (n.d === null) {
        if (V.r) { out.push({ d: null, dur: n.dur }); continue; }
        changed = true;
        // Hold the note before it instead (a quarter on 1 or 3 becomes a half), or play a passing note.
        let left = n.dur;
        const last = out[out.length - 1];
        if (last && last.d !== null && V.h && near(last.dur, 1) && near((n.t - 1) % 2, 0)) { last.dur = 2; left -= 1; }
        for (let k = 0; k < left; k++) out.push({ d: fill(prevOut(), nextIn(i), 1)[0], dur: 1 });
        continue;
      }
      if (near(n.dur, 4)) {
        if (cadence && V.cadW) { out.push(n); continue; }
        changed = true;
        // A held final note: notes that lead into it, then the note itself.
        if (cadence && V.cadH) { out.push({ d: fill(prevOut(), n.d, 1)[0], dur: 2 }, { d: n.d, dur: 2 }); continue; }
        if (cadence) { const lead = fill(prevOut(), n.d, 3); out.push(...lead.map((d) => ({ d, dur: 1 })), { d: n.d, dur: 1 }); continue; }
        if (V.h) { out.push({ d: n.d, dur: 2 }, { d: fill(n.d, nextIn(i), 1)[0], dur: 2 }); continue; }
        out.push({ d: n.d, dur: 1 }, ...fill(n.d, nextIn(i), 3).map((d) => ({ d, dur: 1 })));
        continue;
      }
      if (near(n.dur, 3)) {
        if (V.dh || (final && V.cadDh)) { out.push(n); continue; }
        changed = true;
        if (V.h) { out.push({ d: n.d, dur: 2 }, { d: fill(n.d, nextIn(i), 1)[0], dur: 1 }); continue; }
        out.push({ d: n.d, dur: 1 }, ...fill(n.d, nextIn(i), 2).map((d) => ({ d, dur: 1 })));
        continue;
      }
      if (near(n.dur, 2)) {
        if (V.h || (final && V.cadH)) { out.push(n); continue; }
        changed = true;
        if (final) { out.push({ d: fill(prevOut(), n.d, 1)[0], dur: 1 }, { d: n.d, dur: 1 }); continue; }
        out.push({ d: n.d, dur: 1 }, { d: fill(n.d, nextIn(i), 1)[0], dur: 1 });
        continue;
      }
      if (near(n.dur, 1.5)) { // dq, followed by an e
        if (V.dq) { out.push(n, bar[i + 1]); i++; continue; }
        changed = true;
        out.push({ d: n.d, dur: 1 }, { d: bar[i + 1].d, dur: 1 });
        i++;
        continue;
      }
      if (near(n.dur, 0.5)) {
        const nx = bar[i + 1];
        if (nx && near(nx.dur, 1) && near(n.t % 1, 0)) { // e q e: syncopation
          if (V.sync) { out.push(n, nx, bar[i + 2]); i += 2; continue; }
          changed = true;
          if (V.e) out.push({ d: n.d, dur: 0.5 }, { d: nx.d, dur: 0.5 }, { d: bar[i + 2].d, dur: 1 });
          else out.push({ d: n.d, dur: 1 }, { d: nx.d, dur: 1 });
          i += 2;
          continue;
        }
        // An eighth pair.
        if (V.e) { out.push(n, nx); i++; continue; }
        changed = true;
        out.push({ d: n.d, dur: 1 });
        i++;
        continue;
      }
      if (near(n.dur, 0.25) || near(n.dur, 1 / 3)) {
        const k = near(n.dur, 0.25) ? 4 : 3;
        const group = bar.slice(i, i + k);
        if ((k === 4 && V.s) || (k === 3 && V.t)) out.push(...group);
        else if (V.e) { changed = true; out.push({ d: group[0].d, dur: 0.5 }, { d: group[2].d, dur: 0.5 }); }
        else { changed = true; out.push({ d: group[0].d, dur: 1 }); }
        i += k - 1;
        continue;
      }
      out.push(n);
    }
    tune[b] = strip(out.filter((n) => n.dur > 0));
    if (changed) log.add(b);
  }

  // ---- 4. Busyness: elaborate or simplify the middle bars toward the level's target ----
  function busy(tune, log) {
    const middle = [0, 1, 2, 4, 5, 6];
    const goal = target * middle.length + (Math.random() * 2 - 1);
    const count = () => middle.reduce((a, b) => a + tune[b].filter((n) => n.d !== null).length, 0);
    const done = new Set();
    for (let it = 0; it < 40; it++) {
      const cur = count();
      if (Math.abs(cur - goal) < 0.75) break;
      const up = cur < goal;
      const ops = [];
      for (const b of middle) {
        withTimes(tune[b]).forEach((n, i) => {
          if (n.d === null) return;
          const onBeat = near(n.t % 1, 0);
          if (up) {
            if (near(n.dur, 1) && onBeat) {
              if (V.e) ops.push({ b, i, kind: 'ee', w: 4 });
              if (V.s) ops.push({ b, i, kind: 'ssss', w: 1 });
              if (V.t) ops.push({ b, i, kind: 'ttt', w: 1 });
            }
            if (near(n.dur, 2)) ops.push({ b, i, kind: 'split', w: 2 });
            if (near(n.dur, 3)) ops.push({ b, i, kind: 'split3', w: 2 });
          } else {
            const nx = tune[b][i + 1];
            if (near(n.dur, 0.5) && onBeat && nx && near(nx.dur, 0.5)) ops.push({ b, i, kind: 'merge', w: 3 });
            if (near(n.dur, 1) && near(n.t % 2, 0) && nx && near(nx.dur, 1) && nx.d !== null && V.h) ops.push({ b, i, kind: 'half', w: nx.d === n.d ? 4 : 1.5 });
            if (near(n.dur, 0.25) && onBeat) ops.push({ b, i, kind: 'unrun', w: 3 });
          }
        });
      }
      const fresh = ops.filter((o) => !done.has(`${o.b}:${o.i}`));
      const pool = fresh.length ? fresh : ops;
      if (!pool.length) break;
      let r = Math.random() * pool.reduce((a, o) => a + o.w, 0);
      const op = pool.find((o) => (r -= o.w) <= 0) ?? pool[pool.length - 1];
      // Apply to every bar that matches this one, so repeated bars stay repeated.
      const key = barKey(tune[op.b]);
      const twins = middle.filter((b) => barKey(tune[b]) === key);
      const n = tune[op.b][op.i];
      const z = after(tune, op.b, op.i);
      let repl = null;
      if (op.kind === 'ee') { const x = fillPath(n.d, z, 1, true); if (x) repl = [{ d: n.d, dur: 0.5 }, { d: x[0], dur: 0.5 }]; }
      if (op.kind === 'ssss') { const x = fillPath(n.d, z, 3, true); if (x) repl = [n.d, ...x].map((d) => ({ d, dur: 0.25 })); }
      if (op.kind === 'ttt') { const x = fillPath(n.d, z, 2, true); if (x) repl = [n.d, ...x].map((d) => ({ d, dur: 1 / 3 })); }
      if (op.kind === 'split') { const x = fillPath(n.d, z, 1); if (x) repl = [{ d: n.d, dur: 1 }, { d: x[0], dur: 1 }]; }
      if (op.kind === 'split3') { const x = fillPath(n.d, z, 1); if (x) repl = V.h ? [{ d: n.d, dur: 2 }, { d: x[0], dur: 1 }] : [{ d: n.d, dur: 1 }, { d: x[0], dur: 2 }]; }
      let del = 1;
      if (op.kind === 'merge') { repl = [{ d: n.d, dur: 1 }]; del = 2; }
      if (op.kind === 'half') { repl = [{ d: n.d, dur: 2 }]; del = 2; }
      if (op.kind === 'unrun') { repl = V.e ? [{ d: n.d, dur: 0.5 }, { d: tune[op.b][op.i + 2].d, dur: 0.5 }] : [{ d: n.d, dur: 1 }]; del = 4; }
      done.add(`${op.b}:${op.i}`);
      if (!repl) continue;
      for (const b of twins) tune[b].splice(op.i, del, ...repl.map((x) => ({ ...x })));
      log.push(op.kind);
    }
    // Some dotted rhythm, if the level has it: q q -> dq e, keeping the notes.
    if (V.dq && Math.random() < 0.5) {
      const spots = [];
      for (const b of middle) withTimes(tune[b]).forEach((n, i) => {
        const nx = tune[b][i + 1];
        if (near(n.dur, 1) && near(n.t % 2, 0) && nx && near(nx.dur, 1) && nx.d !== null && n.d !== null && Math.abs(nx.d - n.d) <= 2) spots.push([b, i]);
      });
      if (spots.length) {
        const [b, i] = pick(spots);
        const key = barKey(tune[b]);
        for (const k of middle) if (barKey(tune[k]) === key) { tune[k][i] = { ...tune[k][i], dur: 1.5 }; tune[k][i + 1] = { ...tune[k][i + 1], dur: 0.5 }; }
        log.push('dotted');
      }
    }
  }

  // ---- 5. Check ----
  function valid(tune) {
    const all = tune.flatMap((bar) => bar);
    for (const bar of tune) if (!near(bar.reduce((a, n) => a + n.dur, 0), 4)) return 'bar length';
    const notes = all.filter((n) => n.d !== null);
    if (notes.some((n) => n.d < lo || n.d > hi)) return 'range';
    for (let i = 1; i < notes.length; i++) if (Math.abs(notes[i].d - notes[i - 1].d) > maxMove(notes[i - 1], notes[i])) return 'jump';
    if (lastDeg !== null && Math.abs(notes[0].d - lastDeg) > level.leap) return 'jump in';
    if (mod7(notes[notes.length - 1].d) !== 0) return 'ending';
    return null;
  }

  // ---- 1. Pick a seed ----
  function candidates() {
    const out = [];
    for (const s of PARSED) {
      if (s.mode !== 'any' && (s.mode === 'minor') !== level.minor) continue;
      const ds = pitches(s.bars);
      let maxJump = 0;
      for (let i = 1; i < ds.length; i++) maxJump = Math.max(maxJump, Math.abs(ds[i] - ds[i - 1]));
      if (maxJump > level.leap) continue;
      for (const shift of [0, 7, -7]) {
        const min = Math.min(...ds) + shift, max = Math.max(...ds) + shift;
        if (min < lo || max > hi) continue;
        const w = (1 + (min === lo ? 2 : 0) + (max === hi ? 2 : 0) + (max - min) / Math.max(1, hi - lo)) * (recent.includes(s.id) ? 0.02 : 1);
        out.push({ s, shift, w });
      }
    }
    return out;
  }

  function compose() {
    const cands = candidates();
    if (!cands.length || level.style) return null;
    for (let tries = 0; tries < 40; tries++) {
      let r = Math.random() * cands.reduce((a, c) => a + c.w, 0);
      const c = cands.find((x) => (r -= x.w) <= 0) ?? cands[cands.length - 1];
      const tune = c.s.bars.map((bar) => strip(bar).map((n) => ({ ...n, d: n.d === null ? null : n.d + c.shift })));
      tune.shift = c.shift;
      const log = [];
      vary(tune, c.s, log);
      const fitted = new Set();
      for (let b = 0; b < 8; b++) fitBar(tune, b, b === 3 || b === 7, fitted);
      if (fitted.size) log.push(`rhythm simplified in ${fitted.size} bar${fitted.size > 1 ? 's' : ''}`);
      const busyLog = [];
      busy(tune, busyLog);
      const tally = {};
      for (const k of busyLog) tally[k] = (tally[k] || 0) + 1;
      const NAMES = { ee: 'eighth pair', ssss: 'sixteenth run', ttt: 'triplet', split: 'half split', split3: 'dotted half split', merge: 'eighths merged', half: 'quarters merged', unrun: 'run simplified', dotted: 'dotted rhythm' };
      for (const [k, v] of Object.entries(tally)) log.push(`${NAMES[k]}${v > 1 ? ' ×' + v : ''}`);
      if (valid(tune)) continue;
      recent.push(c.s.id);
      if (recent.length > Math.min(8, Math.floor(cands.length / 2))) recent.shift();
      return { tune, seed: c.s.id, shift: c.shift, log };
    }
    return null;
  }

  function nextLine() {
    if (!pending.length) {
      const res = compose();
      if (!res) {
        info.seed = null;
        info.notes = ['no seed fits this level: current composer'];
        fallback ||= fallbackComposer(level, bars);
        return fallback();
      }
      info.seed = res.seed;
      info.notes = [res.shift ? `octave ${res.shift > 0 ? 'up' : 'down'}` : null, ...res.log].filter(Boolean);
      pending = [res.tune.slice(0, 4), res.tune.slice(4, 8)];
      const last = pitches(res.tune);
      lastDeg = last[last.length - 1];
    }
    const events = barsToEvents(level, pending.shift(), beamBase);
    beamBase += 100;
    return events;
  }
  nextLine.info = info;
  return nextLine;
}
