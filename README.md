# OSC to MIDI Bridge

Un servidor que convierte mensajes OSC (Open Sound Control) a eventos MIDI, con una interfaz web para mapear direcciones OSC a notas/controles MIDI.

## Características

- 🎵 **Puente OSC → MIDI**: Convierte mensajes OSC en tiempo real a salidas MIDI
- 🎹 **Selector de dispositivos**: Elige el dispositivo MIDI de salida desde la web
- 🗺️ **Mapeos configurables**: Define la relación entre direcciones OSC y controles MIDI
- 📊 **Monitor en vivo**: Visualiza los mensajes OSC recibidos en tiempo real
- 🔌 **Web MIDI API**: Soporte para dispositivos MIDI conectados via USB/Bluetooth

## Requisitos

- **Node.js** >= 14.x
- **npm** >= 6.x
- **Navegador moderno** con soporte Web MIDI API (Chrome, Edge, Firefox)
- Un dispositivo MIDI (opcional, para enviar datos reales)

## Instalación

```bash
# Clonar el repositorio
git clone https://github.com/tu-usuario/osc-midi-bridge.git
cd osc-midi-bridge

# Instalar dependencias
npm install

# Crear archivo .env (opcional)
cp .env.example .env
```

## Configuración

Crea un archivo `.env` en la raíz del proyecto (opcional):

```env
PORT=34000
OSC_PORT=9000
SSE_THROTTLE_MS=100
```

- **PORT**: Puerto HTTP del servidor web (default: 3000)
- **OSC_PORT**: Puerto UDP para recibir mensajes OSC (default: 9000)
- **SSE_THROTTLE_MS**: Intervalo de throttling para actualizaciones SSE en ms (default: 100)

## Uso

```bash
# Iniciar el servidor
npm start
```

Luego abre en tu navegador:
```
http://localhost:34000
```

### Flujo de trabajo

1. **Conecta tu dispositivo MIDI**: USB o Bluetooth
2. **Abre la app**: http://localhost:34000
3. **Selecciona dispositivo**: Elige tu dispositivo en el dropdown
4. **Crea mapeos**: Define qué dirección OSC → qué evento MIDI
5. **Envía OSC**: Desde tu DAW, envía mensajes a `localhost:9000`
6. **Visualiza**: Monitorea los mensajes en la sección "OSC Messages"

### Cómo funciona

```
DAW/App envía OSC
    ↓
Backend recibe (puerto 9000, UDP)
    ↓
sseManager.throttledBroadcast('osc_message') → envía datos CRUDOS
    ↓
Frontend recibe OSC via SSE
    ↓
mapperEngine.processOSCMessage() → busca mappings coincidentes
    ↓
Genera eventos MIDI transformados
    ↓
webMidiManager envía via Web MIDI API
    ↓
Dispositivo MIDI recibe evento
```

**Arquitectura simplificada:**
- **Backend**: Solo proxy OSC → listeners, sin lógica de mapeo
- **Frontend**: Procesa TODOS los mapeos y transformaciones
- **Configuración**: Persistente en backend, sincronizada en tiempo real

## Arquitectura

```
┌─────────────────────────────────────┐
│         Aplicación DAW / OSC        │
│    (envía mensajes OSC)             │
└────────────────┬────────────────────┘
                 │ OSC (UDP:9000)
                 ▼
┌─────────────────────────────────────┐
│        OSC-MIDI Bridge Server       │
│  (Node.js + Express)                │
│  - oscListener: recibe OSC (UDP)    │
│  - sseManager: broadcast (throttled)│
│  - configManager: persiste mapeos   │
└────────────────┬────────────────────┘
                 │ SSE (HTTP)
                 │ datos OSC CRUDOS
                 ▼
┌─────────────────────────────────────┐
│       Navegador (Frontend)          │
│  - mapperEngine: procesa mapeos     │
│  - Web MIDI API: envía a dispositivo│
│  - SSE: recibe eventos OSC          │
│  - UI: selecciona dispositivo, crea │
│    mapeos, monitorea mensajes OSC   │
└─────────────────────────────────────┘
                 │
                 │ Web MIDI
                 ▼
         ┌───────────────┐
         │ Dispositivo   │
         │ MIDI          │
         └───────────────┘
```

## Estructura del proyecto

```
.
├── server.js                    # Servidor Express principal
├── modules/
│   ├── oscListener.js           # 🎵 Escucha mensajes OSC (UDP)
│   ├── midiController.js        # 🎹 Gestiona selección de dispositivo MIDI
│   ├── mappingEngine.js         # � Utilidades de transformación de valores
│   ├── configManager.js         # 💾 Persiste mapeos en config/mappings.json
│   └── sseManager.js            # 📡 Broadcast SSE con throttling
├── public/
│   ├── index.html               # UI web
│   ├── css/
│   │   └── styles.css           # Estilos
│   └── js/
│       ├── app.js               # Lógica principal frontend
│       ├── mapperEngine.js      # 🗺️  Motor de mapeo (OSC → MIDI)
│       └── webMidiManager.js    # 🎹 Web MIDI API (envía MIDI reales)
├── config/
│   └── mappings.json            # Base de mapeos guardados
├── .env.example                 # Plantilla de variables de entorno
├── package.json
└── README.md
```

## API REST

### Dispositivos MIDI

```bash
# Listar dispositivos disponibles
GET /api/devices

# Seleccionar dispositivo
POST /api/device/select
Content-Type: application/json
{"device": "nombre_dispositivo"}
```

### Mapeos

```bash
# Obtener todos los mapeos
GET /api/mappings

# Crear nuevo mapeo
POST /api/mappings
Content-Type: application/json
{
  "id": "unique-id",
  "oscAddress": "/control/1",
  "midiNote": 60,
  "midiChannel": 0
}

# Actualizar mapeo
PUT /api/mappings/:id
Content-Type: application/json
{...}

# Eliminar mapeo
DELETE /api/mappings/:id
```

### Mensajes OSC

```bash
# Obtener historial de mensajes OSC
GET /api/osc/messages

# Limpiar historial
DELETE /api/osc/messages
```

## Actualizaciones en tiempo real (SSE)

La aplicación usa Server-Sent Events para broadcast en tiempo real:

```javascript
// Conectar a /events para recibir actualizaciones
const eventSource = new EventSource('/events');

eventSource.addEventListener('osc_message', (event) => {
  const data = JSON.parse(event.data);
  console.log('Mensaje OSC:', data);
});

eventSource.addEventListener('midi_devices', (event) => {
  const data = JSON.parse(event.data);
  console.log('Dispositivos disponibles:', data);
});
```

## Desarrollo

```bash
# Instalar dependencias (si no está hecho)
npm install

# Ejecutar con nodemon (recomendado para desarrollo)
npx nodemon server.js
```

## Troubleshooting

### No se reciben mensajes OSC
- Verifica que tu DAW/app envía OSC al puerto correcto (default: 9000)
- La dirección debe ser `localhost` o `127.0.0.1` (o la IP del servidor si está en red)
- Usa `netstat -ano | findstr ":9000"` (Windows) o `lsof -i :9000` (Mac/Linux) para verificar

### Dispositivo MIDI no aparece
- Asegúrate de que el dispositivo está conectado y habilitado en tu SO
- Abre la consola del navegador (F12) para ver errores de Web MIDI API
- Algunos navegadores requieren permisos explícitos para acceder a MIDI

### Error "ERR_FILE_NOT_FOUND" o conexión rechazada
- Asegúrate de que el servidor está ejecutándose (`npm start`)
- No abras `index.html` directamente; accede vía http://localhost:34000 (o el puerto configurado)
- Si cambias puertos, actualiza también la configuración en `.env`

### Mapeos no se guardan
- Verifica que `config/mappings.json` es escribible
- Comprueba que el servidor tiene permisos para escribir en la carpeta `config/`

## Licencia

MIT

## Autor

Tu nombre o equipo
