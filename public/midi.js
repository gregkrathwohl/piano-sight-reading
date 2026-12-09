// Connects to every MIDI input the browser can see and reports note-on events.
// onNote(midiNumber, velocity, timeMs) fires for each key press; timeMs is on the performance.now() clock.
// onStatus({ supported, inputs: [names], error }) fires whenever the device list changes.
export async function initMIDI(onNote, onStatus) {
  if (!navigator.requestMIDIAccess) {
    onStatus({ supported: false, inputs: [], error: 'This browser has no Web MIDI support.' });
    return;
  }
  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (err) {
    onStatus({ supported: true, inputs: [], error: 'MIDI access was blocked: ' + (err.message || err.name) });
    return;
  }

  const attach = () => {
    const names = [];
    for (const input of access.inputs.values()) {
      names.push(input.name || 'MIDI device');
      input.onmidimessage = (e) => {
        const [status, note, velocity] = e.data;
        const type = status & 0xf0;
        if (type === 0x90 && velocity > 0) onNote(note, velocity, e.timeStamp || performance.now());
      };
    }
    onStatus({ supported: true, inputs: names, error: null });
  };

  access.onstatechange = attach;
  attach();
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export function midiName(m) {
  return NAMES[m % 12] + (Math.floor(m / 12) - 1);
}
