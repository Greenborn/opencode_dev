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

Al cambiar `path` se descarta la grabación anterior y se graba la nueva animación. Al desmontar el componente se cancela lo pendiente en el servidor.

## Props

| Prop | Por defecto | Descripción |
|---|---|---|
| `path` | **requerido** | HTML relativo al `directorio` del backend. Admite query. |
| `apiBase` | **requerido** | Ruta donde está montado el router. Se lee al montar. |
| `duracion` | **requerido** | Segundos de video. |
| `fps` | `30` | |
| `formato` | `'mp4'` | `mp4`, `webm` o `gif`. |
| `selector`, `ancho`, `alto`, `refresco`, `esperarSenal`, `fondo` | | Ver las opciones de grabación en el README del backend. |
| `autoGrabar` | `true` | Graba al terminar la carga. Con `false`, espera el botón o `grabar()`. |
| `autoDescargar` | `true` | Descarga el video apenas está listo. |
| `nombreArchivo` | nombre del HTML | Nombre del archivo descargado, con extensión. |
| `vistaPrevia` | `true` | Muestra la animación en un iframe aislado. |
| `urlVista` | — | URL de la vista previa, si el backend usa `servirAnimaciones: false`. |
| `obtenerHeaders` | — | `() => headers` (o promesa), ej. `Authorization`. Las cookies se envían siempre. |

Para usar `false` en las props booleanas: `:auto-grabar="false"`.

## Eventos

`cargada`, `inicio`, `progreso` (0 a 1), `lista` (`{ nombre, formato, ancho, alto, fps, cuadros, duracion, avisos, blob }`), `descargada`, `cancelada` y `error` (`Error` con `codigo`).

## Métodos (`ref`) y slot

`grabar()`, `cancelar()` y `descargar()`, más `estado`, `progreso`, `error`, `grabacion` y `blob`.

El slot `acciones` reemplaza los botones y recibe `{ estado, progreso, ocupado, grabacion, grabar, cancelar, descargar }`.

## Sin interfaz

```js
import { useCanvasRecorder } from '@greenborn/vue-greenborn-canvas-recorder'

const { estado, progreso, urlVideo, grabar, cancelar, descargar } =
  useCanvasRecorder({ apiBase: '/api/canvas-recorder' })

await grabar({ path: 'orbitas.html', duracion: 4, formato: 'gif' })
descargar('orbitas.gif')
```

## Estilos

Usa las variables CSS del proyecto si existen: `--bg-input`, `--border`, `--text`, `--accent`, `--accent-bg` y `--danger`.

## Notas

- La vista previa corre en tiempo real y en un origen aislado: una animación que use `localStorage` o cookies puede fallar ahí.

## Demo

Requiere `npm install` en este paquete y en `../express-greenborn-canvas-recorder`, además de ffmpeg y Chromium.

```bash
CHROMIUM_PATH=/usr/bin/chromium npm run dev   # http://localhost:5175
```
