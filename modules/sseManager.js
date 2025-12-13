let clients = [];
let throttleMs = 100;
let lastSent = {};

function initialize(opts) {
  throttleMs = opts?.throttleMs ?? 100;
}

function addClient(req, res) {
  // Simple SSE setup
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });
  res.write('\n');
  const client = { id: Date.now() + Math.random(), req, res };
  clients.push(client);

  // send connected event
  sendEvent(res, 'connected', { timestamp: Date.now() });

  req.on('close', () => {
    clients = clients.filter(c => c !== client);
  });
}

function sendEvent(res, type, data) {
  res.write(`event: ${type}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function broadcast(type, data) {
  clients.forEach(c => {
    try { sendEvent(c.res, type, data); } catch (e) { /* ignore per-client errors */ }
  });
}

// THROTTLE DESACTIVADO - Código comentado para debugging
// function throttledBroadcast(type, data) {
//   const now = Date.now();
//   const last = lastSent[type] || 0;
//   if (now - last >= throttleMs) {
//     lastSent[type] = now;
//     broadcast(type, data);
//   }
// }

// Versión sin throttle (directamente usa broadcast)
function throttledBroadcast(type, data) {
  broadcast(type, data);
}

module.exports = { initialize, addClient, broadcast, throttledBroadcast };
