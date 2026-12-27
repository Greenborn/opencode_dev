// Rectificación del par. Tarea T05 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarImagen } from '../nucleo/imagen.js';
import { crearMascara } from '../nucleo/mapas.js';
import { aplicarHomografia, invertirHomografia } from './homografia.js';
import { filtrarConRansac } from './ransac.js';
import { LIMITE_FOCAL, ajustarRectificacion, diferenciasVerticales, homografias } from './resolver.js';

const MINIMO_INLIERS = 30;
const MEJORA_FOCAL = 0.85;   // la focal estimada se acepta si el error baja a esta fracción del que deja la asumida
const TOPE_ERROR = 3;        // px, para que los pares falsos no dominen esa comparación

/**
 * @typedef {Object} Rectificacion
 * @property {import('../nucleo/mapas.js').Homografia} HI original a rectificada, izquierda
 * @property {import('../nucleo/mapas.js').Homografia} HD original a rectificada, derecha
 * @property {number} focalPx la recibida o, si se pidió con null, la estimada: es la que usan HI y HD
 * @property {number} cx punto principal después de recentrar
 * @property {number} cy
 * @property {Float64Array} parametros [ryI, rzI, rxD, ryD, rzD, ln(escala)], en radianes
 * @property {import('../nucleo/mapas.js').Pares} inliers en coordenadas originales
 * @property {number} errorP50 px, diferencia vertical de los inliers
 * @property {number} errorP90
 */

function exigir(condicion, clave, valor) {
  if (!condicion) throw new ErrorProfundidad('OPCION_INVALIDA', `valor inválido para ${clave}: ${valor}`, { clave });
}

function validarCamara(ancho, alto, focalPx) {
  exigir(Number.isInteger(ancho) && ancho > 0, 'ancho', ancho);
  exigir(Number.isInteger(alto) && alto > 0, 'alto', alto);
  exigir(Number.isFinite(focalPx) && focalPx > 0, 'focalPx', focalPx);
}

function validarPares(pares) {
  exigir(pares instanceof Float64Array && pares.length % 4 === 0, 'pares', 'se espera un Float64Array de 4 valores por par');
  for (let i = 0; i < pares.length; i++) exigir(Number.isFinite(pares[i]), 'pares', pares[i]);
}

const pocas = cantidad => new ErrorProfundidad('POCAS_COINCIDENCIAS',
  `solo ${cantidad} coincidencias válidas entre las fotos (mínimo ${MINIMO_INLIERS})`, { cantidad, minimo: MINIMO_INLIERS });

/** Ajusta y falla con un error claro si los pares no determinan el giro. */
function ajustar(pares, focalPx, cx, cy, regularizacion) {
  const cantidad = pares.length / 4;
  if (cantidad < MINIMO_INLIERS) throw pocas(cantidad);
  const ajuste = ajustarRectificacion(pares, focalPx, cx, cy, regularizacion, false);
  if (ajuste === null || !ajuste.parametros.every(Number.isFinite)) {
    throw new ErrorProfundidad('POCAS_COINCIDENCIAS', 'las coincidencias no alcanzan para calcular el giro entre las fotos',
      { cantidad, minimo: MINIMO_INLIERS });
  }
  return ajuste;
}

/**
 * Vuelve a elegir entre todos los pares con el modelo ya ajustado, que es más exacto que el lineal de RANSAC. El
 * umbral sigue al error mediano (de umbral/4 a umbral): sin esto queda cerca de 1 % de falsos, que alcanza para
 * inflar los percentiles 1 y 99 de `rangoDisparidad`.
 */
function reelegir(pares, ajuste, cx, cy, umbral) {
  const [HI, HD] = homografias(ajuste.parametros, ajuste.focalPx, cx, cy);
  const mediana = percentil(ajuste.residuos.map(Math.abs).sort(), 0.5);
  const tope = Math.min(umbral, Math.max(umbral / 4, 5 * 1.4826 * mediana));
  const dif = diferenciasVerticales(pares, HI, HD, new Float64Array(pares.length / 4)), salida = new Float64Array(pares.length);
  let m = 0;
  for (let i = 0; i < dif.length; i++) {
    if (!(Math.abs(dif[i]) < tope)) continue;
    for (let k = 0; k < 4; k++) salida[m++] = pares[4 * i + k];
  }
  return salida.slice(0, m);
}

/** Error vertical cuadrático medio de un ajuste, con cada diferencia acotada a TOPE_ERROR. */
function errorDe(pares, ajuste, cx, cy) {
  const [HI, HD] = homografias(ajuste.parametros, ajuste.focalPx, cx, cy);
  const dif = diferenciasVerticales(pares, HI, HD, new Float64Array(pares.length / 4));
  let suma = 0;
  for (let i = 0; i < dif.length; i++) suma += Math.min(dif[i] * dif[i], TOPE_ERROR * TOPE_ERROR);
  return Math.sqrt(suma / dif.length);
}

/**
 * Ajusta también la focal, a partir de la asumida. Una escena plana o unas cámaras casi alineadas no la determinan, y
 * ajustarla igual deforma las fotos: solo se acepta si baja con claridad el error sobre los mismos candidatos y no
 * terminó contra el límite.
 * @returns {{ajuste:Object, inliers:import('../nucleo/mapas.js').Pares}|null} null: conservar la asumida
 */
function ajustarConFocal(pares, candidatos, fijo, cx, cy, umbral, regularizacion) {
  const inicial = ajustarRectificacion(candidatos, fijo.focalPx, cx, cy, regularizacion, true);
  if (inicial === null) return null;
  const inliers = reelegir(pares, inicial, cx, cy, umbral);
  if (inliers.length / 4 < MINIMO_INLIERS) return null;
  const ajuste = ajustarRectificacion(inliers, fijo.focalPx, cx, cy, regularizacion, true);
  if (ajuste === null || !(Math.abs(Math.log(ajuste.focalPx / fijo.focalPx)) < 0.99 * LIMITE_FOCAL)) return null;
  return errorDe(candidatos, ajuste, cx, cy) < MEJORA_FOCAL * errorDe(candidatos, fijo, cx, cy) ? { ajuste, inliers } : null;
}

const percentil = (ordenados, p) => ordenados[Math.round(p * (ordenados.length - 1))];

/** Suma (-tx, -ty) a la salida de H. */
function trasladarEnSitio(H, tx, ty) {
  for (let j = 0; j < 3; j++) {
    H[j] -= tx * H[6 + j];
    H[3 + j] -= ty * H[6 + j];
  }
}

/**
 * Estima las dos rotaciones que alinean las filas de las fotos, a partir de puntos emparejados.
 *
 * Con `focalPx` numérica, la focal queda fija. Con `null` (no se conoce) asume max(ancho, alto) y además prueba a
 * estimarla, entre la mitad y el doble: reemplaza a la asumida solo si baja con claridad el error vertical, lo que pasa
 * con giros fuertes. Si no, el resultado es idéntico al de pasar la asumida. No es una calibración: no sirve para medir.
 * @param {import('../nucleo/mapas.js').Pares} pares
 * @param {Object} opciones
 * @param {number} opciones.ancho
 * @param {number} opciones.alto
 * @param {number|null} opciones.focalPx null: estimarla
 * @param {number} [opciones.umbral] px, para aceptar un par en RANSAC
 * @param {number} [opciones.iteraciones]
 * @param {number} [opciones.semilla]
 * @param {number} [opciones.regularizacion]
 * @returns {Rectificacion}
 * @throws POCAS_COINCIDENCIAS con menos de 30 inliers
 */
export function estimarRectificacion(pares, { ancho, alto, focalPx, umbral = 8, iteraciones = 500, semilla = 1, regularizacion = 1e-6 } = {}) {
  const estimarFocal = focalPx === null;
  const focalInicial = estimarFocal ? Math.max(ancho, alto) : focalPx;
  validarCamara(ancho, alto, focalInicial);
  validarPares(pares);
  exigir(Number.isFinite(umbral) && umbral > 0, 'umbral', umbral);
  exigir(Number.isInteger(iteraciones) && iteraciones > 0, 'iteraciones', iteraciones);
  exigir(Number.isInteger(semilla) && semilla >= 0, 'semilla', semilla);
  exigir(Number.isFinite(regularizacion) && regularizacion >= 0, 'regularizacion', regularizacion);
  const cx = (ancho - 1) / 2, cy = (alto - 1) / 2;
  const candidatos = filtrarConRansac(pares, { ancho, cx, cy, umbral, iteraciones, semilla });
  const inicial = ajustar(candidatos, focalInicial, cx, cy, regularizacion);
  let inliers = reelegir(pares, inicial, cx, cy, umbral);
  let ajuste = ajustar(inliers, focalInicial, cx, cy, regularizacion);
  const conFocal = estimarFocal ? ajustarConFocal(pares, candidatos, ajuste, cx, cy, umbral, regularizacion) : null;
  if (conFocal !== null) ({ ajuste, inliers } = conFocal);
  const [HI, HD] = homografias(ajuste.parametros, ajuste.focalPx, cx, cy);
  // El giro común a ambas cámaras queda casi libre y corre la imagen: la misma traslación en las dos la devuelve
  // al cuadro sin cambiar disparidad ni alineación.
  const t = new Float64Array(2);
  aplicarHomografia(HI, cx, cy, t);
  const tx = t[0] - cx, ty = t[1] - cy;
  trasladarEnSitio(HI, tx, ty);
  trasladarEnSitio(HD, tx, ty);
  const errores = ajuste.residuos.map(Math.abs).sort();
  return { HI, HD, focalPx: ajuste.focalPx, cx: cx - tx, cy: cy - ty, parametros: ajuste.parametros, inliers,
    errorP50: percentil(errores, 0.5), errorP90: percentil(errores, 0.9) };
}

/**
 * Rectificación sin giro: punto principal ((ancho - 1)/2, (alto - 1)/2), inliers vacío y errores en 0.
 * @param {{ancho:number, alto:number, focalPx:number}} opciones
 * @returns {Rectificacion}
 */
export function rectificacionIdentidad({ ancho, alto, focalPx } = {}) {
  validarCamara(ancho, alto, focalPx);
  return { HI: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1), HD: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1), focalPx,
    cx: (ancho - 1) / 2, cy: (alto - 1) / 2, parametros: new Float64Array(6), inliers: new Float64Array(0), errorP50: 0, errorP90: 0 };
}

/**
 * Muestreo inverso bilineal; RGBA o gris. Fuera de la foto: 0 y valida = 0.
 * @param {import('../nucleo/mapas.js').ImagenRGBA|import('../nucleo/mapas.js').ImagenGris} imagen
 * @param {import('../nucleo/mapas.js').Homografia} H original a rectificado
 * @param {number} ancho de la salida
 * @param {number} alto de la salida
 * @returns {{imagen:Object, valida:import('../nucleo/mapas.js').Mascara}}
 */
export function rectificar(imagen, H, ancho, alto) {
  validarImagen(imagen, 'imagen');
  exigir(Number.isInteger(ancho) && ancho > 0, 'ancho', ancho);
  exigir(Number.isInteger(alto) && alto > 0, 'alto', alto);
  const valida = crearMascara(ancho, alto);
  const { ancho: w, alto: h, datos } = imagen, mascara = valida.datos;
  const canales = datos.length === 4 * w * h ? 4 : 1;
  const salida = canales === 4 ? new Uint8ClampedArray(4 * ancho * alto) : new Uint8Array(ancho * alto);
  const I = invertirHomografia(H);
  const a = I[0], b = I[1], c = I[2], d = I[3], e = I[4], f = I[5], g = I[6], k = I[7], l = I[8];
  const xMax = w - 1, yMax = h - 1, eps = 1e-6;   // eps: el redondeo no debe perder la fila o columna del contorno
  for (let y = 0, i = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++, i++) {
      const z = g * x + k * y + l;
      if (!(z > 0)) continue;
      let u = (a * x + b * y + c) / z, v = (d * x + e * y + f) / z;
      if (!(u >= -eps && v >= -eps && u <= xMax + eps && v <= yMax + eps)) continue;
      if (u < 0) u = 0; else if (u > xMax) u = xMax;
      if (v < 0) v = 0; else if (v > yMax) v = yMax;
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const p = (y0 * w + x0) * canales, dx = x0 < xMax ? canales : 0, dy = y0 < yMax ? w * canales : 0;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const q = i * canales;
      for (let j = 0; j < canales; j++) {
        salida[q + j] = (datos[p + j] * w00 + datos[p + dx + j] * w10 + datos[p + dy + j] * w01 + datos[p + dx + dy + j] * w11 + 0.5) | 0;
      }
      mascara[i] = 1;
    }
  }
  return { imagen: { ancho, alto, datos: salida }, valida };
}

/**
 * Rango de búsqueda: percentiles 1 y 99 de la disparidad rectificada, con margen.
 * @param {import('../nucleo/mapas.js').Pares} pares en el original; conviene pasar `rectificacion.inliers`
 * @param {Rectificacion} rectificacion
 * @param {{margen?:number, multiplo?:number}} [opciones] margen: fracción del rango a cada lado (mínimo 4 px)
 * @returns {{dispMin:number, numDisp:number}} dispMin entero (puede ser negativo); numDisp múltiplo de `multiplo`
 * @throws POCAS_COINCIDENCIAS si no hay pares
 */
export function rangoDisparidad(pares, rectificacion, { margen = 0.15, multiplo = 16 } = {}) {
  validarPares(pares);
  exigir(Number.isFinite(margen) && margen >= 0, 'margen', margen);
  exigir(Number.isInteger(multiplo) && multiplo > 0, 'multiplo', multiplo);
  exigir(rectificacion !== null && typeof rectificacion === 'object' && rectificacion.HI?.length === 9 && rectificacion.HD?.length === 9,
    'rectificacion', 'se espera una Rectificacion con HI y HD');
  const n = pares.length / 4;
  if (n === 0) throw new ErrorProfundidad('POCAS_COINCIDENCIAS', 'no hay coincidencias para calcular el rango de disparidad', { cantidad: 0, minimo: 1 });
  const d = new Float64Array(n), s = new Float64Array(2);
  for (let i = 0; i < n; i++) {
    aplicarHomografia(rectificacion.HI, pares[4 * i], pares[4 * i + 1], s);
    const xi = s[0];
    aplicarHomografia(rectificacion.HD, pares[4 * i + 2], pares[4 * i + 3], s);
    d[i] = xi - s[0];
  }
  d.sort();
  const p1 = percentil(d, 0.01), p99 = percentil(d, 0.99), extra = Math.max(4, margen * (p99 - p1));
  const dispMin = Math.floor(p1 - extra);
  return { dispMin, numDisp: Math.ceil((p99 + extra - dispMin + 1) / multiplo) * multiplo };
}
