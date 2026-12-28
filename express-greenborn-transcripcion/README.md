# @greenborn/express-greenborn-transcripcion

Transcripción de audio local (ASR) para Node.js y Express con `sherpa-onnx-node`: catálogo de modelos orientados a español, instalación con progreso y API HTTP. El audio no sale del servidor. Front: `@greenborn/vue-greenborn-transcripcion`.

## Instalación

```bash
npm install @greenborn/express-greenborn-transcripcion express
```

Requiere Node >= 20 y `tar` para instalar modelos. `ffmpeg` es opcional: sin él solo se aceptan archivos WAV.

## Uso con Express

```js
import express from 'express'
import { crearRouterTranscripcion } from '@greenborn/express-greenborn-transcripcion'

const app = express()
app.use('/transcripcion', authMiddleware, crearRouterTranscripcion({ directorioDatos: '/var/datos/modelos' }))
```

**El router no trae autenticación.** Permite instalar y eliminar modelos y consume CPU: montarlo siempre detrás del middleware de la aplicación.

| Opción | Por defecto | Descripción |
|---|---|---|
| `directorioDatos` | `GREENBORN_TRANSCRIPCION_DIR` o `.greenborn-transcripcion/` | Dónde se guardan los modelos |
| `modeloPorDefecto` | Moonshine Base ES | Se usa si el pedido no indica modelo |
| `idiomaPorDefecto` | `es` | |
| `hilos` | hasta 4 | |
| `proveedor` | `cpu` | Proveedor de sherpa-onnx |
| `limiteMb` | `100` | Tamaño máximo del pedido |
| `duracionMaxima` | `600` | Segundos de audio |
| `motoresMax` | `3` | Modelos cargados en memoria a la vez |
| `usarFfmpeg` | `true` | Convierte formatos que no son WAV |

## API HTTP

| Método y ruta | Descripción |
|---|---|
| `GET /estado` | Versión, directorio y modelos instalados |
| `GET /modelos?orden=` | Catálogo con `instalado` (`recomendado`, `id`, `tamano`, `calidad`, `velocidad`) |
| `POST /modelos/instalar` | `{ id, forzar? }`. 202 con `tareaId`, o 200 si ya estaba |
| `GET /tareas/:id` | Progreso de la instalación (se guarda en memoria) |
| `DELETE /modelos/:id` | Elimina un modelo |
| `POST /transcribir` | JSON `{ audio_b64, modelo?, idioma? }` o multipart (campo `audio`) |

Los errores devuelven `{ detail }`, por ejemplo `sin_audio`, `modelo_no_instalado:<id>`, `formato_no_soportado`.

## Uso sin Express

```js
import { instalarModelo, crearMotor, MODELO_POR_DEFECTO } from '@greenborn/express-greenborn-transcripcion'

await instalarModelo(MODELO_POR_DEFECTO)
const motor = await crearMotor({ modelo: MODELO_POR_DEFECTO })
const { texto } = await motor.transcribir({ audio: bufferWav })
```

## Modelos

No vienen incluidos: se descargan de los releases de `k2-fsa/sherpa-onnx` (51 MB a 1 GB). El catálogo (`CATALOGO`) incluye Moonshine ES, NeMo FastConformer ES (sin puntuación), Canary, Parakeet y Whisper (tiny a large-v3). La licencia de cada modelo es la de su autor: revisarla antes de usarlo.

## Limitaciones

Sin streaming ni separación de hablantes. Probado de punta a punta solo con Moonshine Base ES.

## Desarrollo

`npm test`. El test de integración se omite si no hay modelos en `demo/datos`. La demo se levanta desde `vue-greenborn-transcripcion` con `npm run dev`.
