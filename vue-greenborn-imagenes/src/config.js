import { ANCHOS_PANTALLA } from './logica.js'
import { crearPortero } from './portero.js'

export const CLAVE_CONFIG = Symbol('gb-imagenes')

/**
 * @param {object} opciones
 * @param {string} opciones.base URL donde el backend montó el router.
 * @param {number[]} [opciones.anchos] Los mismos del backend, si no usa los de fábrica.
 * @param {object} [opciones.sso] Instancia de vue-greenborn-sso-front. Solo para imágenes restringidas.
 */
export function crearConfig({ base, anchos = ANCHOS_PANTALLA, sso = null } = {}) {
  if (typeof base !== 'string' || !base) {
    throw new Error('[vue-greenborn-imagenes] "base" es obligatoria: la URL donde está montado el router')
  }
  if (!Array.isArray(anchos) || anchos.length === 0) {
    throw new Error('[vue-greenborn-imagenes] "anchos" debe tener al menos un ancho')
  }
  if (sso !== null && typeof sso.getToken !== 'function') {
    throw new Error('[vue-greenborn-imagenes] "sso" debe exponer getToken()')
  }
  return { base, anchos: [...anchos].sort((a, b) => a - b), sso, pedir: crearPortero() }
}
