// RANSAC del modelo lineal. Archivo interno de la tarea T05 de PLAN_PROFUNDIDAD_3D.md.
import { resolverEnSitio } from './resolver.js';

/** Generador determinista (mulberry32): números en [0, 1). */
function crearAzar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Descarta emparejados falsos con el modelo `Yi - Yd = p0 + p1·Xi + p2·Xd + p3·Yd/ancho`, donde X = (x - cx)/ancho
 * e Y = y - cy. No considera muestras con giro mayor que unos 27° ni con escala mayor que 30 %.
 * @param {import('../nucleo/mapas.js').Pares} pares
 * @returns {import('../nucleo/mapas.js').Pares} los que cumplen el mejor modelo; vacío si no hubo ninguno
 */
export function filtrarConRansac(pares, { ancho, cx, cy, umbral, iteraciones, semilla }) {
  const n = Math.floor(pares.length / 4);
  if (n < 4) return new Float64Array(0);
  const azar = crearAzar(semilla), limiteGiro = 0.5 * ancho, limiteEscala = 0.3 * ancho;
  const Xi = new Float64Array(n), Xd = new Float64Array(n), V = new Float64Array(n), dif = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    Xi[i] = (pares[4 * i] - cx) / ancho;
    Xd[i] = (pares[4 * i + 2] - cx) / ancho;
    V[i] = (pares[4 * i + 3] - cy) / ancho;
    dif[i] = pares[4 * i + 1] - pares[4 * i + 3];
  }
  const A = new Float64Array(16), b = new Float64Array(4), muestra = new Int32Array(4);
  const tope = umbral * umbral;
  let mejorCosto = Infinity, mejor = null;
  for (let it = 0; it < iteraciones; it++) {
    for (let k = 0; k < 4; k++) {
      let i, repetido;
      do {
        i = Math.floor(azar() * n);
        repetido = false;
        for (let m = 0; m < k; m++) if (muestra[m] === i) repetido = true;
      } while (repetido);
      muestra[k] = i;
      A[4 * k] = 1; A[4 * k + 1] = Xi[i]; A[4 * k + 2] = Xd[i]; A[4 * k + 3] = V[i];
      b[k] = dif[i];
    }
    const p = resolverEnSitio(A, b, 4);
    if (p === null || Math.abs(p[1]) > limiteGiro || Math.abs(p[2]) > limiteGiro || Math.abs(p[3]) > limiteEscala) continue;
    // Costo truncado: entre modelos con los mismos inliers prefiere el que mejor los explica.
    let costo = 0;
    for (let i = 0; i < n && costo < mejorCosto; i++) {
      const e = dif[i] - p[0] - p[1] * Xi[i] - p[2] * Xd[i] - p[3] * V[i], e2 = e * e;
      costo += e2 < tope ? e2 : tope;
    }
    if (costo < mejorCosto) { mejorCosto = costo; mejor = p; }
  }
  if (mejor === null) return new Float64Array(0);
  const salida = new Float64Array(4 * n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    const e = dif[i] - mejor[0] - mejor[1] * Xi[i] - mejor[2] * Xd[i] - mejor[3] * V[i];
    if (!(Math.abs(e) < umbral)) continue;
    for (let k = 0; k < 4; k++) salida[4 * m + k] = pares[4 * i + k];
    m++;
  }
  return salida.slice(0, 4 * m);
}
