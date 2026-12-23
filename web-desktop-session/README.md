# @greenborn/web-desktop-session

Sesión de escritorio virtual X11 (`Xvfb` + `x11vnc` + `noVNC`) accesible desde el
navegador mediante un proxy HTTP/WebSocket en Node, con soporte para múltiples
sesiones, grabaciones de eventos, portapapeles compartido y administración de
emuladores Android (`Waydroid` y `AVD`).

## Requisitos

- Node.js >= 18
- Dependencias del sistema (Debian/Ubuntu): `xvfb`, `x11vnc`, `novnc`, `openbox`,
  `xterm` y, para emuladores, `weston` y `waydroid` (ver `bin/install-deps.sh`).
- `config.json` creado a partir de `config.example.json` con al menos un usuario
  y contraseña.

## Instalación

```bash
npm install -g @greenborn/web-desktop-session
```

Para trabajar desde el código fuente:

```bash
cp config.example.json config.json
# editar usuario y contraseña en config.json
npm start
```

Instalación de dependencias del sistema:

```bash
web-desktop-session-install-deps
```

## Comandos

| Comando | Descripción |
|---|---|
| `web-desktop-session` | CLI principal (sesiones, perfiles, emuladores, AVD y grabaciones) |
| `web-desktop-session-emuladores` | Menú interactivo y CLI de emuladores Waydroid/AVD |
| `web-desktop-session-start` | Inicia/detiene/consulta una sesión de escritorio (`start-session.sh`) |
| `web-desktop-session-install-deps` | Instala dependencias del sistema |
| `web-desktop-session-server` | Servidor HTTP/WebSocket de la sesión |

Ejemplos:

```bash
web-desktop-session perfil crear trabajo --tipo waydroid
web-desktop-session sesion crear escritorio1 --geometry 1600x900
web-desktop-session sesion iniciar escritorio1
web-desktop-session emulador iniciar trabajo --sesion escritorio1 --iniciar-sesion
web-desktop-session-start --session escritorio1 start
web-desktop-session --help
```

En el repositorio fuente siguen disponibles los envoltorios locales `./cli`,
`./emuladores`, `./start-session.sh` y `./install-deps.sh`.

## Estructura del paquete

- `bin/`: ejecutables CLI y scripts de inicio/instalación.
- `lib/`: módulos de sesiones, perfiles, emuladores, grabaciones y CLI.
- `web/`: interfaz web de escritorio remoto.
- `server.js`: servidor HTTP/WebSocket y proxy noVNC.
- `docs/API.md`: documentación de la API HTTP y WebSocket.
- `config.example.json`: configuración de ejemplo (no incluye credenciales).

Los datos de ejecución (`.emuladores/`, `.run/`, `.recordings/`) y
`config.json` son locales y no se publican en el paquete npm.
