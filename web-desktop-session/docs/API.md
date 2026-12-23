# API del servidor de escritorio remoto

Documentación de todos los endpoints, autenticación, formatos de respuesta y
flujo de integración para servicios externos.

El servidor (`server.js`) expone la sesión de escritorio X11 (Xvfb + x11vnc +
noVNC) detrás de un proxy HTTP/WebSocket con autenticación. Por defecto escucha
en `http://127.0.0.1:8080` (configurable en `config.json`).

---

## 1. Autenticación

Todos los endpoints **excepto `GET /healthz`** requieren autenticación.

### HTTP Basic

```http
Authorization: Basic <base64(usuario:contraseña)>
```

Los usuarios se definen en `config.json` (`users` o `user`/`password`).

Al validar correctamente una petición con `Authorization: Basic`, el servidor
responde además con la cookie de sesión:

```http
Set-Cookie: wds_session=<token>; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200[; Secure]
```

- Nombre: `wds_session`
- Duración: 12 horas (`Max-Age=43200`), o hasta reiniciar el servidor (el
  secreto de firma es aleatorio por proceso).
- `Secure` solo se agrega si hay TLS configurado (`tls`).
- Es `HttpOnly` y `SameSite=Strict`.

Los clientes API pueden enviar `Authorization: Basic` en **cada** petición
(recomendado para servicios) o reutilizar la cookie obtenida. El upgrade
WebSocket también acepta cualquiera de las dos formas.

Si no hay credenciales válidas:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="Escritorio web", charset="UTF-8"
Content-Type: text/plain; charset=utf-8

Autenticación requerida
```

> Si `bind` no es `127.0.0.1`/`::1` y no hay TLS, las credenciales viajan sin
> cifrar. Use un proxy HTTPS o configure `tls` en `config.json`.

### Métodos

Se aceptan `GET` y `HEAD` para HTTP en todas las rutas. `POST` está permitido
en `/api/exec` y en los endpoints de grabaciones (`/api/recordings/*`).
`DELETE` está permitido únicamente en `/api/recordings/file`. Para cualquier
otra combinación, o para otros métodos (`PUT`, `PATCH`, etc.), se responde
`405 Método no permitido` (texto plano).

### Cabeceras de seguridad

Todas las respuestas HTTP incluyen:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: no-referrer`
- `Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'self'`

---

## 2. Resumen de endpoints

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| `GET`/`HEAD` | `/healthz` | No | Chequeo de vida |
| `GET`/`HEAD` | `/` | Sí | Interfaz web (noVNC + controles) |
| `GET`/`HEAD` | `/api/info` | Sí | Información de la sesión |
| `GET`/`HEAD` | `/api/detect` | Sí | Ventanas y componentes interactivos detectados |
| `GET`/`HEAD` | `/api/screenshot` | Sí | Captura de pantalla (PNG/JPEG) |
| `POST` | `/api/exec` | Sí | Ejecuta un comando en la sesión X11 remota |
| `GET`/`HEAD` | `/novnc/<archivo>` | Sí | Assets estáticos de noVNC |
| `GET` (Upgrade) | `/websockify` | Sí | WebSocket proxy hacia el servidor VNC |
| `GET`/`HEAD` | `/api/recordings` | Sí | Lista grabaciones y sesiones de grabación |
| `GET`/`HEAD` | `/api/recordings/sessions` | Sí | Lista sesiones de grabación |
| `POST` | `/api/recordings/session` | Sí | Asigna un ID de sesión incremental persistente |
| `GET`/`HEAD` | `/api/recordings/session/<id>` | Sí | Metadatos de una sesión de grabación |
| `POST` | `/api/recordings/events` | Sí | Añade eventos a los archivos horarios |
| `POST` | `/api/recordings/screenshot` | Sí | Captura la pantalla y la guarda en la sesión |
| `GET`/`HEAD` | `/api/recordings/session/<id>/screenshots` | Sí | Lista las capturas de una sesión |
| `GET`/`HEAD` | `/api/recordings/session/<id>/bundle` | Sí | Descarga ZIP con eventos JSON y capturas de la sesión |
| `GET`/`HEAD`/`DELETE` | `/api/recordings/file?path=...` | Sí | Descarga o elimina un archivo de grabación |

---

## 3. Endpoints

### 3.1 `GET /healthz`

Sin autenticación. Respuesta `200 text/plain`:

```text
ok
```

---

### 3.2 `GET /`

Devuelve la interfaz web (`web/index.html`). Requiere autenticación.
`Cache-Control: no-store`.

---

### 3.3 `GET /api/info`

Información básica de la sesión.

**Respuesta `200 application/json`:**

```json
{
  "sessionName": "Escritorio remoto",
  "secure": false
}
```

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `sessionName` | string | Nombre visible de la sesión (`sessionName` en config) |
| `secure` | boolean | `true` si hay TLS configurado o la conexión es cifrada |

---

### 3.4 `GET /api/detect`

Ejecuta el detector (`lib/detect.py`) sobre el display X11 de la sesión y
devuelve las ventanas y los componentes interactivos visibles.

- Tiempo máximo de ejecución: 5 s (se aborta si excede).
- Coordenadas en **píxeles de la pantalla remota** (mismo sistema que la
  captura de pantalla), con origen en la esquina superior izquierda.
- Ventanas: top-level gestionadas por el window manager (`_NET_CLIENT_LIST`;
  si no hay WM, hijos directos de la ventana raíz vía `xwininfo -tree`).
- Componentes: árbol AT-SPI de las aplicaciones que exponen accesibilidad
  (GTK, Qt con accesibilidad, navegadores/Electron con accesibilidad activa).
  Juegos OpenGL/SDL, xterm y contenido de emuladores no exponen componentes;
  en esos casos solo aparece la ventana.

**Respuesta `200 application/json`:**

```json
{
  "ok": true,
  "display": ":99",
  "screen": { "width": 1600, "height": 900 },
  "windows": [
    {
      "id": "0x20000c",
      "title": "xterm",
      "cls": "XTerm",
      "x": 558,
      "y": 300,
      "width": 484,
      "height": 316
    }
  ],
  "elements": [
    {
      "role": "button",
      "category": "button",
      "name": "Aceptar",
      "app": "mi_app",
      "enabled": true,
      "x": 120,
      "y": 200,
      "width": 80,
      "height": 30
    }
  ],
  "warning": "AT-SPI no disponible: ..."
}
```

**Campos:**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `ok` | boolean | `true` si la detección se ejecutó |
| `display` | string | Display X11 usado (ej. `:99`) |
| `screen.width` / `screen.height` | number | Resolución del display |
| `windows[]` | array | Ventanas top-level visibles |
| `windows[].id` | string | ID de ventana X11 (hex) |
| `windows[].title` | string | Título (`_NET_WM_NAME`/`WM_NAME`) |
| `windows[].cls` | string | Clase WM (`WM_CLASS`) |
| `windows[].x`, `y`, `width`, `height` | number | Geometría del área cliente |
| `elements[]` | array | Controles interactivos visibles |
| `elements[].role` | string | Rol AT-SPI (`button`, `check box`, `menu item`, `text`, `label`, etc.) |
| `elements[].category` | string | Categoría normalizada (ver tabla) |
| `elements[].name` | string | Nombre accesible (puede ser vacío) |
| `elements[].app` | string | Nombre de la aplicación propietaria |
| `elements[].enabled` | boolean | `false` si el control está deshabilitado |
| `elements[].x`, `y`, `width`, `height` | number | Extensión en pantalla |
| `warning` | string | Opcional; solo si AT-SPI falló o no está disponible |

**Categorías (`category`):**

| Categoría | Roles AT-SPI incluidos |
|-----------|------------------------|
| `button` | `button`, `push button`, `toggle button`, `link` (los enlaces van en `link`) |
| `input` | `entry`, `password text`, `text` (solo editable), `combo box`, `spin button` |
| `check` | `check box`, `radio button` |
| `menu` | `menu`, `menu bar`, `popup menu`, `menu item`, `check menu item`, `radio menu item` |
| `tab` | `page tab` |
| `link` | `link` |
| `slider` | `slider` |
| `scrollbar` | `scroll bar` |
| `list` | `list item`, `tree item` |
| `label` | `label`, `heading` |

> Solo se incluyen elementos con estado `SHOWING`. Los menús desplegables
> aparecen cuando están abiertos.

**Errores:**

- `500 application/json`: `{ "ok": false, "error": "<mensaje>" }` si el
  detector no responde o falla.

**Ejemplo:**

```bash
curl -u usuario:clave http://127.0.0.1:8080/api/detect
```

---

### 3.5 `GET /api/screenshot`

Devuelve una captura de pantalla del display X11 de la sesión, generada con
ImageMagick (`import -window root`).

**Parámetros de consulta:**

| Parámetro | Valores | Default | Descripción |
|-----------|---------|---------|-------------|
| `format` | `png`, `jpg`, `jpeg` | `png` | Formato de imagen |
| `quality` | entero `1`–`100` | `90` | Calidad JPEG (se ignora en PNG); valores fuera de rango se ajustan |
| `download` | presencia (`download=1`) | ausente | Si está presente, agrega `Content-Disposition: attachment` con nombre `captura-YYYY-MM-DD-HH-MM-SS.<ext>`; si no, `inline` |

**Respuesta `200`:**

- `Content-Type: image/png` o `image/jpeg`
- `Content-Length: <bytes>`
- `Cache-Control: no-store`
- `Content-Disposition: inline` o `attachment; filename="captura-<timestamp>.<ext>"`
- Cuerpo: bytes de la imagen a resolución completa del display.

**Errores:**

- `400 application/json`: `{ "ok": false, "error": "format debe ser png, jpg o jpeg" }`
- `500 application/json`: `{ "ok": false, "error": "<detalle>" }` si `import`
  falla, no hay display o se supera el timeout (10 s).

**Ejemplos:**

```bash
# PNG a archivo
curl -u usuario:clave -o captura.png "http://127.0.0.1:8080/api/screenshot"

# JPEG calidad 80
curl -u usuario:clave -o captura.jpg \
  "http://127.0.0.1:8080/api/screenshot?format=jpg&quality=80"

# PNG como descarga con nombre timestamp
curl -u usuario:clave -OJ "http://127.0.0.1:8080/api/screenshot?download=1"
```

Notas:

- La captura corresponde al escritorio completo, sin la capa de detección de la
  interfaz web (que es solo del navegador).
- Las coordenadas de `/api/detect` coinciden 1:1 con los píxeles de la captura.

---

### 3.6 `POST /api/exec`

Ejecuta un comando dentro de la sesión remota mediante `bash -lc <command>`
(el comando se pasa como argumento de `bash`, sin concatenarlo en otra shell).
El proceso hereda el entorno del servidor/sesión (`DISPLAY`,
`DBUS_SESSION_BUS_ADDRESS`, `XDG_RUNTIME_DIR`, etc.) y se asegura:

- `DISPLAY`: `process.env.DISPLAY` o `":" + config.display` si falta.
- `GDK_BACKEND=x11`
- `QT_QPA_PLATFORM=xcb`
- `NO_AT_BRIDGE=0`
- `QT_ACCESSIBILITY=1`
- `QT_LINUX_ACCESSIBILITY_ALWAYS_ON=1`

Así, comandos como `gedit` o `xterm` abren su ventana en el escritorio remoto
visible por noVNC.

**Autenticación:** obligatoria (`Authorization: Basic` o cookie `wds_session`).
El servidor autentica antes de leer o ejecutar; sin credenciales responde
`401` (texto plano con `WWW-Authenticate: Basic`), igual que el resto.

**Cabeceras de la petición:**

```http
POST /api/exec HTTP/1.1
Authorization: Basic <base64(usuario:contraseña)>
Content-Type: application/json
```

**Cuerpo (JSON, máximo 64 KiB):**

| Campo | Tipo | Obligatorio | Default | Descripción |
|-------|------|-------------|---------|-------------|
| `command` | string | Sí | — | Comando para `bash -lc`; no vacío; máximo 4096 caracteres |
| `cwd` | string | No | entorno del servidor | Directorio de trabajo; debe ser un directorio existente |
| `timeout` | number | No | `15000` | Timeout en ms; se ajusta al rango `500`–`30000` |
| `detached` | boolean | No | `false` | Si es `true`, desprende el proceso de inmediato y responde sin esperar |

**Respuesta `200 application/json`** (`Cache-Control: no-store`):

Ejemplo de comando que termina rápido:

```json
{
  "ok": true,
  "running": false,
  "exitCode": 0,
  "signal": null,
  "stdout": "hola\n/home/usuario\n",
  "stderr": "",
  "timedOut": false
}
```

Ejemplo de aplicación gráfica desprendida:

```json
{
  "ok": true,
  "running": true,
  "detached": true,
  "pid": 12345,
  "stdout": "",
  "stderr": "",
  "exitCode": null
}
```

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `ok` | boolean | `true` si la petición se ejecutó (incluye timeouts); `false` en errores de validación/spawn |
| `running` | boolean | `true` si el proceso sigue vivo tras la gracia (desprendido) o con `detached:true` |
| `detached` | boolean | Presente y `true` cuando el proceso quedó en segundo plano con grupo de procesos propio |
| `pid` | number | PID del proceso `bash` lanzado (presente cuando queda en ejecución/desprendido) |
| `exitCode` | number \| null | Código de salida si terminó; `null` si sigue corriendo o terminó por señal |
| `signal` | string \| null | Señal que terminó el proceso, si aplica (p. ej. `SIGKILL` en timeout) |
| `stdout` | string | Salida estándar capturada (vacía en `detached:true`) |
| `stderr` | string | Salida de error capturada (vacía en `detached:true`) |
| `timedOut` | boolean | Presente en ejecuciones en primer plano; `true` si se agotó el timeout |
| `truncated` | boolean | Presente y `true` si `stdout` o `stderr` superaron el límite y se truncaron |

**Semántica de auto-detach para apps GUI:**

1. El proceso se lanza con `detached: true` (grupo de procesos propio) y pipes
   de `stdout`/`stderr`.
2. Si termina antes de `800 ms`, se devuelve `running:false` con
   `exitCode`, `stdout`, `stderr` y `timedOut:false`.
3. Si sigue vivo tras `800 ms` (por ejemplo `gedit`, `xterm`, un servidor o un
   `sleep` largo), se llama `unref()` y se responde de inmediato
   `running:true, detached:true, pid` con la salida parcial capturada hasta ese
   momento. El proceso continúa vivo en su propio grupo aunque el servidor
   termine.
4. Con `detached:true` en la petición se responde de inmediato con
   `running:true, detached:true, pid, stdout:"", stderr:""` y no se espera
   gracia.

**Timeout:** mientras el proceso siga en primer plano (antes de la gracia de
800 ms, o cuando `timeout <= 800`), al agotarse `timeout` se envía `SIGKILL`
únicamente al grupo de procesos del hijo lanzado (nunca a procesos ajenos) y se
responde `running:false, timedOut:true` con la salida acumulada y
`exitCode:null`, `signal:"SIGKILL"`. Los procesos ya desprendidos no se matan.

**Límites y manejo de errores:**

- Cuerpo JSON máximo: 64 KiB → `413 application/json { "ok": false, "error": "..." }`.
- `stdout` y `stderr` se recortan a 256 KiB cada uno; si se supera, se trunca
  y se agrega `"truncated": true`.
- `bash` inexistente u otro fallo de `spawn` → `500 application/json
  { "ok": false, "error": "<detalle>" }`; el servidor no se cae.
- Un comando inexistente no es error de spawn: `bash` termina con
  `exitCode: 127`.

**Códigos de estado:**

| Código | Caso |
|--------|------|
| `200` | Comando ejecutado (termine, quede desprendido o agote timeout) |
| `400` | JSON inválido/vacío, `command` faltante/vacío/largo, `cwd` inválido, cuerpo no-objeto |
| `401` | Sin autenticación válida (texto plano, `WWW-Authenticate: Basic`) |
| `405` | Método distinto de `POST` en `/api/exec`, o `POST` en otra ruta |
| `413` | Cuerpo mayor a 64 KiB |
| `500` | Error inesperado o fallo al lanzar `bash` |

**Errores de validación (ejemplo `400`):**

```json
{ "ok": false, "error": "command es obligatorio y no puede estar vacío" }
```

**Ejemplos con curl:**

```bash
# Comando normal
curl -u usuario:clave -H 'Content-Type: application/json' \
  -d '{"command":"echo hola && pwd"}' \
  http://127.0.0.1:8080/api/exec

# Con directorio de trabajo y timeout
curl -u usuario:clave -H 'Content-Type: application/json' \
  -d '{"command":"ls -la","cwd":"/tmp","timeout":5000}' \
  http://127.0.0.1:8080/api/exec

# Abrir aplicación gráfica en el escritorio remoto (auto-detach)
curl -u usuario:clave -H 'Content-Type: application/json' \
  -d '{"command":"gedit"}' \
  http://127.0.0.1:8080/api/exec

# Forzar segundo plano inmediato
curl -u usuario:clave -H 'Content-Type: application/json' \
  -d '{"command":"xterm","detached":true}' \
  http://127.0.0.1:8080/api/exec
```

---

### 3.7 `GET /novnc/<archivo>`

Sirve archivos estáticos del directorio configurado en `novncDir` (por defecto
`/usr/share/novnc`). Requiere autenticación.

- `Cache-Control: public, max-age=300`
- Rutas con `..` o fuera del directorio → `403 Prohibido`
- Archivo inexistente → `404 No encontrado`

Se usa internamente para cargar `/novnc/core/rfb.js`.

---

### 3.8 `GET /websockify` (WebSocket)

Proxy WebSocket binario transparente hacia el servidor VNC
(`vncHost:vncPort`, por defecto `127.0.0.1:5971`). Permite operar la sesión
(ratón, teclado, portapapeles) con cualquier cliente VNC sobre WebSocket, por
ejemplo noVNC `RFB` o `websockify`/`vncdotool` adaptados.

La sesión virtual también sincroniza su portapapeles X11 con el de la sesión
principal donde se ejecuta el CLI (sincronización bidireccional automática vía
`lib/clipboard-sync.js`, usando xclip/xsel o wl-clipboard para hosts Wayland).
Se puede desactivar con `"clipboardSync": false` en `config.json`.

**Requisitos del upgrade:**

- `Connection: Upgrade`, `Upgrade: websocket`
- `Sec-WebSocket-Version: 13`
- `Sec-WebSocket-Key` válido
- Autenticación: `Authorization: Basic` o cookie `wds_session`
- `Sec-WebSocket-Protocol` opcional: si se envía, el servidor responde con el
  primer protocolo propuesto (noVNC usa `binary`)

**Comportamiento:**

- Los frames de datos del cliente (binarios; también texto) se reenvían tal
  cual al backend VNC, y viceversa. Use frames **binarios** para tráfico VNC.
- Tamaño máximo de frame/mensaje: 16 MiB.
- Heartbeat: ping cada 30 s; si no llega pong, la conexión se cierra.
- Cierre del WebSocket o del backend cierra el otro extremo.

**Códigos de cierre relevantes:**

| Código | Motivo |
|--------|--------|
| `1000` | Cierre normal / VNC cerrado |
| `1002` | Trama o fragmentación inválida |
| `1003` | Opcode no soportado |
| `1011` | `VNC no disponible` (no se pudo conectar al backend) |

**Rechazos de upgrade (HTTP antes del 101):**

- `400` cabeceras inválidas
- `401` sin autenticación (`WWW-Authenticate: Basic ...`)
- `404` ruta distinta de `/websockify`

**Ejemplo mínimo (navegador):**

```js
import RFB from '/novnc/core/rfb.js';
const scheme = location.protocol === 'https:' ? 'wss://' : 'ws://';
const rfb = new RFB(document.getElementById('screen'), scheme + location.host + '/websockify', {
  wsProtocols: ['binary'],
  credentials: { password: '' },
  scaleViewport: true,
});
```

---

### 3.9 Grabaciones de acciones de la vista web

La interfaz web graba automáticamente las acciones del usuario: clics, teclas
(`keydown`/`keyup`), rueda, eventos de foco/visibilidad/redimensionado y cada
movimiento del ratón (`mousemove`) con coordenadas de página y coordenadas
mapeadas al framebuffer remoto. También se puede pausar/reanudar con el botón
**Grabación** de la cabecera.

El botón **Grabaciones** de la cabecera abre un panel para:

- Configurar el **atajo de captura de pantalla** (por defecto `Ctrl+Alt+S`).
  El atajo se guarda en `localStorage` (`wds_screenshot_shortcut`). Al pulsarlo
  se guarda una captura PNG en la sesión de grabación activa y se registra un
  evento `screenshot`; si no hay sesión activa se descarga la captura.
- Ver las sesiones grabadas y **descargar un ZIP** con todos los eventos JSON y
  las fotografías de cada sesión.

Las grabaciones se guardan como JSON válido (un archivo por **día y hora**) en
el directorio configurado (`recordingsDir`, por defecto `.recordings/`):

```text
.recordings/
  state.json                         # { "lastSessionId": N } (persistente)
  session-3/
    session.json                     # metadatos de la sesión (id, usuario, inicio…)
    2026-12-22/
      19.json                        # eventos de 2026-12-22 entre 19:00 y 19:59
    screenshots/
      2026-12-22T19-05-00-123Z.png   # capturas guardadas en la sesión
```

- El **ID de sesión** es un entero incremental persistente: cada navegador que
  inicia una grabación obtiene el siguiente (`1`, `2`, `3`, …) y el contador
  se conserva en `state.json` aunque se reinicie el servidor o se borren
  grabaciones.
- La fecha y hora del archivo se calculan en la zona horaria local del
  servidor. Los eventos incluyen `t` (epoch ms), `ts` (ISO 8601), `type` y
  `sessionId`.
- Los archivos se construyen por añadido (append eficiente) y se pueden leer
  con cualquier parser JSON.

Formato de un archivo horario:

```json
{
  "version": 1,
  "sessionId": 3,
  "user": "remoto",
  "date": "2026-12-22",
  "hour": "19",
  "events": [
    {"seq": 1, "t": 1797984000000, "ts": "2026-12-22T19:00:00.000Z", "type": "recording_start", "sessionId": 3},
    {"seq": 2, "t": 1797984000100, "ts": "2026-12-22T19:00:00.100Z", "type": "mousemove", "clientX": 420, "clientY": 310, "remoteX": 640.5, "remoteY": 420.25, "insideScreen": true, "sessionId": 3}
  ]
}
```

#### `POST /api/recordings/session`

Asigna un nuevo ID de sesión incremental y crea su archivo `session.json`.
Cuerpo JSON opcional (objeto); campos reconocidos:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `label` | string | Nombre/etiqueta de la sesión |
| `userAgent` | string | User-Agent del navegador |
| `viewport` | `{width, height}` | Tamaño de la ventana del navegador |
| `screen` | object | Información del framebuffer remoto |

**Respuesta `200`:**

```json
{
  "ok": true,
  "sessionId": 3,
  "session": {
    "id": 3,
    "startedAt": "2026-12-22T19:00:00.000Z",
    "user": "remoto",
    "label": "Escritorio remoto",
    "userAgent": "Mozilla/5.0 ...",
    "viewport": { "width": 1280, "height": 720 },
    "screen": { "framebufferWidth": 1600, "framebufferHeight": 900 }
  }
}
```

#### `POST /api/recordings/events`

Añade uno o varios eventos a la sesión indicada; cada evento se enruta al
archivo del día y hora que le corresponde según su `t`/`ts` (o la hora actual
si no trae marca temporal). Cuerpo JSON (máximo 4 MiB):

```json
{
  "sessionId": 3,
  "events": [
    { "type": "click", "t": 1797984001000, "clientX": 420, "clientY": 310, "remoteX": 640.5, "remoteY": 420.25, "insideScreen": true, "button": 0 }
  ]
}
```

- `sessionId`: entero obligatorio de una sesión creada previamente.
- `events`: array no vacío de objetos (máximo 5000 eventos por lote, 32 KiB por
  evento).
- El servidor añade `sessionId`, normaliza `t`/`ts` y guarda el resto de campos.

**Respuesta `200`:**

```json
{
  "ok": true,
  "sessionId": 3,
  "written": 1,
  "files": [
    { "file": "session-3/2026-12-22/19.json", "date": "2026-12-22", "hour": "19", "events": 1 }
  ]
}
```

Errores: `400` JSON/campos inválidos, `404` sesión inexistente, `413` lote o
evento demasiado grande.

#### `POST /api/recordings/screenshot`

Captura la pantalla X11 completa (`import -window root`) y la guarda en
`session-<id>/screenshots/<timestamp>.png`. Además añade automáticamente un
evento `screenshot` al archivo horario correspondiente.

Cuerpo JSON:

```json
{ "sessionId": 3, "trigger": "shortcut", "format": "png", "quality": 90 }
```

| Campo | Default | Descripción |
|-------|---------|-------------|
| `sessionId` | — | Sesión de grabación existente (obligatorio) |
| `trigger` | `"manual"` | Origen de la captura (`shortcut`, `button`, etc.) |
| `format` | `"png"` | `png`, `jpg` o `jpeg` |
| `quality` | `90` | Calidad JPEG (`1`–`100`) |

**Respuesta `200`:**

```json
{
  "ok": true,
  "sessionId": 3,
  "name": "2026-12-22T19-05-00-123Z.png",
  "file": "session-3/screenshots/2026-12-22T19-05-00-123Z.png",
  "size": 48213,
  "capturedAt": "2026-12-22T19:05:00.123Z",
  "trigger": "shortcut",
  "mime": "image/png"
}
```

#### `GET /api/recordings/session/<id>/screenshots`

Lista las capturas guardadas en la sesión:

```json
{
  "ok": true,
  "sessionId": 3,
  "screenshots": [
    {
      "sessionId": 3,
      "name": "2026-12-22T19-05-00-123Z.png",
      "file": "session-3/screenshots/2026-12-22T19-05-00-123Z.png",
      "size": 48213,
      "modifiedAt": "2026-12-22T19:05:00.130Z"
    }
  ]
}
```

#### `GET /api/recordings/session/<id>/bundle`

Descarga un archivo ZIP (`Content-Type: application/zip`,
`Content-Disposition: attachment; filename="session-<id>.zip"`) con todo el
contenido de la sesión: `session.json`, los archivos horarios `AAAA-MM-DD/HH.json`
y todas las capturas de `screenshots/`. Alias de ruta: `/download` y `/zip`.

#### `GET /api/recordings`

Lista los archivos horarios y las sesiones. Parámetros de consulta opcionales:

| Parámetro | Descripción |
|-----------|-------------|
| `session` (o `sesion`) | Filtrar por ID de sesión |
| `date` (o `fecha`) | Filtrar por fecha `YYYY-MM-DD` |
| `hour` (o `hora`) | Filtrar por hora `00`–`23` |
| `from` / `to` (o `desde` / `hasta`) | Rango de fechas inclusive |
| `types=1` | Incluir conteo de eventos por tipo en cada archivo |

**Respuesta `200`:**

```json
{
  "ok": true,
  "recordings": [
    {
      "sessionId": 3,
      "date": "2026-12-22",
      "hour": "19",
      "file": "session-3/2026-12-22/19.json",
      "path": "/ruta/.recordings/session-3/2026-12-22/19.json",
      "size": 1234,
      "modifiedAt": "2026-12-22T19:05:00.000Z",
      "events": 42,
      "firstT": 1797984000000,
      "lastT": 1797984300000,
      "user": "remoto"
    }
  ],
  "sessions": [
    { "id": 3, "startedAt": "2026-12-22T19:00:00.000Z", "user": "remoto", "...": "..." }
  ]
}
```

#### `GET /api/recordings/sessions`

Devuelve `{ "ok": true, "sessions": [ ... ] }` con los metadatos de cada
sesión de grabación.

#### `GET /api/recordings/session/<id>`

Devuelve `{ "ok": true, "session": { ... } }` o `404` si no existe.

#### `GET /api/recordings/file?path=<ruta>`

Devuelve un archivo de grabación (JSON horario, captura PNG/JPEG, etc.) con su
`Content-Type` correspondiente. `path` es relativo al directorio de
grabaciones (p. ej. `session-3/2026-12-22/19.json` o
`session-3/screenshots/2026-12-22T19-05-00-123Z.png`) o absoluto dentro de
él. Con `download=1` agrega `Content-Disposition: attachment`. Devuelve `403`
si la ruta sale del directorio de grabaciones y `404` si no existe.

#### `DELETE /api/recordings/file?path=<ruta>`

Elimina un archivo de grabación concreto. Respuesta `{ "ok": true, "deleted": "session-3/2026-12-22/19.json" }`.

**CLI equivalente:**

```bash
./cli grabacion listar [--sesion N] [--fecha AAAA-MM-DD] [--hora HH] [--json]
./cli grabacion consultar session-3/2026-12-22/19.json [--eventos] [--json]
./cli grabacion copiar session-3/2026-12-22/19.json /tmp/copia.json
./cli grabacion copiar --sesion 3 /tmp/copias
./cli grabacion descargar 3 session-3.zip
./cli grabacion descargar --sesion 3 /tmp/
./cli grabacion eliminar session-3/2026-12-22/19.json
./cli grabacion eliminar --sesion 3
./cli grabacion eliminar --todo
```

---

## 4. Configuración (`config.json`)

Ruta alternativa mediante la variable de entorno `CONFIG=/ruta/config.json`.

Campos leídos por `server.js`:

| Campo | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `users` | array `{user, password}` | — | Usuarios válidos (al menos uno entre `users` o `user`/`password`) |
| `user` / `password` | string | — | Alternativa a `users` |
| `port` | number | `8080` | Puerto HTTP/HTTPS |
| `bind` | string | `127.0.0.1` | Interfaz de escucha |
| `display` | number/string | `99` | Display X11 (para detección y captura si no hay `DISPLAY` en el entorno) |
| `vncHost` | string | `127.0.0.1` | Host del backend VNC |
| `vncPort` | number | `5971` | Puerto del backend VNC |
| `novncDir` | string | `/usr/share/novnc` | Directorio de assets noVNC (relativo al proyecto o absoluto) |
| `sessionName` | string | `Escritorio remoto` | Nombre mostrado en `/` y `/api/info` |
| `recordingsDir` | string | `.recordings` | Directorio de grabaciones (relativo al proyecto o absoluto) |
| `tls` | object `{key, cert}` | — | Rutas a certificado y clave PEM para HTTPS/WSS |

Campos adicionales usados por `start-session.sh` (no por `server.js`):

| Campo | Default | Descripción |
|-------|---------|-------------|
| `geometry` | `1600x900` | Resolución de Xvfb |
| `depth` | `24` | Profundidad de color |
| `startCommand` | `["openbox","xterm"]` | Comandos lanzados dentro de la sesión |
| `openBrowser` | `true` | Abrir navegador local al iniciar |

---

## 5. Dependencias del entorno

- `node` para `server.js`.
- `python3`, `python3-gi` y `gir1.2-atspi-2.0` para `/api/detect`
  (`lib/detect.py`); `x11-utils` (`xprop`, `xwininfo`, `xdpyinfo`) para ventanas
  y resolución.
- `imagemagick` (`import`) para `/api/screenshot`.
- `xvfb`, `x11vnc`, `novnc`, `openbox`, `xterm` (o los comandos configurados).

El servidor debe heredar `DISPLAY` y `DBUS_SESSION_BUS_ADDRESS` de la sesión
(`start-session.sh` los inyecta). Si `DISPLAY` no está definido, usa
`":" + config.display`.

---

## 6. Receta de integración (captura + detección)

```python
import requests

BASE = "http://127.0.0.1:8080"
AUTH = ("usuario", "clave")

# 1. Metadatos de la sesión
info = requests.get(f"{BASE}/api/info", auth=AUTH).json()

# 2. Captura de pantalla
shot = requests.get(f"{BASE}/api/screenshot", auth=AUTH)
open("captura.png", "wb").write(shot.content)

# 3. Detección de ventanas y controles
det = requests.get(f"{BASE}/api/detect", auth=AUTH).json()
for win in det["windows"]:
    print("ventana", win["title"], win["x"], win["y"], win["width"], win["height"])
for el in det["elements"]:
    print("control", el["category"], el["role"], el["name"],
          el["x"], el["y"], el["width"], el["height"])

# 4. Para interactuar: usar un cliente VNC sobre ws://127.0.0.1:8080/websockify
#    (con Authorization: Basic) o la interfaz web.
```

Para reducir desfases entre captura y detección, conviene pedirlas en paralelo
o inmediatamente una después de la otra; el estado de la pantalla puede cambiar
entre ambas.

---

## 7. Notas de rendimiento y concurrencia

- `/api/detect` lanza un proceso Python nuevo por petición (típicamente
  100–400 ms). Evite invocarlo a frecuencia mayor a ~2 Hz por sesión.
- `/api/screenshot` lanza `import` por petición (típicamente <1 s a
  1600x900). El tamaño de la respuesta es la imagen a resolución completa.
- Ambos endpoints tienen límite de tamaño de salida (4 MiB detección,
  64 MiB captura) y timeout (5 s y 10 s respectivamente).
- El proxy WebSocket reenvía bytes sin interpretar el protocolo RFB; no
  autentica el VNC de backend, que escucha solo en `127.0.0.1` (`-localhost`).
