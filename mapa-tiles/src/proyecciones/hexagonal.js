import { ErrorMapaTiles } from '../nucleo/errores.js';

/**
 * Hexagonal. eje 'y': punta arriba, se desplazan filas; eje 'x': lado plano arriba, se desplazan columnas.
 * Con lado 0 es la isométrica escalonada: 4 vecinos y topología 'esc*'.
 * @param {Object} opciones
 * @param {number} opciones.anchoTile
 * @param {number} opciones.altoTile
 * @param {number} opciones.lado  largo del lado recto en px (hexsidelength de Tiled)
 * @param {'x'|'y'} [opciones.eje]
 * @param {'par'|'impar'} [opciones.indice]  filas o columnas desplazadas
 */
export function hexagonal({ anchoTile, altoTile, lado, eje = 'y', indice = 'impar' }) {
  if (!(Number.isFinite(anchoTile) && anchoTile > 0)) throw new ErrorMapaTiles('OPCION_INVALIDA', `anchoTile tiene que ser un número positivo: ${anchoTile}`);
  if (!(Number.isFinite(altoTile) && altoTile > 0)) throw new ErrorMapaTiles('OPCION_INVALIDA', `altoTile tiene que ser un número positivo: ${altoTile}`);
  if (eje !== 'x' && eje !== 'y') throw new ErrorMapaTiles('OPCION_INVALIDA', `eje tiene que ser 'x' o 'y': ${eje}`);
  if (indice !== 'par' && indice !== 'impar') throw new ErrorMapaTiles('OPCION_INVALIDA', `indice tiene que ser 'par' o 'impar': ${indice}`);
  const tope = eje === 'y' ? altoTile : anchoTile;
  if (!(Number.isFinite(lado) && lado >= 0 && lado < tope)) throw new ErrorMapaTiles('OPCION_INVALIDA', `lado tiene que estar entre 0 y ${tope} sin incluirlo: ${lado}`);

  const w = anchoTile, h = altoTile, enY = eje === 'y', escalonada = lado === 0;
  const par = indice === 'impar' ? 1 : 0;        // paridad de las filas o columnas desplazadas
  const signo = par === 1 ? -1 : 1;
  const A = enY ? w : w + lado;
  const B = enY ? w / 2 : (w + lado) / 2;        // en el eje x es también el paso entre columnas
  const C = enY ? (h + lado) / 2 : h / 2;

  // ----- eje y -----
  function tileAMundoY(tx, ty, salida) { salida[0] = tx * w + ((ty & 1) === par ? B : 0); salida[1] = ty * C; }
  function centroTileY(tx, ty, salida) { salida[0] = tx * w + ((ty & 1) === par ? B : 0) + w / 2; salida[1] = ty * C + h / 2; }
  function mundoATileY(x, y, salida) {
    const punta = (h - lado) / 2;
    let r = Math.floor(y / C), xs = x - ((r & 1) === par ? w / 2 : 0), c = Math.floor(xs / w);
    if (y - r * C < punta * Math.abs(1 - 2 * (xs - c * w) / w)) {   // cae en la punta: es de la fila anterior
      r--; xs = x - ((r & 1) === par ? w / 2 : 0); c = Math.floor(xs / w);
    }
    salida[0] = c; salida[1] = r;
  }
  function rangoVisibleY(x0, y0, x1, y1, cajaX, cajaY, cajaAncho, cajaAlto, salida) {
    let f = Math.floor((y0 - cajaY - cajaAlto) / C);
    if ((f & 1) !== 1 - par) f--;                // el origen va en una fila no desplazada
    const c = Math.floor((x0 - cajaX - cajaAncho - B) / A);
    salida[0] = c; salida[1] = f;
    salida[2] = Math.max(0, Math.ceil((x1 - cajaX) / A) - c);
    salida[3] = Math.max(0, Math.ceil((y1 - cajaY) / C) - f);
  }
  function tileDeInstanciaY(ox, oy, c, f, salida) { salida[0] = ox + c; salida[1] = oy + f; }
  function limitesDeRangoY(rango, salida) {
    const vacio = rango[2] === 0 || rango[3] === 0;
    salida[0] = rango[0]; salida[1] = rango[1];
    salida[2] = vacio ? rango[0] - 1 : rango[0] + rango[2] - 1;
    salida[3] = vacio ? rango[1] - 1 : rango[1] + rango[3] - 1;
  }
  function cajaDeChunkY(cx, cy, salida) {
    salida[0] = cx * 32 * w; salida[1] = cy * 32 * C;
    salida[2] = (cx * 32 + 31) * w + B + w; salida[3] = (cy * 32 + 31) * C + h;
  }
  function vecinosHexY(tx, ty, salida) {
    const d = (ty & 1) === par ? 1 : 0;
    salida[0] = tx + d; salida[1] = ty - 1;          // NE
    salida[2] = tx + 1; salida[3] = ty;              // E
    salida[4] = tx + d; salida[5] = ty + 1;          // SE
    salida[6] = tx + d - 1; salida[7] = ty + 1;      // SO
    salida[8] = tx - 1; salida[9] = ty;              // O
    salida[10] = tx + d - 1; salida[11] = ty - 1;    // NO
    return 6;
  }
  function vecinosEscY(tx, ty, salida) {
    const d = (ty & 1) === par ? 1 : 0;
    salida[0] = tx + d; salida[1] = ty - 1;          // NE
    salida[2] = tx + d; salida[3] = ty + 1;          // SE
    salida[4] = tx + d - 1; salida[5] = ty + 1;      // SO
    salida[6] = tx + d - 1; salida[7] = ty - 1;      // NO
    return 4;
  }
  // Coordenadas cúbicas: q, r y -q - r.
  function distanciaHexY(ax, ay, bx, by) {
    const dq = (bx - ((by + signo * (by & 1)) >> 1)) - (ax - ((ay + signo * (ay & 1)) >> 1)), dr = by - ay;
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
  }
  // En medias celdas (dx, dy), la suma de diferencias sobre los ejes isométricos es max(|dx|, |dy|).
  function distanciaEscY(ax, ay, bx, by) {
    const dx = 2 * (bx - ax) + ((by & 1) === par ? 1 : 0) - ((ay & 1) === par ? 1 : 0);
    return Math.max(Math.abs(dx), Math.abs(by - ay));
  }

  // ----- eje x -----
  function tileAMundoX(tx, ty, salida) { salida[0] = tx * B; salida[1] = ty * h + ((tx & 1) === par ? h / 2 : 0); }
  function centroTileX(tx, ty, salida) { salida[0] = tx * B + w / 2; salida[1] = ty * h + ((tx & 1) === par ? h / 2 : 0) + h / 2; }
  function mundoATileX(x, y, salida) {
    const punta = (w - lado) / 2;
    let r = Math.floor(x / B), ys = y - ((r & 1) === par ? h / 2 : 0), c = Math.floor(ys / h);
    if (x - r * B < punta * Math.abs(1 - 2 * (ys - c * h) / h)) {   // cae en la punta: es de la columna anterior
      r--; ys = y - ((r & 1) === par ? h / 2 : 0); c = Math.floor(ys / h);
    }
    salida[0] = r; salida[1] = c;
  }
  function rangoVisibleX(x0, y0, x1, y1, cajaX, cajaY, cajaAncho, cajaAlto, salida) {
    let f = Math.floor((y0 - cajaY - cajaAlto) / C);
    if ((f & 1) !== 0) f--;
    const inicio = par === 0 ? B : 0;            // con índice par, la primera columna no desplazada es la impar
    const c = Math.floor((x0 - cajaX - cajaAncho - B - inicio) / A);
    const columnas = Math.ceil((x1 - cajaX - inicio) / A) - c, filas = Math.ceil((y1 - cajaY) / C) - f;
    salida[0] = 2 * c + (par === 0 ? 1 : 0); salida[1] = f >> 1;
    salida[2] = Math.max(0, columnas); salida[3] = Math.max(0, filas);
  }
  function tileDeInstanciaX(ox, oy, c, f, salida) { salida[0] = ox + 2 * c + (f & 1); salida[1] = oy + (f >> 1); }
  function limitesDeRangoX(rango, salida) {
    const ox = rango[0], oy = rango[1], columnas = rango[2], filas = rango[3];
    if (columnas === 0 || filas === 0) {
      salida[0] = ox; salida[1] = oy; salida[2] = ox - 1; salida[3] = oy - 1;
      return;
    }
    salida[0] = ox; salida[1] = oy;
    salida[2] = ox + 2 * (columnas - 1) + (filas > 1 ? 1 : 0);
    salida[3] = oy + ((filas - 1) >> 1);
  }
  function cajaDeChunkX(cx, cy, salida) {
    salida[0] = cx * 32 * B; salida[1] = cy * 32 * h;
    salida[2] = (cx * 32 + 31) * B + w; salida[3] = (cy * 32 + 31) * h + h / 2 + h;
  }
  function vecinosHexX(tx, ty, salida) {
    const d = (tx & 1) === par ? 1 : 0;
    salida[0] = tx; salida[1] = ty - 1;              // N
    salida[2] = tx + 1; salida[3] = ty + d - 1;      // NE
    salida[4] = tx + 1; salida[5] = ty + d;          // SE
    salida[6] = tx; salida[7] = ty + 1;              // S
    salida[8] = tx - 1; salida[9] = ty + d;          // SO
    salida[10] = tx - 1; salida[11] = ty + d - 1;    // NO
    return 6;
  }
  function vecinosEscX(tx, ty, salida) {
    const d = (tx & 1) === par ? 1 : 0;
    salida[0] = tx + 1; salida[1] = ty + d - 1;      // NE
    salida[2] = tx + 1; salida[3] = ty + d;          // SE
    salida[4] = tx - 1; salida[5] = ty + d;          // SO
    salida[6] = tx - 1; salida[7] = ty + d - 1;      // NO
    return 4;
  }
  function distanciaHexX(ax, ay, bx, by) {
    const dq = bx - ax, dr = (by - ((bx + signo * (bx & 1)) >> 1)) - (ay - ((ax + signo * (ax & 1)) >> 1));
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
  }
  function distanciaEscX(ax, ay, bx, by) {
    const dy = 2 * (by - ay) + ((bx & 1) === par ? 1 : 0) - ((ax & 1) === par ? 1 : 0);
    return Math.max(Math.abs(bx - ax), Math.abs(dy));
  }

  return {
    nombre: 'hexagonal', recorrido: enY ? 0 : 2, A, B, C, anchoTile: w, altoTile: h,
    afin: false, matrizInversa: null,
    tileAMundo: enY ? tileAMundoY : tileAMundoX,
    centroTile: enY ? centroTileY : centroTileX,
    mundoATile: enY ? mundoATileY : mundoATileX,
    rangoVisible: enY ? rangoVisibleY : rangoVisibleX,
    tileDeInstancia: enY ? tileDeInstanciaY : tileDeInstanciaX,
    limitesDeRango: enY ? limitesDeRangoY : limitesDeRangoX,
    cajaDeChunk: enY ? cajaDeChunkY : cajaDeChunkX,
    vecinos: escalonada ? (enY ? vecinosEscY : vecinosEscX) : (enY ? vecinosHexY : vecinosHexX),
    distancia: escalonada ? (enY ? distanciaEscY : distanciaEscX) : (enY ? distanciaHexY : distanciaHexX),
    topologia: `${escalonada ? 'esc' : 'hex'}${enY ? 'Y' : 'X'}-${indice}`,
  };
}

/** Isométrica escalonada (staggered): es la hexagonal con lado 0. */
export function isometricaEscalonada({ anchoTile, altoTile, eje = 'y', indice = 'impar' }) {
  const proyeccion = hexagonal({ anchoTile, altoTile, lado: 0, eje, indice });
  proyeccion.nombre = 'isometricaEscalonada';
  return proyeccion;
}
