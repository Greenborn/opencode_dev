// Tablas de autotiling. Convención de bits en PLAN_MAPA_TILES.md, tarea T08.
import { noImplementado } from '../nucleo/errores.js';

/** Las 47 máscaras canónicas de 8 vecinos, en orden ascendente. Bits: N 1, NE 2, E 4, SE 8, S 16, SO 32, O 64, NO 128. */
export const BLOB_47 = /* @__PURE__ */ (() => {
  const lista = [];
  for (let m = 0; m < 256; m++) {
    const n = m & 1, e = m & 4, s = m & 16, o = m & 64;
    // Una esquina solo cuenta si sus dos lados están presentes.
    if ((m & 2 && !(n && e)) || (m & 8 && !(e && s)) || (m & 32 && !(s && o)) || (m & 128 && !(o && n))) continue;
    lista.push(m);
  }
  return Uint8Array.from(lista);
})();

/** Máscara de vecinos del mismo terreno. `modo`: 8, 4 (N 1, E 2, S 4, O 8) o 6 (hexagonal). */
export function mascaraVecinos(mapa, capa, tx, ty, pertenece, modo) {
  noImplementado('mascaraVecinos', 'T08');
}
/** @param {{terreno:number, primerId?:number, ids?:ArrayLike<number>, variantes?:Object}} opciones */
export function reglasBlob47({ terreno, primerId, ids, variantes }) {
  noImplementado('reglasBlob47', 'T08');
}
export function reglasAristas16({ terreno, primerId, ids, variantes }) {
  noImplementado('reglasAristas16', 'T08');
}
/** Dual-grid: el tile de destino depende de las 4 celdas de terreno que tocan su esquina. */
export function reglasEsquinas16({ terreno, primerId, ids, variantes }) {
  noImplementado('reglasEsquinas16', 'T08');
}
export function reglasHex64({ terreno, primerId, ids, variantes }) {
  noImplementado('reglasHex64', 'T08');
}
