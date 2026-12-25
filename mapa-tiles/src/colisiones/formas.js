import { ID_MAXIMO } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

/** Tipos de forma por tile. PENDIENTE usa alturas izquierda y derecha en 1/255 del alto del tile. */
export const FORMA = Object.freeze({ VACIA: 0, SOLIDA: 1, UN_SENTIDO: 2, PENDIENTE: 3, SENSOR: 4 });

function exigirEntero(nombre, valor, minimo, maximo) {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `formas.fijar: ${nombre} debe ser un entero de ${minimo} a ${maximo} (${valor})`);
  }
}

/**
 * Tabla id -> forma, en TypedArrays de 8192 entradas.
 * `fijar(id, tipo, izquierda = 255, derecha = 255, categoria = 0)`:
 * - `izquierda` y `derecha`: en PENDIENTE, altura del piso en cada lado del tile, de 0 (base) a 255 (borde superior).
 * - `categoria`: en SENSOR, bit (0 a 30) que se enciende en `resultado.sensores`.
 * `haySensores` queda en true desde que se fija algún SENSOR.
 * @returns {{tipo:Uint8Array, izquierda:Uint8Array, derecha:Uint8Array, categoria:Uint8Array, haySensores:boolean, fijar:Function}}
 */
export function crearFormas() {
  const formas = {
    tipo: new Uint8Array(ID_MAXIMO + 1),
    izquierda: new Uint8Array(ID_MAXIMO + 1),
    derecha: new Uint8Array(ID_MAXIMO + 1),
    categoria: new Uint8Array(ID_MAXIMO + 1),
    haySensores: false,
    fijar(id, tipo, izquierda = 255, derecha = 255, categoria = 0) {
      exigirEntero('id', id, 1, ID_MAXIMO);   // el 0 es la celda vacía
      exigirEntero('tipo', tipo, FORMA.VACIA, FORMA.SENSOR);
      exigirEntero('izquierda', izquierda, 0, 255);
      exigirEntero('derecha', derecha, 0, 255);
      exigirEntero('categoria', categoria, 0, 30);
      formas.tipo[id] = tipo;
      formas.izquierda[id] = izquierda;
      formas.derecha[id] = derecha;
      formas.categoria[id] = categoria;
      if (tipo === FORMA.SENSOR) formas.haySensores = true;
    },
  };
  return formas;
}
