// Exportaciones públicas por subpath. Es el contrato: solo lo cambia el integrador (PLAN_MAPA_TILES.md, sección 5).
export const CONTRATO = {
  '.': ['LADO_CHUNK', 'BITS_CHUNK', 'MASCARA_CHUNK', 'CELDAS_CHUNK', 'MASCARA_ID', 'ID_MAXIMO', 'VOLTEO_D', 'VOLTEO_V', 'VOLTEO_H',
    'MASCARA_VOLTEO', 'LADO_DIRECTORIO', 'CAPAS_MAXIMAS', 'CHUNK_OPACO', 'CHUNK_ANIMADO', 'empaquetarCelda', 'idDeCelda',
    'orientacionDeCelda', 'voltearH', 'voltearV', 'rotar90', 'ErrorMapaTiles', 'crearMapa', 'crearCamara', 'crearMapaDesdeModelo',
    'validarModelo', 'compactarModelo', 'soportaWebGL2'],
  './proyecciones': ['ortogonal', 'isometrica', 'hexagonal', 'isometricaEscalonada'],
  './atlas': ['planificarAtlas', 'cargarAtlas', 'crearAtlas'],
  './webgl2': ['crearRenderizadorWebGL2', 'pasadaImagen'],
  './canvas2d': ['crearRenderizadorCanvas2D'],
  './sprites': ['crearLoteSprites', 'ordenarPorClave', 'pasadaSprites'],
  './animaciones': ['crearAnimador'],
  './autotile': ['BLOB_47', 'mascaraVecinos', 'reglasBlob47', 'reglasAristas16', 'reglasEsquinas16', 'reglasHex64', 'aplicarAutotile'],
  './colisiones': ['FORMA', 'crearFormas', 'crearColisionador', 'crearResultado'],
  './caminos': ['crearRejilla', 'crearBuscador', 'crearCampoFlujo', 'crearBuscadorEnWorker'],
  './caminos/worker': [],
  './luz': ['crearCampoLuz', 'calcularVision', 'pasadaLuz'],
  './tiled': ['importarTMJ'],
  './tiled/tmx': ['importarTMX'],
  './binario': ['codificarMapa', 'decodificarMapa', 'leerIndice', 'leerChunk'],
  './streaming': ['crearGestorChunks'],
  './bucle': ['crearMedidor', 'crearBucle', 'crearCalidadAdaptativa'],
  './controles': ['conectarCamara'],
};

const PAQUETE = '@greenborn/mapa-tiles';
/** Importa un subpath por el nombre público: también comprueba el campo `exports`. */
export const importar = subpath => import(PAQUETE + subpath.slice(1));

/** Tarea pendiente de una función del andamiaje, o null si ya está implementada. */
export function tareaPendiente(valor) {
  if (typeof valor !== 'function') return null;
  return Function.prototype.toString.call(valor).match(/noImplementado\(\s*'[^']+',\s*'(T\d+)'\s*\)/)?.[1] ?? null;
}
