/**
 * Redimensión, recorte y optimización de imágenes. Módulo independiente: solo
 * usa `sharp` (ni express ni disco de salida ni base), para poder usarlo fuera
 * del gestor con `@greenborn/express-greenborn-imagenes/optimizar`.
 */
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { ErrorImagen } from './errores.js';

export { ErrorImagen };

export const FORMATOS = {
  webp: { extension: 'webp', mime: 'image/webp' },
  jpeg: { extension: 'jpg', mime: 'image/jpeg' },
  png: { extension: 'png', mime: 'image/png' },
  avif: { extension: 'avif', mime: 'image/avif' },
};
export const AJUSTES = ['contener', 'recortar', 'rellenar'];
const COLOR = /^#[0-9a-fA-F]{6}$/;
export const LADO_MAXIMO = 16383; // Límite del formato WebP.
export const MAX_PIXELES = 100_000_000;

// `heif` es como sharp informa AVIF. SVG queda afuera: puede traer scripts y referencias externas.
const ENTRADAS = ['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif', 'avif'];
const EXTENSIONES_ENTRADA = { jpeg: 'jpg', png: 'png', webp: 'webp', gif: 'gif', tiff: 'tif', heif: 'avif', avif: 'avif' };

const opcionInvalida = (mensaje) => new ErrorImagen('OPCION_INVALIDA', mensaje, 400);

function validarEntero(valor, nombre, minimo, maximo) {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw opcionInvalida(`"${nombre}" debe ser un entero entre ${minimo} y ${maximo}`);
  }
}

/** Un WebP sin pérdida lleva un bloque `VP8L`; con pérdida, `VP8 `. */
function webpSinPerdida(buffer) {
  for (let posicion = 12; posicion + 8 <= buffer.length;) {
    const bloque = buffer.toString('latin1', posicion, posicion + 4);
    if (bloque === 'VP8L') return true;
    if (bloque === 'VP8 ') return false;
    const largo = buffer.readUInt32LE(posicion + 4);
    posicion += 8 + largo + (largo % 2);
  }
  return false;
}

function validarRecorte(recorte, ancho, alto) {
  const invalido = (mensaje) => new ErrorImagen('RECORTE_INVALIDO', mensaje, 400);
  if (typeof recorte !== 'object') throw invalido('"recorte" debe ser { x, y, ancho, alto }');
  const { x, y, ancho: w, alto: h } = recorte;
  if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1) {
    throw invalido('"recorte" exige enteros: x, y >= 0 y ancho, alto >= 1');
  }
  if (x + w > ancho || y + h > alto) {
    throw invalido(`El recorte se sale de la imagen (${ancho}x${alto})`);
  }
  return { left: x, top: y, width: w, height: h };
}

/** Medidas pedidas a sharp. Sin `ampliar`, el resultado nunca supera a la fuente. */
function redimension({ ancho, alto, ajuste, ampliar }, fuente) {
  if (ancho === null && alto === null) return null;
  const medidas = { width: ancho === null ? undefined : ancho, height: alto === null ? undefined : alto };
  if (ajuste === 'contener') return { ...medidas, fit: 'inside', withoutEnlargement: !ampliar };
  // `recortar` sin ampliar: se achica la medida pedida manteniendo su proporción.
  const factor = ampliar ? 1 : Math.min(1, fuente.width / ancho, fuente.height / alto);
  return {
    width: Math.max(1, Math.round(ancho * factor)),
    height: Math.max(1, Math.round(alto * factor)),
    fit: 'cover',
  };
}

/**
 * `rellenar`: la imagen entra entera y lo que falta hasta la medida pedida se pinta
 * con `fondo`, así la salida mide siempre `ancho` x `alto`.
 */
function rellenado({ ancho, alto, ampliar, fondo }, fuente) {
  const entera = Math.min(ancho / fuente.width, alto / fuente.height);
  const factor = ampliar ? entera : Math.min(1, entera);
  const width = Math.min(ancho, Math.max(1, Math.round(fuente.width * factor)));
  const height = Math.min(alto, Math.max(1, Math.round(fuente.height * factor)));
  const top = Math.floor((alto - height) / 2);
  const left = Math.floor((ancho - width) / 2);
  return {
    medidas: { width, height, fit: 'fill' },
    bordes: { top, bottom: alto - height - top, left, right: ancho - width - left, background: fondo },
  };
}

function codificar(imagen, formato, calidad, sinPerdida) {
  if (formato === 'png') return imagen.png({ compressionLevel: 9, adaptiveFiltering: true });
  if (formato === 'jpeg') {
    // JPEG no tiene transparencia: sin fondo explícito quedaría negra.
    return imagen.flatten({ background: '#ffffff' })
      .jpeg({ quality: calidad, mozjpeg: true, chromaSubsampling: calidad >= 90 ? '4:4:4' : '4:2:0' });
  }
  if (formato === 'webp') {
    return imagen.webp(sinPerdida ? { lossless: true } : { quality: calidad, smartSubsample: true });
  }
  return imagen.avif(sinPerdida ? { lossless: true } : { quality: calidad });
}

/**
 * Optimiza una imagen (Buffer o ruta). Orden: orientación EXIF, sRGB, recorte,
 * redimensión y codificación. No conserva metadatos. Devuelve `{ data, info }`.
 * Las opciones y lo que significa "sin degradación visible" están en el README.
 */
export async function optimizarImagen(entrada, opciones = {}) {
  const {
    ancho = null,
    alto = null,
    ajuste = 'contener',
    fondo = '#ffffff',
    ampliar = false,
    recorte = null,
    formato = 'webp',
    calidad = 90,
    sinPerdida = 'auto',
    ppp = null,
    maxPixeles = MAX_PIXELES,
    logger = console,
  } = opciones;

  if (!Buffer.isBuffer(entrada) && typeof entrada !== 'string') {
    throw new ErrorImagen('ENTRADA_INVALIDA', 'La imagen debe ser un Buffer o la ruta de un archivo');
  }
  if (ancho !== null) validarEntero(ancho, 'ancho', 1, LADO_MAXIMO);
  if (alto !== null) validarEntero(alto, 'alto', 1, LADO_MAXIMO);
  if (!AJUSTES.includes(ajuste)) throw opcionInvalida(`"ajuste" debe ser uno de: ${AJUSTES.join(', ')}`);
  if (ajuste !== 'contener' && (ancho === null || alto === null)) {
    throw opcionInvalida(`El ajuste "${ajuste}" exige "ancho" y "alto"`);
  }
  if (typeof fondo !== 'string' || !COLOR.test(fondo)) throw opcionInvalida('"fondo" debe ser un color #rrggbb');
  if (!Object.hasOwn(FORMATOS, formato)) {
    throw opcionInvalida(`"formato" debe ser uno de: ${Object.keys(FORMATOS).join(', ')}`);
  }
  validarEntero(calidad, 'calidad', 1, 100);
  if (![true, false, 'auto'].includes(sinPerdida)) throw opcionInvalida('"sinPerdida" debe ser true, false o \'auto\'');
  if (sinPerdida === true && formato === 'jpeg') throw opcionInvalida('JPEG no admite compresión sin pérdida');
  if (ppp !== null) validarEntero(ppp, 'ppp', 1, 2400);

  const traducir = (error) => {
    if (error instanceof ErrorImagen) return error;
    logger.warn(`[imagenes] No se pudo procesar la imagen: ${error.message}`);
    const traducido = /pixel limit/i.test(error.message)
      ? new ErrorImagen('IMAGEN_DEMASIADO_GRANDE', `La imagen supera los ${maxPixeles} píxeles`, 413)
      : new ErrorImagen('IMAGEN_ILEGIBLE', 'El archivo no es una imagen válida', 415);
    traducido.cause = error;
    return traducido;
  };

  const buffer = Buffer.isBuffer(entrada) ? entrada : await readFile(entrada);
  try {
    const metadatos = await sharp(buffer, { limitInputPixels: maxPixeles }).metadata();
    if (!ENTRADAS.includes(metadatos.format)) {
      throw new ErrorImagen('FORMATO_NO_PERMITIDO', `Formato no permitido: ${metadatos.format}`, 415);
    }

    // Píxeles crudos ya orientados: no arrastran EXIF (incluye la ubicación GPS) y
    // el recorte se mide sobre la imagen tal como la ve el usuario.
    const base = await sharp(buffer, { limitInputPixels: maxPixeles })
      .rotate()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = base.info;
    const region = recorte === null ? null : validarRecorte(recorte, width, height);

    let imagen = sharp(base.data, { raw: { width, height, channels }, limitInputPixels: maxPixeles });
    if (region) imagen = imagen.extract(region);
    const fuente = region === null ? { width, height } : region;
    if (ajuste === 'rellenar') {
      const { medidas, bordes } = rellenado({ ancho, alto, ampliar, fondo }, fuente);
      // La transparencia se apoya en el mismo fondo que los bordes.
      imagen = imagen.flatten({ background: fondo }).resize(medidas).extend(bordes);
    } else {
      const medidas = redimension({ ancho, alto, ajuste, ampliar }, fuente);
      if (medidas) imagen = imagen.resize(medidas);
    }

    const graficos = metadatos.format === 'png' || metadatos.format === 'gif'
      || (metadatos.format === 'webp' && webpSinPerdida(buffer));
    const exacta = formato === 'png' || (formato !== 'jpeg' && (sinPerdida === 'auto' ? graficos : sinPerdida));
    imagen = codificar(imagen, formato, calidad, exacta);
    if (ppp !== null) imagen = imagen.withMetadata({ density: ppp });

    const salida = await imagen.toBuffer({ resolveWithObject: true });
    return {
      data: salida.data,
      info: {
        ancho: salida.info.width,
        alto: salida.info.height,
        formato,
        ...FORMATOS[formato],
        bytes: salida.data.length,
        sinPerdida: exacta,
        recorte: region === null ? null : { x: region.left, y: region.top, ancho: region.width, alto: region.height },
        original: {
          ancho: width,
          alto: height,
          formato: metadatos.format,
          extension: EXTENSIONES_ENTRADA[metadatos.format],
          bytes: buffer.length,
        },
      },
    };
  } catch (error) {
    throw traducir(error);
  }
}
