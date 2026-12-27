// Emparejado de descriptores. Tarea T04 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { detectarEsquinas } from './esquinas.js';
import { describir } from './descriptores.js';

function contarBits(v) {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/**
 * Esquinas, descriptores y emparejado por distancia de Hamming, con prueba de razón y verificación cruzada.
 * @param {import('../nucleo/mapas.js').ImagenGris} gi izquierda
 * @param {import('../nucleo/mapas.js').ImagenGris} gd derecha
 * @param {Object} [opciones]
 * @param {number} [opciones.puntosMaximos] esquinas por imagen
 * @param {number} [opciones.distanciaMaxima] bits distintos admitidos
 * @param {number} [opciones.razon] la mejor distancia debe ser menor que razon por la segunda
 * @returns {import('../nucleo/mapas.js').Pares}
 */
export function emparejar(gi, gd, { puntosMaximos = 1500, distanciaMaxima = 64, razon = 0.85 } = {}) {
  if (!(distanciaMaxima >= 0)) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'distanciaMaxima debe ser no negativa', { clave: 'distanciaMaxima' });
  }
  if (!(razon > 0 && razon <= 1)) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'razon debe estar en (0, 1]', { clave: 'razon' });
  }
  const ei = detectarEsquinas(gi, { maximo: puntosMaximos });
  const ed = detectarEsquinas(gd, { maximo: puntosMaximos });
  const di = describir(gi, ei), dd = describir(gd, ed);
  const n = ei.cantidad, m = ed.cantidad;
  const mejor = new Int32Array(n).fill(-1);
  const primera = new Int32Array(n).fill(257), segunda = new Int32Array(n).fill(257);
  const inverso = new Int32Array(m).fill(-1), distanciaInversa = new Int32Array(m).fill(257);
  for (let i = 0; i < n; i++) {
    const a = 8 * i;
    for (let j = 0; j < m; j++) {
      const b = 8 * j;
      const h = contarBits(di[a] ^ dd[b]) + contarBits(di[a + 1] ^ dd[b + 1])
        + contarBits(di[a + 2] ^ dd[b + 2]) + contarBits(di[a + 3] ^ dd[b + 3])
        + contarBits(di[a + 4] ^ dd[b + 4]) + contarBits(di[a + 5] ^ dd[b + 5])
        + contarBits(di[a + 6] ^ dd[b + 6]) + contarBits(di[a + 7] ^ dd[b + 7]);
      if (h < primera[i]) {
        segunda[i] = primera[i];
        primera[i] = h;
        mejor[i] = j;
      } else if (h < segunda[i]) segunda[i] = h;
      if (h < distanciaInversa[j]) {
        distanciaInversa[j] = h;
        inverso[j] = i;
      }
    }
  }
  const pares = new Float64Array(4 * n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const j = mejor[i];
    if (j < 0 || primera[i] > distanciaMaxima || primera[i] >= razon * segunda[i] || inverso[j] !== i) continue;
    pares[k] = ei.x[i];
    pares[k + 1] = ei.y[i];
    pares[k + 2] = ed.x[j];
    pares[k + 3] = ed.y[j];
    k += 4;
  }
  return pares.slice(0, k);
}
