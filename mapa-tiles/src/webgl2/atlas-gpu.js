// Textura de páginas y tabla de marcos de un atlas (PLAN_MAPA_TILES.md, 5.6 y 6.1). Interno.
import { ErrorMapaTiles } from '../nucleo/errores.js';

export const UNIDAD_ATLAS = 2;
export const UNIDAD_MARCOS = 4;
const ANCHO_MARCOS = 1024;            // texeles; 2 por marco
const MARCOS_POR_FILA = ANCHO_MARCOS / 2;

export function fijarMuestreo(gl, destino, minimo, maximo) {
  gl.texParameteri(destino, gl.TEXTURE_MIN_FILTER, minimo);
  gl.texParameteri(destino, gl.TEXTURE_MAG_FILTER, maximo);
  gl.texParameteri(destino, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(destino, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

/** Deja el desempaquetado de píxeles en un estado conocido: con un `gl` ajeno puede venir cambiado. */
export function prepararSubida(gl, alineacion, premultiplicar) {
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, alineacion);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
  gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplicar);
}

/**
 * Sube el atlas y libera sus páginas si se pueden recomponer.
 * @returns {{atlas:Object, textura:WebGLTexture, texturaMarcos:WebGLTexture, bytes:number, destruir:()=>void}}
 */
export function crearAtlasGpu(gl, estado, atlas) {
  const { plan, paginas, marcos, cantidadMarcos } = atlas;
  if (!paginas) throw new ErrorMapaTiles('OPCION_INVALIDA', 'el atlas no tiene páginas (se liberaron y no puede recomponerlas)');
  const { anchoPagina, altoPagina, nivelesMip } = plan, cantidadPaginas = plan.paginas;
  const lineal = atlas.filtro === 'lineal';

  const textura = gl.createTexture();
  estado.textura(UNIDAD_ATLAS, gl.TEXTURE_2D_ARRAY, textura);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, nivelesMip + 1, gl.RGBA8, anchoPagina, altoPagina, cantidadPaginas);
  let minimo = lineal ? gl.LINEAR : gl.NEAREST;
  if (nivelesMip > 0) minimo = lineal ? gl.LINEAR_MIPMAP_NEAREST : gl.NEAREST_MIPMAP_NEAREST;
  fijarMuestreo(gl, gl.TEXTURE_2D_ARRAY, minimo, lineal ? gl.LINEAR : gl.NEAREST);
  for (let p = 0; p < cantidadPaginas; p++) {
    // Los ImageBitmap (los únicos con `close`) ya vienen premultiplicados; un canvas no.
    prepararSubida(gl, 4, typeof paginas[p].close !== 'function');
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, p, anchoPagina, altoPagina, 1, gl.RGBA, gl.UNSIGNED_BYTE, paginas[p]);
  }
  if (nivelesMip > 0) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);

  const filas = Math.ceil(cantidadMarcos / MARCOS_POR_FILA);
  const datos = new Float32Array(ANCHO_MARCOS * filas * 4);
  datos.set(marcos);
  const texturaMarcos = gl.createTexture();
  estado.textura(UNIDAD_MARCOS, gl.TEXTURE_2D, texturaMarcos);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ANCHO_MARCOS, filas);
  fijarMuestreo(gl, gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
  prepararSubida(gl, 4, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ANCHO_MARCOS, filas, gl.RGBA, gl.FLOAT, datos);

  if (atlas.recomponer) atlas.liberarPaginas();

  let bytes = datos.byteLength;
  for (let n = 0; n <= nivelesMip; n++) bytes += Math.max(1, anchoPagina >> n) * Math.max(1, altoPagina >> n) * 4 * cantidadPaginas;

  return {
    atlas, textura, texturaMarcos, bytes,
    destruir() {
      gl.deleteTexture(textura);
      gl.deleteTexture(texturaMarcos);
    },
  };
}
