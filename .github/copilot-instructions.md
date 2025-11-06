# OSC-MIDI Bridge: AI Coding Agent Guidelines

## Project Overview
OSC-to-MIDI bridge: converts Open Sound Control messages (UDP) → MIDI events via frontend mapping engine. Backend (Node.js) receives OSC, **frontend processes all mapping logic**, and sends MIDI via Web MIDI API.

## Architecture & Data Flow

### Core Components
1. **OSC Listener** (`modules/oscListener.js`): UDP server listening on configurable port (default 9000). Stores messages in `messageMap` indexed by address.
2. **Mapper Engine (Frontend)** (`public/js/mapperEngine.js`): **Primary mapping logic** - transforms OSC values to MIDI using range mapping with optional extrapolation. Processes mappings on each OSC message received.
3. **SSE Manager** (`modules/sseManager.js`): Broadcasts events to connected clients. **Critical**: Uses `throttledBroadcast()` for OSC messages to prevent overwhelming clients, only sends **raw OSC data** (not processed MIDI).
4. **Frontend** (`public/js/app.js`): EventSource listener with message queue + batch processing (50ms intervals) to handle simultaneous messages efficiently. Applies mapperEngine transformations.

### Message Flow
```
OSC (UDP:9000) → oscListener.start() 
→ sseManager.throttledBroadcast('osc_message', rawOSCData) 
→ EventSource listener 
→ messageQueue → procesMessageBatch() 
→ mapperEngine.processOSCMessage() [FRONTEND]
→ generates MIDI messages
→ webMidiManager.processMIDIMessage()
```

## Critical Patterns & Conventions

### Backend Responsibilities (SIMPLIFIED)
- **OSC Reception**: Listen on UDP, store messages in map
- **Configuration**: Persist mappings to `config/mappings.json`, serve via REST API
- **Raw Broadcasting**: Use `throttledBroadcast()` to send **unprocessed OSC data** only
- **Device Management**: List/select MIDI devices (no actual MIDI sending - that's frontend)

### Frontend Responsibilities (PROCESSING)
- **Load Mappings**: Fetch `/api/mappings` on startup and cache in `mapperEngine`
- **Process OSC**: When `osc_message` SSE event arrives, call `mapperEngine.processOSCMessage()`
- **Generate MIDI**: mapperEngine returns array of MIDI messages ready to send
- **Send MIDI**: Use `webMidiManager.processMIDIMessage()` to send via Web MIDI API
- **Sync Mappings**: Listen to `mappings_updated` event to re-sync `mapperEngine.setMappings()`

### SSE Broadcasting Rules
- **OSC messages**: Use `throttledBroadcast()` for raw data (config: `SSE_THROTTLE_MS`)
- **Config updates**: Use `throttledBroadcast()` for `mappings_updated` event
- Each event type is a string key: `'osc_message'`, `'mappings_updated'`, `'midi_devices'`, `'osc_cleared'`

### Value Transformation (Frontend Mapper Engine)
```javascript
// OSC range → normalized [0,1] → MIDI range [0,127]
const midiValue = mapperEngine.transformValue(oscValue, oscRange, midiRange, extrapolation);
// Respects range boundaries unless extrapolation=true
```

### Configuration Persistence
- JSON stored in `config/mappings.json` (or `process.env.CONFIG_FILE`)
- Structure: `{ version: '1.0', midiDevice: '', mappings: [...] }`
- Always save via `configManager.saveMappings()` to ensure consistency
- Frontend auto-syncs via SSE `mappings_updated` event

### Frontend Message Batching
- Prevents UI thrashing when multiple OSC messages arrive simultaneously
- Accumulates in `messageQueue`, processes every `BATCH_DELAY` (50ms)
- Only one render per batch via `renderOscList()`
- Calls `mapperEngine.processOSCMessage()` for each batch message

## Common Tasks

### Adding New MIDI Message Type
1. Extend `mapperEngine.processOSCMessage()` in frontend with new `midiType` branch
2. Return MIDI message object with `type`, `channel`, `value`, etc.
3. Backend's `mappingEngine.js` remains utilities-only (just `transformValue()`)
4. No backend device handling needed - all MIDI output is frontend (Web MIDI API)

### Fixing Message Loss Issues
- Check if using `throttledBroadcast()` correctly in `server.js` for OSC messages
- Verify frontend queue isn't dropping messages (check `procesMessageBatch` timing)
- Use `.env` `SSE_THROTTLE_MS` only for non-critical events
- OSC messages should not be lost when using throttledBroadcast with appropriate timing

### Debugging OSC Reception
- `oscListener.getReceivedMessages()` returns live `messageMap`
- Each entry: `{ address: { value, timestamp, type } }`
- Console logs with timestamp in `public/js/app.js` show batch processing
- `mapperEngine` processes OSC → MIDI in browser console for debugging

### Loading Mappings on Frontend Startup
- `loadMappings()` fetches `/api/mappings` endpoint
- Calls `window.mapperEngine.setMappings(mappings)` to cache
- mapperEngine is now ready to process incoming OSC messages
- When mappings change, SSE event triggers re-sync automatically

## File Locations
- **Server entry**: `server.js`
- **Config schema**: `config/mappings.json`
- **Backend mapper utilities**: `modules/mappingEngine.js` (transformValue only)
- **Frontend mapper logic**: `public/js/mapperEngine.js` (main processing)
- **Frontend app logic**: `public/js/app.js`
- **Environment defaults**: `.env.example`

## Environment Variables
```
PORT=3000              # HTTP server
OSC_PORT=9000         # UDP listener
SSE_THROTTLE_MS=100   # Throttle interval for SSE broadcasts
CONFIG_FILE=...       # Override config path
```

## Start Commands
```bash
npm install            # First time setup
npm start             # Production: node server.js
npm run dev           # Development: nodemon server.js
```

## Architecture Summary

**Before**: Backend processed all mapeos, sent MIDI events → Complex, harder to debug

**After**: Backend is simple proxy, frontend does all processing → Simpler architecture, cleaner separation of concerns
- Backend: OSC listener + config manager
- Frontend: Mapper engine + MIDI sender via Web MIDI API
- Both coordinated via SSE (throttled broadcasts)
