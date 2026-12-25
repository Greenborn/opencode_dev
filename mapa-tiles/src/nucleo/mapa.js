// Mapa: proyección + capas + almacén de chunks. Contrato en PLAN_MAPA_TILES.md, sección 5.3.
import { noImplementado } from './errores.js';

/**
 * @param {Object} opciones
 * @param {Object} opciones.proyeccion  objeto de `@greenborn/mapa-tiles/proyecciones`
 * @param {{x:number,y:number,ancho:number,alto:number}|null} [opciones.limites]  en tiles; null = infinito
 * @param {number} [opciones.chunksIniciales]  capacidad inicial del almacén (crece por duplicación)
 * @returns {Object} Mapa: { proyeccion, limites, capas, almacen, agregarCapa, capa, obtenerCelda, fijarCelda,
 *   rellenar, leerRect, escribirRect, fijarChunk, quitarChunk, indiceChunk, bytes }
 */
export function crearMapa({ proyeccion, limites = null, chunksIniciales = 64 }) {
  noImplementado('crearMapa', 'T01');
}
