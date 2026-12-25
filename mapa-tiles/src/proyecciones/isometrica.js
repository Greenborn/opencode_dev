import { ErrorMapaTiles } from '../nucleo/errores.js';

/**
 * Isométrica en rombo. El vértice superior del rombo (0, 0) es el origen del mundo.
 * @param {{anchoTile:number, altoTile:number}} opciones  tamaño de la caja del rombo en px de mundo
 */
export function isometrica({ anchoTile, altoTile }) {
  if (!(Number.isFinite(anchoTile) && anchoTile > 0)) throw new ErrorMapaTiles('OPCION_INVALIDA', `anchoTile tiene que ser un número positivo: ${anchoTile}`);
  if (!(Number.isFinite(altoTile) && altoTile > 0)) throw new ErrorMapaTiles('OPCION_INVALIDA', `altoTile tiene que ser un número positivo: ${altoTile}`);
  const w = anchoTile, h = altoTile, mw = w / 2, mh = h / 2;

  function tileAMundo(tx, ty, salida) { salida[0] = (tx - ty - 1) * mw; salida[1] = (tx + ty) * mh; }
  function centroTile(tx, ty, salida) { salida[0] = (tx - ty) * mw; salida[1] = (tx + ty + 1) * mh; }
  function mundoATile(x, y, salida) {
    salida[0] = Math.floor(y / h + x / w);
    salida[1] = Math.floor(y / h - x / w);
  }

  function rangoVisible(x0, y0, x1, y1, cajaX, cajaY, cajaAncho, cajaAlto, salida) {
    let f = Math.floor((y0 - cajaY - cajaAlto) / mh);
    if ((f & 1) !== 0) f--;                     // el origen va en una fila no desplazada
    const c = Math.floor((x0 - cajaX - cajaAncho) / w);   // la media celda de B se anula con la de la primera caja
    const columnas = Math.ceil((x1 - cajaX + mw) / w) - c, filas = Math.ceil((y1 - cajaY) / mh) - f;
    salida[0] = f / 2 + c; salida[1] = f / 2 - c;
    salida[2] = Math.max(0, columnas); salida[3] = Math.max(0, filas);
  }

  function tileDeInstancia(ox, oy, c, f, salida) {
    salida[0] = ox + c + ((f + 1) >> 1);
    salida[1] = oy - c + (f >> 1);
  }

  // Un rango sin instancias deja tx1 < tx0 y ty1 < ty0.
  function limitesDeRango(rango, salida) {
    const ox = rango[0], oy = rango[1], columnas = rango[2], filas = rango[3];
    if (columnas === 0 || filas === 0) {
      salida[0] = ox; salida[1] = oy; salida[2] = ox - 1; salida[3] = oy - 1;
      return;
    }
    salida[0] = ox;
    salida[1] = oy - (columnas - 1);
    salida[2] = ox + columnas - 1 + (filas >> 1);
    salida[3] = oy + ((filas - 1) >> 1);
  }

  function cajaDeChunk(cx, cy, salida) {
    const tx = cx * 32, ty = cy * 32;
    salida[0] = (tx - ty - 32) * mw; salida[1] = (tx + ty) * mh;
    salida[2] = (tx - ty + 32) * mw; salida[3] = (tx + ty + 64) * mh;
  }

  // El orden es el de pantalla: N es (-1, -1) en tiles.
  function vecinos(tx, ty, salida) {
    salida[0] = tx - 1; salida[1] = ty - 1;      // N
    salida[2] = tx; salida[3] = ty - 1;          // NE
    salida[4] = tx + 1; salida[5] = ty - 1;      // E
    salida[6] = tx + 1; salida[7] = ty;          // SE
    salida[8] = tx + 1; salida[9] = ty + 1;      // S
    salida[10] = tx; salida[11] = ty + 1;        // SO
    salida[12] = tx - 1; salida[13] = ty + 1;    // O
    salida[14] = tx - 1; salida[15] = ty;        // NO
    return 8;
  }

  function distancia(ax, ay, bx, by) { return Math.max(Math.abs(bx - ax), Math.abs(by - ay)); }

  return {
    nombre: 'isometrica', recorrido: 1, A: w, B: mw, C: mh, anchoTile: w, altoTile: h,
    afin: true, matrizInversa: Float64Array.of(1 / w, 1 / h, -1 / w, 1 / h),
    tileAMundo, centroTile, mundoATile, rangoVisible, tileDeInstancia, limitesDeRango, cajaDeChunk, vecinos, distancia,
    topologia: 'recta8',
  };
}
