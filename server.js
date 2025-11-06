require('dotenv').config();
const express = require('express');
const path = require('path');
const os = require('os');

const oscListener = require('./modules/oscListener');
const midiController = require('./modules/midiController');
const configManager = require('./modules/configManager');
const mappingEngine = require('./modules/mappingEngine');
const sseManager = require('./modules/sseManager');

const app = express();
const PORT = process.env.PORT || 3000;
const OSC_PORT = process.env.OSC_PORT || 9000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// REST API: list MIDI devices
app.get('/api/devices', (req, res) => {
  const devices = midiController.listDevices();
  res.json({ devices, current: midiController.getCurrentDevice() });
});

// Select MIDI device
app.post('/api/device/select', (req, res) => {
  const { device } = req.body;
  if (!device) return res.status(400).json({ error: 'device required' });
  midiController.selectDevice(device);
  configManager.saveMappings({ ...configManager.loadMappings(), midiDevice: device });
  sseManager.broadcast('midi_devices', { devices: midiController.listDevices(), current: device });
  res.json({ ok: true });
});

// Mappings CRUD
app.get('/api/mappings', (req, res) => {
  const cfg = configManager.loadMappings();
  res.json(cfg.mappings || []);
});
app.post('/api/mappings', (req, res) => {
  const cfg = configManager.loadMappings();
  const mapping = req.body;
  cfg.mappings = cfg.mappings || [];
  cfg.mappings.push(mapping);
  configManager.saveMappings(cfg);
  sseManager.broadcast('mappings_updated', { mappings: cfg.mappings });
  res.json(mapping);
});
app.put('/api/mappings/:id', (req, res) => {
  const cfg = configManager.loadMappings();
  const id = req.params.id;
  const mapping = req.body;
  cfg.mappings = (cfg.mappings || []).map(m => (m.id === id ? mapping : m));
  configManager.saveMappings(cfg);
  sseManager.broadcast('mappings_updated', { mappings: cfg.mappings });
  res.json(mapping);
});
app.delete('/api/mappings/:id', (req, res) => {
  const cfg = configManager.loadMappings();
  const id = req.params.id;
  cfg.mappings = (cfg.mappings || []).filter(m => m.id !== id);
  configManager.saveMappings(cfg);
  sseManager.broadcast('mappings_updated', { mappings: cfg.mappings });
  res.json({ ok: true });
});

// OSC messages endpoints
app.get('/api/osc/messages', (req, res) => {
  res.json(oscListener.getReceivedMessages());
});
app.delete('/api/osc/messages', (req, res) => {
  oscListener.clearReceivedMessages();
  sseManager.broadcast('osc_cleared', {});
  res.json({ ok: true });
});

// SSE endpoint
app.get('/events', (req, res) => {
  sseManager.addClient(req, res);
});

// Helper function to display network interfaces
function displayNetworkInterfaces() {
  const interfaces = os.networkInterfaces();
  const lines = [
    '\n╔════════════════════════════════════════════════════════════════╗',
    '║           🌐 OSC-MIDI Bridge - Network Interfaces              ║',
    '╠════════════════════════════════════════════════════════════════╣'
  ];

  let hasIPv4 = false;
  Object.entries(interfaces).forEach(([name, addrs]) => {
    addrs.forEach((addr) => {
      if (addr.family === 'IPv4' && !addr.internal) {
        lines.push(`║ 🖥️  ${name.padEnd(20)} http://${addr.address}:${PORT}`);
        hasIPv4 = true;
      }
    });
  });

  // Add localhost
  lines.push(`║ 🎯 localhost${' '.repeat(20)} http://127.0.0.1:${PORT}`);

  lines.push('╠════════════════════════════════════════════════════════════════╣');
  lines.push(`║ 📡 OSC Listener Port: ${OSC_PORT} (UDP)`);
  lines.push(`║ 🎵 SSE Endpoint: http://localhost:${PORT}/events`);
  lines.push('╠════════════════════════════════════════════════════════════════╣');
  lines.push('║ Status: ✅ Server Running');
  lines.push('╚════════════════════════════════════════════════════════════════╝\n');

  console.log(lines.join('\n'));
}

// Start modules
(async () => {
  try {
    const cfg = configManager.loadMappings();
    if (cfg && cfg.midiDevice) midiController.selectDevice(cfg.midiDevice);
    mappingEngine.initialize(cfg.mappings || []);
    sseManager.initialize({ throttleMs: parseInt(process.env.SSE_THROTTLE_MS || '100') });

    // start OSC listener and wire messages
    oscListener.start(OSC_PORT, (address, value) => {
      // broadcast to SSE - usar broadcast directo, no throttled
      sseManager.broadcast('osc_message', { address, value, timestamp: Date.now() });
      // process mappings
      mappingEngine.processOSCMessage(address, value);
    });

    app.listen(PORT, () => {
      displayNetworkInterfaces();
    });
  } catch (err) {
    console.error('Startup error:', err);
    process.exit(1);
  }
})();
