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

  // Se recuerdan para poder cancelar al cerrar la página sin esperar a obtenerHeaders.
  let ultimosExtra

  /** `extra` admite todo lo que acepta fetch: objeto plano, Headers o lista de pares. */
  function enviar(ruta, init, extra) {
    const headers = new Headers(init.headers)
    new Headers(extra ?? undefined).forEach((valor, nombre) => headers.set(nombre, valor))
    return fetch(`${base}${ruta}`, { credentials: 'include', ...init, headers })
  }

  const sinConexion = (error) =>
    new ErrorGrabador(`No se pudo conectar con el servidor: ${error.message}`, { codigo: 'SIN_CONEXION', http: 0 })

  /** El cuerpo también puede cortarse a mitad de camino, después de un 200. */
  async function leer(respuesta, formato) {
    try {
      return await respuesta[formato]()
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw sinConexion(error)
      throw new ErrorGrabador(`Respuesta inválida del servidor: ${error.message}`, {
        codigo: 'HTTP_ERROR',
        http: respuesta.status,
      })
    }
  }

  async function pedir(ruta, init = {}) {
    const extra = obtenerHeaders ? await obtenerHeaders() : undefined
    ultimosExtra = extra
    let respuesta
    try {
      respuesta = await enviar(ruta, init, extra)
    } catch (error) {
      throw sinConexion(error)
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

  const datos = async (promesa) => (await leer(await promesa, 'json')).data

  return {
    crear: (opciones) =>
      datos(pedir('/grabaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opciones),
      })),
    consultar: (id) => datos(pedir(`/grabaciones/${id}`)),
    bajar: async (id) => leer(await pedir(`/grabaciones/${id}/archivo`), 'blob'),
    // keepalive: el pedido sobrevive a la página.
    eliminar: (id) => datos(pedir(`/grabaciones/${id}`, { method: 'DELETE', keepalive: true })),
    // Para `pagehide`: llama a fetch en el acto, con las cabeceras del último pedido.
    eliminarAlCerrar: (id) => enviar(`/grabaciones/${id}`, { method: 'DELETE', keepalive: true }, ultimosExtra),
  }
}
