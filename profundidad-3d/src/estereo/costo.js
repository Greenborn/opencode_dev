// Volumen de costo. Archivo interno de la tarea T06 de PLAN_PROFUNDIDAD_3D.md.
import { COSTO_MAXIMO } from './census.js';

/**
 * Distancia de Hamming entre los descriptores. Índice (y * W + x) * D + d, con disparidad dispMin + d.
 * Vale COSTO_MAXIMO (sin información) si x - disparidad cae fuera de la imagen o si alguno de los dos píxeles es
 * inválido según las máscaras.
 * @returns {Uint8Array} de W * H * D
 */
export function calcularCosto(ci, cd, W, H, dispMin, D, validaI, validaD) {
  const C = new Uint8Array(W * H * D).fill(COSTO_MAXIMO);
  const bi = ci.bajo, ai = ci.alto, bd = cd.bajo, ad = cd.alto;
  const mi = validaI === null ? null : validaI.datos, md = validaD === null ? null : validaD.datos;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (mi !== null && mi[i] === 0) continue;
      const a = bi[i], b = ai[i], o = i * D;
      // xd = x - dispMin - d debe quedar en [0, W - 1].
      const desde = Math.max(0, x - dispMin - (W - 1));
      const hasta = Math.min(D - 1, x - dispMin);
      let j = i - dispMin - desde;
      for (let d = desde; d <= hasta; d++, j--) {
        if (md !== null && md[j] === 0) continue;
        let u = a ^ bd[j], v = b ^ ad[j];
        u -= (u >>> 1) & 0x55555555;
        v -= (v >>> 1) & 0x55555555;
        u = (u & 0x33333333) + ((u >>> 2) & 0x33333333);
        v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
        // Cada nibble de u y v vale a lo sumo 4: se pueden sumar antes de plegar a bytes.
        const s = u + v;
        C[o + d] = Math.imul((s & 0x0f0f0f0f) + ((s >>> 4) & 0x0f0f0f0f), 0x01010101) >>> 24;
      }
    }
  }
  return C;
}
