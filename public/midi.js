// Talks to the piano over Web MIDI, both ways.
// initMIDI(onNote, onStatus):
//   onNote(midiNumber, velocity, timeMs) fires for each key press; timeMs is on the performance.now() clock.
//   onStatus({ supported, inputs: [names], outputs: [names], error }) fires whenever devices change.
let access = null;

export async function initMIDI(onNote, onStatus) {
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
        if (type === 0x90 && velocity > 0) onNote(note, velocity, e.timeStamp || performance.now());
      };
    }
    const outputs = [...access.outputs.values()].map((o) => o.name || 'MIDI device');
    onStatus({ supported: true, inputs, outputs, error: null });
  };

  access.onstatechange = attach;
  attach();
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

// Sounds to try for a metronome click through the piano.
export const CLICK_SOUNDS = {
  pianoHigh: { label: 'High piano note', channel: 0, note: 96, accentNote: 103, velocity: 45 },
  pianoTop: { label: 'Very high piano note', channel: 0, note: 105, accentNote: 108, velocity: 50 },
  drumStick: { label: 'Drum: side stick', channel: 9, note: 37, accentNote: 37, velocity: 80 },
  drumHat: { label: 'Drum: closed hi-hat', channel: 9, note: 42, accentNote: 42, velocity: 80 },
  drumBlock: { label: 'Drum: wood block', channel: 9, note: 77, accentNote: 76, velocity: 90 },
  drumMetronome: { label: 'Drum: metronome click', channel: 9, note: 33, accentNote: 34, velocity: 90 },
};
export const CLICK_KEY = 'sightReading.pianoClick';
export const chosenClick = () => CLICK_SOUNDS[localStorage.getItem(CLICK_KEY)] || CLICK_SOUNDS.pianoHigh;

// One metronome click through the piano.
export function pianoClick(atMs, accent, sound = chosenClick()) {
  return sendNote(accent ? sound.accentNote : sound.note, {
    channel: sound.channel,
    velocity: accent ? Math.min(127, sound.velocity + 25) : sound.velocity,
    atMs,
    durMs: 60,
  });
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export function midiName(m) {
  return NAMES[m % 12] + (Math.floor(m / 12) - 1);
}
