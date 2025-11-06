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
    const rawArg = msg.args && msg.args.length ? (msg.args[0].value ?? msg.args[0]) : null;
    const value = rawArg;
    const type = typeof value;
    messageMap[address] = {
      value,
      timestamp: Date.now(),
      type
    };

    // Log to console with formatting
    const timestamp = new Date().toLocaleTimeString('es-ES');
    const displayValue = typeof value === 'number' ? value.toFixed(4) : value;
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
