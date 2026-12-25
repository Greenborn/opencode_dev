import { ErrorMapaTiles } from '../nucleo/errores.js';
import { crearMedidor } from './medidor.js';

// Un salto mayor (pestaña oculta, depurador) no es un cuadro lento.
const SALTO_MS = 250;
// Margen en segundos para que el redondeo no atrase un paso cuando el cuadro mide justo lo mismo que el paso.
const TOLERANCIA = 1e-9;
// Posiciones del estado numérico: en un Float64Array, escribirlas no asigna memoria.
const ANTERIOR = 0, ACUMULADO = 1;

/**
 * Bucle con paso fijo e interpolación. `dibujar` solo corre si `hayCambios` lo pide: ahorra batería.
 * @param {Object} opciones
 * @param {(paso:number)=>void} opciones.actualizar recibe `pasoFijo`, en segundos
 * @param {(ahoraMs:number, alfa:number)=>void} opciones.dibujar `alfa`: fracción de paso pendiente, de 0 a 1
 * @param {()=>boolean} [opciones.hayCambios] sin ella se dibuja en todos los cuadros
 * @param {number} [opciones.pasoFijo] en segundos
 * @param {number} [opciones.pasosMaximos] pasos por cuadro; el tiempo que exceda se descarta
 * @param {(fn:(ahoraMs:number)=>void)=>*} [opciones.pedirCuadro] por defecto, `requestAnimationFrame`
 * @param {(id:*)=>void} [opciones.cancelarCuadro] por defecto, `cancelAnimationFrame`
 * @returns {{iniciar:Function, detener:Function, activo:boolean, medidorCuadro:Object, medidorCpu:Object}}
 */
export function crearBucle({ actualizar, dibujar, hayCambios, pasoFijo = 1 / 60, pasosMaximos = 5, pedirCuadro, cancelarCuadro }) {
  if (pedirCuadro === undefined && typeof globalThis.requestAnimationFrame === 'function') {
    pedirCuadro = globalThis.requestAnimationFrame.bind(globalThis);
  }
  if (cancelarCuadro === undefined && typeof globalThis.cancelAnimationFrame === 'function') {
    cancelarCuadro = globalThis.cancelAnimationFrame.bind(globalThis);
  }
  exigirFuncion('actualizar', actualizar);
  exigirFuncion('dibujar', dibujar);
  if (hayCambios !== undefined) exigirFuncion('hayCambios', hayCambios);
  exigirFuncion('pedirCuadro', pedirCuadro);
  exigirFuncion('cancelarCuadro', cancelarCuadro);
  if (!(Number.isFinite(pasoFijo) && pasoFijo > 0)) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearBucle: "pasoFijo" tiene que ser un número mayor que 0, se recibió ${pasoFijo}`);
  }
  if (!(Number.isInteger(pasosMaximos) && pasosMaximos > 0)) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearBucle: "pasosMaximos" tiene que ser un entero mayor que 0, se recibió ${pasosMaximos}`);
  }

  const medidorCuadro = crearMedidor(), medidorCpu = crearMedidor();
  const estado = new Float64Array(2);
  let activo = false, primero = true, pedido = null;
  let tanda = 0;   // cambia al detener: un cuadro en curso se entera de que quedó viejo

  function cuadro(ahora) {
    if (!activo) return;
    // Se pide antes de trabajar: una excepción del consumidor no deja el bucle colgado.
    pedido = pedirCuadro(cuadro);
    const propia = tanda;
    const inicio = performance.now();
    let medir = false;
    if (primero) primero = false;
    else {
      const transcurrido = ahora - estado[ANTERIOR];
      if (transcurrido > SALTO_MS) estado[ACUMULADO] = pasoFijo;
      else {
        if (transcurrido > 0) estado[ACUMULADO] += transcurrido / 1000;
        medidorCuadro.registrar(transcurrido);
        medir = true;
      }
    }
    estado[ANTERIOR] = ahora;

    let pasos = 0;
    while (pasos < pasosMaximos && estado[ACUMULADO] >= pasoFijo - TOLERANCIA) {
      estado[ACUMULADO] -= pasoFijo;
      pasos++;
      actualizar(pasoFijo);
      if (propia !== tanda) return;
    }
    // Espiral: si no se llega a tiempo, el atraso se descarta.
    if (estado[ACUMULADO] >= pasoFijo - TOLERANCIA || estado[ACUMULADO] < 0) estado[ACUMULADO] = 0;

    if (hayCambios === undefined || hayCambios()) dibujar(ahora, estado[ACUMULADO] / pasoFijo);
    if (medir) medidorCpu.registrar(performance.now() - inicio);
  }

  return {
    get activo() { return activo; },
    medidorCuadro,
    medidorCpu,
    iniciar() {
      if (activo) return;
      activo = true;
      primero = true;
      estado[ACUMULADO] = 0;
      pedido = pedirCuadro(cuadro);
    },
    detener() {
      if (!activo) return;
      activo = false;
      tanda++;
      cancelarCuadro(pedido);
      pedido = null;
    },
  };
}

function exigirFuncion(nombre, valor) {
  if (typeof valor !== 'function') {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearBucle: "${nombre}" tiene que ser una función, se recibió ${valor}`);
  }
}
