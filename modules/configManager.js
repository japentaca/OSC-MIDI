const fs = require('fs');
const path = require('path');

const configPath = process.env.CONFIG_FILE || path.join(__dirname, '../config/mappings.json');

function loadMappings() {
  if (!fs.existsSync(configPath)) {
    initializeConfig();
  }
  try {
    const data = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error loading config:', err);
    return { version: '1.0', midiDevice: '', mappings: [] };
  }
}

function saveMappings(mappings) {
  try {
    fs.writeFileSync(configPath, JSON.stringify(mappings, null, 2));
  } catch (err) {
    console.error('Error saving config:', err);
  }
}

function initializeConfig() {
  const defaultConfig = { version: '1.0', midiDevice: '', defaultMidiChannel: 1, mappings: [] };
  fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
}

module.exports = { loadMappings, saveMappings, initializeConfig };
