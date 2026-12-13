// Seed melodies for the melody lab: original 8-bar tunes, written offline (by an LLM),
// in scale degrees so one seed works in every key. 0 = tonic, 4 = the fifth, 7 = the
// tonic an octave up, -1 = the note below the tonic. Minor seeds use natural minor.
//
// Each seed is a question (bars 1-4, ends open on 4, 1 or 2) and an answer (bars 5-8,
// ends on the tonic), usually sharing their opening, like a real folk tune.
//
// Notes: <degree><length>. Lengths: w whole, h half, q quarter, e eighth (two in a beat
// are beamed), dq dotted quarter (always followed by an e), dh dotted half, s sixteenth
// (four in a beat), t triplet eighth (three in a beat). r is a quarter rest, hr a half rest.
// mode: 'major', 'minor' or 'any' (sounds fine either way).

export const SEEDS = [
  // ---- Five-finger tunes: degrees 0..4 ----
  { id: 'F1', mode: 'any', tune: '0q 1q 2q 0q | 2q 3q 4h | 4q 3q 2q 1q | 2q 1q 1h || 0q 1q 2q 0q | 2q 3q 4h | 4q 3q 2q 1q | 2q 1q 0h' },
  { id: 'F2', mode: 'any', tune: '2q 1q 0q 1q | 2q 4q 3h | 3q 2q 1q 2q | 3q 1q 4h || 2q 1q 0q 1q | 2q 4q 3h | 3q 2q 1q 3q | 2q 1q 0h' },
  { id: 'F3', mode: 'major', tune: '0h 2h | 4q 3q 2h | 1q 2q 3q 1q | 2h 4h || 0h 2h | 4q 3q 2q 1q | 2q 3q 2q 1q | 0w' },
  { id: 'F4', mode: 'any', tune: '4q 2q 3q 1q | 2q 0q 1h | 2q 3q 4q 2q | 3q 2q 1h || 4q 2q 3q 1q | 2q 0q 1h | 2q 4q 3q 1q | 1q 2q 0h' },
  { id: 'F5', mode: 'major', tune: '0q 2q 4q r | 3q 1q 2q r | 0q 2q 4q 3q | 2q 1q 1h || 0q 2q 4q r | 3q 1q 2q r | 3q 4q 2q 1q | 0w' },
  { id: 'F6', mode: 'major', tune: '2dq 3e 4q 2q | 3dq 2e 1h | 2q 3q 4q 3q | 2q 1q 1h || 2dq 3e 4q 2q | 3dq 2e 1q 0q | 1q 2q 3q 1q | 0w' },
  { id: 'F7', mode: 'any', tune: '0q 1e 2e 3q 1q | 2q 0q 4h | 3e 2e 1e 2e 3q 4q | 2q 1q 1h || 0q 1e 2e 3q 1q | 2q 0q 4h | 3e 4e 3e 2e 1q 2q | 0w' },
  { id: 'F8', mode: 'minor', tune: '0q 2q 1q 0q | 1q 2q 3h | 4q 3q 2q 1q | 2q 3q 4h || 4q 3q 2q 4q | 3q 2q 1h | 2q 1q 0q 1q | 0w' },
  { id: 'F9', mode: 'any', tune: '4h 3q 2q | 3h 2q 1q | 2q 1q 0q 2q | 1w || 4h 3q 2q | 3h 2q 1q | 2q 3q 1q 2q | 0w' },
  { id: 'F10', mode: 'major', tune: '2q 3q 4q 4q | 3q 2q 1h | 2q 1q 0q 2q | 1q 0q 1h || 2q 3q 4q 4q | 3q 2q 1q 0q | 1q 2q 3q 1q | 0w' },
  { id: 'F11', mode: 'any', tune: '0q 2q 1q 3q | 2q 4q 3h | 4q 2q 3q 1q | 2h 1h || 0q 2q 1q 3q | 2q 4q 3q 2q | 1q 3q 2q 1q | 0w' },
  { id: 'F12', mode: 'major', tune: '4q 4q 2q 0q | 1q 2q 3h | 3q 3q 1q 2q | 4w || 4q 4q 2q 0q | 1q 2q 3h | 3q 2q 1q 2q | 0w' },
  { id: 'F13', mode: 'any', tune: '0q 0q 1q 2q | 3q 2q 1h | 2q 2q 3q 4q | 3q 2q 1h || 0q 0q 1q 2q | 3q 2q 1q 0q | 4q 3q 2q 1q | 0w' },
  { id: 'F14', mode: 'any', tune: '2q 4q 2q 0q | 1q 3q 2h | 2q 4q 3q 1q | 2q 1q 1h || 2q 4q 2q 0q | 1q 3q 2h | 3q 1q 4q 2q | 1q 2q 0h' },
  { id: 'F15', mode: 'any', tune: '1q 2q 3q 4q | 3q 1q 2h | 0q 1q 2q 3q | 2q 1q 4h || 1q 2q 3q 4q | 3q 1q 2q 4q | 3q 1q 2q 1q | 0w' },
  { id: 'F16', mode: 'minor', tune: '0q 1q 2q 1q | 0q 2q 4h | 3q 2q 1q 2q | 1w || 0q 1q 2q 1q | 0q 2q 4q 3q | 2q 3q 2q 1q | 0w' },
  { id: 'F17', mode: 'minor', tune: '4q 3q 2h | 3q 2q 1h | 2q 1q 0q 2q | 1w || 4q 3q 2h | 3q 2q 1q 3q | 2q 4q 3q 1q | 0w' },
  { id: 'F18', mode: 'any', tune: '2q 2q 1q 0q | 1q 1q 2h | 3q 3q 2q 1q | 2q 3q 4h || 2q 2q 1q 0q | 1q 1q 2h | 3q 2q 1q 1q | 0w' },
  { id: 'F19', mode: 'major', tune: '0dh 1q | 2dh 3q | 4q 3q 2q 3q | 1w || 0dh 1q | 2dh 3q | 4q 2q 3q 1q | 0w' },
  { id: 'F20', mode: 'any', tune: '4q 3e 2e 3q 4q | 2q 1q 0h | 1q 2e 3e 4q 3q | 2h 1h || 4q 3e 2e 3q 4q | 2q 1q 0q 2q | 3e 2e 1e 2e 3q 1q | 0w' },

  // ---- Octave tunes: degrees 0..7 ----
  { id: 'O1', mode: 'major', tune: '0q 2q 4q 7q | 6q 4q 5h | 4q 3q 2q 3q | 4q 2q 1h || 0q 2q 4q 7q | 6q 4q 5h | 4q 6q 5q 3q | 2q 1q 0h' },
  { id: 'O2', mode: 'major', tune: '4q 5e 6e 7q 4q | 5q 3q 4h | 2q 3e 4e 5q 2q | 3q 2q 1h || 4q 5e 6e 7q 4q | 5q 3q 4q 7q | 6q 4q 3q 1q | 2q 1q 0h' },
  { id: 'O3', mode: 'major', tune: '2dq 3e 4q 7q | 6dq 5e 4h | 5q 4q 3q 2q | 3q 2q 1h || 2dq 3e 4q 7q | 6dq 5e 4h | 5q 3q 2q 1q | 0w' },
  { id: 'O4', mode: 'any', tune: '7q 6q 5q 4q | 5q 4q 3h | 4q 3q 2q 1q | 2q 3q 4h || 7q 6q 5q 4q | 5q 4q 3q 2q | 3q 2q 1q 2q | 0w' },
  { id: 'O5', mode: 'major', tune: '0q 4q 2q 4q | 7h 5h | 6q 5q 4q 3q | 2h 1h || 0q 4q 2q 4q | 7h 5q 4q | 3q 5q 2q 1q | 0w' },
  { id: 'O6', mode: 'any', tune: '0e 1e 2e 3e 4q 4q | 5e 4e 3e 2e 3q 3q | 4e 3e 2e 1e 2q 4q | 1w || 0e 1e 2e 3e 4q 4q | 5e 6e 7e 5e 4q 2q | 3e 2e 1e 2e 3q 1q | 0w' },
  { id: 'O7', mode: 'major', tune: '4q 4q 5q r | 3q 3q 4q r | 2q 3q 4q 5q | 4h 1h || 4q 4q 5q r | 3q 3q 4q r | 2q 4q 3q 1q | 0w' },
  { id: 'O8', mode: 'any', tune: '0dh 4q | 3dh 2q | 1q 2q 3q 5q | 4w || 0dh 4q | 3dh 2q | 1q 5q 4q 1q | 0w' },
  { id: 'O9', mode: 'major', tune: '7h 4q 5q | 6q 5q 4h | 3q 4q 5q 3q | 2h 1h || 7h 4q 5q | 6q 5q 4q 3q | 2q 4q 3q 1q | 0w' },
  { id: 'O10', mode: 'major', tune: '0q 2q 4e 5q 4e | 3q 2q 1h | 2e 3q 4e 5q 3q | 4w || 0q 2q 4e 5q 4e | 3q 2q 1q 5q | 4e 3q 2e 1q 2q | 0w' },
  { id: 'O11', mode: 'any', tune: '4q 7q 6q 5q | 4q 3q 2h | 3q 4q 5q 6q | 4w || 4q 7q 6q 5q | 4q 3q 2q 4q | 3q 1q 2q 1q | 0w' },
  { id: 'O12', mode: 'major', tune: '5q 4q 3q 4q | 5q 7q 6h | 4q 3q 2q 3q | 4w || 5q 4q 3q 4q | 5q 7q 6q 5q | 4q 2q 3q 1q | 0w' },
  { id: 'O13', mode: 'any', tune: '0q 1q 2q 4q | 3dq 2e 1h | 2q 3q 4q 6q | 5dq 4e 4h || 7q 6q 5q 4q | 3dq 4e 2h | 3q 2q 1q 2q | 0w' },

  { id: 'O14', mode: 'any', tune: '0q 1q 2q 3q | 4q 5q 6h | 7q 6q 5q 4q | 3q 2q 1h || 0q 1q 2q 3q | 4q 5q 6q 7q | 5q 4q 3q 2q | 1q 2q 0h' },
  { id: 'O15', mode: 'major', tune: '4q 5q 6q 7q | 6q 4q 5h | 3q 4q 5q 3q | 2h 1h || 4q 5q 6q 7q | 6q 4q 5q 3q | 2q 3q 1q 2q | 0w' },
  { id: 'O16', mode: 'any', tune: '7h 6q 5q | 4h 5q 3q | 4q 5q 6q 5q | 4w || 5q 6q 7q 6q | 5q 4q 3h | 2q 4q 3q 1q | 2q 1q 0h' },
  { id: 'O17', mode: 'major', tune: '2q 3q 4q 2q | 3q 4q 5h | 6q 5q 4q 6q | 5w || 7q 6q 5q 7q | 6q 5q 4h | 3q 2q 1q 3q | 2q 1q 0h' },
  { id: 'O18', mode: 'major', tune: '0dq 1e 2q 4q | 5dq 4e 3h | 4dq 5e 6q 7q | 6q 4q 3q 2q || 0dq 1e 2q 4q | 5dq 4e 3h | 2dq 3e 4q 2q | 1q 2q 0h' },
  { id: 'O19', mode: 'major', tune: '0q 2q 4e 5e 6q | 7h 5h | 6e 5e 4e 3e 4q 2q | 3h 1h || 0q 2q 4e 5e 6q | 7h 5h | 6e 5e 4e 3e 2q 3q | 1q 2q 0h' },

  // ---- Below the tonic: degrees -3..7 ----
  { id: 'B1', mode: 'any', tune: '-3q 0q 2q 1q | 0q -1q 0h | 1q 2q 3q 2q | 1q -1q -3h || -3q 0q 2q 1q | 0q -1q 0q 2q | 4q 3q 2q 1q | 0w' },
  { id: 'B2', mode: 'any', tune: '0q -1q -2q -3q | -2q 0q 2h | 1q 0q -1q 0q | 1h -3h || 0q -1q -2q -3q | -2q 0q 2q 4q | 3q 1q 2q -1q | 0w' },
  { id: 'B3', mode: 'major', tune: '0dq -1e -2q -3q | 0h 2h | 1dq 0e -1q 1q | -3w || 0dq -1e -2q -3q | 0h 2h | 4dq 3e 2q 1q | 0w' },
  { id: 'B4', mode: 'any', tune: '-3q -2e -1e 0q 2q | 1q 0e -1e 0h | 2q 3e 4e 3q 1q | -1h -3h || -3q -2e -1e 0q 2q | 1q 0e -1e 0q 4q | 3e 2e 1e 2e 3q -1q | 0w' },
  { id: 'B5', mode: 'major', tune: '0q 4q 7q 4q | 5q 3q 4h | 2q 0q -1q -3q | -2q 0q -1h || 0q 4q 7q 4q | 5q 3q 4q 2q | 3q 1q 2q -1q | 0w' },
  { id: 'B6', mode: 'minor', tune: '-3q 0q -1q 0q | 2q 1q 0h | -1q -2q -3q -2q | -1q 0q -3h || -3q 0q -1q 0q | 2q 1q 0q 2q | 3q 2q 1q -1q | 0w' },

  // ---- Minor tunes ----
  { id: 'M1', mode: 'minor', tune: '0q 1q 2q 4q | 3q 2q 1h | 2q 3q 4q 5q | 4w || 5q 4q 3q 2q | 3q 2q 1h | 2q 1q 0q -1q | 0w' },
  { id: 'M2', mode: 'minor', tune: '4q 4q 5q 4q | 3q 2q 2h | 3q 2q 1q 2q | 4w || 4q 4q 5q 4q | 3q 2q 2q 1q | 0q 2q 1q -1q | 0w' },
  { id: 'M3', mode: 'minor', tune: '0dq 1e 2q 0q | 4dq 3e 2h | 1dq 2e 3q 1q | 4w || 0dq 1e 2q 0q | 4dq 3e 2q 4q | 3q 2q 1q -1q | 0w' },
  { id: 'M4', mode: 'minor', tune: '4q 3e 2e 1q 2q | 0q 2q 4h | 5e 4e 3e 2e 3q 1q | 2q 3q 4h || 4q 3e 2e 1q 2q | 0q 2q 4q 7q | 6e 5e 4e 3e 2q 1q | 0w' },
  { id: 'M6', mode: 'minor', tune: '0q 2q 4q 5q | 4q 3q 2h | 3q 4q 5q 7q | 6q 5q 4q 2q || 0q 2q 4q 5q | 4q 3q 2q 1q | 2q 4q 3q 1q | 0w' },
  { id: 'M7', mode: 'minor', tune: '7q 6q 5q 4q | 3q 4q 5h | 4q 3q 2q 1q | 2w || 4q 5q 6q 7q | 6q 5q 4h | 3q 1q 2q 1q | 0w' },
  { id: 'M8', mode: 'minor', tune: '4q 2q 0q 2q | 4q 5q 4h | 3q 2q 1q 2q | 3q 4q 1h || 4q 2q 0q 2q | 4q 7q 6q 5q | 4q 3q 2q 1q | 0w' },
  { id: 'M9', mode: 'minor', tune: '0q 1e 2e 3q 4q | 5dq 4e 3h | 4q 5e 6e 7q 5q | 4w || 7q 6e 5e 4q 2q | 3dq 2e 1h | 2q 3e 2e 1q 2q | 0w' },
  { id: 'M10', mode: 'minor', tune: '2q 1q 0q 3q | 2q 1q 2h | 3q 4q 5q 7q | 4w || 2q 1q 0q 3q | 2q 1q 2q 4q | 5q 4q 3q 1q | 0w' },
  { id: 'M11', mode: 'minor', tune: '0q 1q 2q 3q | 4q 3q 2h | 3q 4q 5q 6q | 7q 6q 4h || 4q 5q 6q 5q | 4q 3q 2h | 3q 2q 1q 2q | 0w' },
  { id: 'M5', mode: 'minor', tune: '0q 2q 4q 2q | 5h 4h | 3q 2q 1q 3q | 2q 1q -1h || 0q 2q 4q 2q | 5h 4q 7q | 6q 4q 2q 1q | 0w' },
];
