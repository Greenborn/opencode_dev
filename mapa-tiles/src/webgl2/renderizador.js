// Orquesta el cuadro: residencia de chunks, subidas y un draw call por capa.
// Contratos en PLAN_MAPA_TILES.md, secciones 5.7 y 6.
import { noImplementado } from '../nucleo/errores.js';

/**
 * @param {Object} opciones
 * @param {HTMLCanvasElement|OffscreenCanvas} [opciones.lienzo]  o bien `gl`
 * @param {WebGL2RenderingContext} [opciones.gl]  contexto propio, para convivir con otro motor
 * @param {Object} opciones.mapa
 * @param {Object} opciones.camara
 * @param {Object} opciones.atlas  atlas por defecto de las capas
 * @param {Object|null} [opciones.animador]  de `crearAnimador`; sin él los tiles animados quedan fijos
 * @param {Array<Object>} [opciones.pasadas]  sprites, luz, imagen (contrato Pasada, 5.7)
 * @param {256|1024|4096} [opciones.ranuras]  chunks residentes en GPU: 0,5, 2 u 8 MB
 * @param {number} [opciones.subidasPorCuadro]
 * @param {number} [opciones.instanciasMaximas]  tope por capa con el que se calcula `zoomMinimoSugerido`
 * @param {'auto'|'instancias'|'campo'} [opciones.ruta]
 * @param {number} [opciones.fondo]  0xRRGGBB
 * @returns {Object} { dibujar, redimensionar, cargarChunksVisibles, invalidarEstado, zoomMinimoSugerido, metricas, contextoPerdido, destruir }
 */
export function crearRenderizadorWebGL2({ lienzo, gl, mapa, camara, atlas, animador = null, pasadas = [], ranuras = 1024, subidasPorCuadro = 16, instanciasMaximas = 65536, ruta = 'auto', fondo = 0x000000 }) {
  noImplementado('crearRenderizadorWebGL2', 'T13');
}
