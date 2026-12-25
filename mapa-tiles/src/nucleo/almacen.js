// Almacén de chunks: arenas Uint16Array, metadatos SoA y tabla hash abierta. Interno (no se exporta).
// Layout de memoria en PLAN_MAPA_TILES.md, sección 5.2.
import { noImplementado } from './errores.js';

/** @returns {Object} { cx, cy, capa, version, llenas, banderas, paginas, buscar, crear, liberar, desplazamiento, cantidad, bytes } */
export function crearAlmacen({ chunksIniciales }) {
  noImplementado('crearAlmacen', 'T01');
}
