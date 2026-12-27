// De disparidad a profundidad. Tarea T08 de PLAN_PROFUNDIDAD_3D.md (fórmulas en 2.6).
import { ErrorProfundidad } from '../nucleo/errores.js';
import { crearMapa } from '../nucleo/mapas.js';
import { validarPlano } from '../nucleo/imagen.js';

const DIAGONAL_35MM = 43.267;
const CUBETAS = 4096;

const esPositivo = v => Number.isFinite(v) && v > 0;

function exigirPositivo(valor, nombre) {
  if (!esPositivo(valor)) {
    throw new ErrorProfundidad('OPCION_INVALIDA', `${nombre} debe ser un número mayor que 0: ${valor}`, { clave: nombre });
  }
}

/**
 * Convierte la focal equivalente de 35 mm a píxeles: mm / 43,267 * diagonal en px.
 * @param {number} mm focal equivalente
 * @param {number} ancho de la foto, en px
 * @param {number} alto de la foto, en px
 * @returns {number} focal en px
 */
export function focalDesde35mm(mm, ancho, alto) {
  exigirPositivo(mm, 'mm');
  exigirPositivo(ancho, 'ancho');
  exigirPositivo(alto, 'alto');
  return (mm / DIAGONAL_35MM) * Math.hypot(ancho, alto);
}

// Histograma de los valores finitos, para hallar estadísticos de orden sin ordenar todo el mapa.
function crearHistograma(datos) {
  let minimo = Infinity;
  let maximo = -Infinity;
  let cantidad = 0;
  for (let i = 0; i < datos.length; i++) {
    const v = datos[i];
    if (v - v !== 0) continue;
    if (v < minimo) minimo = v;
    if (v > maximo) maximo = v;
    cantidad++;
  }
  const escala = maximo > minimo ? (CUBETAS - 1) / (maximo - minimo) : 0;
  const cuentas = new Uint32Array(CUBETAS);
  for (let i = 0; i < datos.length; i++) {
    const v = datos[i];
    if (v - v !== 0) continue;
    cuentas[((v - minimo) * escala) | 0]++;
  }
  return { datos, minimo, escala, cuentas, cantidad };
}

// Valor que quedaría en la posición `orden` (desde 0) al ordenar: solo se ordena la cubeta que la contiene.
function estadistico({ datos, minimo, escala, cuentas }, orden) {
  let cubeta = 0;
  let previos = 0;
  while (previos + cuentas[cubeta] <= orden) previos += cuentas[cubeta++];
  const valores = new Float32Array(cuentas[cubeta]);
  let n = 0;
  for (let i = 0; i < datos.length; i++) {
    const v = datos[i];
    if (v - v !== 0) continue;
    if ((((v - minimo) * escala) | 0) === cubeta) valores[n++] = v;
  }
  valores.sort();
  return valores[orden - previos];
}

/**
 * Métrica (Z = focalPx·lineaBase/d, en la unidad de lineaBase; d <= 0 es inválido) si se conocen ambos.
 * Relativa si alguno es null: Z = 1/(d + d0), con mediana 1 y `relacion` entre las profundidades
 * de los percentiles 2 y 98 de la disparidad. Los valores no finitos quedan en NaN.
 * @param {import('../nucleo/mapas.js').Mapa} disparidad
 * @param {object} opciones
 * @param {number|null} opciones.focalPx focal en px del mapa, o null si no se conoce
 * @param {number|null} [opciones.lineaBase] distancia entre las cámaras, o null si no se conoce
 * @param {number} [opciones.relacion] profundidad lejana / cercana en el modo relativo; mayor que 1
 * @returns {{profundidad:import('../nucleo/mapas.js').Mapa, metrica:boolean, d0:number}} d0 es 0 si no se usa
 */
export function aProfundidad(disparidad, opciones) {
  validarPlano(disparidad, 'disparidad', [Float32Array]);
  // Sin opciones falta focalPx, que es requerida (puede ser null): se informa como tal.
  if (opciones === null) throw new ErrorProfundidad('OPCION_INVALIDA', 'las opciones deben ser un objeto', { clave: 'opciones' });
  const { focalPx, lineaBase = null, relacion = 4 } = Object(opciones);
  if (focalPx !== null) exigirPositivo(focalPx, 'focalPx');
  if (lineaBase !== null) exigirPositivo(lineaBase, 'lineaBase');
  if (!Number.isFinite(relacion) || relacion <= 1) {
    throw new ErrorProfundidad('OPCION_INVALIDA', `relacion debe ser un número mayor que 1: ${relacion}`, { clave: 'relacion' });
  }

  const { ancho, alto, datos } = disparidad;
  const profundidad = crearMapa(ancho, alto);
  const z = profundidad.datos;
  const metrica = focalPx !== null && lineaBase !== null;

  if (metrica) {
    const producto = focalPx * lineaBase;
    for (let i = 0; i < datos.length; i++) {
      const d = datos[i];
      if (d > 0 && d < Infinity) z[i] = producto / d;
    }
    return { profundidad, metrica, d0: 0 };
  }

  const histograma = crearHistograma(datos);
  const n = histograma.cantidad;
  if (n === 0) return { profundidad, metrica, d0: 0 };

  const dmin = estadistico(histograma, Math.round(0.02 * (n - 1)));
  const dmax = estadistico(histograma, Math.round(0.98 * (n - 1)));
  if (dmax - dmin < 1e-3) {
    for (let i = 0; i < datos.length; i++) {
      const d = datos[i];
      if (d - d === 0) z[i] = 1;
    }
    return { profundidad, metrica, d0: 0 };
  }

  // Acotar d por abajo en dmin asegura d + d0 >= (dmax - dmin)/(relacion - 1) > 0.
  const d0 = (dmax - relacion * dmin) / (relacion - 1);
  const centralBajo = Math.max(estadistico(histograma, (n - 1) >> 1), dmin);
  const centralAlto = Math.max(estadistico(histograma, n >> 1), dmin);
  const mediana = (1 / (centralBajo + d0) + 1 / (centralAlto + d0)) / 2;
  for (let i = 0; i < datos.length; i++) {
    const d = datos[i];
    if (d - d !== 0) continue;
    z[i] = 1 / (((d < dmin ? dmin : d) + d0) * mediana);
  }
  return { profundidad, metrica, d0 };
}
