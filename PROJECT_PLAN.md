# OSC to MIDI Bridge Server - Project Plan

## Project Overview

A Node.js server application that bridges OSC (Open Sound Control) and MIDI protocols, allowing real-time mapping of OSC messages to MIDI messages with a web-based configuration interface.

## Core Requirements

### 1. OSC Message Reception
- Listen for OSC messages over UDP protocol
- Configurable port via `.env` file (default: 9000)
- Track all incoming OSC message types dynamically
- Store last received value for each OSC address

### 2. MIDI Message Output
- Send MIDI messages to a single selected MIDI output device
- Support for MIDI message types:
  - Control Change (CC)
  - Note On/Off
- Architecture designed for future multi-device support

### 3. OSC to MIDI Mapping Engine
- Map OSC addresses to MIDI messages
- Configurable value range mapping per mapping:
  - Source range (OSC): min/max values
  - Target range (MIDI): min/max values (0-127)
  - Support for value extrapolation beyond standard ranges
- Persistent storage in JSON format
- Auto-save configuration changes

### 4. Web Configuration Interface
- Single-page HTML application served by the Node.js server
- Communication via Server-Sent Events (SSE) for real-time updates
- Throttled updates to prevent browser saturation
- Pure JavaScript (no frameworks)

## Technical Stack

### Backend Dependencies
- **Node.js**: Runtime environment
- **osc**: OSC protocol handling (UDP)
- **express**: HTTP server and routing
- **dotenv**: Environment variable management

### Frontend
- Vanilla HTML5
- Pure JavaScript (ES6+)
- **Web MIDI API**: Acceso nativo a dispositivos MIDI
- CSS3 for styling

## Architecture

### Module Structure

```
osc-midi-bridge/
├── .env                          # Environment configuration
├── package.json
├── server.js                     # Main entry point
├── config/
│   └── mappings.json            # Persistent mapping storage
├── modules/
│   ├── oscListener.js           # OSC server and message handling
│   ├── midiController.js        # MIDI device management and output
│   ├── mappingEngine.js         # Mapping logic and value conversion
│   ├── configManager.js         # Load/save configurations
│   └── sseManager.js            # Server-Sent Events handling
├── public/
│   ├── index.html               # Web interface
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── app.js               # Main application logic
│       ├── oscMonitor.js        # OSC message display
│       ├── midiDevices.js       # MIDI device selection
│       └── mappingInterface.js  # Drag & drop mapping UI
└── README.md
```

### Data Flow

```
OSC Messages (UDP:9000)
    ↓
OSC Listener Module
    ↓
Mapping Engine (applies transformations)
    ↓
MIDI Controller Module
    ↓
MIDI Output Device

    ↕ (bidirectional via SSE)
    
Web Interface (HTTP/SSE)
```

## Feature Specifications

### 1. OSC Listener Module

**Responsibilities:**
- Initialize UDP OSC server on configured port
- Parse incoming OSC messages
- Maintain a map of all received OSC addresses with their last values
- Emit events for new messages and new address discovery

**Key Functions:**
- `start(port)`: Initialize OSC server
- `getReceivedMessages()`: Return map of all OSC addresses and last values
- `clearReceivedMessages()`: Reset the message map
- `onMessage(callback)`: Register callback for new OSC messages
- `onNewAddress(callback)`: Register callback for newly discovered OSC addresses

**Data Structure:**
```javascript
{
  "/fader1": { value: 0.75, timestamp: 1699200000000, type: "float" },
  "/button1": { value: 1, timestamp: 1699200001000, type: "int" },
  "/xy/x": { value: 0.5, timestamp: 1699200002000, type: "float" }
}
```

### 2. MIDI Controller Module

**Responsibilities:**
- Enumerate available MIDI output devices
- Manage connection to selected MIDI device
- Send MIDI messages (CC, Note On/Off)
- Handle device connection/disconnection

**Key Functions:**
- `listDevices()`: Return array of available MIDI output devices
- `selectDevice(deviceName)`: Connect to specified MIDI device
- `sendCC(channel, controller, value)`: Send Control Change message
- `sendNoteOn(channel, note, velocity)`: Send Note On message
- `sendNoteOff(channel, note, velocity)`: Send Note Off message
- `getCurrentDevice()`: Return currently selected device info

### 3. Mapping Engine Module

**Responsibilities:**
- Store and manage OSC-to-MIDI mappings
- Apply value range transformations with extrapolation support
- Process incoming OSC messages and trigger MIDI output
- Validate mapping configurations

**Key Functions:**
- `addMapping(mapping)`: Add new mapping
- `updateMapping(id, mapping)`: Update existing mapping
- `deleteMapping(id)`: Remove mapping
- `getMappings()`: Return all mappings
- `processOSCMessage(address, value)`: Apply mappings and send MIDI

**Mapping Data Structure:**
```javascript
{
  id: "uuid-string",
  enabled: true,
  osc: {
    address: "/fader1",
    valueRange: { min: 0.0, max: 1.0 }
  },
  midi: {
    type: "cc", // or "note_on", "note_off"
    channel: 1, // 1-16
    controller: 7, // 0-127 (for CC)
    note: 60, // 0-127 (for Note On/Off)
    valueRange: { min: 0, max: 127 }
  },
  extrapolation: true // Allow values outside source range
}
```

**Value Transformation Algorithm:**
```javascript
// Normalize OSC value to 0-1 range
normalized = (oscValue - osc.min) / (osc.max - osc.min)

// If extrapolation disabled, clamp to 0-1
if (!extrapolation) {
  normalized = Math.max(0, Math.min(1, normalized))
}

// Map to MIDI range
midiValue = normalized * (midi.max - midi.min) + midi.min

// Round and clamp to MIDI valid range (0-127)
midiValue = Math.round(Math.max(0, Math.min(127, midiValue)))
```

### 4. Config Manager Module

**Responsibilities:**
- Load mappings from JSON file on startup
- Save mappings to JSON file on changes
- Handle file I/O errors gracefully
- Create default config if none exists

**Key Functions:**
- `loadMappings()`: Load from `config/mappings.json`
- `saveMappings(mappings)`: Save to `config/mappings.json`
- `initializeConfig()`: Create default config if needed

### 5. SSE Manager Module

**Responsibilities:**
- Manage Server-Sent Events connections
- Throttle message updates to prevent browser saturation
- Broadcast events to all connected clients

**Key Functions:**
- `addClient(res)`: Register new SSE client
- `removeClient(clientId)`: Remove disconnected client
- `broadcast(eventType, data)`: Send event to all clients
- `throttledBroadcast(eventType, data, delay)`: Throttled broadcast

**Event Types:**
```javascript
// OSC message received
{ type: "osc_message", data: { address: "/fader1", value: 0.75 } }

// New OSC address discovered
{ type: "osc_new_address", data: { address: "/button2" } }

// MIDI devices updated
{ type: "midi_devices", data: ["Device 1", "Device 2"] }

// Mapping updated
{ type: "mapping_updated", data: { mappings: [...] } }
```

## Web Interface Specifications

### 1. Layout Structure

```
┌─────────────────────────────────────────────────┐
│           OSC to MIDI Bridge                    │
│  [MIDI Device Selector ▼]  [Status: Connected]  │
├─────────────────────────────────────────────────┤
│ OSC Messages        │  Mappings  │  MIDI Config │
├─────────────────────┼────────────┼──────────────┤
│ /fader1: 0.75      │            │              │
│ /button1: 1        │  [Mapping  │  Channel: 1  │
│ /xy/x: 0.5         │   Cards]   │  Type: CC    │
│                    │            │  Controller: │
│ [Clear Messages]   │  [+ Add]   │              │
└─────────────────────┴────────────┴──────────────┘
```

### 2. OSC Monitor Panel

**Features:**
- Display all received OSC addresses in a list
- Show last received value for each address
- Update in real-time (throttled)
- Visual indicator for recently updated messages (highlight fade effect)
- "Clear Messages" button to reset the server's OSC message map

**Implementation:**
- Subscribe to SSE events: `osc_message`, `osc_new_address`
- Update DOM with throttled rendering (max 10 updates/second)
- Draggable OSC addresses for mapping creation

### 3. MIDI Device Panel

**Features:**
- Dropdown to select available MIDI output device
- Status indicator (connected/disconnected)
- Auto-refresh device list on device change

**Implementation:**
- Load devices on page load via REST API
- Subscribe to SSE event: `midi_devices`
- Send device selection via POST request

### 4. Mapping Interface

**Features:**
- Display all mappings as cards
- Drag & drop interaction:
  - Drag OSC address from monitor
  - Drop onto "Create Mapping" drop zone or existing mapping
- Each mapping card shows:
  - OSC address
  - MIDI type (CC, Note On/Off)
  - MIDI channel and controller/note number
  - Value ranges (source and target)
  - Extrapolation toggle
  - Enable/disable toggle
  - Delete button

**Mapping Card Layout:**
```
┌──────────────────────────────┐
│ [✓] OSC: /fader1             │
│     Range: 0.0 - 1.0         │
│         ↓                    │
│     MIDI CC #7 (Ch 1)        │
│     Range: 0 - 127           │
│                              │
│ [Extrapolation: ON]          │
│ [Edit] [Delete]              │
└──────────────────────────────┘
```

**Implementation:**
- Use HTML5 Drag & Drop API
- Modal dialog for editing mapping details:
  - MIDI type selection (CC, Note On, Note Off)
  - Channel (1-16)
  - Controller/Note number (0-127)
  - Source range (min/max for OSC)
  - Target range (min/max for MIDI)
  - Extrapolation checkbox
- REST API calls for CRUD operations
- Subscribe to SSE event: `mapping_updated`

## API Endpoints

### REST API

```
GET  /api/devices              # List MIDI output devices
POST /api/device/select        # Select MIDI device
                               # Body: { "device": "Device Name" }

GET  /api/mappings             # Get all mappings
POST /api/mappings             # Create new mapping
                               # Body: { mapping object }
PUT  /api/mappings/:id         # Update mapping
                               # Body: { mapping object }
DELETE /api/mappings/:id       # Delete mapping

GET  /api/osc/messages         # Get current OSC message map
DELETE /api/osc/messages       # Clear OSC message map

GET  /events                   # SSE endpoint for real-time updates
```

### SSE Events

```javascript
// Connection established
{ type: "connected", data: { timestamp: 1699200000000 } }

// OSC message received (throttled)
{ type: "osc_message", data: { address: "/fader1", value: 0.75, timestamp: 1699200000000 } }

// New OSC address discovered
{ type: "osc_new_address", data: { address: "/button2", value: 0, timestamp: 1699200001000 } }

// MIDI devices changed
{ type: "midi_devices", data: { devices: ["Device 1", "Device 2"], current: "Device 1" } }

// Mappings updated
{ type: "mappings_updated", data: { mappings: [...] } }
```

## Configuration Files

### .env
```
# Server Configuration
PORT=3000                    # HTTP server port
OSC_PORT=9000               # OSC UDP port
OSC_HOST=0.0.0.0           # OSC bind address

# Application Settings
SSE_THROTTLE_MS=100         # SSE update throttle (milliseconds)
CONFIG_FILE=./config/mappings.json

# Development
NODE_ENV=development
```

### mappings.json
```json
{
  "version": "1.0",
  "midiDevice": "IAC Driver Bus 1",
  "mappings": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "enabled": true,
      "osc": {
        "address": "/fader1",
        "valueRange": { "min": 0.0, "max": 1.0 }
      },
      "midi": {
        "type": "cc",
        "channel": 1,
        "controller": 7,
        "valueRange": { "min": 0, "max": 127 }
      },
      "extrapolation": false
    }
  ]
}
```

## Implementation Phases

### Phase 1: Core Infrastructure (Foundation)
**Goal:** Set up basic server structure and OSC/MIDI communication

**Tasks:**
1. Initialize Node.js project with dependencies
2. Implement OSC Listener module
   - UDP server setup
   - Message parsing
   - Message map storage
3. Implement MIDI Controller module
   - Device enumeration
   - Device selection
   - Basic MIDI message sending (CC only)
4. Implement Config Manager module
   - JSON file I/O
   - Default config creation
5. Create basic Express server
   - Serve static files
   - Health check endpoint

**Deliverable:** Server that receives OSC messages and can send MIDI CC messages

### Phase 2: Mapping Engine
**Goal:** Implement core mapping logic and value transformations

**Tasks:**
1. Implement Mapping Engine module
   - Mapping data structure
   - Value transformation algorithm
   - Mapping CRUD operations
2. Add REST API endpoints for mappings
3. Integrate with Config Manager for persistence
4. Test value range transformations and extrapolation

**Deliverable:** Functional OSC-to-MIDI mapping with configurable ranges

### Phase 3: Web Interface - Backend
**Goal:** Set up web server and real-time communication

**Tasks:**
1. Implement SSE Manager module
   - Client connection management
   - Event broadcasting
   - Throttling mechanism
2. Add REST API endpoints:
   - MIDI devices
   - OSC messages
   - Device selection
3. Integrate SSE events:
   - OSC message updates
   - MIDI device changes
   - Mapping updates

**Deliverable:** Backend API ready for frontend consumption

### Phase 4: Web Interface - Frontend Structure
**Goal:** Create basic HTML structure and styling

**Tasks:**
1. Create `index.html` with layout structure
2. Implement CSS styling
   - Responsive layout
   - Card components
   - Form controls
3. Set up JavaScript module structure
4. Implement SSE client connection

**Deliverable:** Static frontend with proper layout

### Phase 5: OSC Monitor Implementation
**Goal:** Display OSC messages in real-time

**Tasks:**
1. Implement `oscMonitor.js`
   - SSE event listeners
   - DOM rendering with throttling
   - Highlight animation for updates
2. Add "Clear Messages" button functionality
3. Implement drag source for OSC addresses

**Deliverable:** Live OSC message monitor

### Phase 6: MIDI Device Management UI
**Goal:** Device selection interface

**Tasks:**
1. Implement `midiDevices.js`
   - Device list loading
   - Device selection dropdown
   - Status indicator
2. Add API communication for device selection
3. Handle device change events via SSE

**Deliverable:** MIDI device selector with live status

### Phase 7: Mapping Interface - Display
**Goal:** Display existing mappings

**Tasks:**
1. Implement `mappingInterface.js`
   - Load mappings from API
   - Render mapping cards
   - Enable/disable toggles
2. Add delete functionality
3. Subscribe to mapping update events

**Deliverable:** Display and basic management of mappings

### Phase 8: Mapping Interface - Drag & Drop
**Goal:** Create mappings via drag and drop

**Tasks:**
1. Implement drag & drop functionality
   - Draggable OSC addresses
   - Drop zones
   - Visual feedback
2. Create mapping modal dialog
   - Form for mapping configuration
   - MIDI type selection (CC, Note On/Off)
   - Range configuration
   - Extrapolation toggle
3. Implement mapping creation API calls

**Deliverable:** Full drag & drop mapping creation

### Phase 9: Note On/Off Support
**Goal:** Add Note On/Off MIDI message support

**Tasks:**
1. Extend MIDI Controller module
   - Note On/Off message functions
2. Update Mapping Engine
   - Handle note message types
   - Velocity mapping for Note On
3. Update frontend
   - Note configuration in modal
   - Display note mappings

**Deliverable:** Support for MIDI notes in addition to CC

### Phase 10: Testing & Polish
**Goal:** Ensure stability and user experience

**Tasks:**
1. Comprehensive testing:
   - OSC message handling
   - Value transformations
   - Edge cases (extrapolation, clamping)
   - Multi-mapping scenarios
2. Error handling and validation
3. Performance optimization
4. UI polish and animations
5. Create comprehensive README

**Deliverable:** Production-ready application

## Testing Strategy

### Unit Tests
- Value transformation algorithm
- OSC message parsing
- MIDI message formatting
- Mapping validation

### Integration Tests
- OSC → Mapping Engine → MIDI flow
- Configuration persistence
- API endpoints
- SSE event delivery

### Manual Testing Scenarios
1. Send various OSC messages, verify MIDI output
2. Create mappings with different ranges
3. Test extrapolation on/off
4. Multiple mappings for same OSC address
5. MIDI device disconnection/reconnection
6. Multiple browser clients connected
7. Large number of OSC addresses (performance)
8. Rapid OSC message streams (throttling)

## Error Handling

### Server-Side
- OSC port already in use → log error, exit with code
- MIDI device not found → log warning, allow selection of available device
- Config file corrupted → log error, use empty config
- Invalid mapping configuration → log error, skip mapping

### Client-Side
- SSE connection lost → display warning, attempt reconnection
- API request failed → show error message, retry option
- Invalid form input → show validation errors
- No MIDI devices available → display informational message

## Performance Considerations

1. **OSC Message Throttling**: Apply throttling in Mapping Engine to prevent MIDI overflow
2. **SSE Update Throttling**: Configurable throttle (default 100ms) for browser updates
3. **DOM Update Batching**: Batch OSC monitor updates to minimize reflows
4. **Memory Management**: Limit OSC message map size (e.g., max 1000 addresses)
5. **Event Debouncing**: Debounce rapid configuration changes before saving

## Future Enhancements

### Short-term (Post-MVP)
- Import/Export mapping configurations
- Mapping presets/templates
- MIDI learn functionality
- Filtering/searching in OSC monitor

### Long-term
- Multiple MIDI device support
- OSC pattern matching (wildcards)
- Pitch Bend and Aftertouch support
- MIDI input monitoring
- Preset management
- OSC message filtering by pattern
- Statistics and monitoring dashboard
- TCP OSC support

## Success Criteria

The project will be considered successful when:

1. ✅ Server receives OSC messages on configured port
2. ✅ Server sends MIDI CC and Note On/Off messages to selected device
3. ✅ Mappings persist across server restarts
4. ✅ Web interface displays all received OSC addresses with last values
5. ✅ User can create mappings via drag & drop
6. ✅ Value range transformations work correctly with extrapolation
7. ✅ SSE updates work without saturating browser
8. ✅ Multiple browser clients can connect simultaneously
9. ✅ System handles 100+ OSC messages per second without lag
10. ✅ Configuration is maintainable and extensible

## Documentation Requirements

### README.md
- Project description and features
- Installation instructions
- Configuration guide (.env setup)
- Usage examples
- API documentation
- Troubleshooting guide

### Code Documentation
- JSDoc comments for all public functions
- Module-level documentation
- Inline comments for complex logic

### User Guide (in web interface)
- Help tooltips
- Example workflows
- Quick start guide

## Development Guidelines

### Code Style
- ES6+ JavaScript features
- Consistent naming conventions (camelCase for functions/variables)
- Modular architecture with single responsibility
- Error-first callback pattern for async operations
- Async/await for cleaner async code

### Git Workflow
- Feature branches for each phase
- Descriptive commit messages
- Code review before merging to main
- Semantic versioning (starting at 1.0.0)

### Dependencies Management
- Lock dependency versions in package.json
- Regular security audits (npm audit)
- Minimize dependency count

## Risk Assessment

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| MIDI device compatibility issues | High | Medium | Test with multiple devices, clear error messages |
| OSC message flood overwhelming system | High | Medium | Implement throttling and message limits |
| Browser performance with many OSC addresses | Medium | Medium | Virtual scrolling, DOM update optimization |
| SSE connection instability | Medium | Low | Automatic reconnection, connection status indicator |
| Config file corruption | Low | Low | Backup before save, validation on load |
| Cross-platform MIDI issues (Windows/Mac/Linux) | High | Medium | Test on all platforms, document platform-specific setup |

## Conclusion

This plan provides a comprehensive roadmap for building an OSC-to-MIDI bridge server with a web-based configuration interface. The phased approach allows for incremental development and testing, ensuring each component works correctly before moving to the next. The architecture is designed to be maintainable, extensible, and performant, with clear separation of concerns and proper error handling throughout.

The project leverages modern web technologies while maintaining simplicity through pure JavaScript and a minimal dependency footprint. The result will be a professional-grade tool for real-time OSC-to-MIDI mapping with an intuitive user interface.
