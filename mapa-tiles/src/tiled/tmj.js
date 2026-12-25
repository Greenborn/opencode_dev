import { noImplementado } from '../nucleo/errores.js';

/**
 * @param {string|Object} datos  texto o JSON ya leído
 * @param {{resolver?:(ruta:string)=>Promise<string|Object>}} [opciones]  para los tilesets externos
 * @returns {Promise<Object>} ModeloMapa (5.8), con `avisos` por cada característica ignorada
 */
export async function importarTMJ(datos, { resolver } = {}) {
  noImplementado('importarTMJ', 'T11');
}
