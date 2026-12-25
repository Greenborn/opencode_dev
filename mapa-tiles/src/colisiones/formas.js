import { noImplementado } from '../nucleo/errores.js';

/** Tipos de forma por tile. PENDIENTE usa alturas izquierda y derecha en 1/255 del alto del tile. */
export const FORMA = Object.freeze({ VACIA: 0, SOLIDA: 1, UN_SENTIDO: 2, PENDIENTE: 3, SENSOR: 4 });

/** Tabla id -> forma, en TypedArrays de 8192 entradas. @returns {{tipo:Uint8Array, izquierda:Uint8Array, derecha:Uint8Array, categoria:Uint8Array, fijar:Function}} */
export function crearFormas() {
  noImplementado('crearFormas', 'T09');
}
