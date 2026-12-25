/**
 * Adaptador de `CrudModulo` para cupones: en pantalla se usan pesos o %, y fechas de la
 * zona de la tienda; el back espera centavos o puntos básicos (ambos x100) e ISO UTC.
 */
import { aCentesimos, aUnidades, isoAPared, paredAIso } from './util.js'

const IMPORTES = ['valor', 'minimo_cent', 'tope_cent']

export function httpCupones(http, zona) {
  const aPantalla = (fila) => {
    const salida = { ...fila }
    for (const c of IMPORTES) if (salida[c] !== undefined) salida[c] = aUnidades(salida[c])
    for (const c of ['desde', 'hasta']) if (salida[c]) salida[c] = isoAPared(salida[c], zona()).slice(0, 10)
    return salida
  }
  const alServidor = (cuerpo) => {
    const salida = { ...cuerpo }
    for (const c of IMPORTES) if (salida[c] !== undefined) salida[c] = aCentesimos(salida[c])
    // Sin nulos en el back: vacío es "sin mínimo" y, en envío gratis, no hay valor.
    if (salida.minimo_cent === null) salida.minimo_cent = 0
    if (salida.valor === null && salida.tipo === 'envio_gratis') salida.valor = 0
    if (salida.desde) salida.desde = paredAIso(`${salida.desde}T00:00`, zona())
    if (salida.hasta) salida.hasta = paredAIso(`${salida.hasta}T23:59`, zona())
    return salida
  }
  return {
    get: async (ruta, opciones) => {
      const r = await http.crud.get(ruta, opciones)
      return { ...r, data: { ...r.data, rows: r.data.rows.map(aPantalla) } }
    },
    post: (ruta, cuerpo) => http.crud.post(ruta, alServidor(cuerpo)),
    put: (ruta, cuerpo) => http.crud.put(ruta, alServidor(cuerpo)),
    delete: (ruta) => http.crud.delete(ruta),
  }
}
