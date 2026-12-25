import { ErrorMapaTiles } from '../nucleo/errores.js';
import { crearMedidor } from './medidor.js';

const ESCALON = 0.25;
const MUESTRAS = 90;
const SALTO_MS = 250;            // igual que en el bucle: no es un cuadro lento
const EVALUAR_CADA_MS = 250;     // el percentil ordena: no se calcula en cada cuadro
const FACTOR_BAJAR = 1.15, FACTOR_SUBIR = 1.05;
const ESPERA_BAJAR_MS = 1000, ESPERA_SUBIR_MS = 5000;
const RECAIDA_MS = 10000, BLOQUEO_MS = 60000;
// Posiciones del estado numérico: en un Float64Array, escribirlas no asigna memoria.
const RELOJ = 0, EVALUADO = 1, LENTO = 2, RAPIDO = 3, SUBIDA = 4, BLOQUEO = 5;

/**
 * Baja o sube la densidad de píxeles según el tiempo de cuadro, con histéresis.
 * El tiempo se cuenta sumando los cuadros registrados, así que no usa ningún reloj.
 * @param {Object} opciones
 * @param {number} [opciones.dprMaximo] densidad inicial y tope
 * @param {number} [opciones.dprMinimo]
 * @param {number} [opciones.objetivoMs] tiempo de cuadro buscado, también en pantallas de 90 o 120 Hz
 * @param {(dpr:number)=>void} opciones.alCambiar
 * @returns {{registrar:(msCuadro:number)=>void, dpr:number}}
 */
export function crearCalidadAdaptativa({ dprMaximo = 2, dprMinimo = 1, objetivoMs = 16.7, alCambiar }) {
  if (typeof alCambiar !== 'function') {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearCalidadAdaptativa: "alCambiar" tiene que ser una función, se recibió ${alCambiar}`);
  }
  if (!(Number.isFinite(dprMinimo) && Number.isFinite(dprMaximo) && dprMinimo > 0 && dprMinimo <= dprMaximo)) {
    throw new ErrorMapaTiles('OPCION_INVALIDA',
      `crearCalidadAdaptativa: se necesita 0 < dprMinimo <= dprMaximo, se recibió ${dprMinimo} y ${dprMaximo}`);
  }
  if (!(Number.isFinite(objetivoMs) && objetivoMs > 0)) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearCalidadAdaptativa: "objetivoMs" tiene que ser un número mayor que 0, se recibió ${objetivoMs}`);
  }

  const medidor = crearMedidor({ muestras: MUESTRAS });
  const estado = new Float64Array(6);
  estado[SUBIDA] = -Infinity;
  let dpr = dprMaximo;

  function cambiar(nuevo) {
    dpr = nuevo;
    // El nivel nuevo se juzga solo con sus propios cuadros.
    medidor.vaciar();
    estado[LENTO] = 0;
    estado[RAPIDO] = 0;
    alCambiar(dpr);
  }

  function evaluar(tramo) {
    const p80 = medidor.percentil(0.8);
    estado[LENTO] = p80 > objetivoMs * FACTOR_BAJAR ? estado[LENTO] + tramo : 0;
    estado[RAPIDO] = p80 < objetivoMs * FACTOR_SUBIR ? estado[RAPIDO] + tramo : 0;
    if (estado[LENTO] >= ESPERA_BAJAR_MS && dpr > dprMinimo) {
      if (estado[RELOJ] - estado[SUBIDA] < RECAIDA_MS) estado[BLOQUEO] = estado[RELOJ] + BLOQUEO_MS;
      estado[SUBIDA] = -Infinity;
      cambiar(Math.max(dprMinimo, dpr - ESCALON));
    } else if (estado[RAPIDO] >= ESPERA_SUBIR_MS && dpr < dprMaximo && estado[RELOJ] >= estado[BLOQUEO]) {
      estado[SUBIDA] = estado[RELOJ];
      cambiar(Math.min(dprMaximo, dpr + ESCALON));
    }
  }

  return {
    get dpr() { return dpr; },
    registrar(msCuadro) {
      // También descarta NaN y negativos.
      if (!(msCuadro > 0 && msCuadro <= SALTO_MS)) return;
      medidor.registrar(msCuadro);
      estado[RELOJ] += msCuadro;
      const tramo = estado[RELOJ] - estado[EVALUADO];
      if (tramo < EVALUAR_CADA_MS) return;
      estado[EVALUADO] = estado[RELOJ];
      evaluar(tramo);
    },
  };
}
