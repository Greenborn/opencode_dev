import { noImplementado } from '../nucleo/errores.js';

/**
 * Pan, zoom con foco e inercia a partir de acciones de controles-juego.
 * @param {Object} opciones
 * @param {Object} opciones.controles  de crearControles o crearMarco
 * @param {Object} opciones.camara
 * @param {string} opciones.desplazar  acción de tipo delta, con sensibilidad 1 (píxeles)
 * @param {string} opciones.zoom  acción de tipo escala
 * @returns {{actualizar:(dt:number)=>void, destruir:()=>void}}
 */
export function conectarCamara({ controles, camara, desplazar, zoom, inercia = true }) {
  noImplementado('conectarCamara', 'T21');
}
