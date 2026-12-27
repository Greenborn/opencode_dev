// Opciones por defecto (PLAN_PROFUNDIDAD_3D.md, 5.9) y su validación.
import { ErrorProfundidad } from './errores.js';

function congelar(objeto) {
  for (const valor of Object.values(objeto)) if (valor !== null && typeof valor === 'object') congelar(valor);
  return Object.freeze(objeto);
}

/** Valores por defecto. `null` significa "calcular". */
export const OPCIONES = /* @__PURE__ */ congelar({
  ladoMaximo: 640,
  ladoTextura: 2048,
  eje: 'auto',
  orden: 'auto',
  rectificar: true,
  focalPx: null,
  lineaBase: null,
  bordes: { sigma: 1, umbralBajo: 40, umbralAlto: 100 },
  registro: { puntosMaximos: 1500, distanciaMaxima: 64, razon: 0.85, umbral: 8, iteraciones: 500, semilla: 1, regularizacion: 1e-6 },
  estereo: { dispMin: null, numDisp: null, tolCensus: 4, P1: 16, P2: 200, P2min: 60, direcciones: 8, toleranciaLR: 1, minRegion: 100 },
  refinado: { rellenar: true, mediana: true, radio: 3, sigmaColor: 12 },
  profundidad: { relacion: 4 },
  malla: { paso: 2, corte: 1.5, corteEnBorde: 0.75 },
});

const numero = (cumple, descripcion) => ({ cumple: v => Number.isFinite(v) && cumple(v), descripcion });
const entero = (minimo, maximo = Number.MAX_SAFE_INTEGER) => ({
  cumple: v => Number.isInteger(v) && v >= minimo && v <= maximo,
  descripcion: maximo === Number.MAX_SAFE_INTEGER ? `un entero mayor o igual que ${minimo}` : `un entero entre ${minimo} y ${maximo}`,
});
const oNulo = regla => ({ cumple: v => v === null || regla.cumple(v), descripcion: `null o ${regla.descripcion}` });
const unoDe = (...valores) => ({ cumple: v => valores.includes(v), descripcion: `uno de: ${valores.join(', ')}` });
const booleano = { cumple: v => typeof v === 'boolean', descripcion: 'true o false' };
const positivo = /* @__PURE__ */ numero(v => v > 0, 'un número mayor que 0');
const noNegativo = /* @__PURE__ */ numero(v => v >= 0, 'un número mayor o igual que 0');

function reglas() {
  return {
    ladoMaximo: entero(32),
    ladoTextura: entero(32),
    eje: unoDe('auto', 'horizontal', 'vertical'),
    orden: unoDe('auto', 'directo', 'invertido'),
    rectificar: booleano,
    focalPx: oNulo(positivo),
    lineaBase: oNulo(positivo),
    bordes: { sigma: numero(v => v >= 0 && v <= 10, 'un número entre 0 y 10'), umbralBajo: noNegativo, umbralAlto: noNegativo },
    registro: {
      puntosMaximos: entero(1), distanciaMaxima: entero(0, 256), razon: numero(v => v > 0 && v <= 1, 'un número en (0, 1]'),
      umbral: positivo, iteraciones: entero(1), semilla: entero(0), regularizacion: noNegativo,
    },
    estereo: {
      dispMin: oNulo(entero(-100000, 100000)), numDisp: oNulo(entero(1, 100000)), tolCensus: entero(0, 255),
      P1: entero(0, 65535), P2: entero(0, 65535), P2min: entero(0, 65535), direcciones: unoDe(4, 8),
      toleranciaLR: noNegativo, minRegion: entero(0),
    },
    refinado: { rellenar: booleano, mediana: booleano, radio: entero(1, 20), sigmaColor: positivo },
    profundidad: { relacion: numero(v => v > 1, 'un número mayor que 1') },
    malla: { paso: entero(1), corte: positivo, corteEnBorde: positivo },
  };
}

const esObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const invalida = (mensaje, clave) => new ErrorProfundidad('OPCION_INVALIDA', mensaje, { clave });

// Copia `base` aplicando `dado`; una clave con valor undefined cuenta como no dada.
function mezclar(base, regla, dado, ruta) {
  if (!esObjeto(dado)) throw invalida(`${ruta === '' ? 'las opciones deben' : `${ruta} debe`} ser un objeto`, ruta);
  for (const clave of Object.keys(dado)) {
    if (!Object.hasOwn(base, clave)) {
      const completa = ruta === '' ? clave : `${ruta}.${clave}`;
      throw invalida(`opción desconocida: ${completa}`, completa);
    }
  }
  const salida = {};
  for (const clave of Object.keys(base)) {
    const completa = ruta === '' ? clave : `${ruta}.${clave}`;
    const presente = Object.hasOwn(dado, clave) && dado[clave] !== undefined;
    if (esObjeto(base[clave])) {
      salida[clave] = mezclar(base[clave], regla[clave], presente ? dado[clave] : {}, completa);
      continue;
    }
    salida[clave] = presente ? dado[clave] : base[clave];
    if (!regla[clave].cumple(salida[clave])) throw invalida(`${completa} debe ser ${regla[clave].descripcion}`, completa);
  }
  return salida;
}

/**
 * Completa las opciones con los valores por defecto y valida tipos y rangos. No modifica la entrada.
 * @param {Object} [opciones] parcial, con la forma de OPCIONES
 * @returns {Object} copia completa y modificable
 * @throws {ErrorProfundidad} OPCION_INVALIDA, con `detalle.clave`
 */
export function combinarOpciones(opciones = {}) {
  const o = mezclar(OPCIONES, reglas(), opciones, '');
  if (o.bordes.umbralBajo > o.bordes.umbralAlto) throw invalida('bordes.umbralBajo no puede superar a bordes.umbralAlto', 'bordes.umbralBajo');
  const e = o.estereo;
  if ((e.dispMin === null) !== (e.numDisp === null)) throw invalida('estereo.dispMin y estereo.numDisp se dan juntos o ninguno', 'estereo.numDisp');
  if (e.P2 < e.P1) throw invalida('estereo.P2 no puede ser menor que estereo.P1', 'estereo.P2');
  // El costo agregado se guarda en 16 bits (anexo A.2): 62 es el costo Census máximo.
  if (e.direcciones * (62 + Math.max(e.P2, e.P2min)) >= 65536) throw invalida('estereo.P2 o P2min demasiado grandes: el costo agregado desborda 16 bits', 'estereo.P2');
  return o;
}
