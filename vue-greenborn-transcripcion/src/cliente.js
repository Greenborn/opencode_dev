// Cliente del router de @greenborn/express-greenborn-transcripcion.

function urlBase(baseUrl, path, sufijo = '') {
  return `${String(baseUrl ?? '').replace(/\/$/, '')}${path}${sufijo}`
}

async function leerRespuesta(res) {
  if (res.ok) return res.json()
  let detail = ''
  try {
    detail = (await res.json()).detail ?? ''
  } catch (error) {
    console.log('Transcripcion: respuesta de error sin cuerpo JSON:', error)
  }
  const err = new Error(`Transcripcion ${res.status}${detail ? `: ${detail}` : ''}`)
  err.status = res.status
  err.detail = detail
  throw err
}

const opciones = ({ baseUrl, fetchImpl, path }) => ({
  base: urlBase(baseUrl, path),
  fetch: fetchImpl ?? globalThis.fetch,
})

export async function listarModelosTranscripcion({ baseUrl = '', fetchImpl, path = '/transcripcion' } = {}) {
  const { base, fetch: f } = opciones({ baseUrl, fetchImpl, path })
  return leerRespuesta(await f(`${base}/modelos`))
}

export async function instalarModeloTranscripcion({ baseUrl = '', id, forzar = false, fetchImpl, path = '/transcripcion' } = {}) {
  const { base, fetch: f } = opciones({ baseUrl, fetchImpl, path })
  const body = { id }
  if (forzar) body.forzar = true
  return leerRespuesta(await f(`${base}/modelos/instalar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

export async function obtenerTareaInstalacion({ baseUrl = '', tareaId, fetchImpl, path = '/transcripcion' } = {}) {
  const { base, fetch: f } = opciones({ baseUrl, fetchImpl, path })
  return leerRespuesta(await f(`${base}/tareas/${encodeURIComponent(tareaId)}`))
}

export async function eliminarModeloTranscripcion({ baseUrl = '', id, fetchImpl, path = '/transcripcion' } = {}) {
  const { base, fetch: f } = opciones({ baseUrl, fetchImpl, path })
  return leerRespuesta(await f(`${base}/modelos/${encodeURIComponent(id)}`, { method: 'DELETE' }))
}

export async function transcribirAudio({
  baseUrl = '', audioB64, modelo, idioma, fetchImpl, path = '/transcripcion',
} = {}) {
  const { base, fetch: f } = opciones({ baseUrl, fetchImpl, path })
  const body = { audio_b64: audioB64 }
  if (modelo) body.modelo = modelo
  if (idioma) body.idioma = idioma
  return leerRespuesta(await f(`${base}/transcribir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

export async function obtenerEstadoTranscripcion({ baseUrl = '', fetchImpl, path = '/transcripcion' } = {}) {
  const { base, fetch: f } = opciones({ baseUrl, fetchImpl, path })
  return leerRespuesta(await f(`${base}/estado`))
}
