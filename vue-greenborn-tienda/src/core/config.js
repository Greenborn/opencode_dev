import { ErrorApi } from './errores.js'

const SECCIONES = ['marca', 'tema', 'region', 'modulos', 'venta', 'clientes', 'precios', 'envios']

/** Carga `GET /config`. Sin una configuración completa no se arranca: no se inventan valores. */
export async function cargarConfigTienda(http) {
  const config = await http.get('/config')
  const faltan = SECCIONES.filter((s) => config === null || typeof config !== 'object' || typeof config[s] !== 'object' || config[s] === null)
  if (faltan.length > 0) {
    throw new ErrorApi('CONFIG_INVALIDA', `La configuración de la tienda está incompleta (${faltan.join(', ')})`)
  }
  return config
}
