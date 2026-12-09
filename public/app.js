import { initMIDI, midiName } from './midi.js';

// ---------- Notes ----------
// A "step" counts white keys: octave * 7 + letter index (C4 = 28, middle C).
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const stepOf = (name) => Number(name.slice(1)) * 7 + LETTERS.indexOf(name[0]);

function makeNote(step, acc = 0) {
  const letter = ((step % 7) + 7) % 7;
  const octave = Math.floor(step / 7);
  return { step, letter, octave, acc, midi: 12 * (octave + 1) + SEMITONES[letter] + acc };
}
const noteLabel = (n) => LETTERS[n.letter] + (n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : '') + n.octave;

// ---------- Levels ----------
const LEVELS = [
  { title: 'Middle C position', desc: 'Right hand, C to G', clef: 'treble', lo: 'C4', hi: 'G4' },
  { title: 'Treble octave', desc: 'Middle C up to C5', clef: 'treble', lo: 'C4', hi: 'C5' },
  { title: 'Whole treble staff', desc: 'Middle C up to G5', clef: 'treble', lo: 'C4', hi: 'G5' },
  { title: 'Bass C position', desc: 'Left hand, C3 to G3', clef: 'bass', lo: 'C3', hi: 'G3' },
  { title: 'Whole bass staff', desc: 'F2 up to middle C', clef: 'bass', lo: 'F2', hi: 'C4' },
  { title: 'Both clefs', desc: 'Jump between hands', clef: 'grand', lo: 'F2', hi: 'G5' },
  { title: 'Ledger lines', desc: 'C2 to C6', clef: 'grand', lo: 'C2', hi: 'C6' },
  { title: 'Sharps and flats', desc: 'Both clefs with accidentals', clef: 'grand', lo: 'F2', hi: 'G5', acc: true },
];
const ROUND_LENGTH = 20;

// ---------- Saved progress ----------
const STORE_KEY = 'sightReading.progress';
const progress = JSON.parse(localStorage.getItem(STORE_KEY) || '{"stars":{}}');
const saveProgress = () => localStorage.setItem(STORE_KEY, JSON.stringify(progress));
const starsFor = (i) => progress.stars[i] || 0;
const unlocked = (i) => i === 0 || starsFor(i - 1) >= 2;

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);
const show = (id) => {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
};
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// ---------- Sound for on-screen keys ----------
let audio;
function playTone(midi) {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + 1);
}

// ---------- Staff drawing ----------
// One coordinate system for a grand staff; single clefs crop the viewBox.
const HALF = 6;                       // pixels per step
const TREBLE_BOTTOM = 100;            // y of E4 line
const BASS_BOTTOM = 196;              // y of G2 line
const E4 = 30, G2 = 18;
const yTreble = (step) => TREBLE_BOTTOM - (step - E4) * HALF;
const yBass = (step) => BASS_BOTTOM - (step - G2) * HALF;
const VIEW = { treble: '0 10 300 150', bass: '0 106 300 150', grand: '0 10 300 246' };
const NOTE_X = 180;

function drawStaff(clef, note, color = '#111') {
  const parts = [];
  const line = (y, x1 = 20, x2 = 290) =>
    parts.push(`<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}" stroke="#333" stroke-width="1.4"/>`);

  const hasTreble = clef !== 'bass';
  const hasBass = clef !== 'treble';
  if (hasTreble) {
    for (let i = 0; i < 5; i++) line(TREBLE_BOTTOM - i * 2 * HALF);
    // Noto Music glyphs at 48px: one staff space per 12px. Offsets measured from the glyph ink.
    parts.push(`<text x="26" y="${yTreble(32) + 11}" class="clef" font-size="48">𝄞</text>`);
  }
  if (hasBass) {
    for (let i = 0; i < 5; i++) line(BASS_BOTTOM - i * 2 * HALF);
    parts.push(`<text x="26" y="${yBass(26) + 43}" class="clef" font-size="48">𝄢</text>`);
  }
  if (clef === 'grand') {
    parts.push(`<line x1="20" x2="20" y1="${yTreble(38)}" y2="${yBass(18)}" stroke="#333" stroke-width="2"/>`);
  }

  if (note) {
    // Middle C and above go on the treble staff in the grand staff.
    const onTreble = clef === 'treble' || (clef === 'grand' && note.step >= 28);
    const y = onTreble ? yTreble(note.step) : yBass(note.step);
    const toY = onTreble ? yTreble : yBass;
    const bottom = onTreble ? E4 : G2;
    const top = bottom + 8;
    for (let s = bottom - 2; s >= note.step; s -= 2) line(toY(s), NOTE_X - 16, NOTE_X + 16);
    for (let s = top + 2; s <= note.step; s += 2) line(toY(s), NOTE_X - 16, NOTE_X + 16);

    if (note.acc) {
      const sign = note.acc === 1 ? '♯' : '♭';
      const dy = note.acc === 1 ? 7 : 3;
      parts.push(`<text x="${NOTE_X - 30}" y="${y + dy}" class="clef" font-size="48" fill="${color}">${sign}</text>`);
    }
    // Whole note: a solid oval with a tilted hole.
    parts.push(
      `<g transform="translate(${NOTE_X} ${y})">` +
        `<ellipse rx="9" ry="6.2" fill="${color}"/>` +
        `<ellipse rx="4.6" ry="3.2" transform="rotate(-35)" fill="#f6f3ee"/>` +
      `</g>`
    );
  }

  const svg = $('staff');
  svg.setAttribute('viewBox', VIEW[clef]);
  svg.innerHTML = parts.join('');
}

// ---------- On-screen keyboard ----------
const keyEls = new Map(); // midi -> element

function buildKeyboard(level) {
  // Whole octaves covering the level, at least two octaves wide.
  let lo = Math.floor(stepOf(level.lo) / 7);
  let hi = Math.floor(stepOf(level.hi) / 7);
  while (hi - lo < 1) level.clef === 'bass' ? hi++ : lo--;

  const kb = $('keyboard');
  kb.innerHTML = '';
  keyEls.clear();
  const whiteCount = (hi - lo + 1) * 7;
  let w = 0;
  for (let oct = lo; oct <= hi; oct++) {
    for (let l = 0; l < 7; l++) {
      const midi = 12 * (oct + 1) + SEMITONES[l];
      const white = document.createElement('div');
      white.className = 'white';
      if (l === 0) white.textContent = 'C' + oct;
      addKey(white, midi);
      kb.appendChild(white);
      // Black key after C, D, F, G, A.
      if ([0, 1, 3, 4, 5].includes(l)) {
        const black = document.createElement('div');
        black.className = 'black';
        const width = 100 / whiteCount;
        black.style.left = `${(w + 1) * width - width * 0.3}%`;
        black.style.width = `${width * 0.6}%`;
        addKey(black, midi + 1);
        kb.appendChild(black);
      }
      w++;
    }
  }
}

function addKey(el, midi) {
  keyEls.set(midi, el);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    playTone(midi);
    onNotePlayed(midi);
  });
}

function flashKey(midi, cls) {
  const el = keyEls.get(midi);
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 350);
}

// ---------- Game ----------
let game = null;

function pickNote(level, previous) {
  const lo = stepOf(level.lo), hi = stepOf(level.hi);
  let note;
  do {
    const step = lo + Math.floor(Math.random() * (hi - lo + 1));
    let acc = 0;
    if (level.acc && Math.random() < 0.4) acc = Math.random() < 0.5 ? 1 : -1;
    note = makeNote(step, acc);
  } while (previous && note.midi === previous.midi);
  return note;
}

function startLevel(index) {
  const level = LEVELS[index];
  game = {
    index, level,
    count: 0, firstTry: 0, streak: 0, bestStreak: 0,
    times: [], missed: [],
    note: null, missedThis: false, shownAt: 0, locked: false,
  };
  $('levelName').textContent = `${index + 1}. ${level.title}`;
  buildKeyboard(level);
  show('game');
  nextNote();
}

function nextNote() {
  game.note = pickNote(game.level, game.note);
  game.missedThis = false;
  game.locked = false;
  game.shownAt = performance.now();
  drawStaff(game.level.clef, game.note);
  $('progress').textContent = `${game.count + 1} / ${ROUND_LENGTH}`;
  $('streak').textContent = `🔥 ${game.streak}`;
  $('bar').style.width = `${(game.count / ROUND_LENGTH) * 100}%`;
}

function onNotePlayed(midi) {
  if (!game || game.locked || $('game').classList.contains('hidden')) return;
  const fb = $('feedback');

  if (midi === game.note.midi) {
    flashKey(midi, 'right');
    game.locked = true;
    game.times.push((performance.now() - game.shownAt) / 1000);
    if (!game.missedThis) {
      game.firstTry++;
      game.streak++;
      game.bestStreak = Math.max(game.bestStreak, game.streak);
    }
    game.count++;
    fb.className = 'feedback good';
    fb.textContent = game.missedThis ? noteLabel(game.note) : `✓ ${noteLabel(game.note)}`;
    drawStaff(game.level.clef, game.note, '#1d7a3a');
    setTimeout(() => {
      fb.innerHTML = '&nbsp;';
      fb.className = 'feedback';
      game.count >= ROUND_LENGTH ? finishRound() : nextNote();
    }, 350);
  } else {
    flashKey(midi, 'wrong');
    if (!game.missedThis) game.missed.push(noteLabel(game.note));
    game.missedThis = true;
    game.streak = 0;
    $('streak').textContent = '🔥 0';
    fb.className = 'feedback bad';
    fb.textContent = `That was ${midiName(midi)}. Try again.`;
    const staff = $('staff');
    staff.classList.remove('shake');
    void staff.offsetWidth; // restart the animation
    staff.classList.add('shake');
  }
}

function finishRound() {
  const acc = game.firstTry / ROUND_LENGTH;
  const avg = game.times.reduce((a, b) => a + b, 0) / game.times.length;
  let stars = 0;
  if (acc >= 0.75) stars = 1;
  if (acc >= 0.9 && avg <= 3.5) stars = 2;
  if (acc >= 0.95 && avg <= 2) stars = 3;

  const before = starsFor(game.index);
  if (stars > before) {
    progress.stars[game.index] = stars;
    saveProgress();
  }

  $('stars').textContent = starText(stars);
  $('resultTitle').textContent =
    stars === 3 ? 'Perfect!' : stars === 2 ? 'Level passed!' : stars === 1 ? 'Getting there' : 'Keep practicing';
  $('accuracy').textContent = `${Math.round(acc * 100)}%`;
  $('avgTime').textContent = `${avg.toFixed(1)}s`;
  $('bestStreak').textContent = game.bestStreak;
  const misses = [...new Set(game.missed)];
  $('missed').textContent = misses.length ? `Missed: ${misses.join(', ')}` : '';

  const hasNext = game.index + 1 < LEVELS.length;
  $('next').classList.toggle('hidden', !(hasNext && unlocked(game.index + 1)));
  show('results');
}

// ---------- Menu ----------
function renderMenu() {
  const box = $('levels');
  box.innerHTML = '';
  LEVELS.forEach((level, i) => {
    const btn = document.createElement('button');
    const open = unlocked(i);
    btn.className = 'level' + (open ? '' : ' locked');
    btn.innerHTML =
      `<span class="num">Level ${i + 1}${open ? '' : ' · 🔒'}</span>` +
      `<span class="title">${level.title}</span>` +
      `<span class="desc">${level.desc}</span>` +
      `<span class="lvlStars">${starText(starsFor(i))}</span>`;
    if (open) btn.addEventListener('click', () => startLevel(i));
    box.appendChild(btn);
  });
  show('menu');
}

$('quit').addEventListener('click', renderMenu);
$('toMenu').addEventListener('click', renderMenu);
$('again').addEventListener('click', () => startLevel(game.index));
$('next').addEventListener('click', () => startLevel(game.index + 1));

// ---------- Piano ----------
initMIDI(
  (note) => {
    flashKey(note, 'down');
    onNotePlayed(note);
  },
  ({ supported, inputs }) => {
    const chip = $('midiChip');
    const on = supported && inputs.length > 0;
    chip.classList.toggle('on', on);
    chip.textContent = on ? `🎹 ${inputs[0]}` : 'No piano connected: tap the keys';
  }
);

renderMenu();
