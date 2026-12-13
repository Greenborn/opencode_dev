import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ErrorFuentes } from './errores.js';
import { leerFuente } from './leerFuente.js';

const recortar = (valor, largo) => (valor === null || valor === undefined || valor === '' ? null : String(valor).slice(0, largo));

/** Formato real de una imagen según sus primeros bytes. SVG queda afuera: es contenido activo. */
export function extensionImagen(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (/^GIF8[79]a/.test(buffer.toString('latin1', 0, 6))) return 'gif';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/**
 * Datos y archivos de la biblioteca. Cada fuente tiene su carpeta `<directorio>/fuentes/<id>/`,
 * con los archivos nombrados por hash: los nombres originales nunca llegan al disco.
 */
export function crearCatalogo({ knex, tablas, directorio, logger }) {
  const raiz = resolve(directorio);
  const carpeta = (fuenteId) => join(raiz, 'fuentes', String(Number(fuenteId)));

  /**
   * Analiza archivos [{ nombre, buffer }]. Los que no son fuentes válidas se informan en `errores`.
   */
  function analizar(archivos) {
    const variantes = new Map();
    const errores = [];
    for (const { nombre, buffer } of archivos) {
      try {
        const hash = createHash('sha256').update(buffer).digest('hex');
        variantes.set(hash, { hash, buffer, nombre, ...leerFuente(buffer) });
      } catch (error) {
        if (!(error instanceof ErrorFuentes)) throw error;
        logger.warn(`[fuentes] ${nombre}: ${error.message}`);
        errores.push({ archivo: nombre, error: error.message });
      }
    }
    return { variantes: [...variantes.values()], errores };
  }

  /**
   * Dos fuentes distintas pueden declarar la misma familia, peso y estilo. El navegador las
   * confundiría, así que la segunda usa su nombre completo y, si tampoco alcanza, parte del hash.
   */
  async function familiaLibre(trx, v) {
    for (const familia of [v.familia, v.nombreCompleto, `${v.nombreCompleto} ${v.hash.slice(0, 8)}`]) {
      const ocupada = await trx(tablas.variantes).where({ familia, peso: v.peso, estilo: v.estilo }).first('id');
      if (!ocupada) return familia;
    }
    throw new ErrorFuentes('VARIANTE_DUPLICADA', `"${v.nombre}" ya está en la biblioteca`, 409);
  }

  async function insertarVariantes(trx, fuenteId, variantes) {
    for (const v of variantes) {
      await trx(tablas.variantes).insert({
        fuente_id: fuenteId,
        familia: await familiaLibre(trx, v),
        peso: v.peso,
        estilo: v.estilo,
        variante: v.variante,
        familia_original: v.familia,
        formato: v.formato,
        archivo: `${v.hash}.${v.formato}`,
        nombre_original: v.nombre.slice(0, 255),
        bytes: v.buffer.length,
        hash: v.hash,
      });
    }
    const [{ total }] = await trx(tablas.variantes).where({ fuente_id: fuenteId }).count({ total: '*' });
    await trx(tablas.fuentes).where({ id: fuenteId })
      .update({ cantidad_variantes: Number(total), actualizada_en: trx.fn.now() });
  }

  async function escribirArchivos(fuenteId, variantes, vista) {
    const destino = carpeta(fuenteId);
    await mkdir(destino, { recursive: true });
    for (const v of variantes) await writeFile(join(destino, `${v.hash}.${v.formato}`), v.buffer);
    if (vista) await writeFile(join(destino, vista.archivo), vista.buffer);
  }

  /** Borra de la carpeta lo que ya no figura en la base. */
  async function limpiarCarpeta(fuenteId) {
    const fila = await knex(tablas.fuentes).where({ id: fuenteId }).first('vista');
    const usados = new Set([fila?.vista, ...await knex(tablas.variantes).where({ fuente_id: fuenteId }).pluck('archivo')]);
    const presentes = await readdir(carpeta(fuenteId)).catch((error) => {
      if (error.code === 'ENOENT') return []; // todavía no se escribió ningún archivo
      throw error;
    });
    for (const archivo of presentes) {
      if (!usados.has(archivo)) await rm(join(carpeta(fuenteId), archivo), { force: true });
    }
  }

  function prepararVista(buffer) {
    if (!buffer) return null;
    const extension = extensionImagen(buffer);
    if (!extension) return null;
    const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 16);
    return { archivo: `vista-${hash}.${extension}`, buffer };
  }

  function prepararFila(datos, variantes) {
    return {
      nombre: recortar(datos.nombre, 200) ?? variantes[0].familia,
      autor: recortar(datos.autor, 200) ?? recortar(variantes[0].autor, 200),
      licencia: recortar(datos.licencia, 255) ?? recortar(variantes[0].licencia, 255),
      categoria: recortar(datos.categoria, 150),
    };
  }

  const exigirVariantes = (variantes) => {
    if (variantes.length === 0) {
      throw new ErrorFuentes('SIN_FUENTES', 'No hay ningún archivo TTF, OTF o WOFF válido');
    }
  };

  async function crear(datos, variantes, imagen) {
    exigirVariantes(variantes);
    const vista = prepararVista(imagen);
    let id = null;
    try {
      await knex.transaction(async (trx) => {
        [id] = await trx(tablas.fuentes).insert({
          ...prepararFila(datos, variantes),
          etiquetas: recortar(datos.etiquetas, 500),
          vista: vista && vista.archivo,
          origen: datos.origen ?? 'manual',
          origen_id: datos.origenId ?? null,
          metadatos: datos.metadatos ? JSON.stringify(datos.metadatos) : null,
        });
        await insertarVariantes(trx, id, variantes);
        await escribirArchivos(id, variantes, vista);
      });
    } catch (error) {
      if (id !== null) await rm(carpeta(id), { recursive: true, force: true });
      throw error;
    }
    return id;
  }

  /**
   * Reemplaza el contenido de una fuente importada, con respaldo previo de su registro y archivos.
   * Conserva el id, el estado `activa`, las etiquetas y los ids de las variantes que no cambiaron.
   */
  async function reemplazar(fuenteId, datos, variantes, imagen, carpetaRespaldo) {
    exigirVariantes(variantes);
    await respaldar(fuenteId, carpetaRespaldo);
    const vista = prepararVista(imagen);
    try {
      await knex.transaction(async (trx) => {
        const actuales = await trx(tablas.variantes).where({ fuente_id: fuenteId }).pluck('hash');
        const nuevos = variantes.map((v) => v.hash);
        await trx(tablas.variantes).where({ fuente_id: fuenteId }).whereNotIn('hash', nuevos).delete();
        const cambios = prepararFila(datos, variantes);
        if (vista) cambios.vista = vista.archivo;
        if (datos.metadatos) cambios.metadatos = JSON.stringify(datos.metadatos);
        await trx(tablas.fuentes).where({ id: fuenteId }).update(cambios);
        await insertarVariantes(trx, fuenteId, variantes.filter((v) => !actuales.includes(v.hash)));
        await escribirArchivos(fuenteId, variantes, vista);
      });
    } finally {
      await limpiarCarpeta(fuenteId);
    }
  }

  async function respaldar(fuenteId, carpetaRespaldo) {
    const destino = join(raiz, 'respaldos', carpetaRespaldo, String(Number(fuenteId)));
    await mkdir(destino, { recursive: true });
    const registro = {
      fuente: await knex(tablas.fuentes).where({ id: fuenteId }).first(),
      variantes: await knex(tablas.variantes).where({ fuente_id: fuenteId }),
    };
    await writeFile(join(destino, 'registro.json'), JSON.stringify(registro, null, 2));
    await cp(carpeta(fuenteId), destino, { recursive: true });
  }

  async function obtener(id) {
    const fuente = await knex(tablas.fuentes).where({ id: Number(id) }).first();
    if (!fuente) throw new ErrorFuentes('NO_ENCONTRADA', 'Fuente no encontrada', 404);
    delete fuente.metadatos;
    const [completa] = await conVariantes([fuente]);
    return completa;
  }

  /** Forma pública de una variante: sin hash ni nombre del archivo en disco. */
  const publica = ({ hash: _hash, archivo: _archivo, ...v }) => v;

  async function conVariantes(fuentes) {
    const filas = await knex(tablas.variantes).whereIn('fuente_id', fuentes.map((f) => f.id))
      .orderBy([{ column: 'familia' }, { column: 'peso' }, { column: 'estilo', order: 'desc' }]);
    return fuentes.map((f) => ({ ...f, variantes: filas.filter((v) => v.fuente_id === f.id).map(publica) }));
  }

  async function obtenerVariante(id) {
    const variante = await knex(tablas.variantes).where({ id: Number(id) }).first();
    if (!variante) throw new ErrorFuentes('NO_ENCONTRADA', 'Variante no encontrada', 404);
    return variante;
  }

  return {
    raiz, analizar, crear, reemplazar, obtener,

    async agregarVariantes(fuenteId, variantes) {
      exigirVariantes(variantes);
      await obtener(fuenteId);
      const actuales = await knex(tablas.variantes).where({ fuente_id: fuenteId }).pluck('hash');
      const nuevas = variantes.filter((v) => !actuales.includes(v.hash));
      if (nuevas.length === 0) throw new ErrorFuentes('VARIANTE_DUPLICADA', 'La fuente ya tiene esos archivos', 409);
      try {
        await knex.transaction(async (trx) => {
          await insertarVariantes(trx, fuenteId, nuevas);
          await escribirArchivos(fuenteId, nuevas, null);
        });
      } catch (error) {
        await limpiarCarpeta(fuenteId);
        throw error;
      }
    },

    async quitarVariante(fuenteId, varianteId) {
      const variante = await obtenerVariante(varianteId);
      if (variante.fuente_id !== Number(fuenteId)) throw new ErrorFuentes('NO_ENCONTRADA', 'Variante no encontrada', 404);
      await knex.transaction(async (trx) => {
        const [{ total }] = await trx(tablas.variantes).where({ fuente_id: variante.fuente_id }).count({ total: '*' });
        if (Number(total) === 1) {
          throw new ErrorFuentes('ULTIMA_VARIANTE', 'Es la única variante: eliminá la fuente completa', 409);
        }
        await trx(tablas.variantes).where({ id: variante.id }).delete();
        await insertarVariantes(trx, variante.fuente_id, []); // recalcula la cantidad
      });
      await limpiarCarpeta(variante.fuente_id);
    },

    async eliminar(id) {
      const fuente = await obtener(id);
      await knex.transaction(async (trx) => {
        await trx(tablas.variantes).where({ fuente_id: fuente.id }).delete();
        await trx(tablas.fuentes).where({ id: fuente.id }).delete();
      });
      await rm(carpeta(fuente.id), { recursive: true, force: true });
      return fuente;
    },

    /** Variantes de varias fuentes (para una página del listado). */
    variantesDe: async (fuenteIds) =>
      (await conVariantes(fuenteIds.map((id) => ({ id })))).flatMap((f) => f.variantes),

    /** Variantes de las familias pedidas (para reabrir un documento que las usa). */
    variantesDeFamilias: async (familias) =>
      (await knex(tablas.variantes).whereIn('familia', familias).orderBy('id')).map(publica),

    async categorias() {
      const filas = await knex(tablas.fuentes).whereNotNull('categoria')
        .groupBy('categoria').orderBy('categoria').select('categoria').count({ total: '*' });
      return filas.map((f) => ({ categoria: f.categoria, total: Number(f.total) }));
    },

    async existentes(origen) {
      const filas = await knex(tablas.fuentes).where({ origen }).select('id', 'origen_id');
      return new Map(filas.map((f) => [f.origen_id, f.id]));
    },

    /** Ruta en disco de una variante. Sirve también para procesos del servidor (PDF, video, imágenes). */
    async rutaVariante(id) {
      const v = await obtenerVariante(id);
      return { ruta: join(carpeta(v.fuente_id), v.archivo), variante: v };
    },

    async rutaVista(id) {
      const fuente = await obtener(id);
      if (!fuente.vista) throw new ErrorFuentes('SIN_VISTA', 'La fuente no tiene imagen de vista previa', 404);
      return join(carpeta(fuente.id), fuente.vista);
    },
  };
}
