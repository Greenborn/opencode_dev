// Cámara 2D sin DOM: posición, zoom, límites, inercia y conversión pantalla <-> mundo.
// Contrato en PLAN_MAPA_TILES.md, sección 5.5.
import { noImplementado } from './errores.js';

/**
 * @param {Object} [opciones]
 * @param {number} [opciones.x]  centro de la vista, en px de mundo
 * @param {number} [opciones.y]
 * @param {number} [opciones.zoom]  px CSS por px de mundo
 * @param {number} [opciones.zoomMinimo]
 * @param {number} [opciones.zoomMaximo]
 * @param {{x0:number,y0:number,x1:number,y1:number}|null} [opciones.limites]  en px de mundo
 * @param {boolean} [opciones.pixelPerfecto]  redondea el origen de cada capa a píxeles de dispositivo
 * @returns {Object} Camara: { x, y, zoom, ancho, alto, dpr, version, vista, fijarMedidas, mover, irA, zoomEn,
 *   impulsar, seguir, actualizar, pantallaAMundo, mundoAPantalla }
 */
export function crearCamara({ x = 0, y = 0, zoom = 1, zoomMinimo = 0.25, zoomMaximo = 8, limites = null, pixelPerfecto = true } = {}) {
  noImplementado('crearCamara', 'T03');
}
