// Instruments other than the piano: their note-by-note lessons, how each note is fingered,
// and the little diagram that shows it. Notes are written pitch (what's on the staff);
// `transpose` is how far the sound is from the written note, in semitones:
//   soprano recorder sounds an octave higher than written, guitar an octave lower,
//   alto recorder sounds as written.

// ---------- Recorder ----------
// Baroque (English) fingering. Holes: thumb (back), then 1 2 3 (left hand), 4 5 6 7 (right hand).
// x = covered, o = open, h = half (thumb pinched, or half of a double hole).
// Keyed by the soprano's written note; the alto uses the same shapes a fifth lower.
const RECORDER_SHAPES = {
  C4: 'xxxxxxxx', D4: 'xxxxxxxo', E4: 'xxxxxxoo', F4: 'xxxxxoxx', 'F#4': 'xxxxoxxo', G4: 'xxxxoooo',
  A4: 'xxxooooo', Bb4: 'xxoxxooo', B4: 'xxoooooo', C5: 'xoxooooo', 'C#5': 'oxxooooo', D5: 'ooxooooo',
  E5: 'hxxxxxoo', F5: 'hxxxxoxo', 'F#5': 'hxxxoxoo', G5: 'hxxxoooo', A5: 'hxxooooo',
};
// The same shape on an alto plays a fifth lower: soprano C → alto F.
const ALTO_NAME = {
  C4: 'F4', D4: 'G4', E4: 'A4', F4: 'Bb4', 'F#4': 'B4', G4: 'C5', A4: 'D5', Bb4: 'Eb5', B4: 'E5',
  C5: 'F5', 'C#5': 'F#5', D5: 'G5', E5: 'A5', F5: 'Bb5', 'F#5': 'B5', G5: 'C6', A5: 'D6',
};

// Lessons in the order recorder books teach them: left hand first, then the right hand,
// then the thumb-pinched high notes and the forked sharps and flats.
const RECORDER_LESSONS = [
  {
    shapes: ['B4', 'A4', 'G4'],
    tip: 'Left hand on top. Cover the thumb hole on the back and the top holes with the soft pads of your fingers, not the tips. Blow gently, like warming your hands, and start each note with a soft "doo" from your tongue.',
  },
  {
    shapes: ['G4', 'A4', 'B4', 'C5', 'D5'],
    tip: 'Two new shapes: thumb and finger 2 together, then finger 2 alone with the thumb off. Keep your other fingers hovering just above their holes so they\'re ready.',
  },
  {
    shapes: ['D4', 'E4', 'G4', 'A4', 'B4', 'C5', 'D5'],
    tip: 'Now the right hand joins, below the left. A squeak almost always means a hole isn\'t sealed. The lower the note, the softer and slower the air.',
  },
  {
    shapes: ['D4', 'E4', 'F4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5'],
    tip: 'Two "forked" shapes: one leaves a gap in the middle of the right hand, the other skips the first right-hand finger. Look at the picture closely; they feel odd at first.',
  },
  {
    shapes: ['C4', 'D4', 'E4', 'F4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5'],
    tip: 'All holes covered for the lowest note. Use the softest, slowest air you can, and check that your pinky covers both little holes at the bottom.',
  },
  {
    shapes: ['C5', 'D5', 'E5', 'F5', 'F#5', 'G5', 'A5', 'G4', 'A4', 'B4'],
    tip: 'High notes: pinch the thumb hole. Bend your thumb so the nail half-covers it, leaving a small gap at the top, and blow a little faster. Same shapes as the low notes, one octave up.',
  },
  {
    shapes: ['D4', 'E4', 'G4', 'A4', 'Bb4', 'B4', 'C5', 'C#5', 'D5'],
    tip: 'Two more: a forked shape with the thumb, finger 1, and fingers 3 and 4; and a thumb-off shape with fingers 1 and 2. Both come up a lot in other keys.',
  },
  {
    shapes: Object.keys(RECORDER_SHAPES),
    tip: 'Every note so far. Keep the air steady and let your fingers do the work.',
  },
];

// ---------- Guitar ----------
// First position: [string (1 = high E), fret]. Fret n is played with finger n.
const GUITAR_SPOTS = {
  E3: [6, 0], F3: [6, 1], 'F#3': [6, 2], G3: [6, 3],
  A3: [5, 0], Bb3: [5, 1], B3: [5, 2], C4: [5, 3], 'C#4': [5, 4],
  D4: [4, 0], E4: [4, 2], F4: [4, 3], 'F#4': [4, 4],
  G4: [3, 0], 'G#4': [3, 1], A4: [3, 2], Bb4: [3, 3],
  B4: [2, 0], C5: [2, 1], 'C#5': [2, 2], D5: [2, 3],
  E5: [1, 0], F5: [1, 1], 'F#5': [1, 2], G5: [1, 3],
};
const GUITAR_LESSONS = [
  { title: 'High E string', notes: ['E5', 'F5', 'G5'],
    tip: 'Thinnest string, closest to the floor. Open, then fret 1 with finger 1, fret 3 with finger 3. Press just behind the metal fret, on your fingertip, and pluck one string at a time.' },
  { title: 'B string', notes: ['B4', 'C5', 'D5', 'E5', 'F5', 'G5'],
    tip: 'The second string: open, fret 1, fret 3, the same shape as the high E string.' },
  { title: 'G string', notes: ['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'G5'],
    tip: 'Third string: open, then fret 2 with finger 2.' },
  { title: 'D string', notes: ['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5'],
    tip: 'Fourth string: open, fret 2, fret 3. Notes below the staff now; count the ledger lines.' },
  { title: 'A string', notes: ['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4'],
    tip: 'Fifth string: open, fret 2, fret 3. Guitar music sounds an octave lower than it\'s written, so these sit well below the staff.' },
  { title: 'Low E string', notes: ['E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4'],
    tip: 'The thickest string: open, fret 1, fret 3. Three ledger lines below the staff is the open low E.' },
  { title: 'All first position', notes: ['E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5'],
    tip: 'Every natural note in the first four frets. Think string first, then fret.' },
  { title: 'Sharps and flats', notes: ['F#3', 'Bb3', 'C#4', 'F#4', 'G#4', 'Bb4', 'C#5', 'F#5', 'G4', 'D4', 'A3', 'E5'],
    tip: 'A sharp is one fret higher, a flat one fret lower. Fret 4 uses your pinky.' },
];

// ---------- Instruments ----------
const nameOf = (shape, kind) => (kind === 'alto' ? ALTO_NAME[shape] : shape);
const pretty = (n) => n.replace('#', '♯').replace(/b(?=\d)/, '♭').replace(/\d/, '');
const listNames = (names) => {
  const uniq = [...new Set(names.map(pretty))];
  return uniq.length > 6 ? `${uniq.length} notes` : uniq.join(', ');
};

function recorderLevels(kind) {
  const seen = new Set();
  return RECORDER_LESSONS.map((l, i) => {
    const notes = l.shapes.map((s) => nameOf(s, kind));
    const fresh = notes.filter((n) => !seen.has(n));
    notes.forEach((n) => seen.add(n));
    // "low D" when a D an octave up is already known, "high E" when the E below is.
    const label = (n) => {
      const twin = [...seen].find((m) => m !== n && m.replace(/\d/, '') === n.replace(/\d/, '') && !fresh.includes(m));
      return twin ? `${+n.slice(-1) > +twin.slice(-1) ? 'high' : 'low'} ${pretty(n)}` : pretty(n);
    };
    const title = i === 0 ? `First notes: ${listNames(notes)}`
      : i === RECORDER_LESSONS.length - 1 ? 'Every note'
      : fresh.length > 2 && fresh.every((n) => label(n).startsWith('high')) ? `High notes: ${fresh.map(pretty).join(', ')}`
      : `New: ${fresh.map(label).join(', ')}`;
    const intro = i === 0
      ? (kind === 'alto'
        ? ' An alto is in F: all holes covered plays F, and it reads music as written.'
        : ' A soprano recorder sounds an octave higher than written; all holes covered is C.')
      : '';
    return { title, desc: `Notes: ${listNames(notes)}`, clef: 'treble', notes, lo: notes[0], hi: notes[0], tip: l.tip + intro };
  });
}

function guitarLevels() {
  return GUITAR_LESSONS.map((l) => ({ title: l.title, desc: `Notes: ${listNames(l.notes)}`, clef: 'treble', notes: l.notes, lo: l.notes[0], hi: l.notes[0], tip: l.tip }));
}

export const INSTRUMENTS = {
  piano: { name: 'Piano' },
  recorder: { name: 'Recorder' },
  guitar: { name: 'Guitar' },
};

// The lessons, sound offset and lowest sounding note for a non-piano instrument.
export function instrumentSetup(inst, recorderKind = 'soprano') {
  if (inst === 'recorder') {
    const alto = recorderKind === 'alto';
    return {
      key: `recorder-${recorderKind}`,
      label: alto ? 'Alto recorder' : 'Soprano recorder',
      levels: recorderLevels(recorderKind),
      transpose: alto ? 0 : 12,
      lowest: alto ? 65 : 72, // F4 / C5 (sounding)
    };
  }
  if (inst === 'guitar') {
    return { key: 'guitar', label: 'Guitar', levels: guitarLevels(), transpose: -12, lowest: 40 }; // E2
  }
  return null;
}

// ---------- Fingering pictures ----------
const toName = (note) => ['C', 'D', 'E', 'F', 'G', 'A', 'B'][note.letter] + (note.acc === 1 ? '#' : note.acc === -1 ? 'b' : '') + note.octave;

// SVG markup for how to play a note, or '' if there's no picture for it.
export function fingeringSVG(inst, recorderKind, note) {
  const name = toName(note);
  if (inst === 'recorder') {
    const shape = recorderKind === 'alto'
      ? Object.keys(ALTO_NAME).find((k) => ALTO_NAME[k] === name) : name;
    const holes = shape && RECORDER_SHAPES[shape];
    return holes ? recorderSVG(holes) : '';
  }
  if (inst === 'guitar') {
    const spot = GUITAR_SPOTS[name];
    return spot ? guitarSVG(...spot) : '';
  }
  return '';
}

function hole(cx, cy, r, state) {
  const ring = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#3c3c3c" stroke-width="2"/>`;
  if (state === 'x') return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#3c3c3c" stroke="#3c3c3c" stroke-width="2"/>`;
  if (state === 'h') return ring + `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 0 ${cx + r} ${cy} Z" fill="#3c3c3c"/>`;
  return ring;
}

// The recorder lying sideways, mouthpiece on the left: thumb hole drawn apart, as it's on the back.
function recorderSVG(h) {
  let s = '<svg viewBox="0 0 330 74" class="fingerPic" xmlns="http://www.w3.org/2000/svg">';
  s += '<rect x="44" y="22" width="280" height="30" rx="15" fill="#f4ead8" stroke="#c9b48f" stroke-width="2"/>';
  s += '<path d="M4 28 L44 24 L44 50 L4 46 Z" fill="#f4ead8" stroke="#c9b48f" stroke-width="2"/>';
  s += hole(22, 37, 9, h[0]);
  s += '<text x="22" y="70" text-anchor="middle" class="fpLabel">thumb</text>';
  const xs = [80, 112, 144, 192, 224, 256, 290];
  for (let i = 0; i < 7; i++) {
    const cx = xs[i];
    const st = h[i + 1];
    if (i >= 5) {
      // Double holes: a big and a small one; half covers just the small.
      s += hole(cx - 5, 37, 6, st === 'o' ? 'o' : 'x') + hole(cx + 8, 37, 4, st === 'x' ? 'x' : 'o');
    } else s += hole(cx, 37, 9, st);
  }
  s += '<text x="112" y="70" text-anchor="middle" class="fpLabel">left hand</text>';
  s += '<text x="241" y="70" text-anchor="middle" class="fpLabel">right hand</text>';
  s += '<text x="112" y="14" text-anchor="middle" class="fpNum">1 · 2 · 3</text>';
  s += '<text x="241" y="14" text-anchor="middle" class="fpNum">4 · 5 · 6 · 7</text>';
  return s + '</svg>';
}

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
// Strings across (high E on top, like tab), frets down the neck to the right of the nut.
function guitarSVG(string, fret) {
  const top = 12, gap = 15, left = 40, fw = 60;
  let s = '<svg viewBox="0 0 330 112" class="fingerPic" xmlns="http://www.w3.org/2000/svg">';
  const names = ['E', 'B', 'G', 'D', 'A', 'E'];
  for (let i = 0; i < 6; i++) {
    const y = top + i * gap;
    const on = i + 1 === string;
    s += `<line x1="${left}" y1="${y}" x2="${left + fw * 4.5}" y2="${y}" stroke="${on ? '#1899d6' : '#9a9a9a'}" stroke-width="${on ? 2.5 : 1 + i * 0.3}"/>`;
    s += `<text x="${left - 22}" y="${y + 4}" text-anchor="middle" class="fpLabel">${names[i]}</text>`;
  }
  s += `<rect x="${left - 3}" y="${top - 2}" width="5" height="${gap * 5 + 4}" fill="#3c3c3c"/>`;
  for (let f = 1; f <= 4; f++) s += `<line x1="${left + f * fw}" y1="${top}" x2="${left + f * fw}" y2="${top + gap * 5}" stroke="#bbb" stroke-width="2"/>`;
  const y = top + (string - 1) * gap;
  if (fret === 0) s += `<circle cx="${left - 10}" cy="${y}" r="5" fill="#fff" stroke="#1899d6" stroke-width="2.5"/>`;
  else s += `<circle cx="${left + fret * fw - fw / 2}" cy="${y}" r="8" fill="#1899d6"/><text x="${left + fret * fw - fw / 2}" y="${y + 4}" text-anchor="middle" class="fpDot">${fret}</text>`;
  const where = fret === 0 ? `${ORD[string]} string, open` : `${ORD[string]} string, fret ${fret}, finger ${fret}`;
  s += `<text x="165" y="108" text-anchor="middle" class="fpLabel">${where}</text>`;
  return s + '</svg>';
}
