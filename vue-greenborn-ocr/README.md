# @greenborn/vue-greenborn-ocr

Front del OCR experimental. El backend es `@greenborn/express-greenborn-ocr`.

- **Componente Vue 3 `GbOcr`** (`@greenborn/vue-greenborn-ocr/vue`): carga una imagen (botón, arrastrar
  o pegar), elige el modelo y muestra las cajas y el texto reconocido.
- **Utilidades agnósticas del framework** (`@greenborn/vue-greenborn-ocr`): cliente de la API y armado
  del texto.

## Componente

```bash
npm install @greenborn/vue-greenborn-ocr @greenborn/vue-greenborn-image-viewer
```

```vue
<script setup>
import { GbOcr } from '@greenborn/vue-greenborn-ocr/vue'
import '@greenborn/vue-greenborn-ocr/style.css'
import '@greenborn/vue-greenborn-image-viewer/style.css'
</script>

<template>
  <div style="height: 80vh">
    <GbOcr base-url="http://localhost:8002" modelo="_caracteres" @resultado="r => console.log(r.texto)" />
  </div>
</template>
```

| Prop | Default | Descripción |
|---|---|---|
| `baseUrl` | requerido | URL base del backend (`''` para el mismo origen) |
| `path` | `/image-ocr` | Ruta donde está montado el router |
| `modelo` | `''` | Modelo inicial |
| `elegirModelo` | `true` | Muestra el selector (requiere `GET /models`). Con `false` usa siempre `modelo` |
| `confianza` | `0.25` | Confianza mínima inicial (desde 0.1). Moverla no repite la detección |
| `tiles` | `true` | Valor inicial de "Analizar por partes" |
| `fetchImpl` | `fetch` | Función de petición propia (p. ej. con credenciales) |

- **Eventos:** `resultado` (`{ detections, meta, texto }`) y `error`.
- **Slot `origen`** (`{ cargarImagen }`): agrega otros orígenes, como una cámara.
- **Métodos:** `cargarImagen(blob)`, `detectar()`.

## Utilidades

```js
import { detectarOcr, listarModelosOcr, blobABase64, transcribirOcr } from '@greenborn/vue-greenborn-ocr'

const baseUrl = 'http://localhost:8002'
const modelos = await listarModelosOcr({ baseUrl })
const dets = await detectarOcr({ baseUrl, imageB64: await blobABase64(archivo), model: '_caracteres', tiles: true })
const { texto, lineas } = transcribirOcr(dets)
```

`detectarOcr` acepta además `score`, `iou` y `meta`. `transcribirOcr` acepta `minScore` (default 0),
`umbralEspacio` (default 0.15: cuánto supera un hueco al hueco típico del renglón, en fracción de su
altura) y `names` (se usa si una detección no trae `name`).

En 0.2.0 cambió el significado de `umbralEspacio`: en 0.1.0 era el hueco absoluto (default 0.35).

## Demo

Levanta el front y el backend juntos en `http://localhost:5175`.

```bash
(cd ../express-greenborn-ocr && npm install)
npm install
cp demo/.env.example demo/.env   # completar OCR_MODELOS con la carpeta de modelos
npm run dev
```

## Tests

```bash
npm test
```
