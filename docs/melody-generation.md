# Melodies that sound like melodies: research and recommendation

## What's in the game now

17 **tune levels** were added between existing levels: one per key, after "dotted rhythms",
and two in C (after "The whole octave" and "All the rhythms"). Each uses the same notes,
jumps and rhythms as the level before it, but its lines come from the seed tunes
(`level.tune`, checked in `compose.js`). Every other level, review levels included, is
unchanged. Saved stars move to the new level numbers (`migrateLevelV4`, run once in
`app.js`); anyone who had already played past a tune level isn't locked out by it.

The rest of this file is the research that led here.

Prototype: `public/melody-lab.html` (check out this branch and open `/melody-lab.html` on the dev server).
It shows 8 bars from the current composer next to 8 bars from the seeded approach for any level,
plays them (through the piano when one is connected) and has a Blind mode for a fair comparison.
Files: `public/seeds.js` (56 seed tunes), `public/tunes.js` (the variation engine).

## How lines are made today

`compose.js` picks a chord progression per line, a rhythm per bar (weighted so the round stays near
the level's busyness), then picks notes one at a time: chord tones on strong beats, steps between,
a step back after a leap, a pull to the middle of the range. Lines pair up as question/answer, bar 2
sometimes sequences bar 1, and `reachEnds` rewrites a stretch so the level's lowest and highest notes
appear. It is well tuned for drilling, but notes are chosen locally, so there is no larger shape:
no climax, no real motif development, phrases wander rather than go somewhere.

## Options weighed

| Approach | Sounds like a tune | Fits level rules | Variety | Cost |
|---|---|---|---|---|
| More rules (contour arcs, climax note, motif repetition, cadence formulas) | Better, still "generated" | Exact | Endless | Medium; diminishing returns, each rule fights the others |
| Markov / grammar model trained on folk tunes (Essen collection, ABC archives such as The Session) | Locally plausible, but no phrase plan unless you add one | Poor: needs constrained sampling (range, ending, rhythm set, leap limit), or heavy rejection | Endless | High: data import and cleanup, training, constraint solver. Corpora skew (Irish dance tunes are eighth-heavy, Essen is mostly German songs) |
| **Seed library + variation** (an LLM writes tunes offline, the app varies them) | Yes: each line has a real phrase plan | Good: seeds are in scale degrees, filtered by range/leap, rhythm fitted to the level | Large with 100+ seeds and variations, not endless | Low: seeds are data; engine ~400 lines; zero runtime cost |
| LLM at runtime | Yes | Unreliable without validation | Endless | Ongoing API cost, latency, needs network; wrong for an offline tablet app |

## Recommendation: seed library + variation, current composer as fallback

What the prototype engine does for each pair of lines:

1. **Pick a seed** that fits: mode, range (an octave shift is allowed), biggest jump. Favor seeds that
   reach the level's lowest and highest notes; skip the last few seeds used.
2. **Vary the melody a little**: move a strong-beat note to its neighbor in the chord (a third up or down),
   make bar 2 a sequence of bar 1, or change one passing note. (Swapping in whole bars from other seeds was tried and dropped: it broke the tune's line.)
3. **Fit the rhythm** to what the level has taught: e.g. no eighths yet → the pair becomes a quarter;
   no half notes → two quarters with a passing note; no rests → hold the previous note.
4. **Hit the busyness target** by elaborating (quarter → eighth pair with a passing or neighbor note,
   sixteenth run, triplet; half → two quarters) or simplifying (eighths merge, quarters merge into
   halves). Bars that were identical in the seed get the same change, so repetition survives.
5. **Validate** (range, jumps, short-note jumps ≤ 2 steps, ends on the tonic) and retry if needed.

Measured in the lab across all 406 levels (both hands, 20 lines each): no invalid lines, busyness
matches the current composer to within 0.1 notes per bar, under 2 ms per line. Levels with no fitting
seed fall back to today's composer: Three/Four notes and Five-finger position (stepwise only), and the
scale-run and arpeggio drills, which are better as rules anyway.

## Cost

- **Seeds**: grow from 44 to about 120 (≈ 40 five-finger, 40 octave, 20 below-tonic, 20 minor; a few
  stepwise-only ones for levels 1–3). An LLM writes them in batches; a small node script validates bar
  lengths, ranges, jumps and endings and rejects near-duplicates. About an hour of work, negligible
  API cost. Use original tunes only: a tune you recognize can be played by ear, which defeats reading.
- **Engine**: the prototype is close to shippable. Still to do: the round finale (busier last two
  bars: give `busy()` a per-bar goal), a `reachEnds`-style guarantee for levels that just added a note
  (today it is only a preference), fingering checks on fixed-hand levels (already in range), tests.
  Roughly a day.

## Changes in `compose.js` (as first proposed; the tune levels above are the smaller version)

- Move `seeds.js` and `seeded.js` into `public/` next to `compose.js`.
- `lineComposer(level, bars)` keeps its signature and event format, so `readahead.js` needs no change.
  It tries the seeded composer first and uses the current rule-based code when no seed fits or the
  level has a `style` (scale/arpeggio).
- Share the helpers both use (`parseRhythm`, busyness target, finale goal) instead of duplicating them.
- Optional: a setting "Melodies: tunes / random" for A/B in the real game before switching the default.

## Risks

- **Seeds getting familiar.** With 44 seeds a level sees 6–10 different seeds in 10 pairs. At 120
  seeds plus chord-note and rhythm variation this should be fine for drilling, but watch for it.
- **Variation too strong** turns tunes back into random lines; too weak and they repeat. The knobs are
  in `vary()` and `busy()`.
