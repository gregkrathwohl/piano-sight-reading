// Drawing music notation as SVG strings.
// One coordinate system for a grand staff; single clefs crop the viewBox (see VIEW_Y).
// A "step" counts white keys: octave * 7 + letter index (C4 = 28, middle C).

export const HALF = 6; // pixels per step; one staff space = 12px
const TREBLE_BOTTOM = 100; // y of the E4 line
const BASS_BOTTOM = 196; // y of the G2 line
const E4 = 30;
const G2 = 18;

export const yTreble = (step) => TREBLE_BOTTOM - (step - E4) * HALF;
export const yBass = (step) => BASS_BOTTOM - (step - G2) * HALF;

// [top, height] of the visible area for each clef.
export const VIEW_Y = { treble: [10, 150], bass: [106, 150], grand: [10, 246] };

// In a grand staff, middle C and above go on the treble staff.
export const onTreble = (clef, step) => clef === 'treble' || (clef === 'grand' && step >= 28);
export const noteY = (clef, step) => (onTreble(clef, step) ? yTreble(step) : yBass(step));
// Stems go down from the middle line up.
export const stemUp = (clef, step) => (onTreble(clef, step) ? step < 34 : step < 22);

const line = (y, x1, x2, width = 1.4) =>
  `<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}" stroke="#333" stroke-width="${width}"/>`;

// Staff lines and clefs. Noto Music glyphs at 48px; offsets measured from the glyph ink.
export function staffLines(clef, x1, x2) {
  const parts = [];
  if (clef !== 'bass') {
    for (let i = 0; i < 5; i++) parts.push(line(TREBLE_BOTTOM - i * 2 * HALF, x1, x2));
    parts.push(`<text x="${x1 + 6}" y="${yTreble(32) + 11}" class="clef" font-size="48">𝄞</text>`);
  }
  if (clef !== 'treble') {
    for (let i = 0; i < 5; i++) parts.push(line(BASS_BOTTOM - i * 2 * HALF, x1, x2));
    parts.push(`<text x="${x1 + 6}" y="${yBass(26) + 43}" class="clef" font-size="48">𝄢</text>`);
  }
  if (clef === 'grand') {
    parts.push(`<line x1="${x1}" x2="${x1}" y1="${yTreble(38)}" y2="${yBass(18)}" stroke="#333" stroke-width="2"/>`);
  }
  return parts.join('');
}

// Short lines for notes above or below the staff.
export function ledgerLines(clef, step, x) {
  const treble = onTreble(clef, step);
  const toY = treble ? yTreble : yBass;
  const bottom = treble ? E4 : G2;
  const top = bottom + 8;
  const parts = [];
  for (let s = bottom - 2; s >= step; s -= 2) parts.push(line(toY(s), x - 15, x + 15));
  for (let s = top + 2; s <= step; s += 2) parts.push(line(toY(s), x - 15, x + 15));
  return parts.join('');
}

// Whole note: a solid oval with a tilted hole.
export function wholeNote(x, y, color) {
  return (
    `<g transform="translate(${x} ${y})">` +
    `<ellipse rx="9" ry="6.2" fill="${color}"/>` +
    `<ellipse rx="4.6" ry="3.2" transform="rotate(-35)" fill="#fff"/>` +
    `</g>`
  );
}

// Quarter note in currentColor, so callers can recolor it with style.color.
export function quarterNote(x, y, up) {
  const stem = up
    ? `<line x1="${x + 6.8}" x2="${x + 6.8}" y1="${y - 1}" y2="${y - 40}" stroke="currentColor" stroke-width="1.6"/>`
    : `<line x1="${x - 6.8}" x2="${x - 6.8}" y1="${y + 1}" y2="${y + 40}" stroke="currentColor" stroke-width="1.6"/>`;
  return `<ellipse cx="${x}" cy="${y}" rx="7.8" ry="5.6" transform="rotate(-20 ${x} ${y})" fill="currentColor"/>` + stem;
}

// Small finger number in the style of printed fingering: above the note, or above the stem tip.
export function fingering(x, y, up, finger, tipY = null) {
  const fy = up ? (tipY ?? y - 40) - 8 : y - 12;
  return `<text x="${x}" y="${fy}" class="finger" text-anchor="middle">${finger}</text>`;
}

export function accidental(x, y, acc, color) {
  if (acc === 1) return sharp(x, y, color);
  // A flat spans about two and a half staff spaces.
  return `<text x="${x}" y="${y + 2.5}" class="clef" font-size="40" fill="${color}">♭</text>`;
}

// A sharp drawn as shapes, so its size doesn't depend on the tablet's fonts. Sized like
// printed music: about 2.7 staff spaces tall and 0.8 wide, x is its left edge.
function sharp(x, y, color) {
  const v = (vx, top, bot) => `<rect x="${vx}" y="${y + top}" width="1.3" height="${bot - top}"/>`;
  const bar = (by) => `<path d="M${x} ${y + by + 1.6}L${x + 9.5} ${y + by - 1.6}v3.6L${x} ${y + by + 5.2}z"/>`;
  return `<g fill="${color}">${v(x + 2.4, -14, 17)}${v(x + 6.4, -17, 14)}${bar(-7.4)}${bar(3.4)}</g>`;
}

const BG = '#fff'; // page color, for the hole in open noteheads

// A note of any length (dur in beats), drawn in currentColor so it can be recolored.
// up: stem direction. stemTo: y of the stem tip (for beamed notes). flag: draw an eighth's flag.
// onLine: the note sits on a staff line (its dot goes in the space above).
export function noteShape(x, y, up, dur, { stemTo = null, flag = true, onLine = false } = {}) {
  const open = dur >= 2;
  let html = open
    ? `<ellipse cx="${x}" cy="${y}" rx="${dur >= 4 ? 8.6 : 7.8}" ry="${dur >= 4 ? 6 : 5.6}" transform="rotate(-20 ${x} ${y})" fill="currentColor"/>` +
      `<ellipse cx="${x}" cy="${y}" rx="${dur >= 4 ? 4.4 : 4.6}" ry="${dur >= 4 ? 3 : 2.4}" transform="rotate(${dur >= 4 ? -50 : -30} ${x} ${y})" fill="${BG}"/>`
    : `<ellipse cx="${x}" cy="${y}" rx="7.8" ry="5.6" transform="rotate(-20 ${x} ${y})" fill="currentColor"/>`;
  let tip = null;
  if (dur < 4) {
    const sx = up ? x + 6.8 : x - 6.8;
    tip = stemTo ?? (up ? y - 40 : y + 40);
    html += `<line x1="${sx}" x2="${sx}" y1="${up ? y - 1 : y + 1}" y2="${tip}" stroke="currentColor" stroke-width="1.6"/>`;
    if (dur === 0.5 && flag) {
      html += up
        ? `<path d="M${sx} ${tip} c 1 7 10 9 8 20" stroke="currentColor" stroke-width="2.2" fill="none"/>`
        : `<path d="M${sx} ${tip} c 1 -7 10 -9 8 -20" stroke="currentColor" stroke-width="2.2" fill="none"/>`;
    }
  }
  if (dur === 3 || dur === 1.5) html += `<circle cx="${x + 13}" cy="${onLine ? y - 4 : y}" r="2.2" fill="currentColor"/>`;
  return { html, tip };
}

// The beam joining beamed notes' stem tips. level 1 is the second beam (sixteenths), just inside the first.
export function beam(x1, x2, tipY, up, level = 0) {
  const y = (up ? tipY : tipY - 5) + (up ? 8 : -8) * level;
  return `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="5" fill="currentColor"/>`;
}

// A rest centered at x. Whole rests hang from the 4th line; half rests sit on the middle line.
export function rest(x, clef, dur) {
  const mid = clef === 'bass' ? yBass(22) : yTreble(34);
  if (dur >= 4) return `<rect x="${x - 7}" y="${mid - 12}" width="14" height="6" fill="currentColor"/>`;
  if (dur >= 2) return `<rect x="${x - 7}" y="${mid - 6}" width="14" height="6" fill="currentColor"/>`;
  const glyph = dur >= 1 ? '𝄽' : '𝄾';
  return `<text x="${x - 8}" y="${mid + 25}" class="clef" font-size="48" fill="currentColor">${glyph}</text>`;
}

// Sharps or flats after the clef. count: +n sharps or -n flats. Returns { html, width }.
const SHARP_STEPS = [38, 35, 39, 36, 33, 37, 34]; // treble: F C G D A E B
const FLAT_STEPS = [34, 37, 33, 36, 32, 35, 31]; // treble: B E A D G C F
export function keySignature(clef, count, x) {
  const steps = count > 0 ? SHARP_STEPS : FLAT_STEPS;
  let html = '';
  for (let i = 0; i < Math.abs(count); i++) {
    const step = clef === 'bass' ? steps[i] - 14 : steps[i];
    const y = clef === 'bass' ? yBass(step) : yTreble(step);
    html += accidental(x + i * 11, y, Math.sign(count), '#111');
  }
  return { html, width: Math.abs(count) * 11 };
}
