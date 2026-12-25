// Colisiones contra tiles para proyecciones rectas; consultas por celda para todas. Sin asignaciones.
import { noImplementado } from '../nucleo/errores.js';

/** Resultado reutilizable de moverCaja y lanzarRayo. */
export function crearResultado() {
  return {
    x: 0, y: 0, choqueX: 0, choqueY: 0, enSuelo: false, enPendiente: false, sensores: 0,
    impacto: false, tx: 0, ty: 0, distancia: 0, normalX: 0, normalY: 0,
  };
}

/** @returns {{formaEn:Function, solapa:Function, moverCaja:Function, lanzarRayo:Function, celdaLibre:Function}} */
export function crearColisionador({ mapa, capas, formas }) {
  noImplementado('crearColisionador', 'T09');
}
