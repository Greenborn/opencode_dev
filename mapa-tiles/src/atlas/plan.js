import { noImplementado } from '../nucleo/errores.js';

/**
 * Calcula la grilla del atlas en páginas. Puro, sin DOM. Algoritmo en PLAN_MAPA_TILES.md, tarea T04.
 * @returns {{pasoX:number,pasoY:number,bitsColumnas:number,bitsFilas:number,paginas:number,anchoPagina:number,altoPagina:number,nivelesMip:number,bytesGpu:number}}
 */
export function planificarAtlas({ anchoTile, altoTile, cantidad, ladoMaximo = 2048, nivelesMip = 0 }) {
  noImplementado('planificarAtlas', 'T04');
}
