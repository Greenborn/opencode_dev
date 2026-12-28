# @greenborn/vue-greenborn-transcripcion

Front Vue 3 para `@greenborn/express-greenborn-transcripcion`: componente `GbTranscripcion` (micrófono, carga o arrastre de archivos, administración de modelos y texto transcripto), cliente HTTP y utilidades de audio.

## Instalación

```bash
npm install @greenborn/vue-greenborn-transcripcion @greenborn/vue-greenborn-modal-manager
```

## Componente

```vue
<script setup>
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import { GbTranscripcion } from '@greenborn/vue-greenborn-transcripcion/vue'
import '@greenborn/vue-greenborn-modal-manager/style.css'
import '@greenborn/vue-greenborn-transcripcion/style.css'
</script>

<template>
  <GbTranscripcion base-url="" @resultado="r => console.log(r.texto)" />
  <ModalContainer />
</template>
```

`ModalContainer` se monta una sola vez en la aplicación; se usa para confirmar la eliminación de modelos.

| Prop | Por defecto | Descripción |
|---|---|---|
| `baseUrl` | `''` | Origen del back |
| `path` | `/transcripcion` | Ruta donde se montó el router |
| `modelo` | `''` | Modelo preseleccionado |
| `idioma` | `es` | Solo se envía con modelos Whisper y Canary |
| `capturarMicrofono` | `true` | Muestra el botón de grabar (máximo 5 minutos) |
| `administrarModelos` | `true` | Permite instalar y eliminar modelos |
| `fetchImpl` | `fetch` | Para agregar credenciales o cabeceras |

Eventos: `resultado`, `error`, `modelo-instalado`. Ocultar la administración no reemplaza la autorización en el back.

## Sin componente

```js
import { audioAWav16kBase64, transcribirAudio } from '@greenborn/vue-greenborn-transcripcion'

const { audioB64 } = await audioAWav16kBase64(archivo)
const { texto } = await transcribirAudio({ audioB64 })
```

El micrófono requiere HTTPS o `localhost`.

## Desarrollo

`npm test`, `npm run build` y `npm run dev` (demo con el back incluido, puerto 5175).
