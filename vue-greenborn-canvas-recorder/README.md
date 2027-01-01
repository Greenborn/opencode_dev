# @greenborn/vue-greenborn-canvas-recorder

Componente Vue 3 que graba en video (**MP4**, **WebM** o **GIF**) una animación HTML dibujada en un `<canvas>`. Recibe el path del HTML, lo muestra y, cuando termina de cargarse, lo graba y descarga el archivo.

La grabación se hace en el servidor con [`@greenborn/express-greenborn-canvas-recorder`](../express-greenborn-canvas-recorder), que es **requerido**. Así el video no pierde cuadros aunque el equipo del usuario sea lento o cambie de pestaña.

## Instalación

```bash
npm install @greenborn/vue-greenborn-canvas-recorder
```

## Uso

```vue
<script setup>
import { GbCanvasRecorder } from '@greenborn/vue-greenborn-canvas-recorder'
import '@greenborn/vue-greenborn-canvas-recorder/style.css'
</script>

<template>
  <GbCanvasRecorder
    path="orbitas.html"
    api-base="/api/canvas-recorder"
    :duracion="4"
    @lista="(g) => console.log(g.nombre, g.blob)"
    @error="(e) => console.log(e.codigo, e.message)"
  />
</template>
```

Al cambiar `path` se descarta la grabación anterior y se graba la nueva animación. Al desmontar el componente, o al cerrar la pestaña (`pagehide`), se cancela lo pendiente en el servidor.

## Props

| Prop | Por defecto | Descripción |
|---|---|---|
| `path` | **requerido** | HTML relativo al `directorio` del backend. Admite query. |
| `apiBase` | **requerido** | Ruta donde está montado el router. Al cambiarla se descarta lo anterior y se usa la nueva. |
| `duracion` | **requerido** | Segundos de video. |
| `fps` | `30` | |
| `formato` | `'mp4'` | `mp4`, `webm` o `gif`. |
| `modo` | `'cuadros'` | `cuadros` (solo el canvas, sin sonido) o `captura` (la pestaña en tiempo real, con sonido; sin `gif`). Requiere el backend 0.2.0 o superior. |
| `selector`, `ancho`, `alto`, `refresco`, `esperarSenal`, `fondo` | | Ver las opciones de grabación en el README del backend. |
| `autoGrabar` | `true` | Graba al terminar la carga. Con `false`, espera el botón o `grabar()`. |
| `autoDescargar` | `true` | Descarga el video apenas está listo. |
| `nombreArchivo` | nombre del HTML | Nombre del archivo descargado, con extensión. |
| `vistaPrevia` | `true` | Muestra la animación en un iframe aislado. |
| `urlVista` | — | URL de la vista previa, si el backend usa `servirAnimaciones: false`. |
| `obtenerHeaders` | — | `() => headers` (o promesa), ej. `Authorization`. Admite objeto, `Headers` o lista de pares. Las cookies se envían siempre. |

Para usar `false` en las props booleanas: `:auto-grabar="false"`.

## Eventos

`cargada`, `inicio`, `progreso` (0 a 1), `lista` (`{ nombre, formato, ancho, alto, fps, cuadros, duracion, avisos, blob }`), `descargada`, `cancelada` y `error` (`Error` con `codigo`).

## Métodos (`ref`) y slot

`grabar()`, `cancelar()` y `descargar()`, más `estado`, `progreso`, `error`, `grabacion` y `blob`.

`estado` es `inactivo`, `en_cola`, `grabando`, `bajando`, `lista`, `error` o `cancelada`.

El slot `acciones` reemplaza los botones y recibe `{ estado, progreso, ocupado, grabacion, grabar, cancelar, descargar }`.

## Sin interfaz

```js
import { useCanvasRecorder } from '@greenborn/vue-greenborn-canvas-recorder'

const { estado, progreso, urlVideo, grabar, cancelar, descargar } =
  useCanvasRecorder({ apiBase: '/api/canvas-recorder' })

await grabar({ path: 'orbitas.html', duracion: 4, formato: 'gif' })
descargar('orbitas.gif')
```

`useCanvasRecorder({ apiBase, obtenerHeaders, intervaloMs })`:

- `apiBase`: string, ref o getter. Se lee al iniciar cada grabación.
- `intervaloMs` (500): cada cuánto se consulta el progreso.
- Devuelve `estado`, `progreso`, `error`, `grabacion`, `blob`, `urlVideo`, `grabar()`, `cancelar()`, `descargar()` y además:
  - `ocupado`: `true` en `en_cola`, `grabando` y `bajando`.
  - `limpiar()`: cancela lo pendiente, libera el video y vuelve a `inactivo`.

Fuera de un componente (sin scope de Vue) hay que llamar a `limpiar()` al terminar.

## Otras exportaciones

- `crearClienteGrabador({ apiBase, obtenerHeaders })`: cliente HTTP sin estado, con `crear(opciones)`, `consultar(id)`, `bajar(id)` (un `Blob`), `eliminar(id)` y `eliminarAlCerrar(id)` (para `pagehide`: envía en el acto, con las cabeceras del último pedido).
- `urlAnimacion(apiBase, path)`: URL de la vista previa.
- `ErrorGrabador`: error de los pedidos, con `codigo` y `http` (0 si no hubo respuesta).

## Errores y cortes de red

Al consultar el progreso y al bajar el video se toleran hasta 5 fallos seguidos de conexión o del servidor (HTTP 500 o más), con esperas crecientes de hasta 5 s. Un 4xx falla de inmediato. Si el fallo es definitivo, la grabación se borra del servidor. La creación no se reintenta.

Los códigos son los del backend, más `SIN_CONEXION` y `HTTP_ERROR`. El backend 0.3.0 agrega `TIEMPO_AGOTADO` (se superó el tiempo total de grabación) y `ANIMACION_NAVEGO` (la animación cambió de página).

## Estilos

Usa las variables CSS del proyecto si existen: `--bg-input`, `--border`, `--text`, `--accent`, `--accent-bg` y `--danger`.

## Notas

- La vista previa corre en tiempo real y en un origen aislado: una animación que use `localStorage` o cookies puede fallar ahí.
- La vista previa no reproduce el sonido: el navegador lo bloquea en el iframe mientras no haya un gesto dentro de él. En `modo="captura"` el sonido se escucha en el video grabado, que por eso no arranca solo.
- Si la pestaña se cierra antes de que el servidor responda a la creación, no hay todavía un identificador para cancelar.

## Demo

Requiere `npm install` en este paquete y en `../express-greenborn-canvas-recorder`, además de ffmpeg y Chromium.

```bash
CHROMIUM_PATH=/usr/bin/chromium npm run dev   # http://localhost:5175
```
