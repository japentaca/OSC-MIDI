# OSC-MIDI Bridge: AI Coding Agent Guidelines

## Project Overview
OSC-to-MIDI bridge server: converts Open Sound Control messages (UDP) → MIDI events via real-time mapping engine. Backend (Node.js) receives OSC, frontend (Web MIDI API) sends to MIDI devices.

## Architecture & Data Flow

### Core Components
1. **OSC Listener** (`modules/oscListener.js`): UDP server listening on configurable port (default 9000). Stores messages in `messageMap` indexed by address.
2. **Mapping Engine** (`modules/mappingEngine.js`): Transforms OSC values to MIDI using range mapping with optional extrapolation. Iterates mappings on each OSC message.
3. **SSE Manager** (`modules/sseManager.js`): Broadcasts events to connected clients. **Critical**: Uses `broadcast()` (not `throttledBroadcast()`) for OSC messages to prevent message loss.
4. **Frontend** (`public/js/app.js`): EventSource listener with message queue + batch processing (50ms intervals) to handle simultaneous messages efficiently.

### Message Flow
```
OSC (UDP:9000) → oscListener.start() → mappingEngine.processOSCMessage() 
→ sseManager.broadcast('osc_message') → EventSource listener 
→ messageQueue → procesMessageBatch() → renderOscList()
```

## Critical Patterns & Conventions

### SSE Broadcasting Rules
- **OSC messages**: Use `broadcast()` directly (no throttling) - all messages must reach frontend
- **Config updates**: Use `throttledBroadcast()` if needed to avoid UI saturation
- Each event type is a string key: `'osc_message'`, `'midi_message'`, `'mappings_updated'`, `'midi_devices'`

### Value Transformation (Mapping Engine)
```javascript
// OSC range → normalized [0,1] → MIDI range [0,127]
const midiValue = transformValue(oscValue, oscRange, midiRange, extrapolation);
// Respects range boundaries unless extrapolation=true
```

### Configuration Persistence
- JSON stored in `config/mappings.json` (or `process.env.CONFIG_FILE`)
- Structure: `{ version: '1.0', midiDevice: '', mappings: [...] }`
- Always save via `configManager.saveMappings()` to ensure consistency

### Frontend Message Batching
- Prevents UI thrashing when multiple OSC messages arrive simultaneously
- Accumulates in `messageQueue`, processes every `BATCH_DELAY` (50ms)
- Only one render per batch via `renderOscList()`

## Common Tasks

### Adding New MIDI Message Type
1. Extend `mappingEngine.processOSCMessage()` with new `midiType` branch
2. Use `sseManager.broadcast('midi_message', {...})` to send to frontend
3. Update frontend listener in `app.js` to handle new type in `midi_message` event
4. No backend device handling needed - all MIDI output is frontend (Web MIDI API)

### Fixing Message Loss Issues
- Check if using `throttledBroadcast()` instead of `broadcast()` for OSC messages
- Verify frontend queue isn't dropping messages (check `procesMessageBatch` timing)
- Use `.env` `SSE_THROTTLE_MS` only for non-critical events

### Debugging OSC Reception
- `oscListener.getReceivedMessages()` returns live `messageMap`
- Each entry: `{ address: { value, timestamp, type } }`
- Console logs with timestamp in `public/js/app.js` show batch processing

## File Locations
- **Server entry**: `server.js`
- **Config schema**: `config/mappings.json`
- **Frontend app logic**: `public/js/app.js`
- **Mapping transformations**: `modules/mappingEngine.js`
- **Environment defaults**: `.env.example`

## Environment Variables
```
PORT=3000              # HTTP server
OSC_PORT=9000         # UDP listener
SSE_THROTTLE_MS=100   # Throttle interval (non-critical events only)
CONFIG_FILE=...       # Override config path
```

## Start Commands
```bash
npm install            # First time setup
npm start             # Production: node server.js
npm run dev           # Development: nodemon server.js
```
