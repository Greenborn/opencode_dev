# @greenborn/vue-greenborn-ocr

Utilidades front (agnósticas del framework) para el OCR experimental por caracteres:

- `detectarOcr`: cliente de `POST /image-ocr` (body `{ image_b64, model? }`).
- `blobABase64`: convierte un `File`/`Blob` a base64 para el endpoint.
- `transcribirOcr`, `trazarRenglones`, `dedupCaracteres`: arman el texto a partir de las
  detecciones (descarte de duplicados por tiling, renglones por perfil de proyección vertical y
  espacios según el hueco horizontal).

El backend es `@greenborn/express-greenborn-ocr`.

## Uso

```js
import { detectarOcr, blobABase64, transcribirOcr } from '@greenborn/vue-greenborn-ocr'

const imageB64 = await blobABase64(archivo)
const dets = await detectarOcr({ baseUrl: 'http://localhost:8002', imageB64, model: 'caracteres' })
const { texto, lineas } = transcribirOcr(dets, { names: ['A', 'B'] })
```

`names` se usa solo si una detección no trae `name`. `transcribirOcr` acepta `minScore`
(default 0) y `umbralEspacio` (default 0.35 de la altura del renglón).

## Tests

```bash
npm test
```
