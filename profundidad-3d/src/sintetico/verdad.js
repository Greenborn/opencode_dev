// Verdad del terreno y métricas. Tarea T03 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';

const SALTO_Z = 1.03;

function exigirArgumento(cumple, clave, descripcion) {
  if (!cumple) throw new ErrorProfundidad('OPCION_INVALIDA', `${clave}: se espera ${descripcion}`, { clave });
}

/** Inversa de una 3 x 3 por filas (helper local: sintetico/ no importa registro/). */
function invertir(H) {
  const [a, b, c, d, e, f, g, h, i] = H;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || det === 0) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'disparidadEsperada: homografía HI no invertible', { clave: 'HI' });
  }
  return [A / det, (c * h - b * i) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, (c * d - a * f) / det,
    C / det, (b * g - a * h) / det, (a * e - b * d) / det];
}

/**
 * Verdad en el marco de la izquierda rectificada, del mismo tamaño que las imágenes originales.
 * `disparidad` incluye los píxeles ocultos en la derecha (filtrar con `visible`); fuera de la foto original es NaN.
 * `errorVertical` es yi - yd, con signo, en px.
 * @param par ParSintetico
 * @param rectificacion Rectificacion
 * @returns {{disparidad:import('../nucleo/mapas.js').Mapa, visible:import('../nucleo/mapas.js').Mascara, errorVertical:import('../nucleo/mapas.js').Mapa}}
 */
export function disparidadEsperada(par, rectificacion) {
  exigirArgumento(par?.profundidad && par.correspondenciaX && par.correspondenciaY && par.visible, 'par', 'un ParSintetico');
  exigirArgumento(rectificacion?.HI?.length === 9 && rectificacion.HD?.length === 9, 'rectificacion', 'una Rectificacion con HI y HD');
  const { ancho, alto } = par.profundidad;
  const Z = par.profundidad.datos, mx = par.correspondenciaX.datos, my = par.correspondenciaY.datos;
  const vis = par.visible.datos;
  const G = invertir(rectificacion.HI), H = rectificacion.HD;
  const disparidad = new Float32Array(ancho * alto).fill(NaN);
  const errorVertical = new Float32Array(ancho * alto).fill(NaN);
  const visible = new Uint8Array(ancho * alto);
  const margen = 1e-6;
  for (let y = 0, i = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++, i++) {
      const w = G[6] * x + G[7] * y + G[8];
      let xo = (G[0] * x + G[1] * y + G[2]) / w, yo = (G[3] * x + G[4] * y + G[5]) / w;
      if (!(xo >= -margen && xo <= ancho - 1 + margen && yo >= -margen && yo <= alto - 1 + margen)) continue;
      xo = Math.min(ancho - 1, Math.max(0, xo));
      yo = Math.min(alto - 1, Math.max(0, yo));
      const x0 = Math.min(ancho - 2, Math.floor(xo)), y0 = Math.min(alto - 2, Math.floor(yo));
      const fx = xo - x0, fy = yo - y0, p = y0 * ancho + x0;
      const xn = Math.round(xo), yn = Math.round(yo), n = yn * ancho + xn;
      const zMin = Math.min(Z[p], Z[p + 1], Z[p + ancho], Z[p + ancho + 1]);
      const zMax = Math.max(Z[p], Z[p + 1], Z[p + ancho], Z[p + ancho + 1]);
      let u, v;
      if (zMax <= zMin * SALTO_Z) {
        const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
        u = a * mx[p] + b * mx[p + 1] + c * mx[p + ancho] + d * mx[p + ancho + 1];
        v = a * my[p] + b * my[p + 1] + c * my[p + ancho] + d * my[p + ancho + 1];
      } else {
        // En un salto de Z no se mezclan superficies: la del píxel más cercano, trasladada la fracción restante.
        u = mx[n] + (xo - xn);
        v = my[n] + (yo - yn);
      }
      const wd = H[6] * u + H[7] * v + H[8];
      const d = x - (H[0] * u + H[1] * v + H[2]) / wd;
      if (!Number.isFinite(d)) continue;
      disparidad[i] = d;
      errorVertical[i] = y - (H[3] * u + H[4] * v + H[5]) / wd;
      visible[i] = vis[n];
    }
  }
  return {
    disparidad: { ancho, alto, datos: disparidad },
    visible: { ancho, alto, datos: visible },
    errorVertical: { ancho, alto, datos: errorVertical },
  };
}

/**
 * Se evalúan los píxeles con máscara 1, verdad finita y fuera del contorno. `densidad` es la fracción de ellos con
 * estimación; `mal1`, `mal2` (error mayor que 1 y 2 px) y `errorMedio` (px) se miden sobre los estimados.
 * Sin píxeles que medir, el valor es 0.
 * @param {import('../nucleo/mapas.js').Mapa} estimada
 * @param {import('../nucleo/mapas.js').Mapa} esperada
 * @param {import('../nucleo/mapas.js').Mascara} mascara píxeles a evaluar
 * @returns {{densidad:number, mal1:number, mal2:number, errorMedio:number}}
 */
export function evaluarDisparidad(estimada, esperada, mascara, { borde = 5 } = {}) {
  for (const [clave, valor] of [['estimada', estimada], ['esperada', esperada], ['mascara', mascara]]) {
    exigirArgumento(valor?.datos, clave, 'un { ancho, alto, datos }');
  }
  const { ancho, alto } = esperada;
  if (estimada.ancho !== ancho || estimada.alto !== alto || mascara.ancho !== ancho || mascara.alto !== alto) {
    throw new ErrorProfundidad('MEDIDAS_DISTINTAS', 'evaluarDisparidad: los mapas y la máscara deben medir lo mismo');
  }
  if (!Number.isInteger(borde) || borde < 0) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'evaluarDisparidad: borde debe ser un entero mayor o igual que 0', { clave: 'borde' });
  }
  const e = estimada.datos, v = esperada.datos, m = mascara.datos;
  let total = 0, n = 0, mal1 = 0, mal2 = 0, suma = 0;
  for (let y = borde; y < alto - borde; y++) {
    for (let x = borde; x < ancho - borde; x++) {
      const i = y * ancho + x;
      if (m[i] === 0 || !Number.isFinite(v[i])) continue;
      total++;
      if (!Number.isFinite(e[i])) continue;
      const error = Math.abs(e[i] - v[i]);
      n++;
      suma += error;
      if (error > 1) mal1++;
      if (error > 2) mal2++;
    }
  }
  return {
    densidad: total === 0 ? 0 : n / total,
    mal1: n === 0 ? 0 : mal1 / n,
    mal2: n === 0 ? 0 : mal2 / n,
    errorMedio: n === 0 ? 0 : suma / n,
  };
}
