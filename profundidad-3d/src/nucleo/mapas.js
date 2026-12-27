// Tipos de datos del paquete (PLAN_PROFUNDIDAD_3D.md, 5.1). Índice y * ancho + x, origen arriba a la izquierda.
/** @typedef {{ancho:number, alto:number, datos:Uint8ClampedArray}} ImagenRGBA 4 por píxel, alfa sin premultiplicar */
/** @typedef {{ancho:number, alto:number, datos:Uint8Array}} ImagenGris */
/** @typedef {{ancho:number, alto:number, datos:Float32Array}} Mapa NaN = inválido */
/** @typedef {{ancho:number, alto:number, datos:Uint8Array}} Mascara 0 o 1 */
/** @typedef {Float64Array} Homografia 9 valores por filas; lleva (x, y, 1) del original al rectificado */
/** @typedef {Float64Array} Pares 4 valores por par: xi, yi, xd, yd */
import { ErrorProfundidad } from './errores.js';

function validarMedidas(ancho, alto) {
  if (!Number.isInteger(ancho) || !Number.isInteger(alto) || ancho < 1 || alto < 1) {
    throw new ErrorProfundidad('IMAGEN_INVALIDA', `medidas inválidas: ${ancho} x ${alto}`, { ancho, alto });
  }
}

/**
 * @param {number} ancho
 * @param {number} alto
 * @param {number} [valor] con el que se llena; por defecto NaN (inválido)
 * @returns {Mapa}
 */
export function crearMapa(ancho, alto, valor = NaN) {
  validarMedidas(ancho, alto);
  const datos = new Float32Array(ancho * alto);
  if (valor !== 0) datos.fill(valor);
  return { ancho, alto, datos };
}

/**
 * @param {number} ancho
 * @param {number} alto
 * @returns {Mascara} en cero
 */
export function crearMascara(ancho, alto) {
  validarMedidas(ancho, alto);
  return { ancho, alto, datos: new Uint8Array(ancho * alto) };
}
