/** Error informado por el backend. `codigo` es estable; `http` es 0 si no hubo respuesta. */
export class ErrorBibliotecaFuentes extends Error {
  constructor(mensaje, { codigo, http, errores = null }) {
    super(mensaje)
    this.name = 'ErrorBibliotecaFuentes'
    this.codigo = codigo
    this.http = http
    this.errores = errores
  }
}

const errorDeCuerpo = (cuerpo, http) => {
  const detalle = cuerpo.errors ? ` (${Object.entries(cuerpo.errors).map(([c, m]) => `${c}: ${m}`).join('; ')})` : ''
  return new ErrorBibliotecaFuentes(`${cuerpo.message ?? `El servidor respondió ${http}`}${detalle}`, {
    codigo: cuerpo.codigo ?? 'HTTP_ERROR', http, errores: cuerpo.errors ?? null,
  })
}
const sinConexion = (motivo) =>
  new ErrorBibliotecaFuentes(`No se pudo conectar con el servidor: ${motivo}`, { codigo: 'SIN_CONEXION', http: 0 })

function leerJson(texto) {
  try {
    return JSON.parse(texto)
  } catch (error) {
    console.log('[fuentes] La respuesta no es JSON:', error.message)
    return {}
  }
}

const formulario = (archivos, datos = {}) => {
  const f = new FormData()
  for (const [clave, valor] of Object.entries(datos)) if (valor) f.append(clave, valor)
  for (const archivo of archivos) f.append('archivos', archivo)
  return f
}

/**
 * Cliente HTTP de @greenborn/express-greenborn-fuentes.
 *
 * @param {object} config
 * @param {string} config.apiBase - ruta donde está montado el router
 * @param {Function} [config.obtenerHeaders] - () => headers (o promesa), ej. Authorization
 */
export function crearClienteFuentes({ apiBase, obtenerHeaders }) {
  if (typeof apiBase !== 'string' || !apiBase) throw new TypeError('crearClienteFuentes: "apiBase" es requerido')
  const base = apiBase.replace(/\/+$/, '')

  async function pedir(ruta, init = {}) {
    const extra = obtenerHeaders ? await obtenerHeaders() : {}
    let respuesta
    try {
      respuesta = await fetch(`${base}${ruta}`, { credentials: 'include', ...init, headers: { ...init.headers, ...extra } })
    } catch (error) {
      throw sinConexion(error.message)
    }
    if (!respuesta.ok) throw errorDeCuerpo(leerJson(await respuesta.text()), respuesta.status)
    return respuesta
  }
  const json = async (ruta, init) => (await pedir(ruta, init)).json()
  const datos = async (ruta, init) => (await json(ruta, init)).data
  const conCuerpo = (method, cuerpo) => ({
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  })

  /** XMLHttpRequest y no fetch: un exportable puede pesar GB y fetch no informa el avance de subida. */
  async function subir(ruta, cuerpo, alProgresar, signal) {
    const extra = obtenerHeaders ? await obtenerHeaders() : {}
    return new Promise((resolver, rechazar) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${base}${ruta}`)
      xhr.withCredentials = true
      for (const [clave, valor] of Object.entries(extra)) xhr.setRequestHeader(clave, valor)
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) alProgresar(e.loaded / e.total) }
      xhr.onerror = () => rechazar(sinConexion('falló la subida'))
      xhr.onabort = () => rechazar(new ErrorBibliotecaFuentes('Subida cancelada', { codigo: 'CANCELADA', http: 0 }))
      xhr.onload = () => {
        const respuesta = leerJson(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) resolver(respuesta.data)
        else rechazar(errorDeCuerpo(respuesta, xhr.status))
      }
      signal?.addEventListener('abort', () => xhr.abort(), { once: true })
      xhr.send(cuerpo)
    })
  }

  return {
    /** Una página del catálogo, cada fuente con sus variantes. */
    async listar({ pagina = 1, tamano = 24, buscar = '', categoria = null, activa = null, orden = 'nombre', sentido = 'asc' } = {}) {
      const filtros = {}
      if (categoria !== null) filtros.categoria = { op: 'igual', valor: categoria }
      if (activa !== null) filtros.activa = activa
      const q = new URLSearchParams({ page: pagina, pageSize: tamano, sortField: orden, sortOrder: sentido, filters: JSON.stringify(filtros) })
      if (buscar) q.set('search', buscar)
      const { rows, totalRecords } = await datos(`/list?${q}`)
      const variantes = rows.length > 0 ? await datos(`/variantes?fuentes=${rows.map((f) => f.id).join(',')}`) : []
      const fuentes = rows.map((f) => ({
        ...f, activa: Boolean(f.activa), variantes: variantes.filter((v) => v.fuente_id === f.id),
      }))
      return { fuentes, total: totalRecords }
    },
    categorias: () => datos('/categorias'),
    obtener: (id) => datos(`/${id}`),
    variantesDeFamilias: (familias) => datos(`/variantes?${new URLSearchParams(familias.map((f) => ['familia', f]))}`),
    variantesDeFuente: (id) => datos(`/variantes?fuentes=${id}`),
    archivo: async (varianteId) => (await pedir(`/variantes/${varianteId}/archivo`)).blob(),

    /** Devuelve { data, errores }: `errores` son los archivos descartados por inválidos. */
    crear: (archivos, campos) => json('/', { method: 'POST', body: formulario(archivos, campos) }),
    editar: (id, campos) => datos(`/${id}`, conCuerpo('PUT', campos)),
    eliminar: (id) => datos(`/${id}`, { method: 'DELETE' }),
    agregarVariantes: (id, archivos) => json(`/${id}/variantes`, { method: 'POST', body: formulario(archivos) }),
    quitarVariante: (id, varianteId) => datos(`/${id}/variantes/${varianteId}`, { method: 'DELETE' }),

    analizarExportable(archivo, { alProgresar = () => {}, signal } = {}) {
      const f = new FormData()
      f.append('archivo', archivo)
      return subir('/importaciones', f, alProgresar, signal)
    },
    confirmarImportacion: (id, opciones) => datos(`/importaciones/${id}/confirmar`, conCuerpo('POST', opciones)),
    consultarImportacion: (id) => datos(`/importaciones/${id}`),
    cancelarImportacion: (id) => datos(`/importaciones/${id}`, { method: 'DELETE', keepalive: true }),
  }
}
