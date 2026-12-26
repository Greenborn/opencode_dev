import { resolveStorageKeys } from '@greenborn/vue-greenborn-sso-front'
import { ErrorApi } from './errores.js'

const esCuerpoCrudo = (v) =>
  typeof v === 'string' ||
  v instanceof ArrayBuffer ||
  ArrayBuffer.isView(v) ||
  (typeof Blob !== 'undefined' && v instanceof Blob) ||
  (typeof FormData !== 'undefined' && v instanceof FormData)

function cadenaConsulta(params) {
  const q = new URLSearchParams()
  for (const [clave, valor] of Object.entries(params)) {
    if (valor === undefined || valor === null || valor === '') continue
    if (Array.isArray(valor)) {
      if (valor.length > 0) q.set(clave, valor.join(','))
    } else q.set(clave, String(valor))
  }
  return q
}

/**
 * Cliente HTTP de la tienda. Agrega la sesión del SSO (bearer y, en sesiones de
 * Google, `unique_id`), devuelve `data` y lanza `ErrorApi`.
 */
export function crearHttpTienda({ baseUrl, sso, fetch: pedir = (...a) => globalThis.fetch(...a) } = {}) {
  if (typeof baseUrl !== 'string' || baseUrl === '') throw new Error('crearHttpTienda: baseUrl es obligatorio')
  if (!sso) throw new Error('crearHttpTienda: sso es obligatorio (resultado de installSso)')
  const base = baseUrl.replace(/\/+$/, '')
  const claveOrigen = resolveStorageKeys(sso.config).origin

  // Un token de login local no necesita `unique_id` y las rutas que validan la consulta lo rechazan.
  function esSesionLocal() {
    try {
      return localStorage.getItem(claveOrigen) === 'local'
    } catch (error) {
      console.error('[tienda] no se pudo leer el origen de la sesión:', error)
      return false
    }
  }

  function expirar(status, cuerpo) {
    const sinIdentificador = status === 400 && cuerpo?.success === false && /unique_id/.test(String(cuerpo.message))
    if (status !== 401 && !cuerpo?.require_reauth && !sinIdentificador) return
    console.warn('[tienda] la sesión venció; se cierra en el navegador')
    sso.client.clearSession()
    sso.refreshState()
  }

  async function solicitar(metodo, ruta, { params = {}, body, cabeceras = {}, signal, completo = false, archivo = false } = {}) {
    const token = sso.getToken()
    const consulta = cadenaConsulta(params)
    const headers = { Accept: 'application/json', ...cabeceras }
    if (token) {
      headers.Authorization = `Bearer ${token}`
      if (!esSesionLocal()) consulta.set('unique_id', sso.getUniqueId())
    }
    const opciones = { method: metodo, headers, credentials: 'include', signal }
    if (body !== undefined) {
      if (esCuerpoCrudo(body)) opciones.body = body
      else {
        headers['Content-Type'] = 'application/json'
        opciones.body = JSON.stringify(body)
      }
    }
    const qs = consulta.toString()
    let respuesta
    try {
      respuesta = await pedir(`${base}${ruta}${qs === '' ? '' : `?${qs}`}`, opciones)
    } catch (error) {
      if (error.name === 'AbortError') throw error
      console.error(`[tienda] sin conexión en ${metodo} ${ruta}:`, error)
      throw new ErrorApi('SIN_CONEXION', 'No se pudo conectar con el servidor. Revisá tu conexión.')
    }
    let cuerpo = null
    if (archivo && respuesta.ok) return respuesta.blob();
    if (respuesta.status !== 204) {
      try {
        cuerpo = await respuesta.json()
      } catch (error) {
        console.error(`[tienda] respuesta no válida en ${metodo} ${ruta} (${respuesta.status}):`, error)
        throw new ErrorApi('RESPUESTA_INVALIDA', 'El servidor respondió algo inesperado.', { http: respuesta.status })
      }
    }
    if (!respuesta.ok || cuerpo?.status === false) {
      if (token) expirar(respuesta.status, cuerpo)
      throw new ErrorApi(
        cuerpo?.codigo ?? `HTTP_${respuesta.status}`,
        cuerpo?.message ?? 'No se pudo completar la operación.',
        { http: respuesta.status, errores: cuerpo?.errors, datos: cuerpo?.data, cuerpo },
      )
    }
    if (completo) return cuerpo
    return cuerpo === null ? null : cuerpo.data
  }

  return {
    baseUrl: base,
    solicitar,
    get: (ruta, opciones) => solicitar('GET', ruta, opciones),
    post: (ruta, body, opciones) => solicitar('POST', ruta, { ...opciones, body }),
    put: (ruta, body, opciones) => solicitar('PUT', ruta, { ...opciones, body }),
    delete: (ruta, opciones) => solicitar('DELETE', ruta, opciones),
    /** Adaptador para la prop `http` de vue-greenborn-crud (devuelve el cuerpo completo). */
    crud: {
      get: (ruta, { params } = {}) => solicitar('GET', ruta, { params, completo: true }),
      post: (ruta, body) => solicitar('POST', ruta, { body, completo: true }),
      put: (ruta, body) => solicitar('PUT', ruta, { body, completo: true }),
      delete: (ruta) => solicitar('DELETE', ruta, { completo: true }),
    },
  }
}
