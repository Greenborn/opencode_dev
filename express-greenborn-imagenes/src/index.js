import { normalizarConfig } from './config.js';
import { crearGestor } from './gestor.js';
import { crearRouter } from './router.js';

export { ANCHOS_PANTALLA } from './anchos.js';
export { ErrorImagen } from './errores.js';
export { optimizarImagen } from './optimizar.js';
export { descargarImagen, ipPrivada } from './descarga.js';

/** Crea el gestor de imágenes y su router Express. Opciones en el README. */
export function createImagenes(opciones) {
  const config = normalizarConfig(opciones);
  const gestor = crearGestor(config);
  return { ...gestor, anchos: config.anchos, router: crearRouter(config, gestor) };
}
