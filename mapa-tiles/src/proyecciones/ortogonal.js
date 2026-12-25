import { ErrorMapaTiles } from '../nucleo/errores.js';

/**
 * Cuadrícula recta: cenital y plataformas. El contrato común de las proyecciones está en PLAN_MAPA_TILES.md, sección 5.4.
 * @param {{anchoTile:number, altoTile:number}} opciones  tamaño de la celda en px de mundo
 */
export function ortogonal({ anchoTile, altoTile }) {
  if (!(Number.isFinite(anchoTile) && anchoTile > 0)) throw new ErrorMapaTiles('OPCION_INVALIDA', `anchoTile tiene que ser un número positivo: ${anchoTile}`);
  if (!(Number.isFinite(altoTile) && altoTile > 0)) throw new ErrorMapaTiles('OPCION_INVALIDA', `altoTile tiene que ser un número positivo: ${altoTile}`);
  const w = anchoTile, h = altoTile;

  function tileAMundo(tx, ty, salida) { salida[0] = tx * w; salida[1] = ty * h; }
  function centroTile(tx, ty, salida) { salida[0] = tx * w + w / 2; salida[1] = ty * h + h / 2; }
  function mundoATile(x, y, salida) { salida[0] = Math.floor(x / w); salida[1] = Math.floor(y / h); }

  function rangoVisible(x0, y0, x1, y1, cajaX, cajaY, cajaAncho, cajaAlto, salida) {
    const f = Math.floor((y0 - cajaY - cajaAlto) / h);
    const c = Math.floor((x0 - cajaX - cajaAncho) / w);
    salida[0] = c; salida[1] = f;
    salida[2] = Math.max(0, Math.ceil((x1 - cajaX) / w) - c);
    salida[3] = Math.max(0, Math.ceil((y1 - cajaY) / h) - f);
  }

  function tileDeInstancia(ox, oy, c, f, salida) { salida[0] = ox + c; salida[1] = oy + f; }

  // Un rango sin instancias deja tx1 < tx0 y ty1 < ty0.
  function limitesDeRango(rango, salida) {
    const vacio = rango[2] === 0 || rango[3] === 0;
    salida[0] = rango[0]; salida[1] = rango[1];
    salida[2] = vacio ? rango[0] - 1 : rango[0] + rango[2] - 1;
    salida[3] = vacio ? rango[1] - 1 : rango[1] + rango[3] - 1;
  }

  function cajaDeChunk(cx, cy, salida) {
    salida[0] = cx * 32 * w; salida[1] = cy * 32 * h;
    salida[2] = (cx + 1) * 32 * w; salida[3] = (cy + 1) * 32 * h;
  }

  function vecinos(tx, ty, salida) {
    salida[0] = tx; salida[1] = ty - 1;          // N
    salida[2] = tx + 1; salida[3] = ty - 1;      // NE
    salida[4] = tx + 1; salida[5] = ty;          // E
    salida[6] = tx + 1; salida[7] = ty + 1;      // SE
    salida[8] = tx; salida[9] = ty + 1;          // S
    salida[10] = tx - 1; salida[11] = ty + 1;    // SO
    salida[12] = tx - 1; salida[13] = ty;        // O
    salida[14] = tx - 1; salida[15] = ty - 1;    // NO
    return 8;
  }

  function distancia(ax, ay, bx, by) { return Math.max(Math.abs(bx - ax), Math.abs(by - ay)); }

  return {
    nombre: 'ortogonal', recorrido: 0, A: w, B: 0, C: h, anchoTile: w, altoTile: h,
    afin: true, matrizInversa: Float64Array.of(1 / w, 0, 0, 1 / h),
    tileAMundo, centroTile, mundoATile, rangoVisible, tileDeInstancia, limitesDeRango, cajaDeChunk, vecinos, distancia,
    topologia: 'recta8',
  };
}
