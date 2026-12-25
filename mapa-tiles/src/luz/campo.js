import { ErrorMapaTiles } from '../nucleo/errores.js';
import { calcularVision } from './vision.js';

const LADO_MAXIMO = 1024;

/**
 * Ventana toroidal de luz y niebla por tile. `datos` guarda 2 bytes por tile, luz y exploración (una textura RG8
 * de lado x lado), con el tile (tx, ty) en `((ty & m) * lado + (tx & m)) * 2`, donde m = lado - 1.
 *
 * `x0`, `y0` son el primer tile de la ventana. `version` sube con cada cambio de datos o de ventana.
 * [filaDesde, filaHasta) son las filas de la textura cambiadas y sin subir (filaHasta excluida). Quien las sube
 * las vacía con `filaDesde = lado; filaHasta = 0`.
 *
 * @param {Object} [opciones]
 * @param {number} [opciones.lado]  potencia de 2, de 2 a 1024
 * @param {number} [opciones.ambiente]  luz mínima, entero de 0 a 255
 * @param {Object|null} [opciones.proyeccion]  solo hace falta en hexagonales y escalonadas, para `agregarFoco`
 */
export function crearCampoLuz({ lado = 256, ambiente = 0, proyeccion = null } = {}) {
  if (!Number.isInteger(lado) || lado < 2 || lado > LADO_MAXIMO || (lado & (lado - 1)) !== 0) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearCampoLuz: lado debe ser una potencia de 2 de 2 a ${LADO_MAXIMO} (${lado})`);
  }
  if (!Number.isInteger(ambiente) || ambiente < 0 || ambiente > 255) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearCampoLuz: ambiente debe ser un entero de 0 a 255 (${ambiente})`);
  }
  const m = lado - 1;
  const mitad = lado >> 1;
  const celdas = lado * lado;
  const datos = new Uint8Array(celdas * 2);
  if (ambiente > 0) for (let i = 0; i < celdas; i++) datos[i * 2] = ambiente;

  function ensuciar(desde, hasta) {
    if (desde < campo.filaDesde) campo.filaDesde = desde;
    if (hasta > campo.filaHasta) campo.filaHasta = hasta;
  }

  function limpiarTodo() {
    for (let i = 0; i < celdas; i++) {
      datos[i * 2] = ambiente;
      datos[i * 2 + 1] = 0;
    }
  }

  function limpiarColumnas(desde, cantidad) {
    for (let k = 0; k < cantidad; k++) {
      const columna = (desde + k) & m;
      for (let fila = 0; fila < lado; fila++) {
        const i = (fila * lado + columna) * 2;
        datos[i] = ambiente;
        datos[i + 1] = 0;
      }
    }
    ensuciar(0, lado);
  }

  function limpiarFilas(desde, cantidad) {
    for (let k = 0; k < cantidad; k++) {
      const fila = (desde + k) & m;
      const fin = (fila + 1) * lado * 2;
      for (let i = fila * lado * 2; i < fin; i += 2) {
        datos[i] = ambiente;
        datos[i + 1] = 0;
      }
      ensuciar(fila, fila + 1);
    }
  }

  // Estado del foco en curso. Las opciones y `visitar` se crean una vez: agregarFoco no asigna memoria.
  let intensidadFoco = 0;
  let radio2Foco = 0;
  function visitar(tx, ty, distancia2) {
    // Siempre un entero: un número con decimales que cruza la llamada se guarda en el heap.
    campo.sumar(tx, ty, distancia2 === 0 ? intensidadFoco : (intensidadFoco * (radio2Foco - distancia2) / radio2Foco) | 0);
  }
  const vision = { tx: 0, ty: 0, radio: 0, bloquea: null, visitar, proyeccion };

  const campo = {
    lado,
    ambiente,
    datos,
    x0: -mitad,
    y0: -mitad,
    version: 1,
    filaDesde: 0,
    filaHasta: lado,

    /** Centra la ventana en (tx, ty). Lo que entra queda con luz ambiente y sin explorar. */
    centrar(tx, ty) {
      const x0 = Math.floor(tx) - mitad;
      const y0 = Math.floor(ty) - mitad;
      const dx = x0 - campo.x0;
      const dy = y0 - campo.y0;
      if (dx === 0 && dy === 0) return;
      if (Math.abs(dx) >= lado || Math.abs(dy) >= lado) {
        limpiarTodo();
        ensuciar(0, lado);
      } else {
        if (dx > 0) limpiarColumnas(campo.x0 + lado, dx);
        else if (dx < 0) limpiarColumnas(x0, -dx);
        if (dy > 0) limpiarFilas(campo.y0 + lado, dy);
        else if (dy < 0) limpiarFilas(y0, -dy);
      }
      campo.x0 = x0;
      campo.y0 = y0;
      campo.version++;
    },

    /** Deja la luz en `ambiente` y conserva la exploración. Se llama antes de volver a poner los focos. */
    iniciar() {
      let primera = lado, ultima = -1;
      for (let i = 0; i < celdas; i++) {
        if (datos[i * 2] === ambiente) continue;
        datos[i * 2] = ambiente;
        const fila = (i / lado) | 0;
        if (fila < primera) primera = fila;
        ultima = fila;
      }
      if (ultima < 0) return;
      ensuciar(primera, ultima + 1);
      campo.version++;
    },

    /** Luz y exploración quedan en el máximo entre lo que había e `intensidad`. Fuera de la ventana no hace nada. */
    sumar(tx, ty, intensidad) {
      if (((tx - campo.x0) >>> 0) >= lado || ((ty - campo.y0) >>> 0) >= lado) return;
      const valor = intensidad > 255 ? 255 : intensidad | 0;
      const fila = ty & m;
      const i = (fila * lado + (tx & m)) * 2;
      let cambio = false;
      if (valor > datos[i]) {
        datos[i] = valor;
        cambio = true;
      }
      if (valor > datos[i + 1]) {
        datos[i + 1] = valor;
        cambio = true;
      }
      if (!cambio) return;
      ensuciar(fila, fila + 1);
      campo.version++;
    },

    /** Foco con sombras: ilumina lo visible desde (tx, ty) con intensidad * (1 - d² / radio²). */
    agregarFoco(tx, ty, radio, intensidad, bloquea) {
      intensidadFoco = intensidad;
      radio2Foco = radio * radio;
      vision.tx = tx;
      vision.ty = ty;
      vision.radio = radio;
      vision.bloquea = bloquea;
      calcularVision(vision);
    },

    /** Copia la exploración a `destino` (lado * lado bytes), por filas desde el tile (x0, y0). */
    leerExploracion(destino) {
      exigirLargo(destino, 'leerExploracion');
      for (let f = 0; f < lado; f++) {
        const base = ((campo.y0 + f) & m) * lado;
        for (let c = 0; c < lado; c++) destino[f * lado + c] = datos[(base + ((campo.x0 + c) & m)) * 2 + 1];
      }
    },

    /** Restaura lo guardado con `leerExploracion`. La ventana tiene que estar en el mismo x0, y0. */
    escribirExploracion(origen) {
      exigirLargo(origen, 'escribirExploracion');
      for (let f = 0; f < lado; f++) {
        const base = ((campo.y0 + f) & m) * lado;
        for (let c = 0; c < lado; c++) datos[(base + ((campo.x0 + c) & m)) * 2 + 1] = origen[f * lado + c];
      }
      ensuciar(0, lado);
      campo.version++;
    },
  };

  function exigirLargo(arreglo, funcion) {
    if (arreglo?.length !== celdas) {
      throw new ErrorMapaTiles('OPCION_INVALIDA', `${funcion}: se esperaban ${celdas} bytes (${arreglo?.length})`);
    }
  }

  return campo;
}
