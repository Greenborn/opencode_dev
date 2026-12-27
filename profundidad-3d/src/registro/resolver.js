// Sistemas lineales y ajuste. Archivo interno de la tarea T05 de PLAN_PROFUNDIDAD_3D.md.

/**
 * Eliminación de Gauss con pivoteo parcial. Modifica A y b.
 * @param {Float64Array} A n x n, por filas
 * @param {Float64Array} b
 * @param {number} n
 * @returns {Float64Array|null} null si el sistema es singular
 */
export function resolverEnSitio(A, b, n) {
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > Math.abs(A[p * n + k])) p = i;
    if (!(Math.abs(A[p * n + k]) > 1e-12)) return null;   // también descarta NaN
    if (p !== k) {
      for (let j = k; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t; }
      const t = b[k]; b[k] = b[p]; b[p] = t;
    }
    for (let i = k + 1; i < n; i++) {
      const m = A[i * n + k] / A[k * n + k];
      for (let j = k; j < n; j++) A[i * n + j] -= m * A[k * n + j];
      b[i] -= m * b[k];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s -= A[i * n + j] * x[j];
    x[i] = s / A[i * n + i];
  }
  return x;
}

/** Rz · Ry · Rx, por filas. */
function rotacion(rx, ry, rz) {
  const ca = Math.cos(rx), sa = Math.sin(rx), cb = Math.cos(ry), sb = Math.sin(ry), cc = Math.cos(rz), sc = Math.sin(rz);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
}

/** Original a rectificada: K · Q · K⁻¹ · E, con E la escala `e` alrededor del centro. */
function homografiaDeGiro(Q, f, cx, cy, e) {
  const m = new Float64Array(9);
  for (let i = 0; i < 3; i++) {
    m[3 * i] = Q[3 * i] * e / f;
    m[3 * i + 1] = Q[3 * i + 1] * e / f;
    m[3 * i + 2] = Q[3 * i + 2] - (Q[3 * i] * cx + Q[3 * i + 1] * cy) * e / f;
  }
  for (let j = 0; j < 3; j++) {
    m[j] = f * m[j] + cx * m[6 + j];
    m[3 + j] = f * m[3 + j] + cy * m[6 + j];
  }
  return m;
}

/**
 * @param {Float64Array} p [ryI, rzI, rxD, ryD, rzD, ln(escala)], en radianes
 * @returns {Float64Array[]} [HI, HD], sin recentrar
 */
export function homografias(p, f, cx, cy) {
  return [homografiaDeGiro(rotacion(0, p[0], p[1]), f, cx, cy, 1), homografiaDeGiro(rotacion(p[2], p[3], p[4]), f, cx, cy, Math.exp(p[5]))];
}

/** Escribe en `salida` la diferencia vertical (izquierda menos derecha, px) de cada par ya rectificado. */
export function diferenciasVerticales(pares, A, B, salida) {
  for (let i = 0, k = 0; i < salida.length; i++, k += 4) {
    const xi = pares[k], yi = pares[k + 1], xd = pares[k + 2], yd = pares[k + 3];
    salida[i] = (A[3] * xi + A[4] * yi + A[5]) / (A[6] * xi + A[7] * yi + A[8])
      - (B[3] * xd + B[4] * yd + B[5]) / (B[6] * xd + B[7] * yd + B[8]);
  }
  return salida;
}

// Peso que retiene ln(focal / asumida) en 0: (varianza del residuo / f²) / (cantidad de pares · varianza previa), con
// unos 0,4 px de residuo, 640 pares y 0,3 de desvío previo. Con las cámaras casi alineadas la focal no se puede
// determinar y este término la deja cerca de la asumida; mayor (1e-6) ya frena la estimación.
const REGULARIZACION_FOCAL = 1e-8;
const PASO_FOCAL = 0.2;              // tope por iteración de ln(focal / asumida)
export const LIMITE_FOCAL = Math.log(2);    // la focal estimada queda entre la mitad y el doble de la asumida

const acotar = (v, limite) => Math.max(-limite, Math.min(limite, v));

/**
 * Gauss-Newton con pesos de Tukey y regularización (PLAN_PROFUNDIDAD_3D.md, anexo A.1).
 * @param {import('../nucleo/mapas.js').Pares} pares ya filtrados por RANSAC
 * @param {number} f focal en px: fija o, con `estimarFocal`, el punto de partida
 * @param {boolean} estimarFocal agrega ln(focal / f) como séptimo parámetro
 * @returns {{parametros:Float64Array, focalPx:number, residuos:Float64Array}|null} parametros: los seis de
 *   `homografias`; null si el sistema es singular
 */
export function ajustarRectificacion(pares, f, cx, cy, regularizacion, estimarFocal) {
  const m = estimarFocal ? 7 : 6;
  const n = pares.length / 4, p = new Float64Array(m), q = new Float64Array(m), delta = 1e-5;
  const r = new Float64Array(n), J = new Float64Array(m * n), columna = new Float64Array(n), w = new Float64Array(n), abs = new Float64Array(n);
  const A = new Float64Array(m * m), b = new Float64Array(m);
  const focal = parametros => (estimarFocal ? f * Math.exp(parametros[6]) : f);
  const residuos = (parametros, salida) => {
    const [HI, HD] = homografias(parametros, focal(parametros), cx, cy);
    return diferenciasVerticales(pares, HI, HD, salida);
  };
  residuos(p, r);
  for (let it = 0; it < 30; it++) {
    for (let k = 0; k < m; k++) {
      q.set(p);
      q[k] += delta;
      residuos(q, columna);
      for (let i = 0; i < n; i++) J[m * i + k] = (columna[i] - r[i]) / delta / f;
    }
    for (let i = 0; i < n; i++) abs[i] = Math.abs(r[i]);
    abs.sort();
    const piso = it < 4 ? 4 : it < 8 ? 1.5 : 0.5;   // px: primero tolerante, después estricto
    const c = 4.685 * Math.max(piso, 1.4826 * abs[n >> 1]);
    for (let i = 0; i < n; i++) {
      const u = r[i] / c;
      w[i] = Math.abs(u) < 1 ? (1 - u * u) * (1 - u * u) : 0;
    }
    for (let i = 0; i < m; i++) {
      const peso = i === 6 ? REGULARIZACION_FOCAL : regularizacion;
      let s = 0;
      for (let k = 0; k < n; k++) s += w[k] * J[m * k + i] * r[k];
      b[i] = -s / f / n - peso * p[i];
      for (let j = 0; j <= i; j++) {
        let t = 0;
        for (let k = 0; k < n; k++) t += w[k] * J[m * k + i] * J[m * k + j];
        A[m * i + j] = A[m * j + i] = t / n + (i === j ? peso : 0);
      }
    }
    const paso = resolverEnSitio(A, b, m);
    if (paso === null) return null;
    if (estimarFocal) paso[6] = acotar(p[6] + acotar(paso[6], PASO_FOCAL), LIMITE_FOCAL) - p[6];
    let norma = 0;
    for (let i = 0; i < m; i++) { p[i] += paso[i]; norma += paso[i] * paso[i]; }
    residuos(p, r);
    if (Math.sqrt(norma) < 1e-7) break;
  }
  return { parametros: p.slice(0, 6), focalPx: focal(p), residuos: r };
}
