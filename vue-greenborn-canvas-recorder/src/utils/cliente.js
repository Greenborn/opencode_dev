/** Error informado por el backend. `codigo` es estable; `http` es 0 si no hubo respuesta. */
export class ErrorGrabador extends Error {
  constructor(mensaje, { codigo, http }) {
    super(mensaje)
    this.name = 'ErrorGrabador'
    this.codigo = codigo
    this.http = http
  }
}

/** URL de la vista previa: codifica la ruta y conserva query y hash. */
export function urlAnimacion(apiBase, path) {
  const corte = path.search(/[?#]/)
  const ruta = corte === -1 ? path : path.slice(0, corte)
  const sufijo = corte === -1 ? '' : path.slice(corte)
  const codificada = ruta.split('/').filter(Boolean).map(encodeURIComponent).join('/')
  return `${apiBase.replace(/\/+$/, '')}/animaciones/${codificada}${sufijo}`
}

/**
 * Cliente HTTP de @greenborn/express-greenborn-canvas-recorder.
 *
 * @param {object} config
 * @param {string} config.apiBase - ruta donde está montado el router
 * @param {Function} [config.obtenerHeaders] - () => headers (o promesa), ej. Authorization
 */
export function crearClienteGrabador({ apiBase, obtenerHeaders }) {
  if (typeof apiBase !== 'string' || !apiBase) throw new TypeError('apiBase es requerido')
  const base = apiBase.replace(/\/+$/, '')

  async function pedir(ruta, init = {}) {
    const extra = obtenerHeaders ? await obtenerHeaders() : {}
    let respuesta
    try {
      respuesta = await fetch(`${base}${ruta}`, {
        credentials: 'include',
        ...init,
        headers: { ...init.headers, ...extra },
      })
    } catch (error) {
      throw new ErrorGrabador(`No se pudo conectar con el servidor: ${error.message}`, { codigo: 'SIN_CONEXION', http: 0 })
    }
    if (respuesta.ok) return respuesta

    let cuerpo = {}
    try {
      cuerpo = await respuesta.json()
    } catch (error) {
      console.log('[canvas-recorder] La respuesta de error no es JSON:', error.message)
    }
    throw new ErrorGrabador(cuerpo.error ?? `El servidor respondió ${respuesta.status}`, {
      codigo: cuerpo.codigo ?? 'HTTP_ERROR',
      http: respuesta.status,
    })
  }

  const datos = async (promesa) => (await (await promesa).json()).data

  return {
    crear: (opciones) =>
      datos(pedir('/grabaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opciones),
      })),
    consultar: (id) => datos(pedir(`/grabaciones/${id}`)),
    bajar: async (id) => (await pedir(`/grabaciones/${id}/archivo`)).blob(),
    // keepalive: permite cancelar aunque el usuario esté cerrando la página.
    eliminar: (id) => datos(pedir(`/grabaciones/${id}`, { method: 'DELETE', keepalive: true })),
  }
}
