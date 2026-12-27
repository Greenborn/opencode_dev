// Operaciones con homografías. Tarea T05 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';

function exigirHomografia(H) {
  if (H === null || typeof H !== 'object' || H.length !== 9) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'se espera una homografía de 9 valores', { clave: 'H' });
  }
}

/**
 * Escribe el resultado en salida[0] y salida[1].
 * @param {import('../nucleo/mapas.js').Homografia} H
 * @param {number} x
 * @param {number} y
 * @param {Float64Array|number[]} salida
 */
export function aplicarHomografia(H, x, y, salida) {
  const w = H[6] * x + H[7] * y + H[8];
  salida[0] = (H[0] * x + H[1] * y + H[2]) / w;
  salida[1] = (H[3] * x + H[4] * y + H[5]) / w;
}

/**
 * Inversa exacta, sin normalizar: conserva el signo del tercer componente, que `rectificar` usa para descartar
 * lo que quedaría detrás de la cámara.
 * @param {import('../nucleo/mapas.js').Homografia} H
 * @returns {import('../nucleo/mapas.js').Homografia}
 * @throws OPCION_INVALIDA si no tiene inversa
 */
export function invertirHomografia(H) {
  exigirHomografia(H);
  const [a, b, c, d, e, f, g, h, i] = H;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || det === 0) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'la homografía no tiene inversa', { clave: 'H' });
  }
  return Float64Array.of(A / det, (c * h - b * i) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, (c * d - a * f) / det,
    C / det, (b * g - a * h) / det, (a * e - b * d) / det);
}

/**
 * Para la misma imagen a escala s, con x' = (x + 0,5)·s - 0,5.
 * @param {import('../nucleo/mapas.js').Homografia} H
 * @param {number} s mayor que 0
 * @returns {import('../nucleo/mapas.js').Homografia}
 * @throws OPCION_INVALIDA si la escala no es un número positivo
 */
export function escalarHomografia(H, s) {
  exigirHomografia(H);
  if (!Number.isFinite(s) || s <= 0) throw new ErrorProfundidad('OPCION_INVALIDA', `escala inválida: ${s}`, { clave: 's' });
  const o = (s - 1) / 2, R = new Float64Array(9);
  // S · H · S⁻¹, con S = [s 0 o; 0 s o; 0 0 1]. Primero H · S⁻¹ y después S por la izquierda.
  for (let i = 0; i < 3; i++) {
    R[3 * i] = H[3 * i] / s;
    R[3 * i + 1] = H[3 * i + 1] / s;
    R[3 * i + 2] = H[3 * i + 2] - (H[3 * i] + H[3 * i + 1]) * o / s;
  }
  for (let j = 0; j < 3; j++) {
    R[j] = s * R[j] + o * R[6 + j];
    R[3 + j] = s * R[3 + j] + o * R[6 + j];
  }
  return R;
}
