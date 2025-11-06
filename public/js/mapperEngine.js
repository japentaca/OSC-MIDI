/**
 * Mapper Engine - Frontend
 * Procesa mensajes OSC y genera eventos MIDI según mappings
 */

let mappings = [];

function initialize(initialMappings) {
  mappings = initialMappings || [];
  console.log(`🔧 Mapper Engine inicializado con ${mappings.length} mapeos`);
}

function setMappings(newMappings) {
  mappings = newMappings || [];
}

function getMappings() {
  return mappings;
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

/**
 * Procesa un mensaje OSC y retorna array de eventos MIDI a enviar
 * @param {string} address - Dirección OSC (ej: /fader/1)
 * @param {*} value - Valor OSC (número o array)
 * @returns {Array} Array de mensajes MIDI a enviar
 */
function processOSCMessage(address, value) {
  const midiMessages = [];
  const values = Array.isArray(value) ? value : [value];

  mappings.forEach(m => {
    if (!m.enabled) return;
    if (m.osc && m.osc.address === address) {
      const midiType = m.midi?.type || 'cc';
      const midiChannel = m.midi?.channel ?? 1;
      const extrap = !!m.extrapolation;
      const specificArrayIndex = m.osc?.arrayIndex;

      // Si se especificó un índice de array, procesar solo ese índice
      if (specificArrayIndex !== undefined) {
        if (specificArrayIndex < values.length) {
          const v = values[specificArrayIndex];
          const midiValue = transformValue(v, m.osc?.valueRange, m.midi?.valueRange, extrap);

          midiMessages.push({
            type: midiType === 'cc' ? 'cc' : (midiType === 'note_on' ? 'noteon' : 'noteoff'),
            channel: midiChannel,
            controller: midiType === 'cc' ? (m.midi?.controller ?? 0) : undefined,
            note: midiType !== 'cc' ? (m.midi?.note ?? 60) : undefined,
            value: midiValue,
            velocity: midiType !== 'cc' ? midiValue : undefined,
            paramIndex: specificArrayIndex,
            timestamp: Date.now(),
            mappingName: m.name
          });
        }
      } else {
        // Procesar todos los valores
        values.forEach((v, index) => {
          const midiValue = transformValue(v, m.osc?.valueRange, m.midi?.valueRange, extrap);

          midiMessages.push({
            type: midiType === 'cc' ? 'cc' : (midiType === 'note_on' ? 'noteon' : 'noteoff'),
            channel: midiChannel,
            controller: midiType === 'cc' ? (m.midi?.controller ?? 0) : undefined,
            note: midiType !== 'cc' ? (m.midi?.note ?? 60) : undefined,
            value: midiValue,
            velocity: midiType !== 'cc' ? midiValue : undefined,
            paramIndex: index,
            timestamp: Date.now(),
            mappingName: m.name
          });
        });
      }
    }
  });

  return midiMessages;
}

// Exportar como objeto para compatible con browser
window.mapperEngine = {
  initialize,
  setMappings,
  getMappings,
  processOSCMessage,
  transformValue
};
