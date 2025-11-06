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
  // TODO: update mapping cards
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
