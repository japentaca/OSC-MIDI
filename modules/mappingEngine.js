/**
 * Utility functions for value transformation (OSC → MIDI)
 * Used by frontend for mapping calculations
 */

function transformValue(oscValue, oscRange, midiRange, extrapolation) {
  const oscMin = oscRange?.min ?? 0;
  const oscMax = oscRange?.max ?? 1;
  const midiMin = midiRange?.min ?? 0;
  const midiMax = midiRange?.max ?? 127;

  let normalized;
  if (oscMax === oscMin) {
    normalized = 0;
  } else {
    normalized = (oscValue - oscMin) / (oscMax - oscMin);
  }

  if (!extrapolation) {
    normalized = Math.max(0, Math.min(1, normalized));
  }

  let midiValue = normalized * (midiMax - midiMin) + midiMin;
  midiValue = Math.round(Math.max(0, Math.min(127, midiValue)));
  return midiValue;
}

module.exports = { transformValue };
