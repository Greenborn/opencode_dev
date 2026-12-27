// Trazador de rayos. Archivo interno de la tarea T03 de PLAN_PROFUNDIDAD_3D.md.
// Ejes de cámara: x a la derecha, y hacia abajo, z hacia adelante.

// Tamaño de celda y peso de cada octava del ruido, en unidades del mundo (a Z = 8 y 640 px, 1 px = 0,0125).
const CELDAS = [0.22, 0.08, 0.03];
const PESOS = [0.4, 0.3, 0.3];

/** Plano de normal paralela al eje `eje` (0 = x, 1 = y, 2 = z) en la coordenada `posicion`. */
export const plano = (eje, posicion, color) => ({ tipo: 0, eje, posicion, color, liso: false });
/** Esfera de centro (x, y, z). */
export const esfera = (x, y, z, radio, color) => ({ tipo: 1, x, y, z, radio, color, liso: false });
/** Caja alineada a los ejes; `liso` la deja de un solo color. */
export const caja = (min, max, color, liso = false) => ({ tipo: 2, min, max, color, liso });

/** Parámetro del rayo en el primer corte con el objeto, o Infinity. */
function cortar(o, ox, oy, oz, dx, dy, dz) {
  if (o.tipo === 0) {
    const t = o.eje === 2 ? (o.posicion - oz) / dz : o.eje === 1 ? (o.posicion - oy) / dy : (o.posicion - ox) / dx;
    return t > 0 ? t : Infinity;
  }
  if (o.tipo === 1) {
    const px = ox - o.x, py = oy - o.y, pz = oz - o.z;
    const a = dx * dx + dy * dy + dz * dz, b = px * dx + py * dy + pz * dz;
    const disc = b * b - a * (px * px + py * py + pz * pz - o.radio * o.radio);
    if (disc < 0) return Infinity;
    const t = (-b - Math.sqrt(disc)) / a;
    return t > 0 ? t : Infinity;
  }
  const min = o.min, max = o.max;
  let a = (min[0] - ox) / dx, b = (max[0] - ox) / dx;
  let entra = a < b ? a : b, sale = a < b ? b : a;
  a = (min[1] - oy) / dy; b = (max[1] - oy) / dy;
  entra = Math.max(entra, a < b ? a : b); sale = Math.min(sale, a < b ? b : a);
  a = (min[2] - oz) / dz; b = (max[2] - oz) / dz;
  entra = Math.max(entra, a < b ? a : b); sale = Math.min(sale, a < b ? b : a);
  return entra <= sale && entra > 0 ? entra : Infinity;
}

/**
 * Primer objeto que corta el rayo O + t·D. Escribe en `salida` [t, índice]; índice -1 y t Infinity si no hay corte.
 * Los orígenes de las cámaras deben estar fuera de todos los objetos.
 */
export function trazar(objetos, ox, oy, oz, dx, dy, dz, salida) {
  let mejor = Infinity, indice = -1;
  for (let i = 0; i < objetos.length; i++) {
    const t = cortar(objetos[i], ox, oy, oz, dx, dy, dz);
    if (t < mejor) { mejor = t; indice = i; }
  }
  salida[0] = mejor;
  salida[1] = indice;
}

function azarDeCelda(x, y, z, semilla) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1442695041) ^ Math.imul(semilla, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function ruidoDeValor(x, y, z, semilla) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const a = azarDeCelda(ix, iy, iz, semilla), b = azarDeCelda(ix + 1, iy, iz, semilla);
  const c = azarDeCelda(ix, iy + 1, iz, semilla), d = azarDeCelda(ix + 1, iy + 1, iz, semilla);
  const e = azarDeCelda(ix, iy, iz + 1, semilla), f = azarDeCelda(ix + 1, iy, iz + 1, semilla);
  const g = azarDeCelda(ix, iy + 1, iz + 1, semilla), h = azarDeCelda(ix + 1, iy + 1, iz + 1, semilla);
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx, ef = e + (f - e) * fx, gh = g + (h - g) * fx;
  const bajo = ab + (cd - ab) * fy, alto = ef + (gh - ef) * fy;
  return bajo + (alto - bajo) * fz;
}

/** Factor de brillo de la textura sólida en un punto del mundo (media 1): igual desde cualquier cámara. */
export function textura(x, y, z, semilla) {
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const c = CELDAS[k];
    n += PESOS[k] * ruidoDeValor(x / c + 0.37, y / c + 0.61, z / c + 0.13, semilla + k * 101);
  }
  return 1 + 1.8 * (n - 0.5);
}
