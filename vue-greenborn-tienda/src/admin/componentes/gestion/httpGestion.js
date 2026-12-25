/**
 * Adaptador de `CrudModulo`: en pantalla se usan pesos o %, y fechas de la zona de la tienda;
 * el back espera centavos o puntos básicos e ISO UTC. Además conserva los errores por campo.
 */
import { aCentesimos, aUnidades, isoAPared, paredAIso } from '../catalogo/util.js'

export function httpGestion(http, { centesimos = [], fechas = [], omitirNulos = [], zona } = {}) {
  const aPantalla = (fila) => {
    const salida = { ...fila }
    for (const c of centesimos) if (salida[c] !== undefined) salida[c] = aUnidades(salida[c])
    for (const c of fechas) if (salida[c]) salida[c] = isoAPared(salida[c], zona()).slice(0, 10)
    return salida
  }
  const alServidor = (cuerpo) => {
    const salida = { ...cuerpo }
    for (const c of centesimos) if (salida[c] !== undefined) salida[c] = aCentesimos(salida[c])
    // `desde` incluye todo el primer día y `hasta` todo el último.
    for (const c of fechas) if (salida[c]) salida[c] = paredAIso(`${salida[c]}T${c === 'desde' ? '00:00' : '23:59'}`, zona())
    // Vacío en una columna con valor por defecto: no se envía.
    for (const c of omitirNulos) if (salida[c] === null) delete salida[c]
    return salida
  }
  // CrudModulo lee los errores por campo de `{ status: false, message, errors }`.
  async function pedir(operacion) {
    try {
      return await operacion()
    } catch (error) {
      console.error('[tienda] no se pudo completar la operación del ABM:', error)
      throw { status: false, message: error.message, errors: error.errores }
    }
  }
  return {
    get: (ruta, opciones) => pedir(async () => {
      const r = await http.crud.get(ruta, opciones)
      if (!Array.isArray(r.data.rows)) return { ...r, data: aPantalla(r.data) }
      return { ...r, data: { ...r.data, rows: r.data.rows.map(aPantalla) } }
    }),
    post: (ruta, cuerpo) => pedir(() => http.crud.post(ruta, alServidor(cuerpo))),
    put: (ruta, cuerpo) => pedir(() => http.crud.put(ruta, alServidor(cuerpo))),
    delete: (ruta) => pedir(() => http.crud.delete(ruta)),
  }
}
