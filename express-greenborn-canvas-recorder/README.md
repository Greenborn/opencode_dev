# @greenborn/express-greenborn-canvas-recorder

Graba en video (**MP4**, **WebM** o **GIF**) pequeñas animaciones HTML dibujadas en un `<canvas>` (2D o WebGL). Recibe el path del HTML, espera a que termine de cargarse, graba y deja el archivo listo para descargar.

Front: [`@greenborn/vue-greenborn-canvas-recorder`](../vue-greenborn-canvas-recorder).

## Cómo funciona

1. Abre el HTML en Chromium headless con un **reloj virtual**: `performance.now`, `Date`, timers y `requestAnimationFrame` solo avanzan cuando el grabador lo pide.
2. Espera la carga de la página y sus recursos, y que exista el canvas. El reloj sigue en cero, así que el video empieza en el primer cuadro.
3. Captura cuadro a cuadro y envía los PNG a `ffmpeg`.

El video no pierde cuadros aunque el servidor sea lento: grabar 4 segundos puede tardar más o menos de 4 segundos, pero el resultado es el mismo.

## Modo `captura` (con sonido)

Con `modo: 'captura'` se graba la pestaña mientras la animación corre en tiempo real: todo lo visible (también el HTML superpuesto y las animaciones CSS) y su sonido (Web Audio y `<audio>`).

- El video mide lo que la ventana (`ancho` x `alto`): la animación tiene que ocuparla.
- Los fps no se configuran (`fps` se ignora): cada cuadro conserva el instante en que se dibujó. `fps` del resultado es el promedio.
- La grabación dura lo que la animación. Si el servidor no da abasto, se saltean cuadros.
- Solo `mp4` (AAC) y `webm` (Opus); `ffmpeg` necesita `libopus` para WebM.
- Animación y sonido (`<audio>`, `autoplay`, Web Audio y animaciones CSS) quedan detenidos durante la carga y arrancan en cero junto con la captura. No se retienen las animaciones creadas con `element.animate()`, las transiciones CSS ni las animaciones dentro de un Shadow DOM.
- No influyen `fps`, `fondo` ni `refresco` (salvo para el reloj previo a la captura).
- Si la animación llama a `terminar()` durante la carga, se graban unos 200 ms.
- La captura cruda no puede superar 500 MB; si lo hace, falla con `GRABACION_ERROR`.
- Para que la imagen quieta no acorte el video, se dibuja un punto de 1 px casi invisible en la esquina superior izquierda.
- Necesita un Chromium completo: el *headless shell* de Playwright no puede capturar la pestaña. Sin `navegador.executablePath` ni `navegador.channel` se usa `channel: 'chromium'` (lo instala `npx playwright-core install --with-deps chromium`).

## Instalación

```bash
npm install @greenborn/express-greenborn-canvas-recorder
```

Requisitos en el servidor:

- Node >= 20 y `express` 4 o 5.
- **ffmpeg** con `libx264` y `libvpx-vp9` (`apt install ffmpeg`). Con versiones anteriores a 5.1 el modo `captura` usa `-vsync` en lugar de `-fps_mode`.
- **Chromium**, de una de estas formas:
  - el de Playwright: `npx playwright-core install --with-deps chromium`
  - uno ya instalado: `navegador: { executablePath: '/usr/bin/chromium' }`

## Uso con Express

```js
import express from 'express';
import { createCanvasRecorder } from '@greenborn/express-greenborn-canvas-recorder';

const app = express();

const grabador = createCanvasRecorder({
  directorio: './animaciones',        // único lugar desde donde se leen animaciones
  authMiddleware: sso.authMiddleware, // el de tu proyecto
  obtenerUsuarioId: (req) => req.user?.id,
});

app.use('/api/canvas-recorder', grabador.router);

process.on('SIGTERM', () => grabador.cerrar().finally(() => process.exit(0)));
```

## Uso directo, sin HTTP

```js
const resultado = await grabador.grabar(
  { path: 'orbitas.html', duracion: 4, formato: 'mp4' },
  { archivo: './salida/orbitas.mp4', alProgresar: (p) => console.log(p), signal }
);
// { archivo, formato, ancho, alto, fps, cuadros, duracion, avisos }
```

## Configuración

| Opción | Por defecto | Descripción |
|---|---|---|
| `directorio` | **requerido** | Carpeta raíz de las animaciones. |
| `directorioSalida` | temporal | Carpeta de los videos generados por el router. |
| `ffmpegPath` | `'ffmpeg'` | Ejecutable de ffmpeg. |
| `navegador` | `{}` | Opciones de `chromium.launch` de Playwright (`executablePath`, `channel`, `args`, `chromiumSandbox`). |
| `hostsPermitidos` | `[]` | Hosts externos que puede usar la animación, ej. `['cdn.jsdelivr.net']`. |
| `limites.duracionMaxima` | `60` | Segundos de video. |
| `limites.fpsMaximo` | `60` | |
| `limites.ladoMaximo` | `1920` | Si el canvas es mayor, el video se reduce en proporción. |
| `limites.tiempoCargaMs` | `30000` | Máximo para cargar y que aparezca el canvas. |
| `limites.tiempoCuadroMs` | `15000` | Máximo por cuadro: corta animaciones colgadas. |
| `limites.tiempoTotalMs` | `1800000` | Máximo de toda la grabación, incluida la codificación (`TIEMPO_AGOTADO`). |
| `concurrencia` | `1` | Grabaciones simultáneas. Cada una abre su propio Chromium. |
| `maximoEnCola` | `20` | Al superarlo responde 429. |
| `maximoPorUsuario` | sin límite | Grabaciones en cola y en curso por usuario (429 `COLA_LLENA`). Requiere `obtenerUsuarioId`. |
| `retencionMs` | `3600000` | Tiempo que se conserva un video antes de borrarlo. |
| `authMiddleware` | — | Protege `/grabaciones`. Sin él, el router queda abierto y lo advierte en consola. |
| `obtenerUsuarioId` | — | `(req) => id`. Limita cada grabación a quien la creó. |
| `servirAnimaciones` | `true` | Publica `GET /animaciones/*` para la vista previa. |
| `logger` | `console` | `{ warn, error }`. |

## Opciones de una grabación

| Opción | Por defecto | Descripción |
|---|---|---|
| `path` | **requerido** | HTML relativo a `directorio`. Admite query: `anim.html?color=rojo`. |
| `duracion` | **requerido** | Segundos de video (máximo, si la animación llama a `terminar()`). |
| `modo` | `'cuadros'` | `cuadros` (sin sonido, fps exactos) o `captura`. |
| `fps` | `30` | Entero. Hasta 50 en GIF. |
| `formato` | `'mp4'` | `mp4`, `webm` o `gif`. |
| `selector` | `'canvas'` | Selector CSS del canvas. |
| `ancho`, `alto` | `1280`, `720` | Tamaño de la ventana. El video usa el tamaño interno del canvas, redondeado a par. |
| `refresco` | `60` | Hz a los que corre `requestAnimationFrame`. Ver abajo. |
| `esperarSenal` | `false` | Empieza a grabar recién cuando la animación llama a `listo()`. |
| `fondo` | el de la página | Color CSS detrás de las zonas transparentes. Si es semitransparente, se mezcla sobre blanco. |

Los valores de configuración inválidos (incluidas claves desconocidas en `limites`) lanzan `TypeError` al crear el grabador. Las rutas como `./anim.html` son válidas.

`grabar()` escribe en un temporal de la misma carpeta y reemplaza `archivo` solo si termina bien: si falla o se cancela, el archivo que ya existía no se toca.

Antes de grabar se cargan las fuentes declaradas con `@font-face`; si una falla se informa en `avisos`.

Chromium no maneja `SIGINT`, `SIGTERM` ni `SIGHUP`: las señales son de tu aplicación (llamar a `cerrar()`). Se puede reactivar con `navegador: { handleSIGINT: true }`.

Con `directorioSalida`, la primera grabación borra los videos y temporales propios más viejos que `retencionMs` que hayan quedado de ejecuciones anteriores. No toca otros archivos.

`refresco` es independiente de `fps`: una animación que avanza un paso por cuadro conserva su velocidad al grabarla a 30 fps. Para grabar a 24 o 25 fps una animación basada en tiempo, usar un múltiplo (`refresco: 48` o `50`) para que el movimiento sea uniforme.

### Señales desde la animación (opcional)

```js
window.__grabadorCanvas?.listo()    // con esperarSenal: empezar a grabar ahora
window.__grabadorCanvas?.terminar() // cortar el video en este cuadro
```

Fuera del grabador ese objeto no existe, por eso el `?.`. Mientras se espera `listo()` (o que aparezca el canvas) el reloj de la animación sí avanza.

## Endpoints

| Método y ruta | Descripción |
|---|---|
| `POST /grabaciones` | Crea una grabación con las opciones anteriores. Responde 202. |
| `GET /grabaciones/:id` | `estado`: `en_cola`, `grabando`, `lista`, `error` o `cancelada`; y `progreso` de 0 a 1. |
| `GET /grabaciones/:id/archivo` | Descarga el video. |
| `DELETE /grabaciones/:id` | Cancela la grabación o borra el video. |
| `GET /animaciones/*` | Archivos de las animaciones, para la vista previa. |

Respuestas: `{ status: true, data }` o `{ status: false, error, codigo }`.

Códigos de error: `OPCION_INVALIDA`, `USUARIO_NO_IDENTIFICADO`, `ANIMACION_NO_ENCONTRADA`, `CARGA_AGOTADA`, `CANVAS_NO_ENCONTRADO`, `SENAL_NO_RECIBIDA`, `CUADRO_AGOTADO`, `CANVAS_CONTAMINADO`, `NAVEGADOR_NO_DISPONIBLE`, `FFMPEG_NO_DISPONIBLE`, `FFMPEG_ERROR`, `GRABACION_ERROR`, `CANCELADA`, `COLA_LLENA`, `GRABACION_NO_LISTA`, `GRABACION_NO_ENCONTRADA`, `GRABADOR_CERRADO`, `TIEMPO_AGOTADO`, `ANIMACION_NAVEGO`, `ERROR_INTERNO`.

- `OPCION_INVALIDA` incluye selector inválido o que no es un canvas, `fondo` que no es un color, JSON mal formado (400) y cuerpo demasiado grande (413).
- `ANIMACION_NAVEGO` (422): la animación cargó otra página durante la grabación.
- `TIEMPO_AGOTADO` (422): se superó `limites.tiempoTotalMs`.

Por HTTP, `NAVEGADOR_NO_DISPONIBLE`, `FFMPEG_NO_DISPONIBLE`, `FFMPEG_ERROR` y `GRABACION_ERROR` llegan con un mensaje genérico, sin rutas del servidor. El detalle queda en el `logger` y en el error de `grabar()` (`mensajePublico` es el texto genérico).

`avisos` lista los problemas que no impidieron grabar: errores de JavaScript, recursos faltantes o externos bloqueados.

## Seguridad

- Solo se graban archivos dentro de `directorio`; no se aceptan URLs, archivos ocultos ni symlinks que salgan de esa carpeta.
- La animación no tiene acceso a la red del servidor, salvo `hostsPermitidos` (WebRTC por UDP también queda bloqueado).
- **`GET /animaciones/*` es público**, incluso con `authMiddleware`, porque un iframe no puede enviar cabeceras. Si las animaciones son privadas, usar `servirAnimaciones: false`. No guardar otros archivos en `directorio`.
- La vista previa corre aislada (`CSP: sandbox allow-scripts`): no accede a cookies ni a `localStorage`.
- Pensado para animaciones propias. Con HTML subido por terceros, además activar `navegador: { chromiumSandbox: true }`.

## Limitaciones

- En modo `cuadros` solo graba el canvas: no captura HTML por encima, animaciones CSS ni audio (para eso está el modo `captura`).
- El reloj virtual no controla Web Workers, elementos `<video>` ni canvas dentro de iframes; los timers de un iframe quedan detenidos.
- `requestIdleCallback` corre en tiempo real. `Date` parte de la hora actual y `Math.random` no es repetible.
- WebGL corre por software en servidores sin GPU: escenas pesadas tardan más, sin perder cuadros.
- La cola es en memoria y por proceso: se pierde al reiniciar y no se comparte entre instancias.

## Desarrollo

```bash
CHROMIUM_PATH=/usr/bin/chromium npm test      # usa Chromium y ffmpeg reales
CHROMIUM_PATH=/usr/bin/chromium npm run demo  # genera salida/orbitas.mp4
```
