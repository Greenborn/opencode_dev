// Núcleo de @greenborn/mapa-tiles: datos, cámara y utilidades. Sin dependencias ni DOM.
// Todo lo demás (proyecciones, renderizadores, sprites, colisiones...) se importa por subpath.
export * from './nucleo/constantes.js';
export { empaquetarCelda, idDeCelda, orientacionDeCelda, voltearH, voltearV, rotar90 } from './nucleo/celda.js';
export { ErrorMapaTiles } from './nucleo/errores.js';
export { crearMapa } from './nucleo/mapa.js';
export { crearCamara } from './nucleo/camara.js';
export { crearMapaDesdeModelo, validarModelo, compactarModelo } from './nucleo/modelo.js';
export { soportaWebGL2 } from './nucleo/soporte.js';
