const midiController = require('./midiController');
const sseManager = require('./sseManager');

let mappings = [];

function initialize(initialMappings) {
  mappings = initialMappings || [];
}

function getMappings() {
  return mappings;
}

function addMapping(mapping) {
  mappings.push(mapping);
}

function updateMapping(id, mapping) {
  mappings = mappings.map(m => (m.id === id ? mapping : m));
}

function deleteMapping(id) {
  mappings = mappings.filter(m => m.id !== id);
}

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

function processOSCMessage(address, value) {
  mappings.forEach(m => {
    if (!m.enabled) return;
    if (m.osc && m.osc.address === address) {
      const midiType = m.midi?.type || 'cc';
      const midiChannel = m.midi?.channel ?? 1;
      const extrap = !!m.extrapolation;
      const midiValue = transformValue(value, m.osc?.valueRange, m.midi?.valueRange, extrap);

      // Enviar mensaje MIDI al frontend via SSE para usar Web MIDI API
      if (midiType === 'cc') {
        const controller = m.midi?.controller ?? 0;
        sseManager.broadcast('midi_message', {
          type: 'cc',
          channel: midiChannel,
          controller: controller,
          value: midiValue,
          timestamp: Date.now()
        });
        // También llamar al backend para logging
        midiController.sendCC(midiChannel, controller, midiValue);
      } else if (midiType === 'note_on') {
        const note = m.midi?.note ?? 60;
        sseManager.broadcast('midi_message', {
          type: 'noteon',
          channel: midiChannel,
          note: note,
          velocity: midiValue,
          timestamp: Date.now()
        });
        midiController.sendNoteOn(midiChannel, note, midiValue);
      } else if (midiType === 'note_off') {
        const note = m.midi?.note ?? 60;
        sseManager.broadcast('midi_message', {
          type: 'noteoff',
          channel: midiChannel,
          note: note,
          velocity: midiValue,
          timestamp: Date.now()
        });
        midiController.sendNoteOff(midiChannel, note, midiValue);
      }
    }
  });
}

module.exports = { initialize, getMappings, addMapping, updateMapping, deleteMapping, processOSCMessage };
