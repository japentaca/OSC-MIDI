const evtSource = new EventSource('/events');
const oscList = document.getElementById('osc-list');
const clearBtn = document.getElementById('clear-osc');
const currentDeviceEl = document.getElementById('current-device');

let oscMap = {};
let messageQueue = [];
let isProcessing = false;
const BATCH_DELAY = 0; // DESACTIVADO - Procesar inmediatamente sin delay

// Controladores MIDI estándar (CC - Control Change)
const MIDI_CC_NAMES = {
  0: 'Bank Select',
  1: 'Modulation',
  2: 'Breath Control',
  4: 'Foot Pedal',
  5: 'Portamento Time',
  6: 'Data Entry',
  7: 'Volume',
  8: 'Balance',
  10: 'Pan',
  11: 'Expression',
  12: 'Effect Control 1',
  13: 'Effect Control 2',
  16: 'General Purpose 1',
  17: 'General Purpose 2',
  18: 'General Purpose 3',
  19: 'General Purpose 4',
  20: 'General Purpose 5',
  21: 'General Purpose 6',
  22: 'General Purpose 7',
  23: 'General Purpose 8',
  32: 'Bank Select (LSB)',
  64: 'Sustain Pedal',
  65: 'Portamento',
  66: 'Sostenuto Pedal',
  67: 'Soft Pedal',
  68: 'Legato Footswitch',
  69: 'Hold 2',
  70: 'Sound Variation',
  71: 'Filter Resonance',
  72: 'Release Time',
  73: 'Attack Time',
  74: 'Brightness',
  75: 'Decay Time',
  76: 'Vibrato Rate',
  77: 'Vibrato Depth',
  78: 'Vibrato Delay',
  79: 'Sound Controller 10',
  80: 'General Purpose Button 1',
  81: 'General Purpose Button 2',
  82: 'General Purpose Button 3',
  83: 'General Purpose Button 4',
  84: 'Portamento CC',
  88: 'High Resolution Velocity Prefix',
  91: 'Effects 1 Depth (Reverb)',
  92: 'Effects 2 Depth (Tremolo)',
  93: 'Effects 3 Depth (Chorus)',
  94: 'Effects 4 Depth (Detune)',
  95: 'Effects 5 Depth (Phaser)',
  96: 'Data Increment',
  97: 'Data Decrement',
  98: 'Non-Registered Param (LSB)',
  99: 'Non-Registered Param (MSB)',
  100: 'Registered Param (LSB)',
  101: 'Registered Param (MSB)',
  120: 'All Sound Off',
  121: 'Reset All Controllers',
  122: 'Local Control',
  123: 'All Notes Off',
  124: 'Omni Mode Off',
  125: 'Omni Mode On',
  126: 'Mono Mode',
  127: 'Poly Mode'
};

// Inicializar Web MIDI API cuando la página carga
document.addEventListener('DOMContentLoaded', async () => {
  console.log('🎹 Inicializando Web MIDI API...');
  const success = await window.webMIDI.initialize();

  if (success) {
    setupMIDIDeviceSelector();
    setupMIDIChannelSelector();

    // Seleccionar automáticamente el primer dispositivo disponible
    const availableDevices = window.webMIDI.getAvailableDevices();
    if (availableDevices.length > 0) {
      const firstDevice = availableDevices[0];
      console.log(`🎹 Seleccionando automáticamente el primer dispositivo: ${firstDevice.name}`);
      window.webMIDI.selectDevice(firstDevice.id);

      // Actualizar el selector para reflejar la selección
      const deviceSelect = document.getElementById('midi-device-select');
      if (deviceSelect) {
        deviceSelect.value = firstDevice.id;
      }
    }
  }
});

// evtSource.addEventListener('connected', (e) => console.log('SSE connected', e));

evtSource.addEventListener('osc_message', (e) => {
  const payload = JSON.parse(e.data);
  messageQueue.push(payload);

  if (!isProcessing) {
    isProcessing = true;
    setTimeout(procesMessageBatch, BATCH_DELAY);
  }
});

function procesMessageBatch() {
  // Procesar todos los mensajes acumulados
  messageQueue.forEach(payload => {
    const { address, value, timestamp } = payload;
    // Mantener array si es array, sino convertir a array
    const displayValue = Array.isArray(value) ? value : [value];
    oscMap[address] = { value: displayValue, timestamp };

    // Procesar mapeos y generar mensajes MIDI
    const midiMessages = window.mapperEngine.processOSCMessage(address, value);
    midiMessages.forEach(midiMsg => {
      // Enviar mensaje MIDI usando Web MIDI API
      if (window.webMIDI && window.webMIDI.isInitialized) {
        window.webMIDI.processMIDIMessage(midiMsg);
      }
    });
  });

  // Limpiar cola y actualizar UI una sola vez
  messageQueue = [];
  isProcessing = false;
  renderOscList();

  // Log del batch procesado
  // const count = Object.keys(oscMap).length;
  // console.log(`✅ Batch procesado: ${count} dirección(es) OSC activa(s)`);
}

evtSource.addEventListener('mappings_updated', (e) => {
  const { mappings } = JSON.parse(e.data);
  // Sincronizar mappings en mapper engine
  window.mapperEngine.setMappings(mappings);
  renderMappingCards(mappings);
});

function renderOscList() {
  oscList.innerHTML = '';
  Object.keys(oscMap).forEach(addr => {
    const li = document.createElement('li');
    const value = oscMap[addr].value;
    const displayValue = Array.isArray(value)
      ? `[${value.map(v => typeof v === 'number' ? v.toFixed(4) : v).join(', ')}]`
      : value;
    li.textContent = `${addr}: ${displayValue}`;
    oscList.appendChild(li);
  });
}

clearBtn.addEventListener('click', async () => {
  await fetch('/api/osc/messages', { method: 'DELETE' });
  oscMap = {};
  renderOscList();
});

// Configurar selector de dispositivos MIDI
function setupMIDIDeviceSelector() {
  const deviceSelect = document.getElementById('midi-device-select');

  if (deviceSelect) {
    deviceSelect.addEventListener('change', (e) => {
      const deviceId = e.target.value;
      if (deviceId) {
        const success = window.webMIDI.selectDevice(deviceId);
        if (success) {
          console.log('✅ Dispositivo MIDI seleccionado exitosamente');
        }
      }
    });
  }
}

// Configurar selector de canal MIDI
function setupMIDIChannelSelector() {
  const channelSelect = document.getElementById('midi-channel-select');

  if (channelSelect) {
    // Llenar opciones 1-16
    channelSelect.innerHTML = '';
    for (let i = 1; i <= 16; i++) {
      const option = document.createElement('option');
      option.value = i;
      option.textContent = `Canal ${i}`;
      channelSelect.appendChild(option);
    }

    // Cargar canal guardado
    loadAndSetChannel();

    // Escuchar cambios
    channelSelect.addEventListener('change', async (e) => {
      const channel = parseInt(e.target.value);
      window.webMIDI.setDefaultChannel(channel);
      window.mapperEngine.setDefaultChannel(channel);

      // Guardar en configuración
      try {
        const response = await fetch('/api/mappings');
        const config = await response.json();
        config.defaultMidiChannel = channel;
        await fetch('/api/mappings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config)
        });
        console.log(`✅ Canal MIDI por defecto establecido a: ${channel}`);
      } catch (error) {
        console.error('Error guardando canal MIDI:', error);
      }
    });
  }
}

// Cargar y establecer canal guardado
async function loadAndSetChannel() {
  try {
    const response = await fetch('/api/mappings');
    const config = await response.json();
    const channel = config.defaultMidiChannel || 1;

    const channelSelect = document.getElementById('midi-channel-select');
    if (channelSelect) {
      channelSelect.value = channel;
    }

    window.webMIDI.setDefaultChannel(channel);
    window.mapperEngine.setDefaultChannel(channel);
    console.log(`🎵 Canal MIDI por defecto cargado: ${channel}`);
  } catch (error) {
    console.error('Error cargando canal MIDI:', error);
  }
}

// Cargar mapeos existentes al iniciar
async function loadMappings() {
  try {
    const response = await fetch('/api/mappings');
    const mappings = await response.json();
    // Inicializar mapper engine con mappings
    window.mapperEngine.setMappings(mappings);
    renderMappingCards(mappings);
  } catch (error) {
    console.error('Error cargando mapeos:', error);
  }
}

// Renderizar tarjetas de mapeo
function renderMappingCards(mappings) {
  const container = document.getElementById('mapping-cards');
  container.innerHTML = '';

  if (!mappings || mappings.length === 0) {
    container.innerHTML = '<p>No hay mapeos configurados. Crea uno nuevo.</p>';
  } else {
    mappings.forEach(mapping => {
      const card = createMappingCard(mapping);
      container.appendChild(card);
    });
  }

  // Agregar botón para crear nuevo mapeo
  const addBtn = document.createElement('button');
  addBtn.id = 'add-mapping-btn';
  addBtn.textContent = '+ Nuevo Mapeo';
  addBtn.style.padding = '10px 20px';
  addBtn.style.marginTop = '10px';
  addBtn.addEventListener('click', openMappingForm);
  container.appendChild(addBtn);
}

// Crear tarjeta de mapeo
function createMappingCard(mapping) {
  const card = document.createElement('div');
  card.className = 'mapping-card';
  card.style.cssText = 'border: 1px solid #ccc; padding: 10px; margin: 10px 0; border-radius: 5px; background: #f9f9f9;';

  const title = document.createElement('h4');
  title.textContent = mapping.name || 'Mapeo sin nombre';
  title.style.margin = '0 0 10px 0';
  card.appendChild(title);

  const details = document.createElement('div');
  details.style.cssText = 'font-size: 12px; margin-bottom: 10px; color: #666;';
  const arrayIndexText = mapping.osc?.arrayIndex !== undefined ? ` [${mapping.osc.arrayIndex}]` : '';
  details.innerHTML = `
    <p><strong>OSC:</strong> ${mapping.osc?.address || 'N/A'}${arrayIndexText}</p>
    <p><strong>MIDI:</strong> ${mapping.midi?.type || 'N/A'} - Canal ${mapping.midi?.channel || 1}</p>
    <p><strong>Estado:</strong> ${mapping.enabled ? '✅ Activo' : '❌ Inactivo'}</p>
  `;
  card.appendChild(details);

  const buttonGroup = document.createElement('div');
  buttonGroup.style.cssText = 'display: flex; gap: 10px;';

  const editBtn = document.createElement('button');
  editBtn.textContent = 'Editar';
  editBtn.style.cssText = 'flex: 1; padding: 8px; background: #4CAF50; color: white; border: none; border-radius: 3px; cursor: pointer;';
  editBtn.addEventListener('click', () => openMappingForm(mapping));

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Eliminar';
  deleteBtn.style.cssText = 'flex: 1; padding: 8px; background: #f44336; color: white; border: none; border-radius: 3px; cursor: pointer;';
  deleteBtn.addEventListener('click', () => deleteMapping(mapping.id));

  const toggleBtn = document.createElement('button');
  toggleBtn.textContent = mapping.enabled ? 'Desactivar' : 'Activar';
  toggleBtn.style.cssText = 'flex: 1; padding: 8px; background: #2196F3; color: white; border: none; border-radius: 3px; cursor: pointer;';
  toggleBtn.addEventListener('click', () => toggleMapping(mapping));

  buttonGroup.appendChild(editBtn);
  buttonGroup.appendChild(toggleBtn);
  buttonGroup.appendChild(deleteBtn);
  card.appendChild(buttonGroup);

  return card;
}

// Abrir formulario de mapeo (nuevo o editar)
function openMappingForm(mapping = null) {
  const isEdit = !!mapping;
  const formHTML = `
    <div id="mapping-form-overlay" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000;">
      <div style="background: white; padding: 20px; border-radius: 8px; max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
        <h3>${isEdit ? 'Editar Mapeo' : 'Crear Nuevo Mapeo'}</h3>
        <form id="mapping-form">
          <div style="margin-bottom: 15px;">
            <label for="map-name">Nombre:</label>
            <input type="text" id="map-name" value="${mapping?.name || ''}" style="width: 100%; padding: 8px; box-sizing: border-box;">
          </div>

          <div style="margin-bottom: 15px;">
            <label for="map-osc-addr">Dirección OSC:</label>
            <div style="display: flex; gap: 10px; align-items: flex-end;">
              <div style="flex: 1;">
                <label for="map-osc-select" style="display: block; font-size: 12px; margin-bottom: 5px;">Seleccionar de la lista:</label>
                <select id="map-osc-select" style="width: 100%; padding: 8px; box-sizing: border-box;">
                  <option value="">-- Seleccionar dirección OSC --</option>
                </select>
              </div>
            </div>
            <div style="margin-top: 8px;">
              <label for="map-osc-addr" style="font-size: 12px;">O ingresar manualmente:</label>
              <input type="text" id="map-osc-addr" placeholder="/fader/1" value="${mapping?.osc?.address || ''}" style="width: 100%; padding: 8px; box-sizing: border-box; margin-top: 4px;">
            </div>
          </div>

          <div style="margin-bottom: 15px; display: none;" id="array-index-container">
            <label for="map-array-index">Índice del Array:</label>
            <div style="display: flex; gap: 10px; align-items: flex-end;">
              <div style="flex: 1;">
                <select id="map-array-index" style="width: 100%; padding: 8px; box-sizing: border-box;">
                  <option value="">-- Seleccionar índice --</option>
                </select>
              </div>
              <span id="array-value-display" style="padding: 8px; background: #f0f0f0; border-radius: 3px; min-width: 60px; text-align: center; font-size: 12px;"></span>
            </div>
          </div>

          <div style="margin-bottom: 15px;">
            <label>Rango OSC:</label>
            <div style="display: flex; gap: 10px;">
              <input type="number" id="map-osc-min" placeholder="Min" value="${mapping?.osc?.valueRange?.min ?? 0}" step="0.01" style="flex: 1; padding: 8px;">
              <input type="number" id="map-osc-max" placeholder="Max" value="${mapping?.osc?.valueRange?.max ?? 1}" step="0.01" style="flex: 1; padding: 8px;">
            </div>
          </div>

          <div style="margin-bottom: 15px;">
            <label for="map-midi-type">Tipo MIDI:</label>
            <select id="map-midi-type" style="width: 100%; padding: 8px; box-sizing: border-box;">
              <option value="cc" ${mapping?.midi?.type === 'cc' ? 'selected' : ''}>Control Change (CC)</option>
              <option value="note_on" ${mapping?.midi?.type === 'note_on' ? 'selected' : ''}>Note On</option>
              <option value="note_off" ${mapping?.midi?.type === 'note_off' ? 'selected' : ''}>Note Off</option>
            </select>
          </div>

          <div style="margin-bottom: 15px;">
            <label for="map-midi-channel">Canal MIDI:</label>
            <input type="number" id="map-midi-channel" min="1" max="16" value="${mapping?.midi?.channel ?? 1}" style="width: 100%; padding: 8px; box-sizing: border-box;">
          </div>

          <div style="margin-bottom: 15px; display: none;" id="cc-options">
            <label for="map-midi-controller">Controlador CC:</label>
            <select id="map-midi-controller" style="width: 100%; padding: 8px; box-sizing: border-box;">
              <option value="">-- Seleccionar controlador --</option>
            </select>
          </div>

          <div style="margin-bottom: 15px; display: none;" id="note-options">
            <label for="map-midi-note">Nota MIDI (0-127):</label>
            <input type="number" id="map-midi-note" min="0" max="127" value="${mapping?.midi?.note ?? 60}" style="width: 100%; padding: 8px; box-sizing: border-box;">
          </div>

          <div style="margin-bottom: 15px;">
            <label>Rango MIDI:</label>
            <div style="display: flex; gap: 10px;">
              <input type="number" id="map-midi-min" placeholder="Min" min="0" max="127" value="${mapping?.midi?.valueRange?.min ?? 0}" style="flex: 1; padding: 8px;">
              <input type="number" id="map-midi-max" placeholder="Max" min="0" max="127" value="${mapping?.midi?.valueRange?.max ?? 127}" style="flex: 1; padding: 8px;">
            </div>
          </div>

          <div style="margin-bottom: 15px;">
            <label>
              <input type="checkbox" id="map-extrapolation" ${mapping?.extrapolation ? 'checked' : ''}>
              Permitir extrapolación
            </label>
          </div>

          <div style="display: flex; gap: 10px;">
            <button type="submit" style="flex: 1; padding: 10px; background: #4CAF50; color: white; border: none; border-radius: 3px; cursor: pointer;">Guardar</button>
            <button type="button" onclick="closeMappingForm()" style="flex: 1; padding: 10px; background: #999; color: white; border: none; border-radius: 3px; cursor: pointer;">Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', formHTML);

  const form = document.getElementById('mapping-form');
  const typeSelect = document.getElementById('map-midi-type');
  const ccOptions = document.getElementById('cc-options');
  const noteOptions = document.getElementById('note-options');
  const oscSelect = document.getElementById('map-osc-select');
  const oscAddrInput = document.getElementById('map-osc-addr');

  // Llenar selector con las direcciones OSC disponibles
  const oscAddresses = Object.keys(oscMap);
  oscAddresses.forEach(addr => {
    const option = document.createElement('option');
    option.value = addr;
    option.textContent = addr;
    if (mapping?.osc?.address === addr) {
      option.selected = true;
    }
    oscSelect.appendChild(option);
  });

  // Si se está editando y ya hay dirección OSC seleccionada, simular el cambio para mostrar índices
  if (mapping?.osc?.address && oscMap[mapping.osc.address]) {
    oscSelect.value = mapping.osc.address;
    oscSelect.dispatchEvent(new Event('change'));
  }

  // Al seleccionar una dirección OSC del selector, actualizar el input y mostrar índices
  oscSelect.addEventListener('change', (e) => {
    if (e.target.value) {
      oscAddrInput.value = e.target.value;

      // Obtener el valor OSC
      const oscData = oscMap[e.target.value];
      const value = oscData.value;

      // Mostrar contenedor de índices si es un array
      const arrayIndexContainer = document.getElementById('array-index-container');
      const arrayIndexSelect = document.getElementById('map-array-index');

      if (Array.isArray(value) && value.length > 1) {
        // Es un array con múltiples valores
        arrayIndexContainer.style.display = 'block';
        arrayIndexSelect.innerHTML = '<option value="">-- Seleccionar índice --</option>';

        value.forEach((val, idx) => {
          const option = document.createElement('option');
          option.value = idx;
          option.textContent = `[${idx}] = ${typeof val === 'number' ? val.toFixed(3) : val}`;
          arrayIndexSelect.appendChild(option);
        });

        // Si había un índice guardado, seleccionarlo
        if (mapping?.osc?.arrayIndex !== undefined) {
          arrayIndexSelect.value = mapping.osc.arrayIndex;
          updateArrayValueDisplay();
        }
      } else {
        // No es un array o tiene solo un elemento
        arrayIndexContainer.style.display = 'none';
        arrayIndexSelect.innerHTML = '<option value="">-- Seleccionar índice --</option>';
      }

      // Intentar detectar el rango de valores OSC
      if (Array.isArray(value)) {
        const numericValues = value.filter(v => typeof v === 'number');
        if (numericValues.length > 0) {
          const min = Math.min(...numericValues);
          const max = Math.max(...numericValues);
          document.getElementById('map-osc-min').value = min;
          document.getElementById('map-osc-max').value = max;
        }
      } else if (typeof value === 'number') {
        document.getElementById('map-osc-min').value = 0;
        document.getElementById('map-osc-max').value = Math.max(1, value * 2);
      }
    } else {
      // Limpiar cuando se deselecciona
      document.getElementById('array-index-container').style.display = 'none';
    }
  });

  // Actualizar visualización del valor del array cuando cambia el índice
  document.getElementById('map-array-index').addEventListener('change', updateArrayValueDisplay);

  function updateArrayValueDisplay() {
    const arrayIndexSelect = document.getElementById('map-array-index');
    const arrayValueDisplay = document.getElementById('array-value-display');
    const selectedAddr = document.getElementById('map-osc-select').value;

    if (selectedAddr && arrayIndexSelect.value !== '') {
      const oscData = oscMap[selectedAddr];
      const idx = parseInt(arrayIndexSelect.value);
      const val = oscData.value[idx];
      arrayValueDisplay.textContent = typeof val === 'number' ? val.toFixed(3) : String(val);
    } else {
      arrayValueDisplay.textContent = '';
    }
  }

  // Mostrar/ocultar campos según tipo
  function updateFieldsVisibility() {
    const type = typeSelect.value;
    ccOptions.style.display = type === 'cc' ? 'block' : 'none';
    noteOptions.style.display = type !== 'cc' ? 'block' : 'none';

    // Si es CC, poblar el selector de controladores
    if (type === 'cc') {
      populateCCSelect(mapping?.midi?.controller ?? 0);
    }
  }

  // Poblar selector con controladores MIDI estándar
  function populateCCSelect(selectedCC = 0) {
    const select = document.getElementById('map-midi-controller');
    select.innerHTML = '<option value="">-- Seleccionar controlador --</option>';

    for (let cc = 0; cc <= 127; cc++) {
      const option = document.createElement('option');
      option.value = cc;
      const name = MIDI_CC_NAMES[cc] || `CC ${cc}`;
      option.textContent = `${cc} - ${name}`;
      if (cc === selectedCC) {
        option.selected = true;
      }
      select.appendChild(option);
    }
  }

  typeSelect.addEventListener('change', updateFieldsVisibility);
  updateFieldsVisibility();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveMappingForm(mapping?.id, isEdit);
  });
}

// Cerrar formulario
function closeMappingForm() {
  const overlay = document.getElementById('mapping-form-overlay');
  if (overlay) overlay.remove();
}

// Guardar mapeo desde el formulario
async function saveMappingForm(mappingId, isEdit) {
  const arrayIndexInput = document.getElementById('map-array-index');
  const arrayIndex = arrayIndexInput.value !== '' ? parseInt(arrayIndexInput.value) : undefined;

  const mapping = {
    id: mappingId || 'map_' + Date.now(),
    name: document.getElementById('map-name').value,
    enabled: !isEdit || mappingId ? true : false,
    osc: {
      address: document.getElementById('map-osc-addr').value,
      arrayIndex: arrayIndex,
      valueRange: {
        min: parseFloat(document.getElementById('map-osc-min').value),
        max: parseFloat(document.getElementById('map-osc-max').value)
      }
    },
    midi: {
      type: document.getElementById('map-midi-type').value,
      channel: parseInt(document.getElementById('map-midi-channel').value),
      controller: parseInt(document.getElementById('map-midi-controller').value),
      note: parseInt(document.getElementById('map-midi-note').value),
      valueRange: {
        min: parseInt(document.getElementById('map-midi-min').value),
        max: parseInt(document.getElementById('map-midi-max').value)
      }
    },
    extrapolation: document.getElementById('map-extrapolation').checked
  };

  try {
    const method = isEdit ? 'PUT' : 'POST';
    const url = isEdit ? `/api/mappings/${mappingId}` : '/api/mappings';
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mapping)
    });

    if (response.ok) {
      console.log('✅ Mapeo guardado exitosamente');
      closeMappingForm();
      await loadMappings();
    } else {
      console.error('❌ Error guardando mapeo');
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

// Eliminar mapeo
async function deleteMapping(mappingId) {
  if (confirm('¿Estás seguro de que quieres eliminar este mapeo?')) {
    try {
      const response = await fetch(`/api/mappings/${mappingId}`, { method: 'DELETE' });
      if (response.ok) {
        console.log('✅ Mapeo eliminado');
        await loadMappings();
      } else {
        console.error('❌ Error eliminando mapeo');
      }
    } catch (error) {
      console.error('Error:', error);
    }
  }
}

// Activar/desactivar mapeo
async function toggleMapping(mapping) {
  mapping.enabled = !mapping.enabled;
  try {
    const response = await fetch(`/api/mappings/${mapping.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mapping)
    });

    if (response.ok) {
      console.log(mapping.enabled ? '✅ Mapeo activado' : '✅ Mapeo desactivado');
      await loadMappings();
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

// Cargar mapeos al iniciar
document.addEventListener('DOMContentLoaded', async () => {
  await loadMappings();
});
