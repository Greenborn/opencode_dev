import { noImplementado } from '../nucleo/errores.js';

/**
 * Hexagonal. eje 'y': punta arriba, se desplazan filas; eje 'x': lado plano arriba, se desplazan columnas.
 * @param {Object} opciones
 * @param {number} opciones.anchoTile
 * @param {number} opciones.altoTile
 * @param {number} opciones.lado  largo del lado recto en px (hexsidelength de Tiled)
 * @param {'x'|'y'} [opciones.eje]
 * @param {'par'|'impar'} [opciones.indice]  filas o columnas desplazadas
 */
export function hexagonal({ anchoTile, altoTile, lado, eje = 'y', indice = 'impar' }) {
  noImplementado('hexagonal', 'T02');
}

/** Isométrica escalonada (staggered): es la hexagonal con lado 0. */
export function isometricaEscalonada({ anchoTile, altoTile, eje = 'y', indice = 'impar' }) {
  noImplementado('isometricaEscalonada', 'T02');
}
