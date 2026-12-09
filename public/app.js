import { initMIDI, midiName } from './midi.js?v=dev';
import { $, show, starText, buildKeyboard, flashKey } from './ui.js?v=dev';
import * as S from './staff.js?v=dev';
import { noteLabel, randomNote, fingerFor } from './notes.js?v=dev';
import { startReadAhead, stopReadAhead, quitReadAhead, readAheadNote, readAheadRunning } from './readahead.js?v=dev';

// ---------- Modes and levels ----------
// Hand-position advice shown above the staff, plus five-finger positions for finger numbers.
const RH_C = { base: 'C4', side: 'right' };
const LH_C = { base: 'C3', side: 'left' };
const TIPS = {
  rhC: 'Right hand C position: thumb on middle C, one finger per key. C=1, D=2, E=3, F=4, G=5. Your hand never has to move.',
  lhC: 'Left hand C position: pinky on the C below middle C, one finger per key. C=5, D=4, E=3, F=2, G=1.',
  octave: 'More notes than fingers. Start in C position (thumb on middle C). For A, B and high C, slide your hand up, then come back. Keep your eyes on the music, not your hand.',
  lhWide: 'Left hand: start in C position (pinky on C3). Slide down for F, G, A, B below it, and up toward middle C.',
  staff: 'Read the distance, not each name: a step goes to the next key, a skip jumps over one. Let your hand move with the line.',
  both: 'Right hand plays the treble staff, left hand plays the bass staff. Middle C belongs to the right hand here.',
  ledger: 'Count ledger lines from the staff: the first line below the treble staff is middle C; the first above is A5.',
  acc: 'A sharp (♯) is the key just to the right, usually black. A flat (♭) is the key just to the left.',
  move: 'More notes than fingers. The small numbers show one good fingering: watch for the thumb tucking under or a finger crossing over, which is how your hand moves without looking.',
};

const MODES = {
  notes: {
    name: 'Note by note',
    help: 'One note at a time. Play it, and the next one appears.',
    levels: [
      { title: 'Middle C position', desc: 'Right hand, C to G', clef: 'treble', lo: 'C4', hi: 'G4', hand: RH_C, tip: TIPS.rhC },
      { title: 'Treble octave', desc: 'Middle C up to C5', clef: 'treble', lo: 'C4', hi: 'C5', tip: TIPS.octave },
      { title: 'Whole treble staff', desc: 'Middle C up to G5', clef: 'treble', lo: 'C4', hi: 'G5', tip: TIPS.staff },
      { title: 'Bass C position', desc: 'Left hand, C3 to G3', clef: 'bass', lo: 'C3', hi: 'G3', hand: LH_C, tip: TIPS.lhC },
      { title: 'Whole bass staff', desc: 'F2 up to middle C', clef: 'bass', lo: 'F2', hi: 'C4', tip: TIPS.lhWide },
      { title: 'Both clefs', desc: 'Jump between hands', clef: 'grand', lo: 'F2', hi: 'G5', tip: TIPS.both },
      { title: 'Ledger lines', desc: 'C2 to C6', clef: 'grand', lo: 'C2', hi: 'C6', tip: TIPS.ledger },
      { title: 'Sharps and flats', desc: 'Both clefs with accidentals', clef: 'grand', lo: 'F2', hi: 'G5', acc: true, tip: TIPS.acc },
    ],
    lengths: [20, 50, Infinity],
    lengthLabel: (n) => `${n} notes`,
  },
  read: {
    name: 'Read ahead',
    help: 'A melody scrolls toward the blue line. Play each note as it crosses, in time with the click.',
    levels: [
      { title: 'First steps', desc: 'Right hand C to G, stepping', clef: 'treble', lo: 'C4', hi: 'G4', motion: 'steps', hand: RH_C, tip: TIPS.rhC },
      { title: 'Steps and skips', desc: 'Right hand C to G', clef: 'treble', lo: 'C4', hi: 'G4', motion: 'skips', hand: RH_C, tip: TIPS.rhC },
      { title: 'Treble octave', desc: 'Middle C up to C5', clef: 'treble', lo: 'C4', hi: 'C5', motion: 'skips', tip: TIPS.move },
      { title: 'Left hand steps', desc: 'Bass C to G, stepping', clef: 'bass', lo: 'C3', hi: 'G3', motion: 'steps', hand: LH_C, tip: TIPS.lhC },
      { title: 'Left hand skips', desc: 'Bass C to G', clef: 'bass', lo: 'C3', hi: 'G3', motion: 'skips', hand: LH_C, tip: TIPS.lhC },
      { title: 'Treble with leaps', desc: 'Middle C up to G5', clef: 'treble', lo: 'C4', hi: 'G5', motion: 'leaps', tip: TIPS.move },
      { title: 'Bass with leaps', desc: 'F2 up to middle C', clef: 'bass', lo: 'F2', hi: 'C4', motion: 'leaps', tip: TIPS.move },
    ],
    lengths: [8, 16, Infinity],
    lengthLabel: (n) => `${n} bars`,
    tempos: [40, 60, 80, 100],
  },
};

// ---------- Saved progress ----------
const STORE_KEY = 'sightReading.progress';
const progress = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
progress.mode ??= 'notes';
progress.stars ??= {}; // note-by-note stars, by level index
progress.length ??= 20;
progress.read ??= { stars: {}, length: 8, bpm: 60 };
progress.read.click ??= 'tablet';
progress.read.layout ??= 'page';
progress.read.style ??= 'tunes';
progress.read.dots ??= true;
progress.fingers ??= true;
const saveProgress = () => localStorage.setItem(STORE_KEY, JSON.stringify(progress));

const modeState = (mode) =>
  mode === 'notes'
    ? { stars: progress.stars, get length() { return progress.length; }, set length(v) { progress.length = v; } }
    : progress.read;
const lengthValue = (v) => (v === 'endless' ? Infinity : v);
const starsFor = (mode, i) => modeState(mode).stars[i] || 0;
const unlocked = (mode, i) => i === 0 || starsFor(mode, i - 1) >= 2;

// ---------- Note-by-note mode ----------
const NOTE_X = 180;
let game = null; // the round being played: { mode, index, level, ... }

function drawSingle(clef, note, color = '#111') {
  const [vy, vh] = S.VIEW_Y[clef];
  const svg = $('staff');
  svg.setAttribute('viewBox', `0 ${vy} 300 ${vh}`);
  svg.classList.remove('wide');
  let html = S.staffLines(clef, 20, 290);
  if (note) {
    const y = S.noteY(clef, note.step);
    html += S.ledgerLines(clef, note.step, NOTE_X);
    if (note.acc) html += S.accidental(NOTE_X - 30, y, note.acc, color);
    html += S.wholeNote(NOTE_X, y, color);
    const finger = progress.fingers && fingerFor(game.level, note.step);
    if (finger) html += S.fingering(NOTE_X, y, false, finger);
  }
  svg.innerHTML = html;
}

function startNotes() {
  Object.assign(game, {
    count: 0, firstTry: 0, streak: 0, bestStreak: 0,
    times: [], missed: [],
    note: null, missedThis: false, shownAt: 0, locked: false,
    correctAt: 0, prevBest: 0,
  });
  nextNote();
}

// A wrong key this soon after the right one counts as hitting two keys at once.
const CHORD_WINDOW_MS = 150;

function nextNote() {
  game.note = randomNote(game.level, game.note);
  game.missedThis = false;
  game.locked = false;
  game.shownAt = performance.now();
  drawSingle(game.level.clef, game.note);
  const endless = game.length === Infinity;
  $('progress').textContent = endless ? `${game.count + 1}` : `${game.count + 1} / ${game.length}`;
  $('streak').textContent = `🔥 ${game.streak}`;
  $('bar').style.width = endless ? '0' : `${(game.count / game.length) * 100}%`;
}

function notesNote(midi) {
  const fb = $('feedback');

  if (game.locked) {
    // Another key right after the correct one: two keys at once, so the note counts as missed.
    const chord = midi !== game.note.midi && performance.now() - game.correctAt < CHORD_WINDOW_MS;
    if (chord && !game.missedThis) {
      game.missedThis = true;
      game.firstTry--;
      game.streak = 0;
      game.bestStreak = game.prevBest;
      game.missed.push(noteLabel(game.note));
      flashKey(midi, 'wrong');
      fb.className = 'feedback bad';
      fb.textContent = `Two keys: ${noteLabel(game.note)} and ${midiName(midi)}`;
      $('streak').textContent = '🔥 0';
    }
    return;
  }

  if (midi === game.note.midi) {
    flashKey(midi, 'right');
    game.locked = true;
    game.correctAt = performance.now();
    game.prevBest = game.bestStreak;
    game.times.push((performance.now() - game.shownAt) / 1000);
    if (!game.missedThis) {
      game.firstTry++;
      game.streak++;
      game.bestStreak = Math.max(game.bestStreak, game.streak);
    }
    game.count++;
    fb.className = 'feedback good';
    fb.textContent = game.missedThis ? noteLabel(game.note) : `✓ ${noteLabel(game.note)}`;
    drawSingle(game.level.clef, game.note, '#1d7a3a');
    const round = game;
    setTimeout(() => {
      if (game !== round || $('game').classList.contains('hidden')) return;
      fb.innerHTML = '&nbsp;';
      fb.className = 'feedback';
      game.count >= game.length ? finishNotes() : nextNote();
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

function finishNotes() {
  const acc = game.firstTry / game.count;
  const avg = game.times.reduce((a, b) => a + b, 0) / game.times.length;
  const perfect = game.firstTry === game.count;
  // Stars need at least 20 notes, so quitting an endless run early can't earn them.
  let stars = 0;
  if (game.count >= 20) {
    if (acc >= 0.75) stars = 1;
    if (acc >= 0.9 && avg <= 3.5) stars = 2;
    if (perfect && avg <= 2) stars = 3;
  }
  showResults({
    stars,
    title:
      game.count < 20 ? `${game.count} notes` :
      perfect ? (stars === 3 ? 'Perfect!' : 'No mistakes! Now go faster') :
      stars === 2 ? 'Level passed!' : stars === 1 ? 'Getting there' : 'Keep practicing',
    stats: [
      [`${game.firstTry} / ${game.count}`, 'right first try'],
      [`${avg.toFixed(1)}s`, 'average per note'],
      [game.bestStreak, 'best streak'],
    ],
    missed: game.missed,
  });
}

// ---------- Read-ahead mode ----------
function startRead() {
  startReadAhead(game.level, {
    bpm: progress.read.bpm,
    bars: game.length,
    onFinish: finishRead,
    clickMode: progress.read.click,
    fingers: progress.fingers,
    layout: progress.read.layout,
    style: progress.read.style,
    dots: progress.read.dots,
  });
}

function finishRead(r) {
  const acc = r.total ? r.hits / r.total : 0;
  const onTimePct = r.hits ? r.onTime / r.hits : 0;
  const perfect = r.total > 0 && r.onTime === r.total && r.extra === 0;
  // Stars need at least 4 bars, so quitting early can't earn them.
  let stars = 0;
  if (r.total >= 16) {
    if (acc >= 0.7) stars = 1;
    if (acc >= 0.85) stars = 2;
    if (acc >= 0.95 && onTimePct >= 0.8 && r.extra === 0) stars = 3;
  }
  showResults({
    stars,
    title:
      r.total < 16 ? `${r.total} notes` :
      perfect ? 'Perfect!' :
      stars === 3 ? 'Excellent!' : stars === 2 ? 'Level passed!' : stars === 1 ? 'Getting there' : 'Keep practicing',
    stats: [
      [`${r.hits} / ${r.total}`, 'right notes'],
      [`${Math.round(onTimePct * 100)}%`, 'on the beat'],
      [r.extra, 'extra notes'],
    ],
    missed: r.missed,
    note: `${progress.read.bpm} BPM · off the beat by ${Math.round(r.avgOffsetMs)} ms on average`,
  });
}

// ---------- Rounds ----------
function startLevel(mode, index) {
  const level = MODES[mode].levels[index];
  game = { mode, index, level, length: lengthValue(modeState(mode).length) };
  $('levelName').textContent = `${index + 1}. ${level.title}`;
  $('feedback').innerHTML = '&nbsp;';
  $('feedback').className = 'feedback';
  $('tip').textContent = level.tip || '';
  $('tip').classList.toggle('hidden', !level.tip);
  buildKeyboard(level, onKey);
  show('game');
  mode === 'notes' ? startNotes() : startRead();
}

function showResults({ stars, title, stats, missed, note }) {
  const st = modeState(game.mode);
  if (stars > (st.stars[game.index] || 0)) {
    st.stars[game.index] = stars;
    saveProgress();
  }
  $('stars').textContent = starText(stars);
  $('resultTitle').textContent = title;
  $('resultStats').innerHTML = stats.map(([v, label]) => `<div><b>${v}</b><span>${label}</span></div>`).join('');
  const misses = [...new Set(missed)];
  $('missed').textContent = (note ? note + '. ' : '') + (misses.length ? `Missed: ${misses.join(', ')}` : '');
  const hasNext = game.index + 1 < MODES[game.mode].levels.length;
  $('next').classList.toggle('hidden', !(hasNext && unlocked(game.mode, game.index + 1)));
  show('results');
}

// Every key press, from the piano or the screen.
function onKey(midi, timeMs) {
  if (!game || $('game').classList.contains('hidden')) return;
  game.mode === 'notes' ? notesNote(midi) : readAheadNote(midi, timeMs);
}

// ---------- Menu ----------
function picker(id, values, current, label, onPick) {
  const box = $(id);
  box.innerHTML = '';
  for (const v of values) {
    const b = document.createElement('button');
    b.textContent = label(v);
    b.className = v === current ? 'primary' : '';
    b.addEventListener('click', () => { onPick(v); saveProgress(); renderMenu(); });
    box.appendChild(b);
  }
}

function renderMenu() {
  stopReadAhead();
  const mode = progress.mode;
  const m = MODES[mode];
  const st = modeState(mode);

  picker('modes', Object.keys(MODES), mode, (k) => MODES[k].name, (k) => { progress.mode = k; });
  $('modeHelp').textContent = m.help + ' Get 2 stars to unlock the next level.';
  picker('lengths', m.lengths, lengthValue(st.length), (n) => (n === Infinity ? 'Endless' : m.lengthLabel(n)),
    (n) => { st.length = n === Infinity ? 'endless' : n; });
  $('tempos').classList.toggle('hidden', !m.tempos);
  if (m.tempos) picker('tempos', m.tempos, progress.read.bpm, (b) => `${b} BPM`, (b) => { progress.read.bpm = b; });
  $('clicks').classList.toggle('hidden', mode !== 'read');
  const CLICKS = { tablet: 'Click: tablet', piano: 'Click: piano', both: 'Click: both', off: 'No click' };
  if (mode === 'read') picker('clicks', Object.keys(CLICKS), progress.read.click, (k) => CLICKS[k], (k) => { progress.read.click = k; });
  for (const id of ['layouts', 'styles', 'dots']) $(id).classList.toggle('hidden', mode !== 'read');
  if (mode === 'read') {
    picker('layouts', ['page', 'scroll'], progress.read.layout, (k) => (k === 'page' ? 'Page' : 'Scrolling'), (k) => { progress.read.layout = k; });
    picker('styles', ['tunes', 'wander'], progress.read.style, (k) => (k === 'tunes' ? 'Tunes' : 'Wandering'), (k) => { progress.read.style = k; });
    picker('dots', [true, false], progress.read.dots, (on) => (on ? 'Beat dots' : 'No beat dots'), (on) => { progress.read.dots = on; });
  }
  picker('fingers', [true, false], progress.fingers, (on) => (on ? 'Finger numbers' : 'No finger numbers'), (on) => { progress.fingers = on; });

  const box = $('levels');
  box.innerHTML = '';
  m.levels.forEach((level, i) => {
    const btn = document.createElement('button');
    const open = unlocked(mode, i);
    btn.className = 'level' + (open ? '' : ' locked');
    btn.innerHTML =
      `<span class="num">Level ${i + 1}${open ? '' : ' · 🔒'}</span>` +
      `<span class="title">${level.title}</span>` +
      `<span class="desc">${level.desc}</span>` +
      `<span class="lvlStars">${starText(starsFor(mode, i))}</span>`;
    if (open) btn.addEventListener('click', () => startLevel(mode, i));
    box.appendChild(btn);
  });
  show('menu');
}

// Quitting mid-round still shows how you did.
$('quit').addEventListener('click', () => {
  if (game?.mode === 'read' && readAheadRunning()) {
    if (!quitReadAhead()) renderMenu();
  } else if (game?.mode === 'notes' && game.count > 0) {
    finishNotes();
  } else {
    renderMenu();
  }
});
$('toMenu').addEventListener('click', renderMenu);
$('again').addEventListener('click', () => startLevel(game.mode, game.index));
$('next').addEventListener('click', () => startLevel(game.mode, game.index + 1));

// ---------- Piano ----------
initMIDI(
  (note, velocity, timeMs) => {
    flashKey(note, 'down');
    onKey(note, timeMs);
  },
  ({ supported, inputs }) => {
    const chip = $('midiChip');
    const on = supported && inputs.length > 0;
    chip.classList.toggle('on', on);
    chip.textContent = on ? `🎹 ${inputs[0]}` : 'No piano connected: tap the keys';
  }
);

renderMenu();
