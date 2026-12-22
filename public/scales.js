// Notes and scales: a page to look at while you play, outside the lessons. One major scale
// at a time on the staff, from the lowest tonic the recorder has up to the top of its
// comfortable range, with the fingering under each note. The microphone stays on: the note
// you're playing lights up, and a note that isn't in the scale shows up between its
// neighbours (G♯ between G and A), with its fingering.

import { $, show, playTone } from './ui.js?v=dev';
import * as S from './staff.js?v=dev';
import { makeNote, LETTERS } from './notes.js?v=dev';
import { KEYS, keyAccidentals } from './curriculum.js?v=dev';
import { recorderHoles, recorderMini, RECORDER_RANGE, fluteKeys, fluteMini, FLUTE_RANGE, instrumentSetup } from './instruments.js?v=dev';
import { startMic, stopMic, heardPitch } from './pitch.js?v=dev';

// Easiest first. The alto's list is the soprano's a fifth lower: the same fingers in the same
// order (soprano C major and alto F major are both "all holes covered" up).
const ORDER = {
  soprano: ['C', 'G', 'F', 'D', 'Bb', 'A', 'Eb', 'E'],
  alto: ['F', 'C', 'Bb', 'G', 'Eb', 'D', 'Ab', 'A'],
  flute: ['F', 'Bb', 'Eb', 'C', 'G', 'D', 'A', 'Ab', 'E', 'Db', 'B', 'Gb'],
};
// kind is 'soprano' or 'alto' (recorders) or 'flute'.
const setupFor = (kind) => (kind === 'flute' ? instrumentSetup('flute') : instrumentSetup('recorder', kind));
// The small fingering picture for a written note, or null past the chart.
function fingeringMini(midi, kind) {
  const shape = kind === 'flute' ? fluteKeys(midi) : recorderHoles(midi, kind);
  return shape && (kind === 'flute' ? fluteMini(shape) : recorderMini(shape));
}
const STORE = 'sightReading.scales';
const saved = JSON.parse(localStorage.getItem(STORE) || '{}'); // key shown, by instrument
const COL = 62; // drawing units per note
const LEFT = 30; // room before the first note, for a note below it
const BLUE = '#1899d6';

let st = null; // { kind, key, notes, xs, x0, W, onBack, heard }

const accText = (a) => (a === 1 ? '♯' : a === -1 ? '♭' : '');
const nameOf = (n) => LETTERS[n.letter] + accText(n.acc);

// Every note of the key the instrument can play: from its bottom note up to the top of its
// comfortable range, or a full octave above the lowest tonic if that goes higher (as far as
// the chart goes). main: the first and last index of that one-octave scale, tonic to tonic.
function scaleNotes(key, kind) {
  const [lo, comfy, max] = kind === 'flute' ? FLUTE_RANGE : RECORDER_RANGE[kind];
  const acc = keyAccidentals(key);
  const at = (step) => makeNote(step, acc[((step % 7) + 7) % 7]);
  const t = LETTERS.indexOf(KEYS[key].tonic);
  let s = 21 + t; // that letter in octave 3, then up to the first one in range
  while (at(s).midi < lo) s += 7;
  const top = Math.min(max, Math.max(comfy, at(s).midi + 12));
  let b = s;
  while (at(b - 1).midi >= lo) b--; // the notes of the key below the tonic
  const notes = [];
  for (let x = b; at(x).midi <= top; x++) notes.push(at(x));
  return { notes, main: [s - b, s - b + 7] };
}

// How to write a note that isn't in the key: a sharp in sharp keys, a flat in flat keys.
function spell(midi, key) {
  const pref = KEYS[key].count < 0 ? -1 : 1;
  for (const a of [0, pref, -pref]) {
    for (let step = 14; step < 56; step++) { const n = makeNote(step, a); if (n.midi === midi) return n; }
  }
  return null;
}

export function openScales(kind, onBack) {
  st = { kind, onBack };
  $('scalesBack').onclick = closeScales;
  $('scalePrev').onclick = () => step(-1);
  $('scaleNext').onclick = () => step(1);
  show('scales');
  draw();
  listen();
}

function closeScales() {
  stopMic();
  const { kind, onBack } = st;
  st = null;
  window.removeEventListener('resize', onResize);
  onBack(kind);
}

function step(d) {
  const keys = ORDER[st.kind];
  const i = keys.indexOf(st.key) + d;
  if (i < 0 || i >= keys.length) return;
  saved[st.kind] = keys[i];
  localStorage.setItem(STORE, JSON.stringify(saved));
  draw();
}

let rz = null;
const onResize = () => { clearTimeout(rz); rz = setTimeout(() => st && draw(), 200); };

function draw() {
  const { kind } = st;
  const keys = ORDER[kind];
  const key = keys.includes(saved[kind]) ? saved[kind] : keys[0];
  st.key = key;
  window.addEventListener('resize', onResize);

  // Soprano / alto
  const kinds = $('scaleKinds');
  kinds.innerHTML = '';
  kinds.classList.toggle('hidden', kind === 'flute');
  $('scaleLegend').classList.toggle('hidden', kind !== 'flute');
  for (const k of ['soprano', 'alto']) {
    const b = document.createElement('button');
    b.textContent = k === 'alto' ? 'Alto (F)' : 'Soprano (C)';
    b.className = k === kind ? 'on' : '';
    b.onclick = () => { if (k !== st.kind) { st.kind = k; draw(); listen(); } };
    kinds.appendChild(b);
  }
  // Every key, as chips
  const chips = $('scaleKeys');
  chips.innerHTML = '';
  for (const k of keys) {
    const b = document.createElement('button');
    b.textContent = KEYS[k].name.replace(' major', '');
    b.className = k === key ? 'on' : '';
    b.onclick = () => { saved[kind] = k; localStorage.setItem(STORE, JSON.stringify(saved)); draw(); };
    chips.appendChild(b);
  }
  const i = keys.indexOf(key);
  $('scalePrev').disabled = i === 0;
  $('scaleNext').disabled = i === keys.length - 1;
  $('scalePrev').textContent = i > 0 ? `← ${KEYS[keys[i - 1]].name}` : '←';
  $('scaleNext').textContent = i < keys.length - 1 ? `${KEYS[keys[i + 1]].name} →` : '→';

  const { notes, main } = scaleNotes(key, kind);
  const isMain = (j) => j >= main[0] && j <= main[1];
  const k = KEYS[key];
  const sopranoTwin = kind === 'alto' ? ORDER.soprano[i] : null;
  $('scaleTitle').textContent = k.name;
  const nSharps = Math.abs(k.count);
  $('scaleSub').textContent = [
    nSharps ? `${nSharps} ${k.count > 0 ? 'sharp' : 'flat'}${nSharps > 1 ? 's' : ''}: ${keySigNames(key)}` : 'No sharps or flats',
    `the scale: ${nameOf(notes[main[0]])} to ${nameOf(notes[main[1]])}, in color`,
    `every note of the key from ${nameOf(notes[0])} up to ${nameOf(notes[notes.length - 1])}`,
    sopranoTwin ? `same fingers as the soprano's ${KEYS[sopranoTwin].name}` : null,
  ].filter(Boolean).join(' · ');

  // The staff: clef, key signature, one whole note per column
  const sig = S.keySignature('treble', k.count, 48);
  const x0 = 48 + sig.width + 18 + LEFT;
  const xs = notes.map((_, j) => x0 + j * COL + COL / 2);
  const W = x0 + notes.length * COL + LEFT;
  Object.assign(st, { notes, xs, x0, W, heard: null });
  const top = -36, h = 186;
  let svg = `<svg viewBox="0 ${top} ${W} ${h}" xmlns="http://www.w3.org/2000/svg">`;
  svg += S.staffLines('treble', 4, W - 4) + sig.html;
  notes.forEach((n, j) => {
    const y = S.yTreble(n.step);
    svg += `<g id="sn${j}" class="sNote${isMain(j) ? '' : ' dim'}">${S.ledgerLines('treble', n.step, xs[j])}${S.noteShape(xs[j], y, false, 4).html}</g>`;
  });
  // A bracket over the one-octave scale
  const bx1 = xs[main[0]] - 14, bx2 = xs[main[1]] + 14, by = -20;
  svg += `<path d="M${bx1} ${by + 7}V${by}H${bx2}V${by + 7}" fill="none" stroke="${BLUE}" stroke-width="2"/>` +
    `<rect x="${(bx1 + bx2) / 2 - 64}" y="${by - 10}" width="128" height="20" fill="#fff"/>` +
    `<text x="${(bx1 + bx2) / 2}" y="${by + 5}" text-anchor="middle" class="sBracket">${k.name} scale</text>`;
  svg += '<g id="sGhost"></g></svg>';
  $('scaleStaff').innerHTML = svg;

  // The fingering under each note, lined up with it
  const pct = (x) => `${(x / W) * 100}%`;
  $('scaleFingers').innerHTML = notes.map((n, j) => {
    const pic = fingeringMini(n.midi, kind);
    return `<button class="sCol${isMain(j) ? '' : ' dim'}" id="sc${j}" style="left:${pct(xs[j] - COL / 2)};width:${pct(COL)}" data-midi="${n.midi}">` +
      `${pic || '<span class="sOut">—</span>'}<b>${nameOf(n)}</b></button>`;
  }).join('') + '<div class="sCol ghost hidden" id="scGhost"></div>';
  $('scaleBox').style.minWidth = `${Math.round(notes.length * 38 + 100)}px`;
  // as tall as the tallest fingering, which depends on how wide the columns came out
  const cols = [...$('scaleFingers').querySelectorAll('button.sCol')];
  $('scaleFingers').style.height = `${Math.max(...cols.map((c) => c.offsetHeight)) + 4}px`;
  // Tap a note to hear it
  const shift = setupFor(kind).transpose;
  for (const b of $('scaleFingers').querySelectorAll('button.sCol')) b.onclick = () => playTone(+b.dataset.midi + shift);
}

const keySigNames = (key) => {
  const acc = keyAccidentals(key);
  const order = KEYS[key].count > 0 ? ['F', 'C', 'G', 'D', 'A', 'E', 'B'] : ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  return order.filter((L) => acc[LETTERS.indexOf(L)]).map((L) => L + accText(acc[LETTERS.indexOf(L)])).join(' ');
};

// ---------- Listening ----------
function listen() {
  const setup = setupFor(st.kind);
  const shift = setup.transpose; // the microphone hears sounding pitch; the music is written
  const status = $('scaleHeard');
  status.textContent = '🎤 Starting the microphone…';
  let failed = false;
  startMic(
    (m) => st && light(m - shift),
    (m) => st && st.heard === m - shift && light(null),
    (v) => {
      $('scaleLevel').style.width = `${Math.round(v * 100)}%`;
      if (failed || !st) return;
      const hz = heardPitch();
      status.textContent = hz ? heardText(hz, shift) : '🎤 Listening… play any note';
    },
    { lowest: setup.lowest },
  ).then((r) => { if (!r.ok) { failed = true; status.textContent = `🎤 ${r.error}`; } });
}

function heardText(hz, shift) {
  const exact = 69 + 12 * Math.log2(hz / 440);
  const midi = Math.round(exact);
  const cents = Math.round((exact - midi) * 100);
  const n = st.notes.find((x) => x.midi === midi - shift) || spell(midi - shift, st.key); // C♭ in G♭ major, not B
  const tune = Math.abs(cents) <= 10 ? 'in tune' : `${Math.abs(cents)}¢ ${cents > 0 ? 'sharp' : 'flat'}`;
  const inKey = st.notes.some((x) => x.midi === midi - shift) || st.notes.some((x) => (x.midi - (midi - shift)) % 12 === 0);
  return `🎤 ${n ? nameOf(n) : '?'} · ${tune}${inKey ? '' : ` · not in ${KEYS[st.key].name}`}`;
}

// Light up the written note `m` (null: nothing).
function light(m) {
  st.heard = m;
  st.notes.forEach((n, j) => {
    const on = n.midi === m;
    $(`sn${j}`).style.color = on ? BLUE : '';
    $(`sc${j}`).classList.toggle('on', on);
  });
  const ghost = $('sGhost'), gcol = $('scGhost');
  ghost.innerHTML = '';
  gcol.classList.add('hidden');
  if (m == null || st.notes.some((n) => n.midi === m)) return;
  // Not in the scale: draw it between the notes it falls between.
  const n = spell(m, st.key);
  if (!n) return;
  const { notes, xs, x0, W } = st;
  let x;
  if (m < notes[0].midi) x = x0 - LEFT / 2 - 4;
  else if (m > notes[notes.length - 1].midi) x = xs[xs.length - 1] + COL / 2 + LEFT / 2;
  else { const j = notes.findIndex((q) => q.midi > m); x = (xs[j - 1] + xs[j]) / 2 + 8; } // a little right, so its sharp clears the note before
  const y = S.yTreble(n.step);
  const keyAcc = keyAccidentals(st.key)[n.letter];
  const sign = n.acc === keyAcc ? '' : n.acc === 0
    ? `<text x="${x - 21}" y="${y + 8}" font-size="26" fill="${BLUE}">♮</text>` : S.accidental(x - 21, y, n.acc, BLUE);
  ghost.innerHTML = `<g style="color:${BLUE}" opacity=".85">${S.ledgerLines('treble', n.step, x)}${sign}${S.noteShape(x, y, false, 4).html}</g>`;
  const pic = fingeringMini(m, st.kind);
  gcol.style.left = `${((x - COL / 2) / W) * 100}%`;
  gcol.style.width = `${(COL / W) * 100}%`;
  gcol.innerHTML = `${pic || '<span class="sOut">out of range</span>'}<b>${nameOf(n)}</b>`;
  gcol.classList.remove('hidden');
}
