// Geometría del atlas: grilla de tiles por página y empaquetado de sprites. Puro, sin DOM.
import { ID_MAXIMO } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

const PAGINAS_MAXIMAS = 256;

export const fallar = (mensaje, codigo = 'OPCION_INVALIDA') => { throw new ErrorMapaTiles(codigo, mensaje); };
const noEntra = mensaje => fallar(mensaje, 'ATLAS_NO_ENTRA');

/** Completa las medidas derivadas (páginas y memoria) de una grilla. `extra`: páginas de sprites. */
export function cerrarPlan(pasoX, pasoY, bitsColumnas, bitsFilas, cantidad, nivelesMip, extra = 0) {
  const paginas = Math.ceil(cantidad / (1 << (bitsColumnas + bitsFilas))) + extra;
  if (paginas > PAGINAS_MAXIMAS) noEntra(`${paginas} páginas; máximo ${PAGINAS_MAXIMAS}`);
  const anchoPagina = pasoX << bitsColumnas, altoPagina = pasoY << bitsFilas;
  const base = anchoPagina * altoPagina * 4 * paginas;
  return { pasoX, pasoY, bitsColumnas, bitsFilas, paginas, anchoPagina, altoPagina, nivelesMip,
    bytesGpu: nivelesMip > 0 ? Math.ceil(base * 4 / 3) : base };
}

/**
 * Calcula la grilla del atlas en páginas. Puro, sin DOM. Algoritmo en PLAN_MAPA_TILES.md, tarea T04.
 * @returns {{pasoX:number,pasoY:number,bitsColumnas:number,bitsFilas:number,paginas:number,anchoPagina:number,altoPagina:number,nivelesMip:number,bytesGpu:number}}
 */
export function planificarAtlas({ anchoTile, altoTile, cantidad, ladoMaximo = 2048, nivelesMip = 0 }) {
  const medidas = [anchoTile, altoTile, cantidad, ladoMaximo, nivelesMip + 1];
  if (!medidas.every(v => Number.isInteger(v) && v > 0) || nivelesMip > 4) fallar(`plan inválido (${[anchoTile, altoTile, cantidad, ladoMaximo, nivelesMip]})`);
  if (cantidad > ID_MAXIMO) fallar(`${cantidad} tiles superan ${ID_MAXIMO}: usar compactarModelo`, 'ATLAS_DEMASIADOS_TILES');
  const multiplo = 1 << nivelesMip;
  const pasoX = Math.ceil(anchoTile / multiplo) * multiplo, pasoY = Math.ceil(altoTile / multiplo) * multiplo;
  if (pasoX > ladoMaximo || pasoY > ladoMaximo) noEntra(`tile de ${anchoTile}x${altoTile} en página de ${ladoMaximo}`);
  let columnas = 0, filas = 0;
  while (pasoX * 2 ** (columnas + 1) <= ladoMaximo) columnas++;
  while (pasoY * 2 ** (filas + 1) <= ladoMaximo) filas++;
  // Mientras la mitad alcance, se parte el lado más largo (ante empate, las filas): queda casi cuadrada.
  while (columnas + filas > 0 && 2 ** (columnas + filas - 1) >= cantidad) {
    if (filas > 0 && (columnas === 0 || pasoY * 2 ** filas >= pasoX * 2 ** columnas)) filas--;
    else columnas--;
  }
  return cerrarPlan(pasoX, pasoY, columnas, filas, cantidad, nivelesMip);
}

/** Escribe en `salida` la posición del tile `id` (desde 1): x, y en px de la página y número de página. */
export function ubicarTile(plan, id, salida) {
  const n = id - 1;
  salida[0] = (n & ((1 << plan.bitsColumnas) - 1)) * plan.pasoX;
  salida[1] = ((n >> plan.bitsColumnas) & ((1 << plan.bitsFilas) - 1)) * plan.pasoY;
  salida[2] = n >> (plan.bitsColumnas + plan.bitsFilas);
}

/**
 * Empaqueta rectángulos por estantes, del más alto al más bajo, alineados a `multiplo` y separados por `multiplo`.
 * @param {Array<{ancho:number,alto:number}>} rects
 * @returns {{posiciones:Array<{x:number,y:number,pagina:number}>, paginas:number}} posiciones en el orden de `rects`
 */
export function empaquetarEstantes(rects, anchoPagina, altoPagina, multiplo) {
  const siguiente = fin => Math.ceil((fin + multiplo) / multiplo) * multiplo;
  const orden = rects.map((_, i) => i).sort((a, b) => rects[b].alto - rects[a].alto || rects[b].ancho - rects[a].ancho);
  const posiciones = new Array(rects.length);
  let x = 0, y = 0, estante = 0, pagina = 0;
  for (const i of orden) {
    const { ancho, alto } = rects[i];
    if (ancho > anchoPagina || alto > altoPagina) noEntra(`sprite ${i} de ${ancho}x${alto} en página de ${anchoPagina}x${altoPagina}`);
    if (x + ancho > anchoPagina) { x = 0; y = siguiente(y + estante); estante = 0; }
    if (y + alto > altoPagina) { x = 0; y = 0; estante = 0; pagina++; }
    posiciones[i] = { x, y, pagina };
    x = siguiente(x + ancho);
    estante = Math.max(estante, alto);
  }
  return { posiciones, paginas: rects.length ? pagina + 1 : 0 };
}
