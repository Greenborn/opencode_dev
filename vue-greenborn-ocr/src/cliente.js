// Cliente del router de @greenborn/express-greenborn-ocr.

// Convierte un Blob/File (p. ej. de <input type="file">) a base64 sin prefijo data:.
export async function blobABase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

async function leerRespuesta(res) {
  if (res.ok) return res.json()
  let detail = ''
  try {
    detail = (await res.json()).detail ?? ''
  } catch (e) {
    console.log('OCR: respuesta de error sin cuerpo JSON:', e)
  }
  const err = new Error(`OCR ${res.status}${detail ? `: ${detail}` : ''}`)
  err.status = res.status
  err.detail = detail
  throw err
}

const urlOcr = (baseUrl, path) => `${String(baseUrl).replace(/\/$/, '')}${path}`

// baseUrl: URL base del backend donde está montado el router (p. ej.
// 'http://localhost:8002'; '' para el mismo origen). Opcionales:
//   model: nombre del preset
//   tiles: divide las imágenes grandes (mejor con texto chico, más lento)
//   score, iou: umbrales (0 a 1)
//   meta: true devuelve { detections, meta } en lugar del array
export async function detectarOcr({
  baseUrl, imageB64, model, tiles, score, iou, meta,
  fetchImpl = globalThis.fetch, path = '/image-ocr',
}) {
  const body = { image_b64: imageB64 }
  if (model) body.model = model
  for (const [k, v] of Object.entries({ tiles, score, iou, meta })) {
    if (v !== undefined) body[k] = v
  }
  return leerRespuesta(await fetchImpl(urlOcr(baseUrl, path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

// Modelos disponibles: [{ name, ... }]. Requiere `listModels` en el router.
export async function listarModelosOcr({ baseUrl, fetchImpl = globalThis.fetch, path = '/image-ocr' }) {
  return leerRespuesta(await fetchImpl(`${urlOcr(baseUrl, path)}/models`))
}
