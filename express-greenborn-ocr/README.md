# @greenborn/express-greenborn-ocr

Router Express y núcleo de inferencia para OCR experimental (modelos ONNX YOLOv5: caracteres,
sílabas u objetos). **No incluye modelos.** Port en Node.js de `image_ocr` de `ocr_para_bots`: letterbox, decodificación YOLOv5,
NMS class-aware y nested-aware, y remapeo de ids a los nombres globales del `ocr.yaml`.

## Instalación

```bash
npm install @greenborn/express-greenborn-ocr
```

Dependencias: `onnxruntime-node` (CPU) y `sharp` (decodificación de imagen). Requiere Node >= 18 y
`express` como peer dependency.

## Uso

La ubicación del modelo siempre se pasa por parámetro.

```js
import express from 'express'
import { createOcrRouter } from '@greenborn/express-greenborn-ocr'

const app = express()
app.use(express.json({ limit: '20mb' }))
app.use('/image-ocr', createOcrRouter({
  modelPath: '/ruta/a/best.onnx',            // modelo por defecto
  classNamesPath: '/ruta/a/ocr.yaml',        // nombres globales (o globalNames: [...])
  // Presets por nombre (opcional): el cliente puede enviar { model: 'nombre' }
  resolveModel: async (nombre) => ({ modelPath: `/modelos/${nombre}/weights/best.onnx` }),
}))
```

Con una carpeta de modelos (`<carpeta>/<nombre>/weights/best.onnx`):

```js
import { createOcrRouter, modelosDeCarpeta } from '@greenborn/express-greenborn-ocr'

app.use('/image-ocr', createOcrRouter({
  ...modelosDeCarpeta('/ruta/a/modelos', { permitidos: ['_caracteres', 'no_char'] }), // permitidos es opcional
  tiles: true,
}))
```

El router no autentica: montarlo detrás del middleware de sesión del proyecto.

### `GET /image-ocr/models`

Lista `[{ name, sizeBytes, mtime }]`. Solo existe si se pasa `listModels` (lo provee
`modelosDeCarpeta`).

### `POST /image-ocr`

| Campo | Descripción |
|---|---|
| `image_b64` | Imagen en base64 (obligatorio) |
| `model` | Nombre del preset |
| `tiles` | `true` analiza la imagen por partes. Necesario para texto chico; más lento |
| `score`, `iou` | Umbrales de esta petición (0 a 1) |
| `meta` | `true` devuelve `{ detections, meta: { width, height, tiles, inputSize, classes, ms } }` |

Sin `meta` devuelve el array de detecciones:

```json
[{ "id": 3, "name": "A", "score": 0.91, "p1": { "x": 10, "y": 20 }, "p2": { "x": 30, "y": 44 } }]
```

Errores (JSON `{ "detail": ... }`): `400 invalid_base64`, `400 invalid_image`,
`400 invalid_param:<campo>`, `404 modelo_no_entrenado:<nombre>`, `413 image_too_large`,
`500 error_ocr`.

### Opciones

| Opción | Default | Descripción |
|---|---|---|
| `modelPath` | - | Ruta al `.onnx` por defecto |
| `classNamesPath` / `globalNames` | - | Nombres globales (ocr.yaml o array): remapea los ids y descarta las clases que no estén. Sin ellos se usan las clases del modelo |
| `resolveModel` | - | `async (nombre) => { modelPath, namesPath? }` para presets |
| `inputSize` | 640 | Tamaño de entrada si el modelo tiene entrada dinámica |
| `scoreThreshold` | 0.25 | Umbral de score |
| `iouThreshold` | 0.45 | Umbral de IoU para NMS |
| `maxDetections` | 300 | Máximo de detecciones por inferencia (por tile) |
| `maxDetectionsTotal` | 5000 | Máximo por imagen cuando se usan tiles |
| `listModels` | - | `async () => [{ name }]`, habilita `GET /models` |
| `tiles` | `false` | Valor por defecto de `tiles` |
| `maxTiles` | 1000 | Límite de partes por imagen (si se supera, 413) |

### Función directa

```js
import { detectarCaracteres, detectarImagen } from '@greenborn/express-greenborn-ocr'
const dets = await detectarCaracteres(bufferImagen, { modelPath })
const { detections, meta } = await detectarImagen(bufferImagen, { modelPath, tiles: true })
```

Los nombres de clase se toman de los metadatos del ONNX (`names`, como los exporta YOLOv5); si
no existen, de `namesPath` o de `globalNames`.

## Demo

Está en `vue-greenborn-ocr` (`npm run dev`, puerto 5175) y monta este router en el mismo servidor.

## Notas

- Con `tiles` se hacen dos pasadas de partes del tamaño de entrada del modelo, la segunda desplazada
  50 %, y un NMS global.
- Las coordenadas de salida son las de la imagen original.
- El redimensionado es bilinear en punto flotante, equivalente a `cv2.INTER_LINEAR`. Contra el
  backend Python se verificó la misma cantidad de detecciones y los mismos nombres; algunas cajas
  pueden diferir en ±1 px y los scores en ~0.002.

## Tests

```bash
npm test
# con modelo real:
OCR_TEST_MODEL=/ruta/best.onnx OCR_TEST_IMAGE=/ruta/imagen.png OCR_TEST_NAMES=/ruta/ocr.yaml npm test
```
