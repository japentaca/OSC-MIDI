/**
 * Mapper Engine - Frontend
 * Procesa mensajes OSC y genera eventos MIDI según mappings
 */

let mappings = [];
let defaultChannel = 1;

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

function setDefaultChannel(channel) {
  defaultChannel = parseInt(channel) || 1;
  console.log(`🎵 Canal MIDI por defecto configurado: ${defaultChannel}`);
}

function getDefaultChannel() {
  return defaultChannel;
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
  // Solo redondear y clampear según el rango MIDI específico, no al hardcodeado 127
  midiValue = Math.round(Math.max(midiMin, Math.min(midiMax, midiValue)));
  return midiValue;
}

/**
 * Procesa mensajes OSC estándar predefinidos
 * @param {string} address - Dirección OSC
 * @param {*} value - Valor OSC (escalar o array)
 * @returns {Array|null} Array de mensajes MIDI o null si no es un patrón estándar
 */
function processStandardOSC(address, value) {
  const midiMessages = [];
  const values = Array.isArray(value) ? value : [value];

  // console.log(`🔍 Procesando patrón estándar: ${address} = [${values.join(', ')}]`);

  // Patrón: /note_on con valor [nota, velocidad]
  if (address === '/note_on') {
    const note = parseInt(values[0]);
    const velocity = values[1] !== undefined ? Math.round(values[1]) : Math.round(values[0]);

    // console.log(`  → Note On detectado: nota=${note}, velocidad=${velocity}`);

    if (note >= 0 && note <= 127 && velocity >= 0 && velocity <= 127) {
      midiMessages.push({
        type: 'noteon',
        channel: defaultChannel,
        note: note,
        velocity: velocity,
        timestamp: Date.now(),
        mappingName: 'Standard: Note On'
      });
      // console.log(`  ✅ Mensaje MIDI generado: Note On Ch${defaultChannel} Note${note} Vel${velocity}`);
      return midiMessages;
    }
  }

  // Patrón: /note_off con valor [nota, velocidad]
  if (address === '/note_off') {
    const note = parseInt(values[0]);
    const velocity = values[1] !== undefined ? Math.round(values[1]) : 0;

    // console.log(`  → Note Off detectado: nota=${note}, velocidad=${velocity}`);

    if (note >= 0 && note <= 127) {
      midiMessages.push({
        type: 'noteoff',
        channel: defaultChannel,
        note: note,
        velocity: velocity,
        timestamp: Date.now(),
        mappingName: 'Standard: Note Off'
      });
      // console.log(`  ✅ Mensaje MIDI generado: Note Off Ch${defaultChannel} Note${note} Vel${velocity}`);
      return midiMessages;
    }
  }

  // Patrón: /cc con valor [controlador, valor]
  if (address === '/cc') {
    const controller = parseInt(values[0]);
    // El segundo valor puede venir directo como MIDI (0-127) o normalizado (0-1)
    let midiValue = values[1] !== undefined ? Math.round(values[1]) : Math.round(values[0]);

    // Si el valor es < 1, asumir que es normalizado (0-1)
    if (midiValue < 1) {
      midiValue = transformValue(midiValue, { min: 0, max: 1 }, { min: 0, max: 127 }, false);
    }

    if (controller >= 0 && controller <= 127) {
      midiMessages.push({
        type: 'cc',
        channel: defaultChannel,
        controller: controller,
        value: midiValue,
        timestamp: Date.now(),
        mappingName: `Standard: CC ${controller}`
      });
      return midiMessages;
    }
  }

  // Patrón: /pitch_bend con valor en rango -1 a 1
  if (address === '/pitch_bend') {
    // Transformar valor -1 a 1 a rango pitch bend 0-16383 (14-bit)
    // -1 → 0, 0 → 8192, 1 → 16383
    const pitchBendValue = transformValue(values[0], { min: -1, max: 1 }, { min: 0, max: 16383 }, false);

    console.log(`📨 OSC Pitch Bend recibido: ${address} = ${values[0]} → MIDI ${pitchBendValue}`);

    midiMessages.push({
      type: 'pitchbend',
      channel: defaultChannel,
      value: pitchBendValue,
      timestamp: Date.now(),
      mappingName: 'Standard: Pitch Bend'
    });
    return midiMessages;
  }

  // Patrón legado: /note_on/{note}
  const noteOnMatch = address.match(/^\/note_on\/(\d+)$/);
  if (noteOnMatch) {
    const note = parseInt(noteOnMatch[1]);
    const velocity = typeof value === 'number' ? Math.round(value) : 127;

    if (note >= 0 && note <= 127 && velocity >= 0 && velocity <= 127) {
      midiMessages.push({
        type: 'noteon',
        channel: defaultChannel,
        note: note,
        velocity: velocity,
        timestamp: Date.now(),
        mappingName: 'Standard: Note On'
      });
      return midiMessages;
    }
  }

  // Patrón legado: /note_off/{note}
  const noteOffMatch = address.match(/^\/note_off\/(\d+)$/);
  if (noteOffMatch) {
    const note = parseInt(noteOffMatch[1]);
    const velocity = typeof value === 'number' ? Math.round(value) : 0;

    if (note >= 0 && note <= 127) {
      midiMessages.push({
        type: 'noteoff',
        channel: defaultChannel,
        note: note,
        velocity: velocity,
        timestamp: Date.now(),
        mappingName: 'Standard: Note Off'
      });
      return midiMessages;
    }
  }

  // Patrón legado: /cc/{controller}
  const ccMatch = address.match(/^\/cc\/(\d+)$/);
  if (ccMatch) {
    const controller = parseInt(ccMatch[1]);
    // Transformar valor normalizado 0-1 a MIDI CC 0-127
    const midiValue = transformValue(value, { min: 0, max: 1 }, { min: 0, max: 127 }, false);

    if (controller >= 0 && controller <= 127) {
      midiMessages.push({
        type: 'cc',
        channel: defaultChannel,
        controller: controller,
        value: midiValue,
        timestamp: Date.now(),
        mappingName: `Standard: CC ${controller}`
      });
      return midiMessages;
    }
  }

  return null;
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

  // Primero verificar mappings del usuario (tienen prioridad)
  mappings.forEach(m => {
    if (!m.enabled) return;
    if (m.osc && m.osc.address === address) {
      const midiType = m.midi?.type || 'cc';
      const midiChannel = m.midi?.channel ?? defaultChannel;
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

  // Si hay mensajes de mapeos del usuario, retornar (el usuario override es prioritario)
  if (midiMessages.length > 0) {
    return midiMessages;
  }

  // Si no hay mapeos del usuario, intentar procesar como patrón estándar
  // Pasar el valor original (puede ser escalar o array)
  const standardMessages = processStandardOSC(address, value);
  if (standardMessages) {
    return standardMessages;
  }

  return midiMessages;
}

// Exportar como objeto para compatible con browser
window.mapperEngine = {
  initialize,
  setMappings,
  getMappings,
  setDefaultChannel,
  getDefaultChannel,
  processOSCMessage,
  transformValue,
  processStandardOSC
};
