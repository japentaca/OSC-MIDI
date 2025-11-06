// MIDI Controller simplificado - Los mensajes MIDI reales se manejan en el frontend
// usando Web MIDI API. Este módulo solo mantiene compatibilidad con el código existente.

let currentDevice = null;

function listDevices() {
  // Los dispositivos MIDI se manejan en el frontend con Web MIDI API
  return [];
}

function selectDevice(deviceName) {
  currentDevice = deviceName;
  console.log(`[BACKEND] MIDI device selected (frontend will handle): ${deviceName}`);
}

function sendCC(channel, controller, value) {
  // Los mensajes MIDI se envían via SSE al frontend para usar Web MIDI API
  console.log(`[BACKEND] CC prepared for frontend: ch=${channel} cc=${controller} val=${value}`);
}

function sendNoteOn(channel, note, velocity) {
  console.log(`[BACKEND] Note On prepared for frontend: ch=${channel} note=${note} vel=${velocity}`);
}

function sendNoteOff(channel, note, velocity) {
  console.log(`[BACKEND] Note Off prepared for frontend: ch=${channel} note=${note} vel=${velocity}`);
}

function getCurrentDevice() {
  return currentDevice;
}

module.exports = { listDevices, selectDevice, sendCC, sendNoteOn, sendNoteOff, getCurrentDevice };
