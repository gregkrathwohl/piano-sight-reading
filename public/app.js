import { initMIDI, midiName, CLICK_KEY, chosenClick, CLICK_SOUNDS, sendNote, pianoClick, setClickVolume } from './midi.js?v=dev';
import { $, show, starText, buildKeyboard, flashKey } from './ui.js?v=dev';
import * as S from './staff.js?v=dev';
import { noteLabel, randomNote, fingerFor, LETTERS, parseNote } from './notes.js?v=dev';
import { levelFor, MAX_LEVEL, migrateLevelV3, migrateLevelV4, migrateLevelV5, migrateLevelV6, isTuneLevel, isDrillLevel, prevCoreLevel } from './curriculum.js?v=dev';
import { startCheck, stopCheck, checkNote, checkRunning } from './check.js?v=dev';
import { INSTRUMENTS, instrumentSetup, fingeringSVG } from './instruments.js?v=dev';
import { startMic, stopMic, micRunning, heardPitch, takeRecording } from './pitch.js?v=dev';
import { openScales } from './scales.js?v=dev';
import { startReadAhead, stopReadAhead, quitReadAhead, readAheadNote, readAheadRelease, readAheadRunning, playReplay, stopReplay, onReplayStop, replayPlaying } from './readahead.js?v=dev';

// ---------- Modes and levels ----------

// The instrument you're playing. Recorder and guitar are heard through the microphone and
// have their own note-by-note lessons; the piano can use MIDI or the microphone.
const setups = {};
const instSetup = () => (setups[`${progress.instrument}/${progress.recorder}`] ??= instrumentSetup(progress.instrument, progress.recorder));
const usesMic = () => progress.instrument !== 'piano' || progress.pianoInput === 'mic';

// A round is read ahead (music in time with the click, always 16 bars) or note by note
// (one note at a time, waiting until you play it). Piano levels are all read ahead; the
// recorder's path mixes both; guitar only has note-by-note lessons for now.
const MODES = {
  notes: {
    help: 'Play the note you see. The picture shows how to finger it.',
    get levels() { return instSetup()?.levels ?? []; },
    length: 20, // notes
  },
  read: { length: 16 }, // bars
};

// Speed scales each level's own tempo, like a difficulty setting.
const SPEEDS = {
  slow: { label: '🐢 Slow', x: 0.8 },
  normal: { label: '🚶 Normal', x: 1 },
  fast: { label: '🐇 Fast', x: 1.25 },
  turbo: { label: '🚀 Super fast', x: 1.5 },
};

// ---------- Saved progress ----------
const STORE_KEY = 'sightReading.progress';
const progress = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
progress.instrument ??= 'piano';
progress.recorder ??= 'soprano'; // or 'alto'
progress.pianoInput ??= 'midi'; // or 'mic'
progress.instStars ??= {}; // note-by-note stars for other instruments, by instrument then level
progress.stars ??= {}; // note-by-note stars, by level index
progress.read ??= { stars: {}, length: 8, bpm: 60 };
progress.read.click ??= 'tablet';
progress.read.layout ??= 'page';
progress.read.style ??= 'tunes';
progress.read.dots ??= true;
progress.read.path ??= 'right';
progress.paths ??= { right: {}, left: {} }; // stars by level number
progress.read.pick ??= {}; // level chosen in the dropdown, by path
progress.read.speed ??= 'normal';
// The key's chords during the count-in: 'off', 'soft' or 'medium' (was on/off).
progress.read.hearKey = progress.read.hearKey === false ? 'off' : progress.read.hearKey === true ? 'soft' : progress.read.hearKey ?? 'soft';
progress.read.clickVolume ??= 'medium';
const CLICK_VOLUMES = { soft: 0.25, medium: 0.6, loud: 1 };
setClickVolume(CLICK_VOLUMES[progress.read.clickVolume] ?? 0.7);
progress.tests ??= { right: {}, left: {} }; // best test stars by level number
// Stars used to need two to pass; now one star passes. Old stars shift down one
// (old 3 stars ≈ new 2), so nothing counts as passed that wasn't before.
if (!progress.starsV2) {
  for (const book of [progress.paths, progress.tests]) {
    for (const side of Object.values(book || {})) for (const k of Object.keys(side)) side[k] = Math.max(0, side[k] - 1);
  }
  progress.starsV2 = true;
  localStorage.setItem('sightReading.progress', JSON.stringify(progress));
}
// Note-by-note: one star now passes, like read ahead (it used to take two). Old stars
// shift down one, so nothing counts as passed that wasn't before.
if (!progress.notesStarsV2) {
  for (const book of [progress.stars, ...Object.values(progress.instStars)]) {
    for (const k of Object.keys(book)) book[k] = Math.max(0, book[k] - 1);
  }
  progress.notesStarsV2 = true;
  localStorage.setItem('sightReading.progress', JSON.stringify(progress));
}
delete progress.micTuning; // no longer used: notes are graded against standard pitch
progress.history ??= []; // read-ahead rounds: { t, path, n, notes, rhythm, stars }
// Each key used to be 5 levels; now it's 9. Levels past the key of C move to the matching
// place in the longer path, and every level before your furthest one counts as passed.
if (!progress.levelsV3) {
  for (const path of ['right', 'left']) {
    const old = progress.paths[path] || {};
    const moved = {};
    let top = 0;
    for (const [k, v] of Object.entries(old)) {
      const n = migrateLevelV3(+k);
      moved[n] = Math.max(moved[n] || 0, v);
      if (v >= 1) top = Math.max(top, n);
    }
    for (let n = 1; n < top; n++) moved[n] ||= 1;
    progress.paths[path] = moved;
    const tests = {};
    for (const [k, v] of Object.entries(progress.tests[path] || {})) tests[migrateLevelV3(+k)] = v;
    progress.tests[path] = tests;
    if (progress.read.pick?.[path]) progress.read.pick[path] = migrateLevelV3(progress.read.pick[path]);
  }
  for (const h of progress.history) if (h.n) h.n = migrateLevelV3(h.n);
  progress.levelsV3 = true;
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}
// Tune levels were added between existing levels: stars move to their level's new number.
if (!progress.levelsV4) {
  const move = (book) => Object.fromEntries(Object.entries(book || {}).map(([k, v]) => [migrateLevelV4(+k), v]));
  for (const path of ['right', 'left']) {
    progress.paths[path] = move(progress.paths[path]);
    progress.tests[path] = move(progress.tests[path]);
    if (progress.read.pick?.[path]) progress.read.pick[path] = migrateLevelV4(progress.read.pick[path]);
  }
  for (const h of progress.history) if (h.n) h.n = migrateLevelV4(h.n);
  progress.levelsV4 = true;
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}
// Tune levels moved from inside each key to a set of three at its end.
if (!progress.levelsV5) {
  const move = (book) => {
    const out = {};
    for (const [k, v] of Object.entries(book || {})) { const m = migrateLevelV5(+k); out[m] = Math.max(out[m] || 0, v); }
    return out;
  };
  for (const path of ['right', 'left']) {
    progress.paths[path] = move(progress.paths[path]);
    progress.tests[path] = move(progress.tests[path]);
    if (progress.read.pick?.[path]) progress.read.pick[path] = migrateLevelV5(progress.read.pick[path]);
  }
  for (const h of progress.history) if (h.n) h.n = migrateLevelV5(h.n);
  progress.levelsV5 = true;
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}
// Finger drills were slotted into the sixteenth-note unit: stars move to their level's new
// number, and the drills start unplayed (they're optional, so nothing after them locks).
if (!progress.levelsV6) {
  const move = (book) => Object.fromEntries(Object.entries(book || {}).map(([k, v]) => [migrateLevelV6(+k), v]));
  for (const path of ['right', 'left']) {
    progress.paths[path] = move(progress.paths[path]);
    progress.tests[path] = move(progress.tests[path]);
    if (progress.read.pick?.[path]) progress.read.pick[path] = migrateLevelV6(progress.read.pick[path]);
  }
  for (const h of progress.history) if (h.n) h.n = migrateLevelV6(h.n);
  progress.levelsV6 = true;
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}
// Trophies, one per read-ahead level: 1 bronze (passed), 2 silver (passed again at the
// level's own tempo), 3 gold (the test, no helpers, ★★★). { tier, at }: at is when it last
// went up, so silver only counts rounds after bronze. Stars are just for the round now.
if (!progress.trophies) {
  progress.trophies = { right: {}, left: {} };
  const now = Date.now();
  for (const path of ['right', 'left']) {
    const nums = new Set([...Object.keys(progress.paths[path] || {}), ...Object.keys(progress.tests[path] || {})]);
    for (const k of nums) {
      const pass = (progress.paths[path][k] || 0) >= 1 || (progress.tests[path][k] || 0) >= 1;
      const tier = (progress.tests[path][k] || 0) === 3 ? 3 : pass ? 1 : 0;
      if (tier) progress.trophies[path][k] = { tier, at: now };
    }
  }
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}
// The recorder's lessons became levels on its path, between new play-in-time levels:
// stars move from lesson i to that lesson's place on the path.
if (!progress.recorderPathV1) {
  for (const kind of ['soprano', 'alto']) {
    const key = `recorder-${kind}`;
    const old = progress.instStars[key] || {};
    const lessonAt = instrumentSetup('recorder', kind).course.filter((l) => l.wait).map((l) => l.n);
    progress.paths[key] ??= {};
    for (const [i, v] of Object.entries(old)) if (lessonAt[i]) progress.paths[key][lessonAt[i]] = v;
  }
  progress.recorderPathV1 = true;
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}
progress.fingers ??= true;
const saveProgress = () => localStorage.setItem(STORE_KEY, JSON.stringify(progress));

const modeState = (mode) =>
  mode === 'notes' ? { stars: (progress.instStars[instSetup()?.key] ??= {}) } : progress.read;
const starsFor = (mode, i) => modeState(mode).stars[i] || 0;
const unlocked = (mode, i) => i === 0 || starsFor(mode, i - 1) >= 1;
// Read-ahead paths: levels are numbered from 1.
const pathStars = (path, n) => progress.paths[path][n] || 0;
const testStars = (path, n) => progress.tests[path][n] || 0;
// One star (or any medal) on a level opens the next.
const passed = (path, n) => pathStars(path, n) >= 1 || testStars(path, n) >= 1;
// Tune levels are optional: a level opens once the level before it that isn't a tune is passed.
// Passing a level you reached early (from All levels) doesn't open anything: progress goes
// through the levels before it, so your level and the Next button always agree.
// The level path being played: the piano's treble or bass, or the instrument's own.
const curPath = () => (instSetup()?.course ? instSetup().key : progress.read.path);
function course(path) {
  const own = instSetup()?.key === path ? instSetup().course : null;
  if (own) return { max: own.length, level: (n) => own[n - 1], prevCore: (n) => n - 1, optional: () => false, todo: () => false };
  return { max: MAX_LEVEL, level: (n) => levelFor(path, n), prevCore: prevCoreLevel, optional: isTuneLevel, todo: isDrillLevel };
}
const pathLabel = (path) => (path === 'left' ? 'Bass' : path === 'right' ? 'Treble' : instSetup()?.label ?? path);
function ensurePath(path) {
  for (const book of [progress.paths, progress.tests, progress.trophies]) book[path] ??= {};
}
const pathUnlocked = (path, n) => {
  const prev = course(path).prevCore(n);
  return n === 1 || prev < 1 || passed(path, prev);
};
// Read-ahead stars: both Notes and Rhythm must reach the bar, so the lower one decides.
// 85+ in both passes the level (1 star), 90+ is 2 stars, 98+ is 3 stars.
const STAR_BARS = [85, 90, 98];
function readStars(notes, rhythm) {
  return STAR_BARS.filter((t) => Math.min(notes, rhythm) >= t).length;
}
const MEDALS = ['', '🥉', '🥈', '🥇'];
const MEDAL_NAMES = ['', 'Bronze', 'Silver', 'Gold'];
const trophyOf = (path, n) => progress.trophies[path][n]?.tier || 0;
function raiseTrophy(path, n, tier) {
  if (tier <= trophyOf(path, n)) return false;
  progress.trophies[path][n] = { tier, at: Date.now() };
  return true;
}
// Silver and gold need the level's own tempo: Normal speed or faster.
const speedX = () => (SPEEDS[progress.read.speed] || SPEEDS.normal).x;
const atTempo = (x) => (x ?? 0) >= 1;
const highestUnlocked = (path) => {
  const max = course(path).max;
  let n = 1;
  while (n < max && pathUnlocked(path, n + 1)) n++;
  return n;
};
const stepName = (step) => LETTERS[((step % 7) + 7) % 7] + Math.floor(step / 7);

// ---------- Note-by-note mode ----------
const NOTE_X = 180;
let game = null; // the round being played: { mode, index, level, ... }

function drawSingle(clef, note, color = '#111') {
  const [vy, vh] = S.VIEW_Y[clef];
  const svg = $('staff');
  svg.setAttribute('viewBox', `0 ${vy} 300 ${vh}`);
  svg.classList.remove('wide', 'run');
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
  showFingering(note);
}

function showFingering(note) {
  const pic = note && progress.fingers ? fingeringSVG(progress.instrument, progress.recorder, note) : '';
  $('fingerPic').innerHTML = pic;
  $('fingerPic').classList.toggle('hidden', !pic);
}

// A run (scale or arpeggio) all on one staff: played notes green, the one to play black,
// the rest grey. done = how many are played.
const RUN_X = 84;
const RUN_GAP = 36;
function drawRun(clef, phrase, done) {
  const [vy, vh] = S.VIEW_Y[clef];
  const w = RUN_X + phrase.length * RUN_GAP;
  const svg = $('staff');
  svg.setAttribute('viewBox', `0 ${vy} ${w} ${vh}`);
  svg.classList.remove('wide');
  svg.classList.add('run');
  let html = S.staffLines(clef, 20, w - 10);
  phrase.forEach((note, i) => {
    const x = RUN_X + i * RUN_GAP;
    const y = S.noteY(clef, note.step);
    const color = i < done ? '#1d7a3a' : i === done ? '#111' : '#b8b8b8';
    html += S.ledgerLines(clef, note.step, x);
    if (note.acc) html += S.accidental(x - 22, y, note.acc, color);
    html += S.wholeNote(x, y, color);
  });
  svg.innerHTML = html;
  showFingering(phrase[done] ?? null);
}

// The next phrase of a runs lesson, in the lesson's order: scales first, then arpeggios.
function nextPhrase() {
  const runs = game.level.runs;
  const k = (game.phraseNo + 1) % runs.length;
  game.phraseNo = k;
  game.phrase = runs[k].map(parseNote);
  game.pos = 0;
}

function startNotes() {
  Object.assign(game, {
    count: 0, firstTry: 0, streak: 0, bestStreak: 0, marks: [],
    times: [], missed: [],
    note: null, missedThis: false, shownAt: 0, locked: false,
    correctAt: 0, prevBest: 0,
    phrase: null, pos: 0, phraseNo: -1,
  });
  $('staff').classList.remove('run');
  nextNote();
}

// A wrong key this soon after the right one counts as hitting two keys at once.
const CHORD_WINDOW_MS = 150;

function nextNote() {
  if (game.level.runs) {
    if (!game.phrase || game.pos >= game.phrase.length) nextPhrase();
    game.note = game.phrase[game.pos];
  } else game.note = randomNote(game.level, game.note);
  game.missedThis = false;
  game.locked = false;
  game.shownAt = performance.now();
  game.micEvents?.push(['shown', Math.round(game.shownAt), game.note.midi]);
  if (game.level.runs) drawRun(game.level.clef, game.phrase, game.pos);
  else drawSingle(game.level.clef, game.note);
  const endless = game.length === Infinity;
  $('progress').textContent = endless ? `${game.count + 1}` : `${Math.min(game.count + 1, game.length)} / ${game.length}`;
  $('streak').textContent = `🔥 ${game.streak}`;
  $('bar').style.width = endless ? '0' : `${(game.count / game.length) * 100}%`;
  renderMarks();
}

// A dot per note (green right first time, red missed, grey to come) and hearts for the
// misses you can still afford and pass.
function renderMarks() {
  const dots = $('marks');
  const on = game.mode === 'notes' && game.length !== Infinity;
  dots.classList.toggle('hidden', !on);
  $('hearts').classList.toggle('hidden', !on);
  document.querySelector('#game .bar').classList.toggle('hidden', on);
  if (!on) { $('hearts').textContent = ''; return; }
  let html = '';
  for (let i = 0; i < game.length; i++) {
    const cls = game.marks[i] || (i === game.count ? 'now' : '');
    html += `<i class="${cls}"></i>`;
  }
  dots.innerHTML = html;
  const left = allowedMisses(game.length) - game.marks.filter((m) => m === 'miss').length;
  $('hearts').textContent = left >= 0 ? (left ? '❤️'.repeat(left) : '🤍 no misses left') : '💔 can\'t pass this round';
}
// Passing takes 90% right first time.
const PASS = 0.9;
const allowedMisses = (n) => n - Math.ceil(PASS * n - 1e-9);

function notesNote(midi) {
  const fb = $('feedback');

  if (game.locked) {
    // Another key right after the correct one: two keys at once, so the note counts as missed.
    // (Not with the microphone: a held note can wobble to a neighbour as it ends.)
    const chord = !game.mic && midi !== game.note.midi && performance.now() - game.correctAt < CHORD_WINDOW_MS;
    if (chord && !game.missedThis) {
      game.missedThis = true;
      game.marks[game.count - 1] = 'miss';
      renderMarks();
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
    game.marks[game.count] ??= 'ok';
    game.count++;
    renderMarks();
    fb.className = 'feedback good';
    fb.textContent = game.missedThis ? noteLabel(game.note) : `✓ ${noteLabel(game.note)}`;
    const round = game;
    let wait = 350;
    if (game.level.runs) {
      // In a run the next note is already on the staff: move on quickly, pausing at the end.
      game.pos++;
      drawRun(game.level.clef, game.phrase, game.pos);
      wait = game.pos >= game.phrase.length ? 500 : 60;
    } else drawSingle(game.level.clef, game.note, '#1d7a3a');
    // A run finishes its phrase before the round ends.
    const done = () => game.count >= game.length && (!game.level.runs || game.pos >= game.phrase.length);
    setTimeout(() => {
      if (game !== round || $('game').classList.contains('hidden')) return;
      fb.innerHTML = '&nbsp;';
      fb.className = 'feedback';
      done() ? finishNotes() : nextNote();
    }, wait);
  } else {
    flashKey(midi, 'wrong');
    if (!game.missedThis) game.missed.push(noteLabel(game.note));
    game.missedThis = true;
    game.marks[game.count] = 'miss';
    renderMarks();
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
  if (game.mic) {
    sendMicReport();
  }
  const acc = game.firstTry / game.count;
  const avg = game.times.reduce((a, b) => a + b, 0) / game.times.length;
  const perfect = game.firstTry === game.count;
  // Stars need the whole round (at least 20 notes when endless), so quitting early can't earn them.
  const whole = game.length === Infinity ? game.count >= 20 : game.count >= game.length;
  // 1 star passes: 90% right first time, under 3.5 s a note on average.
  const fast = avg <= 3.5;
  let stars = 0;
  if (whole && acc >= PASS && fast) stars = 1;
  if (stars && acc >= 0.95 && avg <= 2.5) stars = 2;
  if (stars && perfect && avg <= 2) stars = 3;
  const need = game.count - allowedMisses(game.count);
  showResults({
    stars,
    title:
      !whole ? `${game.count} notes` :
      stars === 3 ? 'Perfect!' :
      stars ? 'Level passed!' :
      acc >= PASS ? 'Right notes, a bit slow: under 3.5 s a note passes' :
      `${game.firstTry} right: ${need} passes`,
    stats: [
      [`${game.firstTry}/${game.count}`, 'Right first time'],
      [`${avg.toFixed(1)}s`, 'Per note'],
    ],
  });
}

// ---------- Read-ahead mode ----------
function startRead() {
  startReadAhead(game.level, {
    bars: game.length,
    onFinish: finishRead,
    clickMode: progress.read.click,
    fingers: progress.fingers && !instSetup(), // piano finger numbers
    layout: progress.read.layout,
    dots: progress.read.dots,
    guide: progress.read.guide || 'cursor',
    hearKey: progress.read.hearKey,
    test: game.test,
  });
}

// Two scores out of 100. Notes: every note right, with extra notes counting
// against you like missed ones. Rhythm: how close to the beat the right notes were,
// and whether they were held for their full length (worked out in readahead.js).
function finishRead(r) {
  game.lastRun = r;
  // Ended early: everything after the quit counts as missed, so both scores shrink to the
  // share of the round you played. (Lines are written as you go, so the notes you didn't
  // reach don't exist yet to mark one by one.) Quitting before playing anything skips
  // scoring altogether: quitReadAhead goes straight back to the menu.
  const played = r.quit ? Math.max(0, Math.min(1, r.beats / r.totalBeats)) : 1;
  const notes = r.total ? Math.round((100 * r.hits * played) / (r.total + r.extra)) : 0;
  const rhythm = Math.round(r.rhythm * played);
  const stars = readStars(notes, rhythm);
  game.scored = true;
  progress.history.push({ t: Date.now(), path: game.level.path, n: game.index, notes, rhythm, stars, v: 2, x: game.speedX, test: game.test || undefined, warmup: game.warmup || undefined, quit: r.quit || undefined });
  if (game.test && stars > (progress.tests[game.level.path][game.index] || 0)) progress.tests[game.level.path][game.index] = stars;
  if (progress.history.length > 1000) progress.history.splice(0, progress.history.length - 1000);
  saveProgress();
  showResults({
    stars,
    title:
      r.quit && !stars ? 'Round ended early' :
      game.warmup ? (Math.min(notes, rhythm) >= 90 ? 'Nicely warmed up' : 'Warming up') :
      game.test ? (stars === 3 ? (atTempo(game.speedX) ? '🥇 Gold trophy!' : 'All three stars!') : stars ? 'Test passed!' : 'Not this time') :
      notes === 100 && rhythm === 100 ? 'Perfect!' :
      stars === 3 ? 'Excellent!' : stars === 2 ? 'Great!' : stars === 1 ? 'Level passed!' : 'Keep practicing',
    stats: [
      [notes, 'Notes'],
      [rhythm, 'Rhythm'],
    ],
  });
  sendReport(r, notes, rhythm, stars);
}

// ---------- Rounds ----------
// index: level index for note-by-note, level number (from 1) for read ahead.
// Shows the level's intro card first, unless skipIntro (Play again).
// test: play it with no helpers (no finger numbers, no colors or messages), graded at the end.
// warmup: a 16-bar round of an easier level that saves no stars and doesn't move you on.
function startLevel(mode, index, skipIntro = false, test = false, warmup = false) {
  // 'read' starts level `index` (from 1) of the current path; a wait-for-you level on it
  // plays note by note. 'notes' starts lesson `index` (from 0) of the instrument's lessons.
  let level = MODES[mode].levels?.[index];
  const onPath = mode === 'read';
  if (onPath) {
    const path = curPath();
    ensurePath(path);
    const base = course(path).level(index);
    if (base.wait) { mode = 'notes'; level = base; }
    else level = { ...base, bpm: Math.round(base.bpm * (SPEEDS[progress.read.speed] || SPEEDS.normal).x) };
    if (!warmup) {
      progress.read.pick[path] = index;
      saveProgress();
    }
  }
  const length = MODES[mode].length;
  game = { mode, index, level, length, test, warmup, speedX: speedX(), onPath };
  $('levelName').textContent = onPath
    ? `${test ? '🏆 Test · ' : warmup ? '🔥 Warm-up · ' : ''}${pathLabel(level.path)} · Level ${index} · ${level.title}`
    : `${index + 1}. ${level.title}`;
  $('feedback').innerHTML = '&nbsp;';
  $('feedback').className = 'feedback';
  if (!skipIntro) {
    $('introNum').textContent = onPath ? `${pathLabel(level.path)} · Level ${index}` : `Level ${index + 1}`;
    $('introTitle').textContent = test ? `Test: ${level.title}` : warmup ? `Warm-up: ${level.title}` : level.title;
    $('introNew').textContent = test ? 'No helpers this time' : warmup ? `A few levels back, to get your hands going. Scores here don't change your stars.` : mode === 'notes' && onPath ? `${level.desc} · no clock: take your time` : level.desc;
    const tip = test
      ? 'No finger numbers, no green or red, no hold bars. Just read and play, and keep going if you slip. You\'ll see how you did at the end. ★★★ at Normal speed or faster earns 🥇 gold.'
      : level.tip;
    $('introTip').textContent = tip || '';
    $('introTip').classList.toggle('hidden', !tip);
    const len = game.length === Infinity ? 'Endless' : mode === 'read' ? `${game.length} bars` : `${game.length} notes`;
    $('introFacts').textContent = mode === 'read' ? `${level.keyName} · ${level.bpm} beats a minute · ${len}` : len;
    $('introStart').onclick = () => beginRound();
    show('intro');
    return;
  }
  beginRound();
}

function beginRound() {
  const { mode, level } = game;
  $('streak').textContent = ''; // only note-by-note keeps a streak
  game.marks ??= [];
  renderMarks(); // hides the last note-by-note round's dots and hearts in read ahead
  // The keyboard takes note names; read-ahead levels give white-key steps.
  const kb = mode === 'read' ? { clef: level.clef, lo: stepName(level.lo - 1), hi: stepName(level.hi + 1) } : level;
  const setup = instSetup();
  // Recorder and guitar have no keyboard to tap: the microphone listens instead.
  if (setup) $('keyboard').innerHTML = '';
  else buildKeyboard(kb, onKey, onKeyUp);
  $('keyboard').classList.toggle('hidden', !!setup);
  if (!setup) $('fingerPic').classList.add('hidden');
  game.mic = usesMic();
  $('micBar').classList.toggle('hidden', !game.mic);
  if (game.mic) listen(setup);
  stopReplay();
  $('game').classList.remove('reviewing');
  $('staff').classList.remove('run');
  show('game');
  mode === 'notes' ? startNotes() : startRead();
}

// Microphone input: what you play arrives as sounding pitch, so take off the
// instrument's offset (soprano recorder +12, guitar -12) to get the written note.
function listen(setup) {
  const shift = setup?.transpose ?? 0;
  const status = $('micStatus');
  status.textContent = '🎤 Listening…';
  let failed = false;
  // With reports on, the round's sound and every detection are sent to the Mac afterwards.
  const record = !!localStorage.getItem(REPORT_KEY);
  game.micEvents = [];
  const round = game;
  startMic(
    (m, t) => { round.micEvents.push(['heard', Math.round(t), m - shift, round.note?.midi ?? null]); onKey(m - shift, t); },
    (m, t) => onKeyUp(m - shift, t),
    (v) => {
      $('micLevel').style.width = `${Math.round(v * 100)}%`;
      if (!failed) status.textContent = tunerText(heardPitch(), shift);
    },
    { lowest: setup?.lowest ?? 40, record },
  ).then((r) => { if (!r.ok) { failed = true; status.textContent = `🎤 ${r.error}`; } });
}

// "🎤 B · 12¢ sharp": the note being heard (as written) and how far off pitch it is.
function tunerText(hz, shift) {
  if (!hz) return '🎤 Listening…';
  const exact = 69 + 12 * Math.log2(hz / 440);
  const midi = Math.round(exact);
  const cents = Math.round((exact - midi) * 100);
  const tune = Math.abs(cents) <= 10 ? 'in tune' : `${Math.abs(cents)}¢ ${cents > 0 ? 'sharp' : 'flat'}`;
  return `🎤 ${midiName(midi - shift)} · ${tune}`;
}

// Reports on: send the Mac what the microphone heard this round, to check the detection.
async function sendMicReport() {
  if (!localStorage.getItem(REPORT_KEY)) return;
  const round = game;
  const rec = await takeRecording();
  postReport({
    kind: 'mic',
    time: new Date().toISOString(),
    instrument: progress.instrument,
    recorder: progress.recorder,
    transpose: instSetup()?.transpose ?? 0,
    level: { n: round.index, title: round.level.title },
    scores: { firstTry: round.firstTry, count: round.count },
    events: (round.micEvents || []).map(([k, t, ...rest]) => [k, Math.round(t - rec.startedAt), ...rest]),
    ...rec,
    userAgent: navigator.userAgent,
  }, (text) => console.log(text));
}

function showResults({ stars, title, stats }) {
  const shownStars = stars;
  if (game.warmup) return showWarmupResults(title, stats);
  // Practice earns stars; a test earns a medal (saved in finishRead) instead.
  const st = game.test ? { stars: {} } : game.onPath ? { stars: progress.paths[game.level.path] } : modeState(game.mode);
  // Read ahead: a level passes by filling a 3-star meter. Each round adds its stars and a
  // 0-star round takes one away, so one lucky round doesn't pass it; steady good ones do.
  const roundStars = stars;
  const consistent = game.mode === 'read' && !game.test;
  const wasPassed = (st.stars[game.index] || 0) >= 1;
  let meter = null;
  if (consistent && !wasPassed) {
    const steps = meterSteps(game.level.path, game.index);
    const after = steps.at(-1) ?? 0;
    const before = game.scored ? steps.at(-2) ?? 0 : after;
    meter = { before, after, goal: 'pass' };
    stars = after < METER ? 0 : Math.max(1, roundStars); // not passed yet: no stars saved
    if (after >= METER) title = 'Level passed!';
    else if (roundStars >= 1) title = `Good round! ${METER - after} more ★ to pass`;
  }
  if (stars > (st.stars[game.index] || 0)) {
    st.stars[game.index] = stars;
    saveProgress();
  }
  // Trophies: passing earns bronze; after that a second meter, filled at the level's own
  // tempo, earns silver; the test with ★★★ at tempo earns gold.
  let note = '';
  if (game.mode === 'read' && game.scored) {
    const path = game.level.path, n = game.index;
    let up = 0;
    if ((progress.paths[path][n] || 0) >= 1 || (progress.tests[path][n] || 0) >= 1) up = raiseTrophy(path, n, 1) ? 1 : 0;
    if (game.test && roundStars === 3 && atTempo(game.speedX) && raiseTrophy(path, n, 3)) up = 3;
    if (consistent && wasPassed && trophyOf(path, n) === 1) {
      if (atTempo(game.speedX)) {
        const steps = silverSteps(path, n);
        const after = steps.at(-1) ?? 0;
        meter = { before: steps.at(-2) ?? 0, after, goal: 'silver' };
        if (after >= METER && raiseTrophy(path, n, 2)) { up = 2; title = '🥈 Silver trophy!'; }
        else if (after < METER && roundStars >= 1) title = `Good round! ${METER - after} more ★ for silver`;
      } else note = '🥈 Silver needs Normal speed or faster';
    }
    if (up === 1) title += ' 🥉 Bronze trophy';
    if (game.test && trophyOf(path, n) < 3) note = roundStars === 3 ? '🥇 Gold needs Normal speed or faster' : '🥇 Gold needs ★★★';
    if (up) saveProgress();
  }
  // A newly unlocked level becomes the one the menu offers next.
  const max = game.onPath ? course(game.level.path).max : 0;
  if (game.onPath && game.index < max && pathUnlocked(game.level.path, game.index + 1)) {
    progress.read.pick[game.level.path] = game.index + 1;
    saveProgress();
  }
  $('stars').textContent = starText(shownStars);
  $('resultTitle').textContent = title;
  $('resultStats').innerHTML = stats.map(([v, label]) => `<div><b>${v}</b><span>${label}</span></div>`).join('');
  showMeter(meter, note);
  const canNext = game.onPath
    ? game.index < max && pathUnlocked(game.level.path, game.index + 1)
    : game.index + 1 < MODES[game.mode].levels.length && unlocked(game.mode, game.index + 1);
  // Not passed (yet): the main button is Try again, and the next level shows greyed out and locked.
  const passed = consistent ? (st.stars[game.index] || 0) >= 1 : stars > 0;
  // Stuck: several rounds here well under the bar. Suggest warming up a few levels back.
  const stuck = consistent && !passed && isStuck(game.level.path, game.index);
  $('stuckNote').classList.toggle('hidden', !stuck);
  if (stuck) {
    const back = warmupTarget(game.index);
    $('stuckWarm').textContent = `🔥 Warm up on level ${back}`;
    $('stuckWarm').onclick = () => { const real = game.index; startLevel('read', back, false, false, true); game.realLevel = real; };
  }
  const nextExists = game.onPath ? game.index < max : game.index + 1 < MODES[game.mode].levels.length;
  const showNext = passed ? canNext : nextExists && game.onPath;
  $('next').className = passed ? 'btn green' : 'btn';
  $('next').textContent = passed ? 'Next level' : 'Next level 🔒';
  $('again').className = passed || stuck ? 'btn' : 'btn green';
  $('again').textContent = passed ? 'Play again' : 'Try again';
  // Order: the main button first.
  const box = $('again').parentElement;
  if (passed) box.prepend($('next')); else { box.prepend($('again')); $('toMenu').before($('next')); }
  $('next').classList.toggle('hidden', !showNext); // after className, which resets it
  // Locked means locked: it shows, so you know there's a next level, but can't be tapped.
  $('next').disabled = !canNext;
  $('openReview').classList.toggle('hidden', !(game.mode === 'read' && game.lastRun?.canReplay));
  // The results sit over the page you just played; Review closes them to look at it.
  $('game').classList.remove('reviewing');
  $('results').classList.remove('hidden');
}

// Practice rounds on a level (not tests or warm-ups), oldest first.
const roundsOn = (path, n) => progress.history.filter((h) => h.path === path && h.n === n && h.v && !h.test && !h.warmup);
// The pass meter: rounds since the rule began (2026-12-15) add their stars, a 0-star round
// takes one away, and it stops once full. Returns the meter after each round.
const METER = 3;
function meterSteps(path, n) {
  return fillMeter(roundsOn(path, n).filter((h) => h.t >= METER_START));
}
// The silver meter: the same rule, over rounds at Normal speed or faster since bronze.
function silverSteps(path, n) {
  const since = progress.trophies[path][n]?.at ?? 0;
  return fillMeter(roundsOn(path, n).filter((h) => h.t > since && atTempo(h.x)));
}
function fillMeter(rounds) {
  let m = 0;
  return rounds.map((h) => {
    if (m < METER) m = h.stars ? Math.min(METER, m + h.stars) : Math.max(0, m - 1);
    return m;
  });
}
// Three star slots: the stars you had stay, new ones pop in, a lost one fades away.
// note: a line under the title when there's no meter (what the next trophy needs).
function showMeter(meter, note = '') {
  const box = $('meter');
  box.classList.toggle('hidden', !meter);
  $('meterText').classList.toggle('hidden', !meter && !note);
  $('meterText').textContent = note;
  $('stars').classList.toggle('hidden', !!meter); // one row of stars: the meter replaces this round's
  if (!meter) return;
  const { before, after } = meter;
  let html = '';
  for (let i = 0; i < METER; i++) {
    const had = i < before, has = i < after;
    const cls = has && had ? 'on' : has ? 'on pop' : had ? 'lose' : '';
    const delay = has && !had ? (i - before) * 0.25 + 0.3 : 0.4;
    html += `<i class="${cls}" style="animation-delay:${delay}s">★</i>`;
  }
  const change = after > before ? `+${after - before} ★ · ` : after < before ? '−1 ★ · ' : '';
  $('meterSlots').innerHTML = html;
  const goal = meter.goal === 'silver' ? ' for 🥈 silver' : ' to pass';
  $('meterText').textContent = `${change}${after} of ${METER}${after >= METER ? '' : goal}`;
}
// 5 rounds in a row on this level under 75, with no warm-up since the first of them.
const STUCK_ROUNDS = 5;
const STUCK_SCORE = 75;
function isStuck(path, n) {
  const rounds = roundsOn(path, n).slice(-STUCK_ROUNDS);
  if (rounds.length < STUCK_ROUNDS || rounds.some((h) => Math.min(h.notes, h.rhythm) >= STUCK_SCORE)) return false;
  return !progress.history.some((h) => h.path === path && h.warmup && h.t > rounds[0].t);
}
// Three levels back, skipping tune levels and wait-for-you levels.
function warmupTarget(n) {
  const c = course(curPath());
  let k = Math.max(1, n - 3);
  while (k > 1 && (c.optional(k) || c.level(k).wait)) k--;
  return k;
}

// A warm-up shows its scores but no stars, then offers another go or your real level.
function showWarmupResults(title, stats) {
  $('stuckNote').classList.add('hidden');
  showMeter(null);
  $('stars').textContent = '🔥';
  $('resultTitle').textContent = title;
  $('resultStats').innerHTML = stats.map(([v, label]) => `<div><b>${v}</b><span>${label}</span></div>`).join('');
  const real = game.realLevel;
  $('again').className = 'btn green';
  $('again').textContent = 'Keep warming up';
  $('next').className = 'btn';
  $('next').disabled = false;
  $('next').textContent = real ? `Play level ${real}` : 'Play your level';
  const box = $('again').parentElement;
  box.prepend($('again'));
  $('again').after($('next'));
  $('openReview').classList.toggle('hidden', !game.lastRun?.canReplay);
  $('game').classList.remove('reviewing');
  $('results').classList.remove('hidden');
}

// Every key press, from the piano or the screen.
function onKeyUp(midi, timeMs) {
  if (game?.mode === 'read') readAheadRelease(midi, timeMs);
}

function onKey(midi, timeMs) {
  if (checkRunning()) return checkNote(midi, timeMs);
  if (!game || $('game').classList.contains('hidden')) return;
  game.mode === 'notes' ? notesNote(midi) : readAheadNote(midi, timeMs);
}

// ---------- Menu ----------
// A row of choices; the picked one is highlighted.
function picker(id, values, current, label, onPick) {
  const box = $(id);
  box.innerHTML = '';
  for (const v of values) {
    const b = document.createElement('button');
    b.innerHTML = label(v);
    b.className = v === current ? 'on' : '';
    b.addEventListener('click', () => { onPick(v); saveProgress(); renderMenu(); });
    box.appendChild(b);
  }
}


function renderMenu() {
  stopReadAhead();
  stopReplay();
  stopMic();
  const setup = instSetup();
  picker('instruments', Object.keys(INSTRUMENTS), progress.instrument, (k) => INSTRUMENTS[k].name, (k) => { progress.instrument = k; });
  picker('recorderKinds', ['soprano', 'alto'], progress.recorder, (k) => (k === 'alto' ? 'Alto (F)' : 'Soprano (C)'), (k) => { progress.recorder = k; });
  $('recorderKinds').classList.toggle('hidden', progress.instrument !== 'recorder');
  const flute = progress.instrument === 'flute';
  $('scalesBtn').classList.toggle('hidden', progress.instrument !== 'recorder' && !flute);
  $('scalesBtn').onclick = () => (flute
    ? openScales('flute', () => renderMenu())
    : openScales(progress.recorder, (kind) => { progress.recorder = kind; saveProgress(); renderMenu(); }));
  picker('pianoInputs', ['midi', 'mic'], progress.pianoInput, (k) => (k === 'mic' ? '🎤 Microphone' : '🎹 MIDI cable'), (k) => { progress.pianoInput = k; });
  $('pianoInputRow').classList.toggle('hidden', !!setup);
  $('fingersLabel').textContent = setup ? 'Fingering pictures' : 'Finger numbers';
  const chip = $('midiChip');
  if (setup) { chip.textContent = `🎤 ${setup.label}`; chip.classList.add('on'); }
  else if (chip.dataset.midi) { chip.textContent = chip.dataset.midi; chip.classList.toggle('on', chip.textContent.startsWith('🎹')); }
  // The flute only has Notes & scales: no lessons, so none of their settings either.
  $('settingsCard').classList.toggle('hidden', flute);
  if (flute) {
    for (const id of ['readMenu', 'progressCard', 'notesMenu', 'speedCard']) $(id).classList.add('hidden');
    show('menu');
    return;
  }
  // Piano and recorder play a level path; guitar only has its note-by-note lessons for now.
  const mode = setup && !setup.course ? 'notes' : 'read';
  const m = MODES[mode];
  const read = mode === 'read';

  $('readMenu').classList.toggle('hidden', !read);
  if (!read) $('progressCard').classList.add('hidden');
  $('notesMenu').classList.toggle('hidden', read);
  for (const id of ['speedCard', 'clickRow', 'pianoSoundRow', 'layoutRow', 'dotsRow', 'guideRow', 'hearKeyRow', 'clickVolRow']) $(id).classList.toggle('hidden', !read);
  $('reportRow').classList.toggle('hidden', !read && !usesMic());

  picker('fingers', [true, false], progress.fingers, (on) => (on ? 'On' : 'Off'), (on) => { progress.fingers = on; });
  if (read || usesMic()) {
    const reporting = !!localStorage.getItem(REPORT_KEY);
    picker('reports', [true, false], reporting, (on) => (on ? 'On' : 'Off'), (on) => {
      if (on) localStorage.setItem(REPORT_KEY, MAC_REPORT_URL);
      else localStorage.removeItem(REPORT_KEY);
    });
    checkReportServer();
  }
  if (read) {
    picker('speeds', Object.keys(SPEEDS), progress.read.speed, (k) => SPEEDS[k].label, (k) => { progress.read.speed = k; });
    const CLICKS = { tablet: 'Tablet', piano: 'Piano', both: 'Both', off: 'Off' };
    picker('clicks', Object.keys(CLICKS), progress.read.click, (k) => CLICKS[k], (k) => { progress.read.click = k; });
    // Which sound the piano plays for the click; tapping one plays it so you can hear it.
    const usesPiano = progress.read.click === 'piano' || progress.read.click === 'both';
    $('pianoSoundRow').classList.toggle('hidden', !usesPiano);
    const current = Object.keys(CLICK_SOUNDS).find((k) => CLICK_SOUNDS[k] === chosenClick()) || 'other';
    const SOUND_NAMES = { topNote: 'Top key', pianoHigh: 'High notes', drumStick: 'Side stick', drumHat: 'Hi-hat', drumBlock: 'Wood block', drumClaves: 'Claves', drumCowbell: 'Cowbell' };
    // Tapping a sound (or a volume) plays one bar of it: 1 2 3 4.
    const sampleBar = () => {
      const s = chosenClick(), now = performance.now() + 50;
      for (let i = 0; i < 4; i++) pianoClick(now + i * 450, i === 0, s);
    };
    picker('pianoSounds', Object.keys(SOUND_NAMES), current, (k) => SOUND_NAMES[k], (k) => { localStorage.setItem(CLICK_KEY, k); sampleBar(); });
    picker('clickVols', Object.keys(CLICK_VOLUMES), progress.read.clickVolume, (k) => k[0].toUpperCase() + k.slice(1), (k) => {
      progress.read.clickVolume = k;
      setClickVolume(CLICK_VOLUMES[k]);
      if (usesPiano) sampleBar();
    });
    $('clickVolRow').classList.toggle('hidden', progress.read.click === 'off');
    picker('hearKeys', ['off', 'soft', 'medium'], progress.read.hearKey, (k) => k[0].toUpperCase() + k.slice(1), (k) => { progress.read.hearKey = k; });
    picker('layouts', ['page', 'whole', 'scroll'], progress.read.layout, (k) => ({ page: 'Page', whole: 'Whole page', scroll: 'Scrolling' })[k], (k) => { progress.read.layout = k; });
    picker('dots', [true, false], progress.read.dots, (on) => (on ? 'On' : 'Off'), (on) => { progress.read.dots = on; });
    picker('guides', ['cursor', 'count'], progress.read.guide || 'cursor',
      (k) => (k === 'cursor' ? 'Cursor' : 'Counts under the bars'), (k) => { progress.read.guide = k; });
    $('guideRow').classList.toggle('hidden', progress.read.layout === 'scroll');
    renderPath();
  } else {
    renderNoteLevels(m);
  }
  show('menu');
}

// Read ahead: treble or bass, the level you're on, and a dropdown to go back to any level.
function renderPath() {
  const path = curPath();
  ensurePath(path);
  $('clefs').classList.toggle('hidden', !!instSetup());
  picker('clefs', ['right', 'left'], progress.read.path,
    (k) => k === 'right'
      ? '<span class="clef">𝄞</span><span><b>Treble</b><small>Right hand</small></span>'
      : '<span class="clef">𝄢</span><span><b>Bass</b><small>Left hand</small></span>',
    (k) => { progress.read.path = k; });

  const top = highestUnlocked(path);
  const n = Math.min(progress.read.pick[path] || top, top);
  const lv = course(path).level(n);
  $('lvNum').textContent = `Level ${n}`;
  const tier = trophyOf(path, n);
  // A wait-for-you level just passes (✓); play-in-time levels earn trophies.
  $('lvStars').textContent = lv.wait ? (passed(path, n) ? '✓' : '') : MEDALS[tier];
  $('lvStars').title = lv.wait ? '' : tier ? `${MEDAL_NAMES[tier]} trophy` : '';
  $('testBtn').classList.toggle('hidden', !!lv.wait);
  $('warmBtn').classList.toggle('hidden', !!lv.wait);
  $('lvGoal').textContent = lv.wait
    ? `One note at a time, no clock. ${MODES.notes.length - allowedMisses(MODES.notes.length)} of ${MODES.notes.length} right first time passes.`
    : [
    'Fill 3 ★ to pass and earn 🥉 bronze.',
    `Next: 🥈 silver. Fill 3 ★ again at Normal speed or faster.`,
    'Next: 🥇 gold. Take the test: no helpers, ★★★, Normal speed or faster.',
    '🥇 Gold on this level.',
  ][tier];
  $('lvTitle').textContent = lv.title;
  $('lvDesc').textContent = lv.desc;
  $('play').onclick = () => startLevel('read', n);
  $('testBtn').textContent = tier === 3 ? '🥇 Take the test again' : '🏆 Take the test · go for gold';
  $('testBtn').classList.toggle('passed', tier === 3);
  $('testBtn').onclick = () => startLevel('read', n, false, true);
  $('warmBtn').onclick = () => { startLevel('read', warmupLevel(path, n), false, false, true); game.realLevel = n; };
  $('allLevels').onclick = () => renderSyllabus();

  renderProgress(path);
}

// Warm-up level: a few back from where you are, further if it's been a while.
function warmupLevel(path, n) {
  const last = progress.history.filter((h) => h.path === path).at(-1)?.t ?? 0;
  const days = (Date.now() - last) / 864e5;
  const back = days < 2 ? 3 : days < 7 ? 5 : 8;
  return Math.max(1, n - back);
}

// Every level on this path, in sections, each with its trophy.
// Opens scrolled to where you are. Locked levels can be tried after a warning.
function renderSyllabus() {
  const path = curPath();
  const c = course(path);
  const top = highestUnlocked(path);
  const trophies = [0, 0, 0, 0];
  let html = '';
  let unitName = null;
  for (let n = 1; n <= c.max; n++) {
    const lv = c.level(n);
    const tier = trophyOf(path, n);
    if (!lv.wait) trophies[tier]++;
    // Wait-for-you levels show a ✓ once passed; play-in-time levels show their trophy.
    const mark = lv.wait ? (passed(path, n) ? '✓' : '') : MEDALS[tier];
    if (lv.unit !== unitName) {
      if (unitName !== null) html += '</div>';
      unitName = lv.unit;
      html += `<h3 class="unitHead">${unitName}</h3><div class="unit">`;
    }
    // A drill behind your level that you haven't passed yet shows as still to do.
    const cls = n === top ? 'here' : n < top ? (c.todo(n) && !passed(path, n) ? 'done todo' : 'done') : 'locked';
    html +=
      `<button class="lvRow ${cls}" data-n="${n}"${n === top ? ' id="sylHere"' : ''}>` +
      `<span class="bubble">${n > top ? '🔒' : n}</span>` +
      `<span class="info"><b>${n > top ? `${n}. ` : ''}${lv.title}</b><small>${lv.desc}</small></span>` +
      `<span class="marks"><span class="medal${lv.wait ? ' check' : ''}" title="${!lv.wait && tier ? MEDAL_NAMES[tier] + ' trophy' : ''}">${mark}</span></span>` +
      `</button>`;
  }
  html += '</div>';
  $('sylList').innerHTML = html;
  $('sylTitle').textContent = `${pathLabel(path)} levels`;
  $('sylTotals').textContent = `🥇 ${trophies[3]}  🥈 ${trophies[2]}  🥉 ${trophies[1]}`;
  for (const row of $('sylList').querySelectorAll('.lvRow')) {
    row.addEventListener('click', () => {
      const n = +row.dataset.n;
      if (n <= top) return startLevel('read', n);
      $('lockedTitle').textContent = `Level ${n}: ${c.level(n).title}`;
      $('lockedTry').onclick = () => { $('lockedAsk').classList.add('hidden'); startLevel('read', n); };
      $('lockedAsk').classList.remove('hidden');
    });
  }
  show('syllabus');
  $('sylHere')?.scrollIntoView({ block: 'center' });

}

// After a round: each right note as a dot, above the line if late, below if early,
// across the round from left to right. The green band is what counts as on the beat (±90 ms).
// Under it, a report with the numbers, to help tell a steady delay from unsteady playing.
// Optional: send each round's report to a report server on the same Wi-Fi (see
// tools/report-server.py). Turned on by opening the game once with ?reportTo=https://<ip>:8443.
const REPORT_KEY = 'sightReading.reportTo';
const MAC_REPORT_URL = 'https://192.168.0.129:8443'; // the Mac on the home Wi-Fi
{
  const url = new URLSearchParams(location.search).get('reportTo');
  if (url !== null) {
    if (url) localStorage.setItem(REPORT_KEY, url);
    else localStorage.removeItem(REPORT_KEY);
    history.replaceState(null, '', location.pathname);
  }
}
function sendReport(r, notes, rhythm, stars) {
  const url = localStorage.getItem(REPORT_KEY);
  if (!url) return;
  const report = {
    time: new Date().toISOString(),
    level: { path: game.level.path, n: game.index, title: game.level.title, key: game.level.keyName, bpm: r.bpm },
    test: !!game.test,
    clickMode: r.clickMode,
    guide: progress.read.guide || 'cursor',
    speed: progress.read.speed || 'normal',
    scores: { notes, rhythm, stars },
    avgOffsetMs: Math.round(r.avgOffsetMs),
    midi: r.midi,
    timing: r.timing,
    missed: r.missed,
    extra: r.extra,
    userAgent: navigator.userAgent,
  };
  postReport(report, (text) => console.log(text));
}
// Send a report to the Mac, if reports are on; status(text) says how it went.
function postReport(report, status) {
  const url = localStorage.getItem(REPORT_KEY);
  if (!url) return;
  fetch(url.replace(/\/$/, '') + '/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) })
    .then((res) => status(res.ok ? 'Report sent to the Mac ✓' : `Report not sent (${res.status})`))
    .catch((err) => status(`Report not sent (${err.message}). In Settings, tap the "not connected" link and choose Proceed.`));
}

// Settings: say whether the Mac's report server can be reached. Chrome only reaches it after
// you've approved its homemade certificate once, so offer a link that opens it for that.
function checkReportServer() {
  const url = localStorage.getItem(REPORT_KEY);
  const el = $('reportStatus');
  if (!url) { el.textContent = ''; return; }
  el.textContent = 'checking…';
  fetch(url, { cache: 'no-store' }).then(
    () => { el.textContent = '· connected ✓'; },
    () => { el.innerHTML = `· not connected: <a href="${url}" target="_blank">tap here</a>, then Advanced → Proceed, and come back`; },
  );
}
addEventListener('focus', () => { if (!$('menu').classList.contains('hidden')) checkReportServer(); });

const METER_START = Date.UTC(2026, 11, 15, 12);
// A small line chart: the highest level reached on each day you practiced (last 14 practice days).
function renderProgress(path) {
  const rounds = progress.history.filter((h) => h.path === path);
  $('progressCard').classList.toggle('hidden', rounds.length === 0);
  if (!rounds.length) return;
  const days = [];
  let best = 0;
  const meters = {}; // level -> its pass meter, to apply the rule as it was then
  for (const h of rounds) {
    const good = h.v ? h.stars >= 1 : h.stars >= 2; // older rounds needed two stars
    // Before the meter (2026-12-15) one good round passed.
    let passed = good;
    if (h.t >= METER_START && !h.test) {
      if (h.warmup) passed = false;
      else {
        const m = meters[h.n] ?? 0;
        meters[h.n] = m >= METER ? m : h.stars ? Math.min(METER, m + h.stars) : Math.max(0, m - 1);
        passed = meters[h.n] >= METER;
      }
    }
    best = Math.max(best, passed ? Math.min(course(path).max, h.n + 1) : h.n);
    const day = new Date(h.t).toDateString();
    if (days.length && days[days.length - 1].day === day) days[days.length - 1].level = best;
    else days.push({ day, t: h.t, level: best });
  }
  const shown = days.slice(-14);
  const weekAgo = Date.now() - 7 * 864e5;
  const week = rounds.filter((h) => h.t > weekAgo).length;
  $('progressNote').textContent = `${week} ${week === 1 ? 'round' : 'rounds'} this week`;

  const W = 480, H = 120, L = 30, R = 80, T = 14, B = 22;
  const lo = Math.max(1, Math.min(...shown.map((d) => d.level)) - 2);
  const hi = Math.max(lo + 4, Math.max(...shown.map((d) => d.level)));
  const x = (i) => (shown.length === 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (shown.length - 1));
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  let svg = '';
  for (const v of [lo, Math.round((lo + hi) / 2), hi]) {
    svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#eee" stroke-width="1"/>` +
      `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="axis">${v}</text>`;
  }
  svg += `<text x="${x(0)}" y="${H - 4}" text-anchor="${shown.length === 1 ? 'middle' : 'start'}" class="axis">${fmt(shown[0].t)}</text>`;
  if (shown.length > 1) svg += `<text x="${x(shown.length - 1)}" y="${H - 4}" text-anchor="end" class="axis">${fmt(shown[shown.length - 1].t)}</text>`;
  if (shown.length > 1) {
    svg += `<polyline points="${shown.map((d, i) => `${x(i)},${y(d.level)}`).join(' ')}" fill="none" stroke="#58a700" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  shown.forEach((d, i) => {
    svg += `<g class="pt"><circle cx="${x(i)}" cy="${y(d.level)}" r="12" fill="transparent"/>` +
      `<circle cx="${x(i)}" cy="${y(d.level)}" r="5" fill="#58cc02" stroke="#fff" stroke-width="2"/>` +
      `<title>${fmt(d.t)}: level ${d.level}</title></g>`;
  });
  const last = shown[shown.length - 1];
  svg += `<text x="${x(shown.length - 1) + 10}" y="${y(last.level) + 5}" class="pLabel">Level ${last.level}</text>`;
  const chart = $('progressChart');
  chart.setAttribute('viewBox', `0 0 ${W} ${H}`);
  chart.innerHTML = svg;
}

function renderNoteLevels(m) {
  $('modeHelp').textContent = m.help + ' Get 90% right first time (1 star) to unlock the next level.';
  const box = $('levels');
  box.innerHTML = '';
  m.levels.forEach((level, i) => {
    const btn = document.createElement('button');
    const open = unlocked('notes', i);
    btn.className = 'level' + (open ? '' : ' locked');
    btn.innerHTML =
      `<span class="num">Level ${i + 1}${open ? '' : ' · 🔒'}</span>` +
      `<span class="title">${level.title}</span>` +
      `<span class="desc">${level.desc}</span>` +
      `<span class="lvlStars">${starText(starsFor('notes', i))}</span>`;
    if (open) btn.addEventListener('click', () => startLevel('notes', i));
    box.appendChild(btn);
  });
}

// Quitting mid-round still shows how you did.
$('quit').addEventListener('click', () => {
  if ($('game').classList.contains('reviewing')) {
    backToResults();
  } else if (game?.mode === 'read' && readAheadRunning()) {
    if (!quitReadAhead()) renderMenu();
  } else if (game?.mode === 'notes' && game.count > 0) {
    finishNotes();
  } else {
    renderMenu();
  }
});
$('lockedCancel').addEventListener('click', () => $('lockedAsk').classList.add('hidden'));
$('toMenu').addEventListener('click', renderMenu);

// Review: the results close, leaving the page exactly as it was when you finished, with
// buttons to hear what you played and how it should go.
const REVIEW_PLAY = { reviewMine: '▶ Hear mine', reviewRight: '▶ Hear it right' };
function resetReviewButtons() {
  for (const [id, text] of Object.entries(REVIEW_PLAY)) $(id).textContent = text;
}
$('openReview').addEventListener('click', () => {
  $('results').classList.add('hidden');
  $('game').classList.add('reviewing');
  resetReviewButtons();
});
for (const id of Object.keys(REVIEW_PLAY)) {
  $(id).addEventListener('click', () => {
    const wasThis = replayPlaying() && $(id).textContent.startsWith('■');
    stopReplay();
    if (wasThis) return;
    playReplay(id === 'reviewMine' ? 'mine' : 'correct');
    $(id).textContent = '■ Stop';
    onReplayStop(resetReviewButtons);
  });
}
function backToResults() {
  stopReplay();
  $('game').classList.remove('reviewing');
  $('results').classList.remove('hidden');
}
$('reviewDone').addEventListener('click', backToResults);
$('again').addEventListener('click', () => {
  const real = game.realLevel;
  startLevel(game.onPath ? 'read' : game.mode, game.index, true, game.test, game.warmup);
  game.realLevel = real;
});
$('introBack').addEventListener('click', renderMenu);
$('sylBack').addEventListener('click', renderMenu);
$('openCheck').addEventListener('click', () => {
  $('checkResult').classList.add('hidden');
  $('checkBeat').classList.add('hidden');
  $('checkHint').textContent = '';
  $('checkStart').textContent = 'Start';
  show('check');
});
$('checkBack').addEventListener('click', () => { stopCheck(); renderMenu(); });
$('checkStart').addEventListener('click', () => {
  $('checkStart').classList.add('hidden');
  $('checkSent').textContent = '';
  startCheck(progress.read.click, (result) => {
    $('checkStart').textContent = 'Again';
    $('checkStart').classList.remove('hidden');
    postReport({ time: new Date().toISOString(), ...result, userAgent: navigator.userAgent }, (t) => { $('checkSent').textContent = t; });
  });
});
$('next').addEventListener('click', () => (game.warmup ? startLevel('read', game.realLevel ?? highestUnlocked(game.level.path)) : startLevel(game.onPath ? 'read' : game.mode, game.index + 1)));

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
    chip.dataset.midi = chip.textContent;
  },
  onKeyUp
);

renderMenu();

// Installable as an app, and opens offline once visited (sw.js).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
