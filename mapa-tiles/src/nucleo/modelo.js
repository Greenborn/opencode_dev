// ModeloMapa: formato neutro (objetos planos y TypedArrays) entre importadores, formato binario y mapa.
// Contrato en PLAN_MAPA_TILES.md, sección 5.8.
import { noImplementado } from './errores.js';

/** Valida un ModeloMapa y lanza ErrorMapaTiles('MODELO_INVALIDO') con la ruta del campo. @returns {Object} el mismo modelo */
export function validarModelo(modelo) {
  noImplementado('validarModelo', 'T07');
}

/** Reasigna los ids para conservar solo los tiles usados (y sus cuadros de animación). @returns {{modelo:Object, idsOriginales:Uint32Array}} */
export function compactarModelo(modelo) {
  noImplementado('compactarModelo', 'T07');
}

/** @returns {Object} Mapa con capas y chunks cargados. La proyección la elige quien llama para no importar las demás. */
export function crearMapaDesdeModelo(modelo, { proyeccion, atlas }) {
  noImplementado('crearMapaDesdeModelo', 'T07');
}
