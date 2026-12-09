// Suggested fingering for a line of single notes, one hand.
// Finds the cheapest finger sequence (dynamic programming) using simple hand rules:
// fingers sit about a step apart (thumb to pinky spans C to G), crossing is only
// thumb-under going up or a finger over the thumb going down, and the same finger
// on a new key means moving the hand.

// Distances are in white-key steps. A relaxed hand covers five neighboring keys, one per finger.
const REACH = [0, 1, 2, 3, 4];

// d = steps from one note to the next, toward the pinky side of this hand.
function cost(d, f, g) {
  if (d === 0) return f === g ? 0 : 1.5;
  if (Math.abs(d) > 7) return 3; // too far to reach: the hand jumps, and any finger can land
  const expected = REACH[g - 1] - REACH[f - 1];
  if ((d > 0 && g > f) || (d < 0 && g < f)) {
    const off = Math.abs(d - expected);
    return (off <= 1 ? off * 0.5 : off) + (g === 4 ? 0.1 : 0);
  }
  if (f === g) return 3 + Math.abs(d) * 0.2; // same finger, new key: the hand jumps
  if (d > 0 && g === 1 && f >= 2 && f <= 4) return 2 + Math.abs(d - 1) * 0.5 + (f === 4 ? 1 : 0); // thumb under
  if (d < 0 && f === 1 && g >= 2 && g <= 4) return 2 + Math.abs(-d - 1) * 0.5 + (g === 4 ? 1 : 0); // finger over thumb
  return 20;
}

// steps: the line's notes as white-key steps (note.step). side: 'right' or 'left'. prev: { step, finger } before the line, or null.
export function fingerLine(steps, side, prev) {
  const dir = side === 'right' ? 1 : -1; // the left hand's thumb is on its high side
  const F = [1, 2, 3, 4, 5];
  let best = F.map((f) => (prev ? cost(dir * (steps[0] - prev.step), prev.finger, f) : 0));
  const back = [];
  for (let i = 1; i < steps.length; i++) {
    const d = dir * (steps[i] - steps[i - 1]);
    const row = [];
    const from = [];
    for (const g of F) {
      let min = Infinity;
      let arg = 1;
      for (const f of F) {
        const c = best[f - 1] + cost(d, f, g);
        if (c < min) { min = c; arg = f; }
      }
      row.push(min);
      from.push(arg);
    }
    best = row;
    back.push(from);
  }
  let f = best.indexOf(Math.min(...best)) + 1;
  const out = [f];
  for (let i = back.length - 1; i >= 0; i--) {
    f = back[i][f - 1];
    out.unshift(f);
  }
  return out;
}
