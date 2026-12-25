import { randomUUID } from 'node:crypto';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { anchosDisponibles, elegirAncho } from './anchos.js';
import { FORMATOS, validarAcceso, validarGuardado } from './config.js';
import { ErrorImagen } from './errores.js';
import { descargarImagen } from './descarga.js';
import { optimizarImagen } from './optimizar.js';

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const noEncontrada = (id) => new ErrorImagen('IMAGEN_NO_ENCONTRADA', `No existe la imagen "${id}"`, 404);

/**
 * Cada imagen es una carpeta `<directorio>/<id>/` con `datos.json`, el archivo
 * guardado (`guardada.<ext>`) y sus miniaturas (`<ancho>.<ext>`).
 */
export function crearGestor(config) {
  const { directorio, anchos, miniaturas, maxPixeles, logger } = config;
  const enCurso = new Map(); // archivo -> promesa: evita generar dos veces la misma miniatura.
  const carpeta = (id) => join(directorio, id);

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

  const archivoOriginal = ({ id, original }) => join(carpeta(id), `original.${original.extension}`);

  async function generar(imagen, ancho, destino) {
    const temporal = `${destino}.${randomUUID()}.tmp`;
    try {
      // `sinPerdida: 'auto'` mantiene sin pérdida las miniaturas de gráficos.
      const { data } = await optimizarImagen(archivoGuardado(imagen).archivo, {
        ancho, formato: miniaturas.formato, calidad: miniaturas.calidad, maxPixeles, logger,
      });
      await writeFile(temporal, data);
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
     * Guarda una imagen (Buffer o ruta). `acceso`, `medidas` y `conservarOriginal`
     * reemplazan, solo para ella, lo configurado en el gestor. `recorte` es
     * opcional y va en píxeles del original: `{ x, y, ancho, alto }`.
     */
    async guardar(entrada, {
      nombre = null, acceso = null, medidas = {}, recorte = null, conservarOriginal = config.conservarOriginal,
    } = {}) {
      const permitido = acceso === null && config.acceso ? config.acceso : validarAcceso(acceso, config.sso);
      const guardado = validarGuardado({ ...config.guardado, ...medidas });
      if (typeof conservarOriginal !== 'boolean') {
        throw new ErrorImagen('OPCION_INVALIDA', '"conservarOriginal" debe ser true o false');
      }
      // Se lee una sola vez: lo que se procesa y lo que se conserva es lo mismo.
      const contenido = typeof entrada === 'string' ? await readFile(entrada) : entrada;
      const { data, info } = await optimizarImagen(contenido, {
        // `recortar` promete la medida exacta: amplía salvo que se pida lo contrario.
        ampliar: guardado.ajuste === 'recortar', ...guardado, recorte, maxPixeles, logger,
      });

      const id = randomUUID();
      const datos = {
        id,
        nombre,
        ancho: info.ancho,
        alto: info.alto,
        ppp: guardado.ppp,
        formato: guardado.formato,
        mime: FORMATOS[guardado.formato].mime,
        bytes: data.length,
        creada: new Date().toISOString(),
        recorte: info.recorte,
        original: conservarOriginal ? info.original : null,
        ...permitido,
      };
      await mkdir(carpeta(id), { recursive: true });
      try {
        await writeFile(archivoGuardado(datos).archivo, data);
        if (datos.original) await writeFile(archivoOriginal(datos), contenido);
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

    /**
     * Archivo original tal como llegó (conserva EXIF, incluida la ubicación): el
     * router nunca lo sirve. Solo existe si se guardó con `conservarOriginal`.
     */
    async original(id) {
      const imagen = await obtener(id);
      if (!imagen.original) {
        throw new ErrorImagen('ORIGINAL_NO_CONSERVADO', `La imagen "${id}" no conserva el original`, 404);
      }
      return { ...imagen.original, archivo: archivoOriginal(imagen) };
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
