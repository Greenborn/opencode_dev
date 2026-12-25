// Operaciones sobre una celda Uint16. Puras y sin asignaciones.
// Orden de aplicación al dibujar (igual que Tiled): primero la diagonal, después H y V.
import { ID_MAXIMO, MASCARA_ID, MASCARA_VOLTEO, VOLTEO_D, VOLTEO_H, VOLTEO_V } from './constantes.js';

/** @param {number} id 0 a 8191 (0 = vacía) @param {number} [volteo] combinación de VOLTEO_* */
export function empaquetarCelda(id, volteo = 0) {
  if (!Number.isInteger(id) || id < 0 || id > ID_MAXIMO) throw new RangeError(`empaquetarCelda: id fuera de rango (${id})`);
  return id === 0 ? 0 : id | (volteo & MASCARA_VOLTEO);
}
export const idDeCelda = celda => celda & MASCARA_ID;
export const orientacionDeCelda = celda => celda & MASCARA_VOLTEO;

/** Espeja la celda tal como se ve en pantalla, con cualquier rotación previa. */
export const voltearH = celda => (celda & MASCARA_ID) === 0 ? 0 : celda ^ VOLTEO_H;
export const voltearV = celda => (celda & MASCARA_ID) === 0 ? 0 : celda ^ VOLTEO_V;

/** Rota 90 grados en sentido horario lo que se ve en pantalla. Solo tiene sentido con tiles cuadrados. */
export function rotar90(celda) {
  if ((celda & MASCARA_ID) === 0) return 0;
  return (celda & MASCARA_ID)
    | (celda & VOLTEO_V ? 0 : VOLTEO_H)
    | (celda & VOLTEO_H ? VOLTEO_V : 0)
    | (celda & VOLTEO_D ? 0 : VOLTEO_D);
}
