import { noImplementado } from '../nucleo/errores.js';

/**
 * Bucle con paso fijo e interpolación. `dibujar` solo corre si `hayCambios` lo pide: ahorra batería.
 * @returns {{iniciar:Function, detener:Function, activo:boolean, medidorCuadro:Object, medidorCpu:Object}}
 */
export function crearBucle({ actualizar, dibujar, hayCambios, pasoFijo = 1 / 60, pasosMaximos = 5, pedirCuadro, cancelarCuadro }) {
  noImplementado('crearBucle', 'T06');
}
