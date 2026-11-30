// Cliente del endpoint POST /image-ocr (body { image_b64, model? }).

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

// baseUrl: URL base del backend donde está montado el router (p. ej.
// 'http://localhost:8002'). model: nombre del preset (opcional).
export async function detectarOcr({ baseUrl, imageB64, model, fetchImpl = globalThis.fetch, path = '/image-ocr' }) {
  const body = { image_b64: imageB64 }
  if (model) body.model = model
  const res = await fetchImpl(`${String(baseUrl).replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let detail = ''
    try { detail = (await res.json()).detail ?? '' } catch { /* sin cuerpo JSON */ }
    throw new Error(`OCR ${res.status}${detail ? `: ${detail}` : ''}`)
  }
  return res.json()
}
