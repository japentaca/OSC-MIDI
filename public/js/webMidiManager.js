// Web MIDI API Manager - Maneja dispositivos MIDI directamente en el navegador
class WebMIDIManager {
  constructor() {
    this.midiAccess = null;
    this.selectedOutput = null;
    this.availableOutputs = new Map();
    this.isSupported = false;
    this.isInitialized = false;
    this.defaultChannel = 1;
  }

  // Inicializar Web MIDI API
  async initialize() {
    // Verificar soporte del navegador
    if (!navigator.requestMIDIAccess) {
      console.warn('Web MIDI API no soportada en este navegador');
      this.showCompatibilityWarning();
      return false;
    }

    try {
      // Solicitar acceso MIDI
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      this.isSupported = true;
      this.isInitialized = true;

      console.log('✅ Web MIDI API inicializada correctamente');

      // Configurar listeners para cambios de dispositivos
      this.midiAccess.addEventListener('statechange', (e) => {
        this.handleDeviceStateChange(e);
      });

      // Cargar dispositivos disponibles
      this.refreshDevices();

      // Intentar reconectar último dispositivo usado
      this.restoreLastDevice();

      return true;
    } catch (err) {
      console.error('Error inicializando Web MIDI API:', err);
      this.showPermissionError();
      return false;
    }
  }

  // Actualizar lista de dispositivos disponibles
  refreshDevices() {
    if (!this.midiAccess) return;

    this.availableOutputs.clear();

    for (let output of this.midiAccess.outputs.values()) {
      this.availableOutputs.set(output.id, {
        id: output.id,
        name: output.name,
        manufacturer: output.manufacturer,
        state: output.state,
        connection: output.connection,
        port: output
      });
    }

    console.log(`📱 Dispositivos MIDI encontrados: ${this.availableOutputs.size}`);
    this.updateDeviceList();
  }

  // Obtener lista de dispositivos disponibles
  getAvailableDevices() {
    return Array.from(this.availableOutputs.values()).map(device => ({
      id: device.id,
      name: device.name,
      manufacturer: device.manufacturer,
      state: device.state
    }));
  }

  // Seleccionar dispositivo de salida
  selectDevice(deviceId) {
    const device = this.availableOutputs.get(deviceId);
    if (!device) {
      console.error('Dispositivo MIDI no encontrado:', deviceId);
      return false;
    }

    if (device.state !== 'connected') {
      console.error('Dispositivo MIDI no está conectado:', device.name);
      return false;
    }

    this.selectedOutput = device.port;
    console.log(`🎹 Dispositivo MIDI seleccionado: ${device.name}`);

    // Guardar en localStorage para reconexión automática
    localStorage.setItem('selectedMidiDevice', deviceId);

    this.updateDeviceStatus(device.name);
    return true;
  }

  // Establecer canal MIDI por defecto
  setDefaultChannel(channel) {
    this.defaultChannel = parseInt(channel) || 1;
    console.log(`🎵 Canal MIDI por defecto establecido: ${this.defaultChannel}`);
  }

  // Obtener canal MIDI por defecto
  getDefaultChannel() {
    return this.defaultChannel;
  }

  // Enviar mensaje MIDI Control Change
  sendCC(channel, controller, value) {
    if (!this.selectedOutput) {
      console.warn('No hay dispositivo MIDI seleccionado');
      return false;
    }

    try {
      // Mensaje MIDI CC: [0xB0 + channel-1, controller, value]
      const message = [0xB0 + (channel - 1), controller, value];
      this.selectedOutput.send(message);

      console.log(`🎛️  CC enviado: Ch${channel} CC${controller} = ${value}`);
      return true;
    } catch (err) {
      console.error('Error enviando CC:', err);
      return false;
    }
  }

  // Enviar mensaje MIDI Note On
  sendNoteOn(channel, note, velocity) {
    if (!this.selectedOutput) {
      console.warn('No hay dispositivo MIDI seleccionado');
      return false;
    }

    try {
      // Mensaje MIDI Note On: [0x90 + channel-1, note, velocity]
      const message = [0x90 + (channel - 1), note, velocity];
      this.selectedOutput.send(message);

      console.log(`🎵 Note On enviado: Ch${channel} Note${note} Vel${velocity}`);
      return true;
    } catch (err) {
      console.error('Error enviando Note On:', err);
      return false;
    }
  }

  // Enviar mensaje MIDI Note Off
  sendNoteOff(channel, note, velocity = 0) {
    if (!this.selectedOutput) {
      console.warn('No hay dispositivo MIDI seleccionado');
      return false;
    }

    try {
      // Mensaje MIDI Note Off: [0x80 + channel-1, note, velocity]
      const message = [0x80 + (channel - 1), note, velocity];
      this.selectedOutput.send(message);

      console.log(`🎵 Note Off enviado: Ch${channel} Note${note} Vel${velocity}`);
      return true;
    } catch (err) {
      console.error('Error enviando Note Off:', err);
      return false;
    }
  }

  // Enviar mensaje MIDI Pitch Bend
  sendPitchBend(channel, value) {
    if (!this.selectedOutput) {
      console.warn('No hay dispositivo MIDI seleccionado');
      return false;
    }

    try {
      // Convertir valor 0-16383 a LSB (7 bits inferiores) y MSB (7 bits superiores)
      const pitchValue = Math.round(Math.max(0, Math.min(16383, value)));
      const lsb = pitchValue & 0x7F;
      const msb = (pitchValue >> 7) & 0x7F;
      
      // Mensaje MIDI Pitch Bend: [0xE0 + channel-1, LSB, MSB]
      const message = [0xE0 + (channel - 1), lsb, msb];
      this.selectedOutput.send(message);

      console.log(`🎵 Pitch Bend enviado: Ch${channel} Value${pitchValue}`);
      return true;
    } catch (err) {
      console.error('Error enviando Pitch Bend:', err);
      return false;
    }
  }

  // Procesar mensaje MIDI desde el backend
  processMIDIMessage(midiData) {
    const { type, channel, timestamp } = midiData;

    switch (type) {
      case 'cc':
        return this.sendCC(channel, midiData.controller, midiData.value);

      case 'noteon':
        return this.sendNoteOn(channel, midiData.note, midiData.velocity);

      case 'noteoff':
        return this.sendNoteOff(channel, midiData.note, midiData.velocity);

      case 'pitchbend':
        return this.sendPitchBend(channel, midiData.value);

      default:
        console.warn('Tipo de mensaje MIDI no soportado:', type);
        return false;
    }
  }

  // Manejar cambios de estado de dispositivos
  handleDeviceStateChange(event) {
    console.log('Cambio de estado de dispositivo MIDI:', event.port.name, event.port.state);
    this.refreshDevices();

    // Si el dispositivo seleccionado se desconectó
    if (this.selectedOutput && event.port.id === this.selectedOutput.id && event.port.state === 'disconnected') {
      console.warn('Dispositivo MIDI seleccionado desconectado');
      this.selectedOutput = null;
      this.updateDeviceStatus('(desconectado)');
    }
  }

  // Restaurar último dispositivo usado
  restoreLastDevice() {
    const lastDeviceId = localStorage.getItem('selectedMidiDevice');
    if (lastDeviceId && this.availableOutputs.has(lastDeviceId)) {
      this.selectDevice(lastDeviceId);
    }
  }

  // Actualizar UI - lista de dispositivos
  updateDeviceList() {
    const deviceSelect = document.getElementById('midi-device-select');
    if (!deviceSelect) return;

    // Limpiar opciones existentes
    deviceSelect.innerHTML = '<option value="">Seleccionar dispositivo MIDI...</option>';

    // Agregar dispositivos disponibles
    for (let device of this.availableOutputs.values()) {
      const option = document.createElement('option');
      option.value = device.id;
      option.textContent = `${device.name} (${device.manufacturer})`;
      option.disabled = device.state !== 'connected';
      deviceSelect.appendChild(option);
    }
  }

  // Actualizar UI - estado del dispositivo
  updateDeviceStatus(deviceName) {
    const statusEl = document.getElementById('current-device');
    if (statusEl) {
      statusEl.textContent = deviceName || '(ninguno)';
    }
  }

  // Mostrar advertencia de compatibilidad
  showCompatibilityWarning() {
    const warning = document.createElement('div');
    warning.className = 'midi-warning';
    warning.innerHTML = `
      <h3>⚠️ Web MIDI API no soportada</h3>
      <p>Tu navegador no soporta Web MIDI API. Para usar MIDI:</p>
      <ul>
        <li>Usa Chrome o Edge (recomendado)</li>
        <li>En Firefox: habilita <code>dom.webmidi.enabled</code> en about:config</li>
      </ul>
    `;
    document.body.prepend(warning);
  }

  // Mostrar error de permisos
  showPermissionError() {
    const error = document.createElement('div');
    error.className = 'midi-error';
    error.innerHTML = `
      <h3>🔒 Permisos MIDI requeridos</h3>
      <p>Esta aplicación necesita acceso a dispositivos MIDI.</p>
      <p>Recarga la página y otorga permisos cuando se soliciten.</p>
      <button onclick="location.reload()">Recargar página</button>
    `;
    document.body.prepend(error);
  }

  // Obtener información del estado
  getStatus() {
    return {
      supported: this.isSupported,
      initialized: this.isInitialized,
      deviceCount: this.availableOutputs.size,
      selectedDevice: this.selectedOutput ? this.selectedOutput.name : null
    };
  }
}

// Instancia global
window.webMIDI = new WebMIDIManager();