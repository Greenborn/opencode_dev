# Plan de correcciones: web-desktop-session

Auditoría del 2026-12-26. Cada tarea (T/Z) la resuelve un subagente. Estado: **sin empezar**.

## Contexto común (va en el prompt de cada subagente)
- Raíz del monorepo: `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1`. P = `web-desktop-session/` (`@greenborn/web-desktop-session` 0.1.0, **nunca publicado**). Las rutas de las tareas son relativas a P.
- Partes: `server.js` (HTTP y proxy WebSocket a VNC), `bin/start-session.sh` (Xvfb, D-Bus, apps, x11vnc, server), `lib/emu/*` (sesiones, perfiles, Waydroid/AVD), `lib/cli/*`, `bin/emuladores.js` con `lib/emu/interactive.js` (segunda CLI), `lib/recordings.js`, `lib/detect.py`, `web/index.html`.
- JavaScript puro, CommonJS, sin dependencias npm. Node >= 18. Sin `||` como fallback de parámetros requeridos (validar y fallar) ni `catch` sin log: cumplirlo en todo código que se toque (hoy hay muchos `catch` vacíos). Las pruebas que levanten una web de demostración usan el puerto 5175.
- **Procesos:** prohibido `pkill`, `killall` o matar por nombre o puerto. Lo que se lance en una prueba se termina por su PID exacto o con `start-session.sh stop` sobre su propio `RUN_DIR`. No tocar sesiones, emuladores, Waydroid ni displays existentes. Nada de `sudo`, `apt`, `modprobe` o `systemctl` en pruebas: simularlos con ejecutables falsos en un `PATH` temporal.
- Las pruebas trabajan sobre un directorio temporal (copiar P o apuntar los datos allí), con puertos altos libres y un display libre >= 900. No escribir `config.json`, `.run/`, `.emuladores/` ni `.recordings/` dentro del repo.
- Las tareas T no cambian la versión, README, `docs/API.md`, `PAQUETES.md`, `AGENTS.md` ni publican (tareas Z); anotan en su informe lo que Z2 debe documentar. No commitear salvo pedido del usuario. No instalar dependencias en el repo.
- **Consumidores:** ninguno (no figura en `PROYECTOS_PAQUETES_GREENBORN.md` y no se halló ningún `package.json` que lo use). Se permite romper compatibilidad.
- **Estado base:** no hay tests, script `test`, lockfile, demo, workflow ni `publicar.sh`.
- "Verificado" = reproducido con ejecución; "Leído" = confirmado en el código; "Sospecha" = sin confirmar. Los números de línea son del estado auditado: volver a ubicarlos, porque las olas anteriores los mueven.
- Preferencia del usuario: lanzar los subagentes con modelo `sonnet`.

## Orden
Las tareas de una misma ola no comparten archivos. Cada ola empieza cuando termina la anterior.

| Ola | Tareas en paralelo | Condición |
|---|---|---|
| 0 | T0 | — |
| 1 | T1, T9, T10, T11 | T1 requiere D1; T11 requiere D2 |
| 2 | T2, T6, T7, T8 | T2 requiere D3; T6 requiere D4 y D5; T8 requiere D8 |
| 3 | T3, T12 | T3 después de T2 |
| 4 | T4, T13 | T4 después de T3; T13 requiere D6 |
| 5 | T5 | después de T4 |
| Cierre | Z1 → Z2 → Z3 | Z3 requiere D7 |

Excepciones dentro de una ola, detalladas en cada tarea: en la ola 1, T9 toca `common.js` después de T1; en la ola 2, T6 (y T7 si lo necesita) toca `server.js` después de T2. Orden en `server.js`: T1 → T2 → T6/T7 → T3 → T4 → T5.

## Decisiones pendientes del usuario
- **D1. Directorio de datos.** Hoy todo se escribe dentro del paquete instalado. Recomendado: `WDS_HOME`, y si no está definida `~/.local/share/web-desktop-session` (respetando `XDG_DATA_HOME`), también al correr desde el código fuente.
- **D2. Grabación automática.** Hoy graba cada tecla al abrir la página. Recomendado: apagada por defecto, se activa con el botón; `config.recording` para deshabilitarla por completo; sin registrar el valor de las teclas salvo opción explícita.
- **D3. `/api/exec`.** Recomendado: deshabilitado por defecto (`"allowExec": false`), ya que no hay consumidores.
- **D4. Acceso a VNC y X.** Recomendado: x11vnc por socket Unix en `RUN_DIR` (sin puerto TCP) y Xvfb con `-auth`. Alternativa: conservar TCP con `-rfbauth` aleatorio (exige que el proxy o noVNC manejen la clave).
- **D5. Portapapeles del host.** Recomendado: `clipboardSync: false` por defecto, porque cualquier usuario web lee el portapapeles de la sesión principal.
- **D6. Dos CLI duplicadas.** Recomendado: eliminar `bin/emuladores.js` y `lib/emu/interactive.js`; `web-desktop-session-emuladores` pasa a ser alias de la CLI principal (o se quita).
- **D7. Publicación.** Recomendado: publicar recién con las olas 0 a 4 terminadas, como 0.1.0. La primera publicación requiere token granular o que la haga el usuario.
- **D8. `install-deps.sh` y Waydroid.** Recomendado: por defecto solo el escritorio virtual; Waydroid y la redirección de `/var/lib/waydroid` solo con `--waydroid` y confirmación.

## Tareas

### T0 (ALTA) Base de tests
- Evidencia: `package.json` sin script `test`; no existe carpeta de tests ni `package-lock.json` (Verificado).
- Consecuencia: ninguna corrección se puede validar y el workflow (`npm ci`) no se puede crear.
- Cambio: script `test` con `node --test`; `test/helpers/` para copiar el paquete a un temporal, escribir un `config.json`, levantar `server.js` en un puerto libre y cerrarlo por PID; tests de humo (`/healthz`, 401, `recordings`, `zip`); `package-lock.json`. No agregar `test/` a `files`. Los tests que necesiten Xvfb/x11vnc se saltan si no están.
- Archivos: `package.json` (solo `scripts`), `package-lock.json`, `test/**`.
- Aceptación: `npm test` en verde y sin archivos nuevos en el repo fuera de los listados. Verificar: `npm test && git status --short`.

### T1 (CRÍTICA) Separar datos de usuario del código instalado
- Evidencia: `lib/emu/common.js:9`, `bin/start-session.sh:4`, `server.js:17`, `lib/recordings.js:26`, `bin/install-deps.sh:6` usan la carpeta del paquete para `config.json`, `.run/`, `.emuladores/`, `.recordings/`, AVD y datos de Waydroid (Leído).
- Consecuencia: con `npm install -g` (la instalación que indica el README) falla por permisos o, peor, `npm update`/`uninstall` borra sesiones, credenciales, grabaciones, AVD y los datos de Waydroid enlazados desde `/var/lib/waydroid`. Desde el código fuente, el `.gitignore` del repo no ignora nada de eso (Verificado con `git check-ignore`): se pueden commitear contraseñas y teclas grabadas.
- Cambio: según D1, una sola función de directorio de datos (en Node y su equivalente en bash, con el mismo resultado); rutas relativas de `recordingsDir`, `tls` y `CONFIG` resueltas respecto del directorio del `config.json`; directorios 0700 y archivos 0600; crear `config.json` desde el ejemplo en el directorio de datos; detectar datos antiguos dentro del paquete y avisar (no mover ni borrar solo). Agregar `P/.gitignore` con `config.json`, `.run/`, `.emuladores/`, `.recordings/`, `*.pem`.
- Archivos: `lib/emu/common.js`, `lib/recordings.js` (solo `resolveDir`), `server.js` (solo resolución de rutas), `bin/start-session.sh` (solo rutas), `bin/install-deps.sh` (solo rutas), `.gitignore`, `test/datos.test.js`.
- Aceptación: con el paquete en un directorio de solo lectura, `sesion crear`, el servidor y las grabaciones funcionan y no escriben en él. Verificar: `npm test`.

### T2 (CRÍTICA) Autenticación, CSRF y origen
- Evidencia: a) `POST /api/exec` con cookie, `Origin: http://localhost:5175` y `Content-Type: text/plain` responde 200 y ejecuta (Verificado). b) upgrade de `/websockify` con `Origin: http://evil.example` responde 101 (Verificado, `server.js:1229`). c) sin límite de intentos: 60 claves erróneas seguidas sin bloqueo (Verificado, `server.js:145`). d) `server.js:101` solo avisa ante `CAMBIAR_ESTA_CLAVE` y arranca (Verificado). e) `server.js:164`: el token es un HMAC fijo del usuario, sin vencimiento en el servidor (Leído). f) `server.js:20`: el nombre de la cookie es igual en todas las sesiones; las cookies no distinguen puerto y se pisan (Leído). g) no hay cierre de sesión (Leído).
- Consecuencia: cualquier otra aplicación web en el mismo host (mismo "site" para `SameSite`, o con credenciales Basic cacheadas) puede ejecutar comandos y controlar el escritorio.
- Cambio: exigir `Origin` igual al `Host` (o lista `allowedOrigins`) en POST, DELETE y upgrade cuando el cliente envía `Origin`; exigir `Content-Type: application/json` en POST; `allowExec` según D3 (la UI oculta la terminal mediante `/api/info`: anotarlo para T12); bloqueo temporal por IP; rechazar la clave de ejemplo; token con vencimiento y cookie con sufijo de puerto.
- Archivos: `server.js`, `config.example.json`, `test/seguridad.test.js`.
- Aceptación: los casos a y b devuelven 403; curl con Basic y sin `Origin` sigue funcionando; token vencido da 401. Verificar: `npm test`.

### T3 (CRÍTICA) El servidor puede operar el escritorio real del host
- Evidencia: `server.js:302` y `:360` usan `cfg.display` solo si `DISPLAY` no está definida. Con `DISPLAY=:12345` y `display: 987`, `/api/exec` `echo $DISPLAY` devolvió `:12345` (Verificado).
- Consecuencia: con `npm start` o `web-desktop-session-server` desde una terminal gráfica, captura, detección y comandos actúan sobre la sesión principal del usuario, expuesta por web. `WAYLAND_DISPLAY` y el D-Bus del host también se heredan.
- Cambio: usar siempre `:<cfg.display>` (normalizando `":99"` y `99`); quitar `WAYLAND_DISPLAY`, `SESSION_MANAGER`, `XDG_ACTIVATION_TOKEN` y D-Bus del host salvo que provengan de la sesión (start-session puede pasarlo explícitamente, p. ej. `WDS_DBUS_ADDRESS`; si hace falta tocar `start-session.sh`, solo esa línea). Además: responder 500 cuando `detect.py` devuelve `ok:false` (`server.js:320`, hoy 200 contra lo que dice `docs/API.md` §3.4; Leído).
- Archivos: `server.js`, `bin/start-session.sh` (solo entorno del server), `test/entorno.test.js`.
- Aceptación: con `DISPLAY` ajeno, el comando ve el display configurado y no ve el D-Bus del host. Verificar: `npm test`.

### T4 (MEDIA) Ejecución de comandos y proxy WebSocket
- Evidencia: a) `sleep 2; echo fin; exit 3` con `timeout: 10000` responde a los 807 ms sin salida ni código (Verificado, `server.js:509`): `timeout` no tiene efecto por encima de 800 ms. b) un `sleep 40` lanzado por `/api/exec` sigue vivo tras terminar el servidor (Verificado) y `sesion detener` tampoco lo alcanza porque es otro SID (Leído). c) `server.js:1163` acumula fragmentos sin límite total, `:1288` `pending` sin límite y `:1301` no hay contrapresión (Leído). d) `shutdown` no cierra los WebSocket, sale por el temporizador de 2 s (Leído).
- Consecuencia: no se puede obtener el resultado de un comando de más de 0,8 s; quedan procesos huérfanos; un cliente autenticado o lento puede agotar la memoria.
- Cambio: desprender solo con `detached: true` (o un campo `detachAfter` documentado, con lista corta por defecto para apps gráficas) y respetar `timeout`; registrar en `RUN_DIR` los PID y starttime de lo desprendido para que `stop` los termine por PID; `MAX_FRAME` también para el mensaje reensamblado y `pending`; `pause`/`resume` según `write()`; cerrar sockets en `shutdown`.
- Archivos: `server.js`, `bin/start-session.sh` (solo `stop_session`), `test/exec.test.js`, `test/proxy.test.js`.
- Aceptación: el caso a devuelve `exitCode: 3` y `stdout`; tras `stop` no quedan hijos propios. Verificar: `npm test`.

### T5 (ALTA) Almacenamiento de grabaciones
- Evidencia: a) `DELETE /api/recordings/file?path=state.json` funciona y la siguiente sesión repite el id 1, sobrescribiendo `session.json` (Verificado, `server.js:869-885`). b) 4 procesos asignando 50 ids cada uno: 200 asignaciones, 97 ids distintos (Verificado, `lib/recordings.js:141`); todas las sesiones comparten la carpeta. c) `createSessionZip` (`:275`) y `listRecordings` (`:383`) leen todo de forma síncrona en memoria; `lib/zip.js:88` falla con más de 65535 entradas y no hay ZIP64 (Leído). d) sin cuota ni retención (Leído).
- Consecuencia: pérdida y mezcla de grabaciones; el servidor (y el proxy VNC) se congela al exportar sesiones grandes.
- Cambio: ids con creación exclusiva (`mkdir` sin `recursive`, reintentar) e independientes de `state.json`; DELETE limitado a archivos horarios y capturas, validando ruta real (symlinks); ZIP por streaming con límites claros; `recordings.maxBytes` configurable con error 507/413; loguear errores tragados.
- Archivos: `lib/recordings.js`, `lib/zip.js`, `server.js` (solo `handleRecordings`), `test/recordings.test.js`.
- Aceptación: la prueba concurrente da 200 ids únicos; borrar `state.json` es 403; el ZIP generado abre con `unzip -t`. Verificar: `npm test`.

### T6 (CRÍTICA) Ciclo de vida de `start-session.sh`
- Evidencia: a) dos `start` simultáneos de la misma sesión: ambos imprimen "Sesión lista" y un segundo después ambos se detienen, sin quedar ninguna (Verificado, `:344-349`, `:421`): comparten `PID_FILE` y el `trap` del perdedor mata al ganador. b) `:516` `x11vnc -nopw` en TCP local y `:425` Xvfb sin `-auth`: cualquier usuario local controla el escritorio sin pasar por la autenticación (Leído para x11vnc; Sospecha para el acceso X). c) `:560` solo espera al server: si mueren Xvfb o x11vnc la sesión figura activa (Leído). d) `:93` un `config.json` inválido cae en silencio a valores por defecto (Leído). e) `:483` portapapeles activado por defecto. f) `:473` `VAR=x cmd` en `startCommand` se omite (Leído).
- Cambio: bloqueo con `flock` (o `mkdir` atómico con PID y starttime) por `RUN_DIR`, y cada arranque solo limpia los procesos que él lanzó; D4 y D5; vigilar Xvfb, x11vnc y server y detener la sesión con mensaje si cae uno; error si el JSON es inválido (valor por defecto solo si la clave falta); no filtrar comandos por la primera palabra. Si D4 usa socket Unix, el server necesita soportarlo: es parte de esta tarea **solo** en la conexión VNC, coordinando con T2 (que edita `server.js` en la misma ola): dejar en el informe el cambio y aplicarlo al terminar T2.
- Archivos: `bin/start-session.sh`, `lib/clipboard-sync.js` (si hace falta), `test/start-session.test.js`; `server.js` solo después de T2.
- Aceptación: con dos `start` simultáneos queda exactamente una sesión sana; matar (por PID) el x11vnc propio termina la sesión; ningún puerto VNC accesible sin credencial. Verificar: `npm test` con Xvfb y x11vnc.

### T7 (CRÍTICA) Gestión de sesiones (Node)
- Evidencia: a) con `tls`, `httpOk` devuelve `false` (Verificado, `lib/emu/common.js:251`): `sesion iniciar` siempre agota 35 s y mata la sesión; `urlFor` (`:338`) y `start-session.sh:538` anuncian `http://`. b) `urlFor('::1', 8080)` da `http://::1:8080/` (Verificado). c) `sesion crear col --puerto 5971` asigna HTTP 5971 y VNC 5971 (Verificado, `lib/emu/sessions.js:250`). d) con solo un proceso auxiliar vivo en `pids`, `sessionRunning` es `true` (Verificado, `:369`). e) `:433` cualquier servidor que responda `/healthz` en ese puerto cuenta como "ya activa" (Leído). f) el arranque no detecta que el lanzador murió y espera todo el timeout (Leído, `:419`). g) sin bloqueo entre `createSession` concurrentes (Leído). h) `clipboard.log` no está en `LOG_SERVICES` (Verificado, `:597`). i) `--vnc-host` cambia adónde conecta el proxy, pero x11vnc siempre escucha en localhost (Leído). j) `loadSession` informa puertos de `session.json` y el script usa `config.json`: divergen si se edita a mano (Leído). k) `bind` no se valida en `editSession` (Leído).
- Cambio: chequeo y URL según `tls` (HTTPS con certificado propio solo para el chequeo local); corchetes en IPv6; HTTP y VNC siempre distintos; "activa" exige server vivo (estado "degradada" si queda resto); identificar el propio server (p. ej. id de instancia en `/healthz`, si requiere `server.js` dejarlo para después de T2); abortar si el lanzador muere; bloqueo en crear/editar; agregar `clipboard`; quitar o documentar `vncHost`; una sola fuente para puertos.
- Archivos: `lib/emu/common.js`, `lib/emu/sessions.js`, `bin/start-session.sh` **no** (lo tiene T6: pedirle el esquema `https` en el informe), `test/sesiones.test.js`.
- Aceptación: un test por inciso; sesión con TLS inicia por CLI. Verificar: `npm test`.

### T8 (ALTA) Seguridad de `install-deps.sh`
- Evidencia: (Leído; no ejecutado) `:23-60` redirige enlaces existentes y hace `sudo cp -a` y `sudo rm -rf` de `/var/lib/waydroid` sin confirmación; `:13` fija `trixie-backports` (con `set -e` aborta en otras versiones y en Ubuntu, que el README admite); `:113` deshabilita `waydroid-container`; `:12` no instala `python3` ni `dbus`, y `at-spi2-core` no figura.
- Consecuencia: instalar un paquete de escritorio virtual puede reconfigurar o romper un Waydroid existente.
- Cambio: D8; `--help` y `--dry-run`; detectar la distribución; no sustituir un enlace o datos ajenos; completar paquetes.
- Archivos: `bin/install-deps.sh`, `test/install-deps.test.js`.
- Aceptación: con `sudo`/`apt-get` falsos, sin `--waydroid` no se invoca nada sobre `/var/lib/waydroid`. Verificar: `npm test`.

### T9 (ALTA) Emuladores Waydroid y AVD
- Evidencia: a) `lib/emu/emulators.js:510` `/FATAL/i` coincide con "non-fatal error" (Verificado la expresión): mataría un emulador sano. b) el estado se guarda recién al final (`:447`, `:581`); un Ctrl+C durante la espera de 90 s deja weston/emulador huérfanos sin registro (Leído). c) si Waydroid no llega a RUNNING no se hace `waydroid session stop` ni se restaura `waydroid.cfg` (Leído, `:398`). d) `:155` temporal predecible en `/tmp` que luego se copia con sudo (Leído). e) `lib/emu/common.js:322` `sudoRun` repite el comando en modo interactivo ante cualquier fallo, y pide clave con la TUI en modo raw (Leído). f) `spawnDetached` (`:68`) sin manejador de `error` (Leído). g) si muere el proceso líder, `stopEmulator` (`:597`) no alcanza a los hijos del grupo (Sospecha: wrapper `emulator`/qemu).
- Cambio: patrón de fallos anclado a líneas de error del emulador; guardar estado apenas se lanza cada proceso y actualizarlo; reversión completa ante fallo o señal; `mkdtemp`; distinguir fallo de autenticación de fallo del comando; manejar `error`; comprobar el grupo por SID/PGID del proceso propio. e) se corrige en `emulators.js` o en `common.js`; como T1 edita `common.js` en la misma ola, el cambio en `sudoRun` se aplica **después de T1**.
- Archivos: `lib/emu/emulators.js`, `lib/emu/state.js`, `lib/emu/common.js` (solo `sudoRun`, tras T1), `test/emuladores.test.js`.
- Aceptación: tests con binarios falsos de `waydroid`, `weston`, `emulator`, `sudo`. Verificar: `npm test`.

### T10 (ALTA) Detector de ventanas
- Evidencia: `lib/detect.py:291-305` hace `proc.join()` antes de leer la cola; con 2000 elementos distintos devuelve 0 y "AT-SPI no respondió a tiempo" a los 3 s (Verificado).
- Consecuencia: en aplicaciones con muchos controles la detección de componentes falla siempre.
- Cambio: `queue.get(timeout=...)` antes de `join`; presupuesto total menor que los 5 s de `server.js` (hoy `xwininfo`/`xprop` por ventana pueden excederlo; Sospecha).
- Archivos: `lib/detect.py`, `test/detect.test.js` (ejecutar con `PYTHONDONTWRITEBYTECODE=1` sobre una copia).
- Aceptación: 5000 elementos vuelven completos. Verificar: `npm test`.

### T11 (ALTA) Grabador de la web
- Evidencia: a) `web/index.html:2150` `startRecording()` al cargar y `:781` guarda `key`/`code` de cada tecla, incluidas contraseñas escritas en el escritorio remoto o la terminal (Leído). b) `:835` `keepalive: true` limita el cuerpo a 64 KiB, pero se agrupan hasta 128 KiB y se reencola todo (`:809`, `:851`): tras un corte la cola no vuelve a enviarse (Leído, sin probar en navegador). c) se reencolan hasta 10000 eventos y el servidor admite 5000 por lote: 413 permanente (Leído). d) `sendBeacon` tiene el mismo límite (Leído). e) los errores de `catch` sin log (Leído).
- Cambio: D2; lotes por tamaño (< 60 KiB) y cantidad; sin `keepalive` salvo el envío final; descartar ante 4xx definitivo registrando cuántos; indicador visible mientras graba.
- Archivos: `web/index.html` (solo grabador), `test/grabador.test.js`.
- Aceptación: al abrir no se crea ninguna sesión de grabación; tras simular 30 s sin red se vacía la cola. Verificar: navegador con el server en el puerto 5175.

### T12 (MEDIA) Interfaz web
- Evidencia: a) `web/index.html:1896` `desktopname` reemplaza el `sessionName` configurado por el nombre que envía x11vnc (usuario y host) (Leído). b) `:2028` mensaje especial solo para `gedit` (Leído). c) `:1873` ante cierre limpio muestra "Sesión finalizada" y reintenta igual (Leído).
- Cambio: conservar `sessionName`; mensajes genéricos acordes a T4 (mostrar salida y código); ocultar terminal si `/api/info` informa `allowExec: false` (T2); coherencia del texto de reconexión; loguear errores en consola.
- Archivos: `web/index.html`, `test/web.test.js`.
- Aceptación: título igual al configurado; sin botón Terminal cuando está deshabilitado. Verificar: navegador en el puerto 5175.

### T13 (MEDIA) Unificación y textos de las CLI
- Evidencia: a) `lib/cli/commands.js` + `tui.js` y `bin/emuladores.js` + `lib/emu/interactive.js` duplican la misma lógica (Leído). b) versiones `cli 2.0.0`, `emuladores 1.1.0` y paquete `0.1.0` (Verificado). c) ayuda y "siguiente paso" citan `./cli`, `./emuladores`, `./start-session.sh`, `./install-deps.sh`, que no existen (Verificado; `commands.js:15`, `:396`). d) `lib/cli/tui.js:612` comprueba `current.running`, que `loadProfile` no devuelve (Leído). e) `--password` queda visible en `ps` y no se advierte (Leído).
- Cambio: D6; versión leída de `package.json`; nombres reales de los `bin`; corregir o quitar d; recomendar `--password-stdin`.
- Archivos: `bin/cli.js`, `bin/emuladores.js`, `lib/cli/*`, `lib/emu/interactive.js`, `lib/emu/sessions.js` y `profiles.js` (solo textos), `test/cli.test.js`.
- Aceptación: `--version` coincide con `package.json`; ningún mensaje cita un `./` inexistente. Verificar: `npm test`.

## Cierre (secuencial)

### Z1 (ALTA) Empaquetado y workflow
- Evidencia: no existen `publicar.sh` ni `.github/workflows/publish-web-desktop-session.yml`; `package.json` sin `repository.directory` ni script `test`; `npm view` devuelve E404; `docs/PUBLICACION.md:110` "Sin publicar" (Verificado).
- Cambio: `repository.directory: "web-desktop-session"`; `prepublishOnly: "npm test"`; workflow OIDC con tag `web-desktop-session-v*` (tomar como modelo `publish-mapa-tiles.yml`); copiar `publicar.sh` de otro paquete; regenerar `docs/PUBLICACION.md` con `node scripts/publicaciones.mjs doc`. Versión: 0.1.0 (nunca publicada; sincronizar lockfile).
- Archivos: `package.json`, `package-lock.json`, `publicar.sh`, el workflow, `docs/PUBLICACION.md`.
- Aceptación: `npm test && npm pack --dry-run` (sin `config.json`, datos ni tests) y `./publicar.sh --dry-run` (solo debe advertir lo de la primera publicación y cambios sin commitear).

### Z2 (MEDIA) Documentación
- Evidencia: `README.md` manda `cp config.example.json config.json` y menciona envoltorios `./cli`, etc. inexistentes (Verificado); omite `imagemagick`, `python3-gi`, `gir1.2-atspi-2.0`, `x11-utils`, `xclip`/`wl-clipboard` (Leído); la tabla de configuración de `docs/API.md` §4 no lista `clipboardSync`; el paquete falta en la tabla de necesidades y en la lista de paquetes de `AGENTS.md` (Leído).
- Cambio: README (instalación, directorio de datos, todas las dependencias, `config.json` completo, TLS, modelo de seguridad: quien se autentica tiene un shell del usuario, grabación y privacidad); `docs/API.md` según lo que informen T2, T3, T4, T5, T11; `PAQUETES.md:37`; `AGENTS.md` (tabla y lista de paquetes); indicar que no tiene consumidores.
- Archivos: `README.md`, `docs/API.md`, `../PAQUETES.md`, `../AGENTS.md`.
- Aceptación: cada comando de ejemplo existe y se probó en un temporal.

### Z3 Publicación
- Requiere D7 y pedido del usuario para commitear. Primera publicación manual con token granular de `@greenborn` (variable temporal, sin guardarlo en `~/.npmrc`); luego configurar el trusted publisher (owner `Greenborn`, repo `opencode_dev`, archivo del workflow). Las siguientes, solo por tag.
- Aceptación: `npm view @greenborn/web-desktop-session version` devuelve 0.1.0.

No hay tarea de consumidores.

## Sin verificar
Waydroid y AVD reales, `install-deps.sh`, comportamiento en navegador (grabador, UI, CSRF desde un navegador real), acceso de otro usuario local a X/VNC, instalación global y `shellcheck` (no instalado).
