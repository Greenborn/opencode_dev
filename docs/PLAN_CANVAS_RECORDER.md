# Plan de mejora: grabador de animaciones canvas

Análisis del 2026-12-28 sobre la versión 0.1.0 de los dos paquetes. Estado al 2027-01-01: **fase 1 hecha y publicación preparada** (back 0.3.0, front 0.2.0, sin publicar); fases 3 y 4 pendientes. Las secciones 1 (salvo "Situación") y 2 describen el análisis original.

- **Back (B):** `express-greenborn-canvas-recorder/` (`@greenborn/express-greenborn-canvas-recorder`)
- **Front (F):** `vue-greenborn-canvas-recorder/` (`@greenborn/vue-greenborn-canvas-recorder`)

**Objetivo:** corregir los fallos encontrados, publicar los paquetes y agregar una forma de *crear* animaciones. Hoy solo se graba HTML escrito a mano.

**Cómo usar este documento:** cada subagente lee las secciones 1 a 3 y su tarea. Al empezar y al terminar actualiza su fila en la tabla de estado (sección 5).

## 1. Estado actual

### Cómo funciona

1. `createCanvasRecorder(config)` devuelve `{ router, grabar(), cerrar() }`.
2. `grabarAnimacion` (`B/src/grabador.js`) abre un Chromium por grabación con `playwright-core` y entrega los archivos de `directorio` interceptando la red en el origen ficticio `https://animacion.invalid`.
3. `instalarReloj` (`B/src/reloj.js`) se ejecuta dentro de la página y reemplaza `performance.now`, `Date`, timers y `requestAnimationFrame` por un reloj virtual.
4. Cada cuadro se lee como PNG en base64 y se envía por stdin a ffmpeg (`B/src/ffmpeg.js`).
5. El router (`B/src/router.js`) usa una cola en memoria (`B/src/trabajos.js`).
6. En F, `useCanvasRecorder` crea la grabación, consulta el progreso, baja el video y lo borra del servidor. `GbCanvasRecorder.vue` agrega vista previa en un iframe aislado y botones.

### Situación

Al 2027-01-01:

- En npm: back hasta 0.2.0 (publicado el 2026-12-29) y front 0.1.0 (2026-12-28). La 0.2.0 del back agregó la opción `modo` (`captura`, con sonido). El front 0.1.0 publicado no tiene la prop `modo`.
- En el repo, sin publicar: back 0.3.0 y front 0.2.0, con las correcciones de la fase 1.
- Consumidor del back: `sistema-gestion-interno/sgi-backend` declara `^0.2.0` (no admite la 0.3.0) y graba en `modo: 'captura'` desde `src/services/animacionesGrabacionWorker.js`, con `/usr/bin/chromium` y `chromiumSandbox: true`. El front no tiene consumidores.
- Los dos tienen workflow (`publish-<carpeta>.yml`, tags `<carpeta>-v<versión>`) y `publicar.sh`.

### Lo que está bien y no hay que romper

Tiempo virtual exacto, `refresco` independiente de `fps`, bloqueo de red por intercepción más `--host-resolver-rules`, protección contra path traversal y symlinks, aislamiento por usuario, vista previa con `CSP: sandbox` y ausencia de video parcial al fallar.

## 2. Hallazgos

**Verificado** = reproducido con un script. **Leído** = se deduce del código, sin ejecutar. **Sospecha** = falta confirmar.

### Alta

| # | Hallazgo | Dónde | Evidencia | Tarea |
|---|---|---|---|---|
| H1 | **La memoria crece con cada cuadro.** `Promise.race([aborto, ...])` acumula reacciones en `aborto`, que vive toda la grabación, y retiene el PNG de cada cuadro. | `B/src/grabador.js:86-87,187` | Verificado: 1080p con ruido, 9,4 MB por cuadro (887 MB en el cuadro 90). Con `conAborto` (ver T02) queda fijo en 47 MB. Un video largo puede agotar la memoria del servidor. | T02 |
| H2 | **Si falla, borra el video que ya existía** en `archivo`: ffmpeg lo sobrescribe y luego se elimina. | `B/src/grabador.js:202-205`, `B/src/ffmpeg.js:21` | Verificado | T02 |
| H3 | **Ctrl+C corta la aplicación anfitriona.** Playwright instala su manejador de SIGINT y termina el proceso con código 130 antes de que la aplicación complete su limpieza. | `B/src/grabador.js:27` | Verificado | T02 |
| H4 | **Una URL mal codificada cuelga la carga.** `decodeURIComponent` lanza, se registra, pero la petición nunca se responde. Ej.: `<img src="%E0%A4%A.png">`. | `B/src/grabador.js:97-113` | Verificado: `CARGA_AGOTADA` | T02 |
| H5 | **Límites que se anulan sin aviso.** `limites: { duracionMaxima: undefined }` elimina el límite; `concurrencia: 0` deja todo en cola para siempre; `retencionMs` mayor que 2^31-1 (unos 24,8 días) borra el video al instante. | `B/src/index.js:27-51`, `B/src/trabajos.js:22-28` | Verificado (los tres) | T03 |
| H6 | **No hay límite de tiempo total.** Solo por cuadro: 3600 cuadros de hasta 15 s ocuparían la cola 15 horas. Tampoco hay límite en la escritura ni el cierre de ffmpeg. | `B/src/grabador.js:178-194` | Leído | T04 |

### Media

| # | Hallazgo | Dónde | Evidencia | Tarea |
|---|---|---|---|---|
| H7 | **WebRTC evita el bloqueo de red:** la animación envía UDP a una IP con `RTCPeerConnection` (STUN). Contradice el README. | `B/src/grabador.js:25-30` | Verificado: llegan 2 paquetes. Con `--webrtc-ip-handling-policy=disable_non_proxied_udp`, 0. La variante `--force-webrtc-...` **no** funciona. | T02 |
| H8 | **La API expone rutas del servidor** en `error.mensaje` (ejecutable de Chromium, carpeta temporal, salida de ffmpeg). | `B/src/trabajos.js:48,114-121` | Verificado | T03 |
| H9 | **Si se borra la carpeta temporal, todo falla hasta reiniciar.** También queda guardada una promesa rechazada si `mkdir` falla una vez. | `B/src/index.js:57-63` | Verificado (borrado); leído (promesa) | T03 |
| H10 | **Videos huérfanos:** con `directorioSalida`, lo que quedó de una ejecución anterior no se borra nunca. | `B/src/trabajos.js:22-28` | Leído | T03 |
| H11 | **Un JSON mal formado responde HTML**, no el contrato `{ status, error, codigo }`. | `B/src/router.js:39` | Verificado | T03 |
| H12 | **Un usuario puede llenar la cola** de todos: el límite es global. | `B/src/trabajos.js:76` | Leído | T03 |
| H13 | **Los primeros cuadros usan otra tipografía:** no se esperan las `@font-face` usadas por el canvas. | `B/src/reloj.js:161-162` | Verificado: 2 cuadros. Cargar `document.fonts` antes del primer tick lo corrige (0 píxeles distintos). | T04 |
| H14 | **Un fondo semitransparente deja estela** entre cuadros: no se limpia la salida. | `B/src/reloj.js:184-189` | Verificado | T04 |
| H15 | **Errores del usuario informados como internos:** selector inválido, selector que no es canvas y `fondo` inválido dan `GRABACION_ERROR` 500 con traza de Playwright. | `B/src/grabador.js:37-47`, `B/src/reloj.js:129-136,165` | Verificado | T04 |
| H16 | **Un corte de red puntual pierde la grabación** en el front, y el trabajo sigue ocupando el servidor. | `F/src/composables/useCanvasRecorder.js:62-69,89-97` | Verificado | T05 |
| H17 | **Con `urlVista` fija, cambiar `path` traba el componente:** el iframe no se recarga, no hay `load` y el botón queda deshabilitado. | `F/src/components/GbCanvasRecorder.vue:42,103-107,120-127` | Leído | T05 |
| H18 | **`npm test` no termina sin Chromium:** un servidor de prueba queda abierto cuando falla la aserción. | `B/test/grabador.test.js:110-126` | Verificado | T01 |

### Baja

| # | Hallazgo | Dónde | Evidencia | Tarea |
|---|---|---|---|---|
| H19 | Si falla `abortar()` o `rm()`, no se ejecuta `navegador.close()` y Chromium queda abierto. | `B/src/grabador.js:200-207` | Leído | T02 |
| H20 | Si la animación navega a otra página, el error es genérico (`Execution context was destroyed`). | `B/src/grabador.js:115-120` | Verificado | T04 |
| H21 | Los timers dentro de iframes quedan detenidos: el reloj se instala en todos los marcos, pero solo avanza el principal. | `B/src/grabador.js:120` | Verificado | T06 (documentar) |
| H22 | `hostsPermitidos` con mayúsculas nunca coincide: `URL.hostname` está en minúsculas. | `B/src/index.js:47`, `B/src/grabador.js:105` | Leído | T03 |

### Rendimiento medido

Escritorio de desarrollo, 1920×1080, 4 s a 30 fps (120 cuadros), escena simple:

| Formato | Tiempo total | Tamaño |
|---|---|---|
| mp4 | 6,2 s | 0,7 MB |
| webm | 10,0 s | 2,0 MB |
| gif | 14,0 s | 23,6 MB |

Costo de leer un cuadro 1080p, promedio de 10:

| Método | Total |
|---|---|
| PNG (actual) | 64 ms |
| JPEG calidad 0,95 | 30 ms |
| JPEG calidad 1 | 80 ms |
| WebP calidad 1 | 111 ms |
| RGBA crudo en base64 | 159 ms |

Conclusión: el rendimiento es aceptable. Lo único que rinde es JPEG 0,95, con pérdida, y por eso opcional. No conviene pasar a RGBA crudo. En GIF lo que más ayuda es reducir el tamaño de salida.

## 3. Contexto común para los subagentes

### Reglas

- JavaScript puro, **prohibido TypeScript**. `B/src/index.d.ts` ya existe y se mantiene al día, pero no se agregan otros archivos TS.
- Prohibido `||` como fallback silencioso de parámetros: lo requerido se valida y lo inválido lanza.
- Ningún `catch` puede tragarse un error: siempre se registra. Si se ignora a propósito, comentar el motivo.
- Prohibido `alert()`. Sin dependencias nuevas para cosas que resuelve el estándar.
- Textos, comentarios y nombres en español, con el estilo de cada paquete: B usa punto y coma, F no.
- Demos en el puerto **5175**. Si está ocupado, no matar el proceso: avisar.
- **No matar procesos por nombre o patrón.** Solo el PID exacto que uno mismo lanzó.
- No tocar otros paquetes: hay cambios sin commitear de otras personas, también en `AGENTS.md`, `PAQUETES.md` y `docs/PUBLICACION.md`. En esos tres, editar solo las líneas propias.
- No commitear, publicar, crear tags ni cambiar `version`, salvo que la tarea lo diga.
- Antes de cambiar la versión, consultar `PROYECTOS_PAQUETES_GREENBORN.md` y **preguntar al usuario** si se actualizan los consumidores (hoy, `sgi-backend` usa el back).
- Cada tarea escribe sus tests en **su propio archivo**. README, PAQUETES y AGENTS se actualizan en T06, T10 y T15.

### Contratos que se respetan

Todo cambio es retrocompatible salvo lo que indique la tarea.

- **Config de B:** `directorio` (requerido), `directorioSalida`, `ffmpegPath`, `navegador`, `hostsPermitidos`, `limites` (`duracionMaxima` 60, `fpsMaximo` 60, `ladoMaximo` 1920, `tiempoCargaMs` 30000, `tiempoCuadroMs` 15000, `tiempoTotalMs` 1800000), `maximoPorUsuario` sin límite, `concurrencia` 1, `maximoEnCola` 20, `retencionMs` 3600000, `authMiddleware`, `obtenerUsuarioId`, `servirAnimaciones` true, `logger`.
- **Opciones de grabación:** `path` y `duracion` (requeridas), `fps` 30, `formato` mp4/webm/gif, `selector` 'canvas', `ancho` 1280, `alto` 720, `refresco` 60, `esperarSenal` false, `fondo` null, `modo` `cuadros` (`cuadros` o `captura`; `captura` graba en tiempo real con sonido, solo mp4 y webm, e ignora `fps`).
- **`grabar(opciones, { archivo, alProgresar, signal })`** devuelve `{ archivo, formato, ancho, alto, fps, cuadros, duracion, avisos }`.
- **Endpoints:** `POST /grabaciones` (202), `GET /grabaciones/:id`, `GET /grabaciones/:id/archivo`, `DELETE /grabaciones/:id`, `GET /animaciones/*`. Respuesta `{ status: true, data }` o `{ status: false, error, codigo }`.
- **Estados:** `en_cola`, `grabando`, `lista`, `error`, `cancelada`. El front agrega `inactivo` y `bajando`.
- **Códigos de error (estables, no renombrar):** `OPCION_INVALIDA`, `USUARIO_NO_IDENTIFICADO`, `ANIMACION_NO_ENCONTRADA`, `CARGA_AGOTADA`, `CANVAS_NO_ENCONTRADO`, `SENAL_NO_RECIBIDA`, `CUADRO_AGOTADO`, `CANVAS_CONTAMINADO`, `NAVEGADOR_NO_DISPONIBLE`, `FFMPEG_NO_DISPONIBLE`, `FFMPEG_ERROR`, `GRABACION_ERROR`, `CANCELADA`, `COLA_LLENA`, `GRABACION_NO_LISTA`, `GRABACION_NO_ENCONTRADA`, `GRABADOR_CERRADO`, `TIEMPO_AGOTADO`, `ANIMACION_NAVEGO`, `ERROR_INTERNO`. En el front, además `SIN_CONEXION` y `HTTP_ERROR`.
- **En la página:** `window.__grabadorCanvas` con `{ activo, listo(), terminar() }`; no existe fuera del grabador.
- **Props, eventos y métodos de `GbCanvasRecorder`:** los de `F/README.md`.
- `instalarReloj` debe ser autocontenida: Playwright la serializa con `toString()`. No puede usar imports ni variables externas.

### Verificación habitual

```bash
cd express-greenborn-canvas-recorder && CHROMIUM_PATH=/usr/bin/chromium npm test
cd vue-greenborn-canvas-recorder && npm test
```

`CHROMIUM_PATH` es necesario salvo que esté instalado el Chromium de la versión exacta de Playwright.

## 4. Decisiones pendientes del usuario

| # | Decisión | Recomendación | Bloquea |
|---|---|---|---|
| **D1** | ¿Hasta dónde llega la ayuda para crear animaciones? **A)** ejemplos y documentación. **B)** paquete nuevo con línea de tiempo, curvas y escenas descritas en JSON, más plantillas. **C)** además, editor visual. | **B.** Permite animar sin escribir HTML y es la base de C. El editor se planifica aparte cuando B esté probado. | T11 a T15 |
| **D2** | ¿Publicar en npm al cerrar la fase 1? | Resuelta en parte: los dos ya están en npm, así que se publica solo por OIDC. La 0.2.0 del back ya se usó; las correcciones salen como back 0.3.0 y front 0.2.0. Falta la autorización del usuario y configurar el trusted publisher. | T08 |
| **D3** | Audio: **A)** agregar un archivo de audio al video. **B)** capturar lo que suena en la animación. | **B ya está cubierta** por `modo: 'captura'` (back 0.2.0). Queda decidir si además hace falta A, para sumar audio en el modo `cuadros`. | T09 (parte de audio) |
| **D4** | ¿Se grabará HTML subido por terceros? | **No**, solo animaciones propias; las escenas JSON de D1-B cubren el contenido de usuarios. Si la respuesta es sí, antes hay que activar `chromiumSandbox` por defecto y proteger `/animaciones`, que hoy es pública. | Ninguna si es "no" |

La fase 1 completa (T01 a T06) no depende de ninguna decisión.

## 5. Orden y estado

| Fase | Orden de ejecución |
|---|---|
| 1. Correcciones | T01 → (T02, T03 y T05 en paralelo) → T04 → T06 |
| 2. Publicación | T07 → T08 |
| 3. Audio y salida (pendiente) | T09 → T10 |
| 4. Creación de animaciones (pendiente) | (T11 y T12 en paralelo) → T13 → T14 → T15 |

T09 y T12 tocan los mismos archivos de B: **no van en paralelo**. T11 es un paquete nuevo y puede correr junto con cualquier otra tarea. T10 y T15 editan los mismos documentos.

Estados: `pendiente`, `en curso`, `hecha`, `bloqueada`.

| Tarea | Título | Depende de | Modelo | Estado | Fecha y notas |
|---|---|---|---|---|---|
| T01 | Base de tests | — | sonnet | hecha | 2027-01-01 |
| T02 | Grabador: memoria, archivos, señales y red | T01 | sonnet | hecha | 2027-01-01 |
| T03 | Configuración, cola y router | T01 | sonnet | hecha | 2027-01-01 |
| T04 | Tiempo total, fuentes, fondo y errores | T02, T03 | sonnet | hecha | 2027-01-01 |
| T05 | Front: cortes de red y `urlVista` | — | sonnet | hecha | 2027-01-01 |
| T06 | Documentación y versión | T04, T05 | sonnet | hecha | 2027-01-01. Versiones finales: back 0.3.0 y front 0.2.0 |
| T07 | Preparar la publicación | T06, D2 | sonnet | hecha | 2027-01-01. Workflows y `publicar.sh`; falta el commit |
| T08 | Publicar back 0.3.0 y front 0.2.0 | T07, D2 | sesión principal, con el usuario | pendiente | Por OIDC; los paquetes ya existen en npm |
| T09 | Audio, tamaño y calidad (back) | T04, D3 | sonnet | pendiente | |
| T10 | Audio, tamaño y calidad (front) y cierre de versiones | T09 | sonnet | pendiente | |
| T11 | Paquete `canvas-animacion` | D1 | opus | pendiente | |
| T12 | Opción `datos` en el back | T04, D1 | sonnet | pendiente | |
| T13 | Página de escenas y prueba completa | T11, T12 | sonnet | pendiente | |
| T14 | Front: `datos` y demo de escenas | T10 o T05, T13 | sonnet | pendiente | |
| T15 | Documentación y cierre de la fase 4 | T14 | sonnet | pendiente | |

**Para retomar:** buscar la primera tarea `en curso` o `pendiente` con dependencias `hecha`, revisar `git status` y `git diff` de los dos paquetes y correr los tests antes de seguir.

## 6. Tareas

### Fase 1. Correcciones

#### T01. Base de tests (H18)

- **Objetivo:** que los tests terminen siempre y las tareas siguientes tengan utilidades comunes.
- **Archivos:** `B/test/ayuda.js` (nuevo), `B/test/grabador.test.js`.
- **Pasos:**
  1. Mover a `ayuda.js` y exportar: `navegador`, `directorio`, `logger`, `sondear`, `fila`, `anchoRojo` y `cerca`. El nombre no termina en `.test.js`, así que no se ejecuta como test.
  2. Agregar `verificarEntorno()`: comprueba que Chromium abre y que `ffmpeg` y `ffprobe` responden. Si algo falta, lanza un error que indique cómo definir `CHROMIUM_PATH`. Llamarla en `before`. No omitir los tests en silencio.
  3. En el test de WebSockets, cerrar el servidor en un `finally`. Revisar que ningún otro test deje recursos abiertos si falla.
  4. No cambiar qué se comprueba.
- **Aceptación:** 12/12 con Chromium. Con `CHROMIUM_PATH=/no/existe`, el proceso termina solo, con código distinto de 0 y el mensaje de ayuda.
- **Verificar:** `CHROMIUM_PATH=/usr/bin/chromium npm test` y `CHROMIUM_PATH=/no/existe timeout 60 npm test; echo $?` (no debe dar 124).

#### T02. Grabador: memoria, archivos, señales y red (H1, H2, H3, H4, H7, H19)

- **Archivos:** `B/src/grabador.js`, `B/src/ffmpeg.js`, `B/test/robustez.test.js` (nuevo), `B/test/animaciones/` (solo archivos nuevos).
- **Pasos:**
  1. **H1.** Eliminar la promesa `aborto` compartida y todos los `Promise.race([aborto, ...])`. Usar un ayudante que registre y quite su oyente en cada llamada (probado):
     ```js
     const conAborto = (promesa) => new Promise((resolver, rechazar) => {
       const alAbortar = () => rechazar(cancelada());
       if (signal?.aborted) {
         // Ya cancelada: el resultado de `promesa` no interesa y su rechazo se informa como CANCELADA.
         promesa.catch(() => {});
         alAbortar();
         return;
       }
       signal?.addEventListener('abort', alAbortar, { once: true });
       promesa.then(resolver, rechazar).finally(() => signal?.removeEventListener('abort', alAbortar));
     });
     ```
     Mantener la cancelación inmediata en carga, `networkidle`, captura, escritura y cierre.
  2. **H2.** Grabar en un temporal de la misma carpeta, `.<uuid>.parcial.<formato>`, y hacer `rename` al destino solo si terminó bien. Si falla, borrar solo el temporal. Pasar a ffmpeg el contenedor con `-f mp4|webm|gif`. T03 depende de ese nombre para limpiar huérfanos.
  3. **H3.** Pasar `handleSIGINT: false`, `handleSIGTERM: false` y `handleSIGHUP: false` **antes** de `...resto`, para que el consumidor pueda reactivarlos. Verificado: aunque el proceso muera sin llamar a `cerrar()`, Chromium termina solo.
  4. **H4.** En el `catch` de la intercepción, además de registrar, intentar `intercepcion.abort()`; si también falla, registrarlo. Una URL mal codificada responde 404 y agrega un aviso.
  5. **H7.** Agregar `--webrtc-ip-handling-policy=disable_non_proxied_udp`. No usar la variante `--force-`.
  6. **H19.** En el `finally`, cada paso de limpieza se ejecuta aunque falle el anterior, y cada fallo se registra.
- **Aceptación**, con un test para cada punto:
  - El destino previo conserva su contenido si se cancela o falla, y no quedan archivos `.parcial.`.
  - Una animación con `%E0%A4%A.png` se graba y agrega un aviso.
  - Un servidor UDP local no recibe paquetes de una animación con STUN hacia `127.0.0.1`.
  - Un proceso hijo con su propio manejador de SIGINT asincrónico completa la limpieza durante una grabación.
  - La memoria no crece por cuadro: en un hijo con `--expose-gc`, animación de ruido a 1080p, `heapUsed` tras `gc()` no aumenta más de 50 MB entre el cuadro 15 y el 60.
- **Verificar:** `CHROMIUM_PATH=/usr/bin/chromium npm test`.

#### T03. Configuración, cola y router (H5, H8, H9, H10, H11, H12, H22)

- **Archivos:** `B/src/index.js`, `B/src/opciones.js`, `B/src/trabajos.js`, `B/src/router.js`, `B/src/errores.js`, `B/src/index.d.ts`, `B/test/servicio.test.js` (nuevo). No tocar `grabador.js`, `reloj.js` ni `ffmpeg.js`.
- **Pasos:**
  1. **H5.** Validar al crear y lanzar `TypeError` con el nombre de la opción: `concurrencia` entero ≥ 1, `maximoEnCola` entero ≥ 0, `retencionMs` entero entre 1 y 2147483647, y cada límite un número finito mayor que 0. Una clave de `limites` en `undefined` usa el valor por defecto; una clave desconocida lanza.
  2. Agregar a `LIMITES_POR_DEFECTO` `tiempoTotalMs: 1_800_000` (30 minutos). Lo aplica T04.
  3. **H8.** Agregar a `ErrorGrabacion` una propiedad `mensajePublico`. Para `NAVEGADOR_NO_DISPONIBLE`, `FFMPEG_NO_DISPONIBLE`, `FFMPEG_ERROR`, `GRABACION_ERROR` y errores que no son `ErrorGrabacion`, es un texto genérico; para el resto, el mismo mensaje. La API devuelve `mensajePublico`; el logger y `grabar()` conservan el detalle.
  4. **H9.** Antes de cada trabajo, asegurar que la carpeta exista (`mkdir` recursivo). No guardar promesas rechazadas. `cerrar()` no debe fallar si la carpeta nunca se creó.
  5. **H10.** Solo con `directorioSalida`: al usarlo por primera vez, borrar los archivos más viejos que `retencionMs` cuyo nombre sea `<uuid>.(mp4|webm|gif)` o `.<uuid>.parcial.(mp4|webm|gif)`. **No borrar nada que no coincida.** Registrar los fallos.
  6. **H11.** Capturar los errores de `express.json` dentro del router: JSON inválido → 400 `OPCION_INVALIDA`; cuerpo demasiado grande → 413 `OPCION_INVALIDA`. No interferir con errores ajenos.
  7. **H12.** Nueva opción `maximoPorUsuario` (entero ≥ 1, por defecto `null`, sin límite). Cuenta los trabajos en cola y grabando del usuario; al superarlo, `COLA_LLENA` 429. Si se define sin `obtenerUsuarioId`, lanza `TypeError`.
  8. **H22.** Pasar `hostsPermitidos` a minúsculas.
  9. Actualizar `index.d.ts`.
- **Aceptación:** un test por punto. En los del router y la cola se puede usar un `ejecutar` simulado con `crearTrabajos` para no abrir Chromium. Ninguna respuesta HTTP contiene rutas absolutas del servidor.
- **Verificar:** `CHROMIUM_PATH=/usr/bin/chromium npm test`.

#### T04. Tiempo total, fuentes, fondo y errores (H6, H13, H14, H15, H20)

- **Archivos:** `B/src/grabador.js`, `B/src/reloj.js`, `B/src/index.d.ts` si cambia un contrato, `B/test/animacion.test.js` (nuevo), `B/test/animaciones/` (solo nuevos).
- **Pasos:**
  1. **H6.** Aplicar `limites.tiempoTotalMs` a toda la grabación, incluida la escritura y el cierre de ffmpeg. Código nuevo `TIEMPO_AGOTADO` (422). Al vencer se liberan ffmpeg, Chromium y el temporal.
  2. **H13.** En `preparar`, antes del primer tick, cargar todas las fuentes de `document.fonts` con `load()`. Si una falla, agregar un aviso y seguir. Respeta los plazos existentes. No avanzar el reloj virtual mientras se espera.
  3. **H14.** En `capturar`, pintar primero blanco opaco y después `fondo`.
  4. **H15.** Selector con sintaxis inválida, selector que no es canvas y `fondo` inválido → `OPCION_INVALIDA` (400) con un mensaje claro y sin traza. Hacerlo con un resultado estructurado desde la página, no interpretando el texto del error.
  5. **H20.** Si el marco principal navega después de la carga → código nuevo `ANIMACION_NAVEGO` (422). No confundir con cambios de hash ni `history.pushState`.
- **Aceptación:**
  - Con `tiempoTotalMs: 2000` y una grabación larga, da `TIEMPO_AGOTADO` y no deja archivos ni procesos hijos.
  - Con una fuente `@font-face`, el cuadro 0 es igual al 10. Usar una fuente libre pequeña con su licencia o generar una; no copiar fuentes del sistema al repo.
  - Con `fondo: 'rgba(255,255,255,0.1)'` y una barra en movimiento, no queda rastro en las zonas que dejó.
  - Los tres casos de H15 y el de navegación devuelven su código.
- **Verificar:** `CHROMIUM_PATH=/usr/bin/chromium npm test`.

#### T05. Front: cortes de red y `urlVista` (H16, H17)

- **Archivos:** `F/src/composables/useCanvasRecorder.js`, `F/src/components/GbCanvasRecorder.vue`, `F/test/grabador.test.js`, `F/test/componente.spec.js` (nuevo), `F/package.json` y su lock (solo devDependencies y scripts), configuración de vitest.
- **Pasos:**
  1. **H16.** Al consultar el progreso, tolerar hasta 5 fallos seguidos con `SIN_CONEXION` o HTTP ≥ 500, con espera creciente (tope 5 s) y registro en consola. Un éxito reinicia la cuenta. Un 4xx falla de inmediato. Cancelar corta la espera sin efectos posteriores.
  2. Si la grabación falla de forma definitiva y hay `idServidor`, borrarla del servidor y dejar `idServidor` en `null`. No borrarla dos veces.
  3. **H17.** Usar como `key` del iframe la combinación de `path` y `urlIframe`, para que siempre se recargue.
  4. Tests del componente con vitest, `@vue/test-utils` y jsdom, igual que `vue-greenborn-node-editor` (script `test:componente`). Casos: graba al cargar, `autoGrabar: false`, cambio de `path` con `urlVista` fija, error visible, cancelar y descarga automática.
- **Aceptación:** con 2 cortes seguidos la grabación termina bien; con 6 da error y hace un único `DELETE`.
- **Verificar:** `npm test && npm run test:componente && npm run build`.

#### T06. Documentación y versión (salió como back 0.3.0 y front 0.2.0)

- **Archivos:** README, `package.json` y `package-lock.json` de B y F; `PAQUETES.md` (filas de ambos), `AGENTS.md` (entrada nueva en "Paquetes internos y proyectos consumidores") y `PROYECTOS_PAQUETES_GREENBORN.md` (no versionado).
- **Pasos:**
  1. Preguntar por los consumidores según la regla; registrar que no hay.
  2. Subir ambos a 0.2.0 con `npm version 0.2.0 --no-git-tag-version`.
  3. README de B: `maximoPorUsuario`, `tiempoTotalMs`, códigos nuevos, `fondo` semitransparente, manejo de señales, mensajes públicos y limpieza de huérfanos. En limitaciones: timers dentro de iframes (H21) y `requestIdleCallback`, que corre en tiempo real. Aclarar que `Date` parte de la hora actual y `Math.random` no es repetible.
  4. README de F: tolerancia a cortes; documentar `limpiar`, `ocupado`, `intervaloMs`, `crearClienteGrabador`, `urlAnimacion` y `ErrorGrabador`, que se exportan pero no figuran.
  5. En `AGENTS.md`: qué hacen, versión, "sin publicar en npm" y sin consumidores.
- **Aceptación:** cada opción y código del código figura en el README, y viceversa. Tests en verde en ambos. La demo graba en mp4, webm y gif desde el navegador.
- **Verificar:** los comandos de la sección 3, `npm run build` en ambos y `CHROMIUM_PATH=/usr/bin/chromium npm run dev` en F.

### Fase 2. Publicación (requiere D2)

#### T07. Preparar la publicación

- **Archivos:** `.github/workflows/publish-express-greenborn-canvas-recorder.yml` y `publish-vue-greenborn-canvas-recorder.yml` (nuevos), `B/publicar.sh` y `F/publicar.sh` (nuevos), `package.json` de ambos.
- **Pasos:**
  1. Crear los workflows a partir de `publish-vue-greenborn-imagenes.yml`. Tags `express-greenborn-canvas-recorder-v*` y `vue-greenborn-canvas-recorder-v*`. La primera línea `working-directory` debe ser la carpeta del paquete: `scripts/publicaciones.mjs` la lee.
  2. En el de B, antes de los tests: instalar ffmpeg con `apt-get` y Chromium con `npx playwright-core install --with-deps chromium`. En el de F, correr también `test:componente`.
  3. Copiar `publicar.sh` desde `vue-greenborn-imagenes/`, con permiso de ejecución.
  4. Agregar `repository.directory` en ambos. En B, dejar el build solo en `prepack`: hoy se ejecuta dos veces al publicar.
  5. Revisar el contenido con `npm pack --dry-run`: sin tests, demo ni `salida/`. Instalar el `.tgz` en una carpeta temporal y grabar con `import` y con `require`, porque `reloj.js` se serializa desde el bundle.
- **Aceptación:** `node scripts/publicaciones.mjs prefijo <carpeta>` devuelve el prefijo correcto. `./publicar.sh --dry-run` solo señala lo esperable: cambios sin commitear y paquete inexistente en npm.

#### T08. Publicación (con el usuario)

No delegar: requiere la autorización del usuario. Los paquetes ya existen en npm, así que **no se usan tokens**.

1. El usuario configura el trusted publisher de cada paquete en npmjs.com: owner `Greenborn`, repo `opencode_dev`, workflow `publish-express-greenborn-canvas-recorder.yml` o `publish-vue-greenborn-canvas-recorder.yml`.
2. Con autorización, commitear solo los archivos de este trabajo y subirlos.
3. Ejecutar `./publicar.sh` en B y después en F.
4. Ejecutar `node scripts/publicaciones.mjs doc` y actualizar `AGENTS.md` y `PROYECTOS_PAQUETES_GREENBORN.md`.
5. Preguntar al usuario si se actualiza `sgi-backend` a `^0.3.0`.

### Fase 3. Audio y salida (requiere D3)

#### T09. Audio, tamaño y calidad en el back

- **Archivos:** `B/src/opciones.js`, `B/src/grabador.js`, `B/src/ffmpeg.js`, `B/src/index.d.ts`, `B/test/salida.test.js` (nuevo).
- **Opciones nuevas:**

| Opción | Por defecto | Contrato |
|---|---|---|
| `audio` | `null` | `{ path, volumen = 1, inicio = 0, bucle = false }`. `path` relativo a `directorio`; `volumen` de 0 a 2; `inicio` en segundos dentro del audio. |
| `ladoVideo` | `null` | Lado mayor del video en px, entre 16 y `limites.ladoMaximo`. Solo reduce. |
| `calidad` | `'alta'` | `'alta'` conserva la salida actual (PNG). `'media'` captura en JPEG 0,95 y usa un CRF mayor. |

- **Pasos:**
  1. Resolver el audio con `resolverArchivo`. Si no existe, código nuevo `AUDIO_NO_ENCONTRADO` (404). Con GIF, `OPCION_INVALIDA`.
  2. **Seguridad:** aceptar solo mp3, wav, ogg, opus, m4a, aac y flac. Forzar el demuxer según la extensión y usar `-protocol_whitelist file,pipe`, para que un archivo disfrazado de lista de reproducción no lea otros archivos ni la red.
  3. Mezclar con `-map 0:v -map 1:a -af apad -shortest` (verificado: un audio de 2 s con video de 4 s da 4 s). AAC en mp4 y Opus en webm. `bucle` con `-stream_loop -1`. El video manda la duración, también si la animación llama a `terminar()`.
  4. En JPEG, ajustar el decodificador de entrada de ffmpeg y comprobar que los colores no cambian respecto de PNG.
- **Aceptación:** con `ffprobe`, hay pista de audio y dura lo mismo que el video (±0,1 s) con audio más corto, más largo, en bucle y con `terminar()`. Un `.mp3` con contenido de lista m3u8 falla sin abrir otros archivos. Sin opciones nuevas, el resultado no cambia. Informar tiempos y tamaños de `calidad: 'media'`; si no baja el tiempo al menos un 20 %, quitar la opción.

#### T10. Audio, tamaño y calidad en el front y cierre de versiones

- **Archivos:** `F/src/components/GbCanvasRecorder.vue`, `F/src/demo/App.vue`, `F/test/componente.spec.js`, más los documentos y versiones de T06.
- **Pasos:** agregar las props `audio`, `ladoVideo` y `calidad`. Quitar el silencio del reproductor cuando el video tiene audio; los navegadores impiden la reproducción automática con sonido, así que en ese caso no usar `autoplay`. Aclarar que la vista previa no reproduce el audio. Subir la versión menor de ambos paquetes (back 0.4.0, front 0.3.0 o las siguientes libres) y documentar.
- **Aceptación:** demo grabada con audio y escuchada en el navegador, tests en verde. Publicar con `./publicar.sh` solo si el usuario lo autoriza.

### Fase 4. Creación de animaciones (requiere D1 = B)

Flujo buscado: el usuario describe una escena en JSON (o elige una plantilla y cambia textos y colores), la ve en un canvas y la exporta como video, sin escribir HTML.

#### T11. Paquete `@greenborn/canvas-animacion`

- **Archivos:** carpeta nueva `canvas-animacion/` (`package.json`, `src/`, `test/`, `README.md`, `LICENSE`, `.gitignore`). El nombre está libre en npm.
- **Contrato:** JavaScript puro, sin dependencias, ESM. Todo se dibuja **en función del tiempo**, sin estado entre cuadros, para poder saltar a cualquier instante.

```js
curvas                                  // { lineal, entrada, salida, entradaSalida, rebote, ... }: (0..1) => número
interpolar(claves, t)                   // claves: [{ t, valor, curva? }] ordenadas; números o colores
validarEscena(escena)                   // { ok, errores: [{ ruta, mensaje }] }
dibujarEscena(ctx, escena, t, recursos) // t en segundos
cargarRecursos(escena)                  // promesa: imágenes y fuentes
reproducir({ canvas, escena, bucle })   // promesa de { detener(), irA(t), pausar(), seguir() }
obtenerDatos({ espera })                // datos del grabador o de la vista previa; ver T12 y T14
plantillas                              // [{ id, nombre, parametros, crear(parametros) => escena }]
```

Escena, versión 1:

```json
{
  "version": 1, "ancho": 1280, "alto": 720, "duracion": 4, "fondo": "#0f1b16",
  "capas": [
    { "tipo": "texto", "texto": "Hola", "inicio": 0, "fin": 4,
      "x": 640, "y": 360, "tamano": 96, "fuente": "sans-serif", "color": "#ffffff", "alineacion": "center",
      "claves": { "opacidad": [{ "t": 0, "valor": 0 }, { "t": 0.5, "valor": 1, "curva": "salida" }] } }
  ]
}
```

- **Alcance:** tipos `texto`, `rectangulo`, `elipse`, `linea` e `imagen`. Propiedades animables: `x`, `y`, `escala`, `rotacion`, `opacidad`, `color`, `ancho` y `alto`. Cuatro plantillas: título con entrada y salida, lista que aparece por pasos, contador numérico y presentación de imágenes con fundido.
- **Fuera de alcance:** editor visual, 3D, partículas, máscaras y expresiones de código en el JSON. **Una escena nunca ejecuta código.**
- **Pasos:** implementar, por módulos, curvas e interpolación, validación, dibujo, reproducción y plantillas. `reproducir` llama a `listo()` después de cargar los recursos y dibujar el instante 0. Las URL de imágenes admiten solo rutas relativas, `https:` y `data:image/`.
- **Aceptación:** tests de interpolación en bordes, claves desordenadas, escenas inválidas con la ruta del error, y dibujo con un contexto simulado. Dibujar t = 1 directamente produce las mismas llamadas que recorrer antes otros instantes. Cada plantilla pasa `validarEscena`.
- **Verificar:** `npm test && npm pack --dry-run`.

#### T12. Opción `datos` en el back

- **Archivos:** `B/src/opciones.js`, `B/src/grabador.js`, `B/src/reloj.js`, `B/src/router.js`, `B/src/index.js`, `B/src/index.d.ts`, `B/test/datos.test.js` (nuevo).
- **Pasos:**
  1. Opción `datos` (valor JSON, por defecto `null`), disponible en la página como `window.__grabadorCanvas.datos`. Pasarlo como argumento de `addInitScript`, **sin concatenar texto en un script**.
  2. Límite `limites.tamanoDatos` (bytes, por defecto 262144). El límite de `express.json` pasa a ser ese valor más 16 KB. Exceso → `OPCION_INVALIDA`.
  3. No incluir `datos` en las respuestas de la API.
- **Aceptación:** una animación dibuja un color recibido en `datos`; textos con `</script>`, comillas y Unicode llegan intactos; el exceso de tamaño se rechaza por HTTP y con `grabar()`.

#### T13. Página de escenas y prueba completa

- **Archivos:** `B/demo/animaciones/escena.html`, `B/demo/animaciones/canvas-animacion.js` (generado), `B/demo/preparar-escenas.mjs` (nuevo), `B/test/escena.test.js` (nuevo), `B/package.json` (script).
- **Pasos:**
  1. `escena.html` obtiene la escena con `obtenerDatos()`, ajusta el canvas a su tamaño y la reproduce. Si es inválida, lanza un error con las rutas del problema, que llega como aviso.
  2. El módulo se genera desde `../canvas-animacion/src` con esbuild, que ya es devDependency de B. Ignorarlo en git. B **no** depende de `canvas-animacion` en ejecución: `escena.html` es un archivo que el consumidor copia a su `directorio`.
- **Aceptación:** grabar cada plantilla con `esperarSenal: true` da un video sin avisos, del tamaño y la duración de la escena. El primer cuadro corresponde a t = 0.

#### T14. Front: `datos` y demo de escenas

- **Archivos:** `F/src/components/GbCanvasRecorder.vue`, `F/src/demo/App.vue`, `F/vite.config.js`, `F/test/componente.spec.js`.
- **Pasos:**
  1. Prop `datos`: se envía al grabar. Al cargar el iframe, enviar `postMessage({ tipo: 'canvas-recorder:datos', datos }, '*')`; es el mensaje que espera `obtenerDatos()`, que debe comprobar `event.source === window.parent`. El origen `'*'` es necesario porque el iframe tiene origen opaco: advertir en el README que no se envíen datos sensibles.
  2. Si cambia `datos`, actualizar la vista previa sin grabar automáticamente.
  3. Demo: elegir plantilla, editar sus parámetros, ver el resultado y exportar en mp4, webm o gif. Puerto 5175.
- **Aceptación:** desde la demo se elige una plantilla, se cambia un texto y el video descargado muestra ese texto. La vista previa coincide con el video.

#### T15. Documentación y cierre

- **Archivos:** README de los tres paquetes, versiones de B y F, `PAQUETES.md`, `AGENTS.md`, `PROYECTOS_PAQUETES_GREENBORN.md`, y workflow y `publicar.sh` de `canvas-animacion`.
- **Pasos:** en la tabla "Necesidad -> paquete" de `AGENTS.md`, agregar "Crear una animación en canvas (escenas JSON, plantillas)" y combinarla con la fila de grabación. README con un ejemplo completo, de la escena al video. Publicación: `canvas-animacion` por primera vez como en T08; B y F con `./publicar.sh`. Todo con autorización del usuario.
- **Aceptación:** alguien sin contexto puede crear y exportar una animación siguiendo solo los README.

## 7. Descartado por ahora

- **Grabar en el navegador** con `MediaRecorder` o WebCodecs: pierde cuadros o depende del navegador del usuario. Reconsiderar si se necesita sin servidor.
- **Cola persistente o compartida:** sin consumidores que la pidan.
- **Reutilizar Chromium entre grabaciones:** ahorraría parte del arranque (una grabación mínima tarda alrededor de 1 s), pero pierde el aislamiento actual.
- **Video con transparencia, captura de HTML superpuesto y control de Web Workers:** sin pedido concreto.
