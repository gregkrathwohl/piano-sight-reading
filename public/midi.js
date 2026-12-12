// Talks to the piano over Web MIDI, both ways.
// initMIDI(onNote, onStatus, onRelease):
//   onNote(midiNumber, velocity, timeMs) fires for each key press; timeMs is on the performance.now() clock.
//   onRelease(midiNumber, timeMs) fires when a key comes back up.
//   onStatus({ supported, inputs: [names], outputs: [names], error }) fires whenever devices change.
let access = null;

export async function initMIDI(onNote, onStatus, onRelease = () => {}) {
  if (!navigator.requestMIDIAccess) {
    onStatus({ supported: false, inputs: [], outputs: [], error: 'This browser has no Web MIDI support.' });
    return;
  }
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (err) {
    onStatus({ supported: true, inputs: [], outputs: [], error: 'MIDI access was blocked: ' + (err.message || err.name) });
    return;
  }

  const attach = () => {
    const inputs = [];
    for (const input of access.inputs.values()) {
      inputs.push(input.name || 'MIDI device');
      input.onmidimessage = (e) => {
        const [status, note, velocity] = e.data;
        const type = status & 0xf0;
        // Trust the event's own timestamp only if it's on our clock: a little in the past.
        // Some devices stamp MIDI on another clock, which would make every press look early.
        const now = performance.now();
        const lag = now - e.timeStamp;
        const t = e.timeStamp > 0 && lag >= -1 && lag < 40 ? e.timeStamp : now;
        if (type === 0x90 && velocity > 0) recordLag(lag, t === now);
        if (type === 0x90 && velocity > 0) onNote(note, velocity, t);
        else if (type === 0x80 || type === 0x90) onRelease(note, t); // note-off, or note-on with velocity 0
      };
    }
    const outputs = [...access.outputs.values()].map((o) => o.name || 'MIDI device');
    onStatus({ supported: true, inputs, outputs, error: null });
  };

  access.onstatechange = attach;
  attach();
}

// How the piano's timestamps compare with our clock, for the timing report.
const lags = [];
let ignored = 0;
function recordLag(lag, wasIgnored) {
  lags.push(Math.round(lag));
  if (lags.length > 200) lags.shift();
  if (wasIgnored) ignored++;
}
export function midiTimingStats() {
  if (!lags.length) return null;
  const sorted = [...lags].sort((a, b) => a - b);
  return { medianLagMs: sorted[sorted.length >> 1], minLagMs: sorted[0], maxLagMs: sorted[sorted.length - 1], ignored, presses: lags.length };
}
export function resetMidiTimingStats() {
  lags.length = 0;
  ignored = 0;
}

export const hasOutput = () => !!access && access.outputs.size > 0;

// Plays a note on the piano at `atMs` (performance.now() clock; now if omitted).
// channel is 0-15; channel 9 is the General MIDI drum channel.
export function sendNote(note, { channel = 0, velocity = 80, atMs, durMs = 80 } = {}) {
  if (!access) return false;
  const start = atMs ?? performance.now();
  for (const out of access.outputs.values()) {
    out.send([0x90 | channel, note, velocity], start);
    out.send([0x80 | channel, note, 0], start + durMs);
  }
  return access.outputs.size > 0;
}

// Silences the piano now: drops notes still queued to be sent, then turns off the given
// notes and sends "all notes off" (for anything missed).
export function allNotesOff(notes = [], channel = 0) {
  if (!access) return;
  for (const out of access.outputs.values()) {
    out.clear?.();
    for (const n of notes) out.send([0x80 | channel, n, 0]);
    out.send([0xb0 | channel, 123, 0]);
  }
}

// Sounds to try for a metronome click through the piano.
export const CLICK_SOUNDS = {
  // The very top key (C8): short and percussive. Beat 1 is the same key, played harder.
  topNote: { label: 'Top piano key', channel: 0, note: 108, accentNote: 108, velocity: 60, accentVelocity: 90 },
  pianoHigh: { label: 'High piano notes (a fifth higher on 1)', channel: 0, note: 96, accentNote: 103, velocity: 45 },
  pianoTop: { label: 'Very high piano note', channel: 0, note: 105, accentNote: 108, velocity: 50 },
  // Side stick: quiet on 2, 3 and 4, clearly harder on 1.
  drumStick: { label: 'Drum: side stick', channel: 9, note: 37, accentNote: 37, velocity: 46, accentVelocity: 85 },
  drumHat: { label: 'Drum: closed hi-hat', channel: 9, note: 42, accentNote: 42, velocity: 46, accentVelocity: 85 },
  // Wood block: the higher block on 1.
  drumBlock: { label: 'Drum: wood block', channel: 9, note: 77, accentNote: 76, velocity: 50, accentVelocity: 80 },
  drumClaves: { label: 'Drum: claves', channel: 9, note: 75, accentNote: 75, velocity: 46, accentVelocity: 85 },
  drumCowbell: { label: 'Drum: cowbell', channel: 9, note: 56, accentNote: 56, velocity: 40, accentVelocity: 75 },
  drumMetronome: { label: 'Drum: metronome click', channel: 9, note: 33, accentNote: 34, velocity: 90 },
};
CLICK_SOUNDS.xgKitStick = { label: 'Drum kit (bank 127): side stick', channel: 9, bank: 127, program: 0, note: 37, accentNote: 37, velocity: 85 };
CLICK_SOUNDS.xgKitClaves = { label: 'Drum kit (bank 127): claves', channel: 9, bank: 127, program: 0, note: 75, accentNote: 75, velocity: 85 };
CLICK_SOUNDS.xgKitHat = { label: 'Drum kit (bank 127): hi-hat', channel: 9, bank: 127, program: 0, note: 42, accentNote: 42, velocity: 85 };

export const CLICK_KEY = 'sightReading.pianoClick';
const CUSTOM_KEY = 'sightReading.pianoClickVoice';

// A voice picked in the voice explorer: { program, note }, played on channel 2.
export function customClick() {
  const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null');
  return v && { label: `Voice ${v.program}`, channel: 1, bank: 0, program: v.program, note: v.note, accentNote: v.note + 7, velocity: 70 };
}
export function setCustomClick(program, note) {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify({ program, note }));
  localStorage.setItem(CLICK_KEY, 'custom');
}
export const chosenClick = () =>
  (localStorage.getItem(CLICK_KEY) === 'custom' && customClick()) || CLICK_SOUNDS[localStorage.getItem(CLICK_KEY)] || CLICK_SOUNDS.topNote;

// Pick a voice on a channel: bank select, then program change.
export function setVoice(channel, program, bank = 0) {
  if (!access) return;
  for (const out of access.outputs.values()) {
    out.send([0xb0 | channel, 0, bank]);
    out.send([0xb0 | channel, 32, 0]);
    out.send([0xc0 | channel, program]);
  }
}

// Set up the click's voice before a round, if it needs one.
export function prepareClick(sound = chosenClick()) {
  if (sound.program !== undefined) setVoice(sound.channel, sound.program, sound.bank || 0);
}

// How loud the click is, from the Metronome volume setting (1 = the sound's own level).
let clickVolume = 0.8;
export const setClickVolume = (v) => { clickVolume = v; };
export const getClickVolume = () => clickVolume;

// One metronome click through the piano.
export function pianoClick(atMs, accent, sound = chosenClick()) {
  return sendNote(accent ? sound.accentNote : sound.note, {
    channel: sound.channel,
    velocity: Math.max(1, Math.round(clickVolume * (accent ? sound.accentVelocity ?? Math.min(127, sound.velocity + 25) : sound.velocity))),
    atMs,
    durMs: 60,
  });
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export function midiName(m) {
  return NAMES[m % 12] + (Math.floor(m / 12) - 1);
}
