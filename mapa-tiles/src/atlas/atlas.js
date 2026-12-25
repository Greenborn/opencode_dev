import { noImplementado } from '../nucleo/errores.js';

/**
 * Descarga, decodifica y reempaqueta uno o más tilesets en un solo atlas.
 * @param {Object} opciones
 * @param {Array<{origen:string|Blob|ImageBitmap|HTMLCanvasElement|OffscreenCanvas, anchoTile:number, altoTile:number, margen?:number, espaciado?:number, cantidad?:number}>} opciones.fuentes
 * @param {Array<{origen:string|Blob|ImageBitmap|HTMLCanvasElement|OffscreenCanvas, marcos:Array<{x:number,y:number,ancho:number,alto:number,anclaX?:number,anclaY?:number}>}>} [opciones.sprites]
 * @param {'cercano'|'lineal'} [opciones.filtro]
 * @param {number} [opciones.nivelesMip]  0 a 4
 * @param {number} [opciones.anclaX]  px desde la celda hasta la imagen
 * @param {number|null} [opciones.anclaY]  null = apoya la base de la imagen en la base de la celda
 * @param {Array<{id:number, cuadros:Array<{id:number, ms:number}>}>} [opciones.animaciones]
 * @param {AbortSignal} [opciones.senal]
 * @returns {Promise<Object>} Atlas (PLAN_MAPA_TILES.md, sección 5.6)
 */
export async function cargarAtlas({ fuentes, sprites = [], filtro = 'cercano', nivelesMip = 0, anclaX = 0, anclaY = null, animaciones = [], ladoMaximo = 2048, senal }) {
  noImplementado('cargarAtlas', 'T04');
}

/** Atlas a partir de un plan y páginas ya compuestas (canvas o ImageBitmap). Síncrono: útil para atlas procedurales. */
export function crearAtlas({ plan, paginas, cantidad, anchoTile, altoTile, filtro = 'cercano', anclaX = 0, anclaY = null, animaciones = [], opacos = null, marcos = null, recomponer = null }) {
  noImplementado('crearAtlas', 'T04');
}
