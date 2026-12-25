import { randomUUID } from 'node:crypto';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { anchosDisponibles, elegirAncho } from './anchos.js';
import { FORMATOS, validarAcceso, validarGuardado } from './config.js';
import { ErrorImagen } from './errores.js';
import { descargarImagen } from './descarga.js';

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// `heif` es como sharp informa AVIF. SVG queda afuera: puede traer scripts y referencias externas.
const ENTRADAS = ['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif', 'avif'];

const noEncontrada = (id) => new ErrorImagen('IMAGEN_NO_ENCONTRADA', `No existe la imagen "${id}"`, 404);

/**
 * Cada imagen es una carpeta `<directorio>/<id>/` con `datos.json`, el archivo
 * guardado (`guardada.<ext>`) y sus miniaturas (`<ancho>.<ext>`).
 */
export function crearGestor(config) {
  const { directorio, anchos, miniaturas, maxPixeles } = config;
  const enCurso = new Map(); // archivo -> promesa: evita generar dos veces la misma miniatura.
  const carpeta = (id) => join(directorio, id);

  function codificar(imagen, { formato, calidad }) {
    // JPEG no tiene transparencia: sin fondo explícito quedaría negra.
    const base = formato === 'jpeg' ? imagen.flatten({ background: '#ffffff' }) : imagen;
    return base.toFormat(formato, formato === 'png' ? {} : { quality: calidad });
  }

  async function leerEntrada(entrada) {
    if (!Buffer.isBuffer(entrada) && typeof entrada !== 'string') {
      throw new ErrorImagen('ENTRADA_INVALIDA', 'La imagen debe ser un Buffer o la ruta de un archivo');
    }
    let formato;
    try {
      ({ format: formato } = await sharp(entrada, { limitInputPixels: maxPixeles }).metadata());
    } catch (error) {
      throw traducir(error);
    }
    if (!ENTRADAS.includes(formato)) {
      throw new ErrorImagen('FORMATO_NO_PERMITIDO', `Formato no permitido: ${formato}`, 415);
    }
  }

  function traducir(error) {
    config.logger.warn(`[imagenes] No se pudo procesar la imagen: ${error.message}`);
    return /pixel limit/i.test(error.message)
      ? new ErrorImagen('IMAGEN_DEMASIADO_GRANDE', `La imagen supera los ${maxPixeles} píxeles`, 413)
      : new ErrorImagen('IMAGEN_ILEGIBLE', 'El archivo no es una imagen válida', 415);
  }

  async function procesar(entrada, { ancho, alto, ajuste, ...salida }) {
    const contener = ajuste === 'contener';
    try {
      // Se pasa por píxeles crudos para no conservar EXIF (incluye la ubicación GPS).
      const { data, info } = await sharp(entrada, { limitInputPixels: maxPixeles })
        .rotate() // Aplica la orientación EXIF antes de descartarla.
        .resize({
          width: ancho,
          height: alto,
          fit: contener ? 'inside' : 'cover',
          withoutEnlargement: contener,
        })
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      const { width, height, channels } = info;
      return await codificar(sharp(data, { raw: { width, height, channels } }), salida)
        .withMetadata({ density: salida.ppp })
        .toBuffer({ resolveWithObject: true });
    } catch (error) {
      throw traducir(error);
    }
  }

  async function obtener(id) {
    if (typeof id !== 'string' || !ID.test(id)) throw noEncontrada(id);
    let datos;
    try {
      datos = JSON.parse(await readFile(join(carpeta(id), 'datos.json'), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') throw noEncontrada(id);
      throw error;
    }
    // Se calcula al leer: si cambia la lista de anchos, vale también para lo ya guardado.
    return { ...datos, anchos: anchosDisponibles(anchos, datos.ancho) };
  }

  async function escribirDatos(datos) {
    const destino = join(carpeta(datos.id), 'datos.json');
    const temporal = `${destino}.${randomUUID()}.tmp`;
    await writeFile(temporal, JSON.stringify(datos, null, 2));
    await rename(temporal, destino);
  }

  const archivoGuardado = ({ id, formato }) => ({
    archivo: join(carpeta(id), `guardada.${FORMATOS[formato].extension}`),
    mime: FORMATOS[formato].mime,
  });

  async function generar(imagen, ancho, destino) {
    const temporal = `${destino}.${randomUUID()}.tmp`;
    try {
      await codificar(sharp(archivoGuardado(imagen).archivo).resize({ width: ancho }), miniaturas).toFile(temporal);
      // El renombrado es atómico: nadie puede leer una miniatura a medio escribir.
      await rename(temporal, destino);
    } catch (error) {
      await rm(temporal, { force: true });
      throw error;
    }
  }

  async function miniaturaDe(imagen, pedido) {
    const ancho = elegirAncho(imagen.anchos, pedido);
    if (ancho === imagen.ancho) return { ancho, ...archivoGuardado(imagen) };

    const { extension, mime } = FORMATOS[miniaturas.formato];
    const archivo = join(carpeta(imagen.id), `${ancho}.${extension}`);
    let tarea = enCurso.get(archivo);
    if (!tarea) {
      tarea = access(archivo)
        .catch((error) => {
          // Que no exista es lo esperado en el primer pedido: se genera.
          if (error.code !== 'ENOENT') throw error;
          return generar(imagen, ancho, archivo);
        })
        .finally(() => enCurso.delete(archivo));
      enCurso.set(archivo, tarea);
    }
    await tarea;
    return { ancho, archivo, mime };
  }

  const api = {
    /**
     * Guarda una imagen (Buffer o ruta). `acceso` y `medidas` reemplazan, solo
     * para ella, lo configurado en el gestor.
     */
    async guardar(entrada, { nombre = null, acceso = null, medidas = {} } = {}) {
      const permitido = acceso === null && config.acceso ? config.acceso : validarAcceso(acceso, config.sso);
      const guardado = validarGuardado({ ...config.guardado, ...medidas });
      await leerEntrada(entrada);
      const { data, info } = await procesar(entrada, guardado);

      const id = randomUUID();
      const datos = {
        id,
        nombre,
        ancho: info.width,
        alto: info.height,
        ppp: guardado.ppp,
        formato: guardado.formato,
        mime: FORMATOS[guardado.formato].mime,
        bytes: data.length,
        creada: new Date().toISOString(),
        ...permitido,
      };
      await mkdir(carpeta(id), { recursive: true });
      try {
        await writeFile(archivoGuardado(datos).archivo, data);
        // datos.json va al final: sin él la imagen no existe para el gestor.
        await escribirDatos(datos);
        const imagen = await obtener(id);
        if (miniaturas.pregenerar) {
          for (const ancho of imagen.anchos) await miniaturaDe(imagen, ancho);
        }
        return imagen;
      } catch (error) {
        await rm(carpeta(id), { recursive: true, force: true });
        throw error;
      }
    },

    /**
     * Descarga una imagen desde una URL pública (http/https, sin redes privadas) y
     * la guarda igual que `guardar()`. Opciones extra: `maxBytes` y `timeoutMs`.
     */
    async guardarDesdeUrl(url, { maxBytes, timeoutMs, ...opciones } = {}) {
      const buffer = await descargarImagen(url, { maxBytes, timeoutMs });
      return api.guardar(buffer, opciones);
    },

    obtener,

    /** Archivo tal como se guardó: `{ archivo, mime }`. */
    async guardada(id) {
      return archivoGuardado(await obtener(id));
    },

    /** Miniatura que cubre `ancho` píxeles: `{ ancho, archivo, mime }`. Se genera la primera vez. */
    async miniatura(id, ancho) {
      if (!Number.isFinite(ancho) || ancho <= 0) {
        throw new ErrorImagen('ANCHO_INVALIDO', '"ancho" es obligatorio y debe ser un número mayor que cero');
      }
      return miniaturaDe(await obtener(id), ancho);
    },

    /** Cambia quién puede ver la imagen: 'publico' o `{ permisos }`. */
    async cambiarAcceso(id, acceso) {
      const permitido = validarAcceso(acceso, config.sso);
      const { anchos: _calculados, ...datos } = await obtener(id);
      await escribirDatos({ ...datos, ...permitido });
      return obtener(id);
    },

    async eliminar(id) {
      await obtener(id);
      // Primero deja de existir; después se espera a las miniaturas en curso para no dejar restos.
      await rm(join(carpeta(id), 'datos.json'), { force: true });
      const pendientes = [...enCurso].filter(([archivo]) => archivo.startsWith(carpeta(id))).map(([, tarea]) => tarea);
      await Promise.allSettled(pendientes);
      await rm(carpeta(id), { recursive: true, force: true });
    },
  };
  return api;
}
