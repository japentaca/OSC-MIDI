const osc = require('osc');

let messageMap = {};
let udpPort = null;

function start(port, onMessageCallback) {
  udpPort = new osc.UDPPort({
    localAddress: process.env.OSC_HOST || '0.0.0.0',
    localPort: port || 9000
  });

  // Log startup
  const host = process.env.OSC_HOST || '0.0.0.0';
  console.log(`🎵 OSC Listener started on ${host}:${port || 9000} (UDP)`);

  udpPort.on('message', (msg) => {
    const address = msg.address;
    // Extraer todos los parámetros como array
    const values = msg.args && msg.args.length
      ? msg.args.map(arg => arg.value ?? arg)
      : [];
    const value = values.length === 1 ? values[0] : values;
    const type = Array.isArray(value) ? 'array' : typeof value;
    messageMap[address] = {
      value,
      timestamp: Date.now(),
      type
    };

    // Log to console with formatting
    const timestamp = new Date().toLocaleTimeString('es-ES');
    const displayValue = Array.isArray(value)
      ? `[${value.map(v => typeof v === 'number' ? v.toFixed(4) : v).join(', ')}]`
      : typeof value === 'number' ? value.toFixed(4) : value;
    console.log(`📨 [${timestamp}] OSC Message: ${address.padEnd(30)} = ${displayValue} (${type})`);

    if (typeof onMessageCallback === 'function') {
      try { onMessageCallback(address, value); } catch (e) { console.error(e); }
    }
  });
  udpPort.open();
}

function getReceivedMessages() {
  return messageMap;
}

function clearReceivedMessages() {
  messageMap = {};
}

module.exports = { start, getReceivedMessages, clearReceivedMessages };
