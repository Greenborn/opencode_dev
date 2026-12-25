import { noImplementado } from '../nucleo/errores.js';

/**
 * Carga los chunks cercanos a la cámara y descarta los lejanos (LRU).
 * @param {Object} opciones
 * @param {(cx:number, cy:number, senal:AbortSignal)=>Promise<Array<Uint16Array|null>>} opciones.cargar  un arreglo por capa de `capas`
 * @returns {{actualizar:Function, precargar:Function, estado:Object, destruir:Function}}
 */
export function crearGestorChunks({ mapa, camara, capas, cargar, margen = 1, maximoChunks = 512, concurrencia = 4, alErrar }) {
  noImplementado('crearGestorChunks', 'T20');
}
