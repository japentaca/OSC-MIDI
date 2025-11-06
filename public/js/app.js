const evtSource = new EventSource('/events');
const oscList = document.getElementById('osc-list');
const clearBtn = document.getElementById('clear-osc');
const currentDeviceEl = document.getElementById('current-device');

let oscMap = {};
let messageQueue = [];
let isProcessing = false;
const BATCH_DELAY = 50; // ms para procesar lotes de mensajes

// Inicializar Web MIDI API cuando la página carga
document.addEventListener('DOMContentLoaded', async () => {
  console.log('🎹 Inicializando Web MIDI API...');
  const success = await window.webMIDI.initialize();

  if (success) {
    setupMIDIDeviceSelector();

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

evtSource.addEventListener('connected', (e) => console.log('SSE connected', e));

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
    oscMap[address] = { value, timestamp };
  });

  // Limpiar cola y actualizar UI una sola vez
  messageQueue = [];
  isProcessing = false;
  renderOscList();

  // Log del batch procesado
  const count = Object.keys(oscMap).length;
  console.log(`✅ Batch procesado: ${count} dirección(es) OSC activa(s)`);
}

// Nuevo: Manejar mensajes MIDI desde el backend
evtSource.addEventListener('midi_message', (e) => {
  const midiData = JSON.parse(e.data);
  console.log('📨 Mensaje MIDI recibido del backend:', midiData);

  // Enviar mensaje MIDI usando Web MIDI API
  if (window.webMIDI && window.webMIDI.isInitialized) {
    const success = window.webMIDI.processMIDIMessage(midiData);
    if (!success) {
      console.warn('❌ Error enviando mensaje MIDI');
    }
  } else {
    console.warn('⚠️ Web MIDI API no está inicializada');
  }
});

evtSource.addEventListener('mappings_updated', (e) => {
  const { mappings } = JSON.parse(e.data);
  renderMappingCards(mappings);
});

function renderOscList() {
  oscList.innerHTML = '';
  Object.keys(oscMap).forEach(addr => {
    const li = document.createElement('li');
    li.textContent = `${addr}: ${oscMap[addr].value}`;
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

  // Actualizar lista de dispositivos cada 2 segundos
  setInterval(() => {
    if (window.webMIDI && window.webMIDI.isInitialized) {
      window.webMIDI.refreshDevices();
    }
  }, 2000);
}

// Cargar mapeos existentes al iniciar
async function loadMappings() {
  try {
    const response = await fetch('/api/mappings');
    const mappings = await response.json();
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
  details.innerHTML = `
    <p><strong>OSC:</strong> ${mapping.osc?.address || 'N/A'}</p>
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
            <label for="map-midi-controller">Controlador (0-127):</label>
            <input type="number" id="map-midi-controller" min="0" max="127" value="${mapping?.midi?.controller ?? 0}" style="width: 100%; padding: 8px; box-sizing: border-box;">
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
    option.textContent = `${addr} (${oscMap[addr].value})`;
    oscSelect.appendChild(option);
  });

  // Al seleccionar una dirección OSC del selector, actualizar el input
  oscSelect.addEventListener('change', (e) => {
    if (e.target.value) {
      oscAddrInput.value = e.target.value;
      // Intentar detectar el rango de valores OSC
      const value = oscMap[e.target.value].value;
      if (typeof value === 'number') {
        document.getElementById('map-osc-min').value = 0;
        document.getElementById('map-osc-max').value = Math.max(1, value * 2);
      }
    }
  });

  // Mostrar/ocultar campos según tipo
  function updateFieldsVisibility() {
    const type = typeSelect.value;
    ccOptions.style.display = type === 'cc' ? 'block' : 'none';
    noteOptions.style.display = type !== 'cc' ? 'block' : 'none';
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
  const mapping = {
    id: mappingId || 'map_' + Date.now(),
    name: document.getElementById('map-name').value,
    enabled: !isEdit || mappingId ? true : false,
    osc: {
      address: document.getElementById('map-osc-addr').value,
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
