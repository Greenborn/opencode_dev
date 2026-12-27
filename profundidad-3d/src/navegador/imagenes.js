// Entrada y salida en el navegador. Tarea T11 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';
import { esNombreDeArchivo, REGLA_DE_NOMBRE } from '../nucleo/nombres.js';

const TIPOS = ['image/jpeg', 'image/png'];

// El detalle lleva solo texto para que pueda clonarse; el error original queda en `cause`.
function fallo(mensaje, causa = null) {
  const texto = causa === null ? mensaje : `${mensaje}: ${causa.message}`;
  const error = new ErrorProfundidad('CARGA_FALLIDA', texto, causa === null ? null : { causa: String(causa.message) });
  if (causa !== null) error.cause = causa;
  return error;
}

function opcionInvalida(mensaje, clave) {
  return new ErrorProfundidad('OPCION_INVALIDA', mensaje, { clave });
}

function crearLienzo(ancho, alto) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(ancho, alto);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  return lienzo;
}

function contexto2d(lienzo) {
  const contexto = lienzo.getContext('2d', { willReadFrequently: true });
  if (contexto === null) throw fallo('no se pudo crear el contexto 2D del lienzo');
  return contexto;
}

async function descargarBlob(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`el servidor respondió ${respuesta.status} ${respuesta.statusText}`.trim());
  return respuesta.blob();
}

/**
 * Carga una imagen, aplica la orientación EXIF y la reduce si su lado mayor supera ladoMaximo.
 * @param {File|Blob|string|URL} origen
 * @param {{ladoMaximo?:number}} [opciones]
 * @returns {Promise<import('../nucleo/mapas.js').ImagenRGBA>}
 * @throws {ErrorProfundidad} CARGA_FALLIDA, con la causa; OPCION_INVALIDA si ladoMaximo no es un entero positivo
 */
export async function cargarImagen(origen, { ladoMaximo = 4096 } = {}) {
  if (!Number.isInteger(ladoMaximo) || ladoMaximo < 1) throw opcionInvalida('ladoMaximo debe ser un entero positivo', 'ladoMaximo');
  const esUrl = (typeof origen === 'string' && origen !== '') || origen instanceof URL;
  if (!esUrl && !(origen instanceof Blob)) throw fallo('el origen debe ser un File, un Blob o una URL');
  let bitmap = null;
  try {
    const blob = esUrl ? await descargarBlob(origen) : origen;
    bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    // Las medidas del bitmap ya tienen la orientación aplicada. Nunca se amplía.
    const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height));
    const ancho = Math.max(1, Math.round(bitmap.width * escala));
    const alto = Math.max(1, Math.round(bitmap.height * escala));
    const contexto = contexto2d(crearLienzo(ancho, alto));
    contexto.imageSmoothingQuality = 'high';
    contexto.drawImage(bitmap, 0, 0, ancho, alto);
    return { ancho, alto, datos: contexto.getImageData(0, 0, ancho, alto).data };
  } catch (error) {
    if (error instanceof ErrorProfundidad) throw error;
    throw fallo('no se pudo cargar la imagen', error);
  } finally {
    if (bitmap !== null) bitmap.close();
  }
}

/**
 * Ajusta el tamaño del lienzo y dibuja.
 * @param {import('../nucleo/mapas.js').ImagenRGBA} imagen
 * @param {HTMLCanvasElement|OffscreenCanvas} lienzo
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA, o CARGA_FALLIDA si el lienzo no tiene contexto 2D
 */
export function dibujarEnLienzo(imagen, lienzo) {
  validarPlano(imagen, 'imagen', [Uint8ClampedArray], 4); // antes de reservar el lienzo
  lienzo.width = imagen.ancho;
  lienzo.height = imagen.alto;
  const contexto = contexto2d(lienzo);
  const pixeles = contexto.createImageData(imagen.ancho, imagen.alto);
  pixeles.data.set(imagen.datos);
  contexto.putImageData(pixeles, 0, 0);
}

/**
 * Codifica como JPEG (sin transparencia) o PNG.
 * @param {import('../nucleo/mapas.js').ImagenRGBA} imagen
 * @param {{tipo?:'image/jpeg'|'image/png', calidad?:number, nombre?:string}} [opciones] calidad entre 0 y 1; nombre
 * solo admite letras sin acentos, números, ".", "_" y "-" (la regla de los exportadores) y por defecto es
 * textura.jpg o textura.png según el tipo
 * @returns {Promise<{bytes:Uint8Array, tipo:'image/jpeg'|'image/png', nombre:string}>} Textura
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA, OPCION_INVALIDA o CARGA_FALLIDA si no se pudo codificar
 */
export async function codificarImagen(imagen, { tipo = 'image/jpeg', calidad = 0.9, nombre = tipo === 'image/png' ? 'textura.png' : 'textura.jpg' } = {}) {
  validarPlano(imagen, 'imagen', [Uint8ClampedArray], 4); // antes de reservar el lienzo
  if (!TIPOS.includes(tipo)) throw opcionInvalida(`tipo debe ser ${TIPOS.join(' o ')}`, 'tipo');
  if (!(typeof calidad === 'number' && calidad >= 0 && calidad <= 1)) throw opcionInvalida('calidad debe ser un número entre 0 y 1', 'calidad');
  if (!esNombreDeArchivo(nombre)) throw opcionInvalida(`nombre ${REGLA_DE_NOMBRE}`, 'nombre');
  try {
    const lienzo = crearLienzo(imagen.ancho, imagen.alto);
    dibujarEnLienzo(imagen, lienzo);
    const blob = typeof lienzo.convertToBlob === 'function'
      ? await lienzo.convertToBlob({ type: tipo, quality: calidad })
      : await new Promise(resolver => lienzo.toBlob(resolver, tipo, calidad));
    if (blob === null) throw new Error('el lienzo no devolvió datos');
    // El navegador cae a PNG sin avisar si no admite el tipo pedido.
    if (blob.type !== tipo) throw new Error(`se pidió ${tipo} y se obtuvo ${blob.type}`);
    return { bytes: new Uint8Array(await blob.arrayBuffer()), tipo, nombre };
  } catch (error) {
    if (error instanceof ErrorProfundidad) throw error;
    throw fallo('no se pudo codificar la imagen', error);
  }
}

/**
 * Ofrece el contenido como archivo para descargar.
 * @param {Uint8Array|string} contenido
 * @param {string} nombre nombre del archivo
 * @param {string} tipoMime
 * @throws {ErrorProfundidad} OPCION_INVALIDA
 */
export function descargar(contenido, nombre, tipoMime) {
  if (typeof contenido !== 'string' && !(contenido instanceof Uint8Array)) throw opcionInvalida('contenido debe ser un Uint8Array o un texto', 'contenido');
  if (typeof nombre !== 'string' || nombre === '') throw opcionInvalida('nombre debe ser un texto no vacío', 'nombre');
  if (typeof tipoMime !== 'string' || tipoMime === '') throw opcionInvalida('tipoMime debe ser un texto no vacío', 'tipoMime');
  const url = URL.createObjectURL(new Blob([contenido], { type: tipoMime }));
  try {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    try {
      enlace.click();
    } finally {
      enlace.remove();
    }
  } finally {
    // En la tarea siguiente: revocar en la misma puede cancelar la descarga.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
