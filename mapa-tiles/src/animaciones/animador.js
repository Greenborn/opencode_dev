import { noImplementado } from '../nucleo/errores.js';

/**
 * Tabla id -> id visible que lee el shader: animar un tile no toca los chunks. Contrato en PLAN_MAPA_TILES.md, tarea T05.
 * @returns {{tabla:Uint16Array, version:number, filaDesde:number, filaHasta:number, actualizar:(ms:number)=>boolean, proximoCambio:number}}
 */
export function crearAnimador({ atlas }) {
  noImplementado('crearAnimador', 'T05');
}
