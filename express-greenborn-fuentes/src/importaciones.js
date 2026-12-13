import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { leerExportable } from './dafont.js';
import { ErrorFuentes } from './errores.js';
import { abrirZip, extraerFuentes } from './zip.js';

const EXISTENTES = ['omitir', 'reemplazar'];
const EJEMPLOS = 100;
const DIA = 86_400_000;

/** Las listas del análisis pueden tener miles de elementos: se informa el total y una muestra. */
const resumir = (lista) => ({ total: lista.length, ejemplos: lista.slice(0, EJEMPLOS) });

/**
 * Importaciones en dos pasos: `analizar` valida el exportable e informa diferencias sin tocar la
 * biblioteca, y `confirmar` importa en segundo plano. El estado vive en memoria, por proceso.
 */
export function crearImportaciones({ catalogo, limites, retencionMs, logger, alTerminar }) {
  const importaciones = new Map();
  const temporales = join(catalogo.raiz, 'temporales');
  let cola = Promise.resolve();

  const borrarZip = (imp) => rm(imp.archivo, { force: true });

  async function limpiar() {
    const ahora = Date.now();
    for (const imp of importaciones.values()) {
      if (['en_cola', 'importando'].includes(imp.estado) || ahora - imp.actualizada < retencionMs) continue;
      importaciones.delete(imp.id);
      await borrarZip(imp);
    }
    // Restos de procesos anteriores: el estado en memoria se perdió con el reinicio.
    for (const nombre of await readdir(temporales)) {
      const ruta = join(temporales, nombre);
      const info = await stat(ruta).catch((error) => {
        logger.warn(`[fuentes] temporal ${nombre}: ${error.message}`);
        return null;
      });
      if (info && ahora - info.mtimeMs > DIA + retencionMs) await rm(ruta, { force: true });
    }
  }

  function obtener(id, usuarioId) {
    const imp = importaciones.get(id);
    // Una importación ajena responde igual que una inexistente.
    if (!imp || imp.usuarioId !== usuarioId) {
      throw new ErrorFuentes('IMPORTACION_INEXISTENTE', 'Importación no encontrada o vencida', 404);
    }
    return imp;
  }

  const serializar = (imp) => ({
    id: imp.id,
    estado: imp.estado,
    analisis: imp.analisis,
    procesadas: imp.procesadas,
    total: imp.total,
    resultado: imp.resultado,
    error: imp.error,
  });

  async function ejecutar(imp, existentesModo, contexto) {
    if (imp.cancelada) return;
    imp.estado = 'importando';
    const zip = await abrirZip(imp.archivo);
    try {
      const exportable = await leerExportable(zip);
      const existentes = await catalogo.existentes('dafont');
      const { resultado } = imp;
      for (const fuente of exportable.fuentes) {
        if (imp.cancelada) break;
        const id = fuente.datos.origenId;
        const existente = existentes.get(id);
        if (existente !== undefined && existentesModo === 'omitir') {
          resultado.omitidas.push(id);
        } else {
          try {
            const archivos = await extraerFuentes(await zip.leer(fuente.ruta, limites.zipFuente), {
              maxArchivo: limites.archivo, maxVariantes: limites.variantes,
            });
            const { variantes, errores } = catalogo.analizar(archivos);
            const vista = await exportable.leerVista(fuente);
            if (existente === undefined) await catalogo.crear(fuente.datos, variantes, vista);
            else await catalogo.reemplazar(existente, fuente.datos, variantes, vista, imp.id);
            resultado[existente === undefined ? 'importadas' : 'reemplazadas']
              .push({ id, archivos: variantes.map((v) => v.nombre) });
            for (const e of errores) resultado.fallidas.push({ id, ...e });
          } catch (error) {
            // Una fuente dañada no detiene al resto: se informa al final.
            logger.warn(`[fuentes] No se pudo importar "${id}": ${error.message}`);
            resultado.fallidas.push({
              id, archivo: null, error: error instanceof ErrorFuentes ? error.message : 'Error interno al guardarla',
            });
          }
        }
        imp.procesadas += 1;
      }
      await alTerminar(imp, contexto);
      imp.estado = imp.cancelada ? 'cancelada' : 'terminada';
    } finally {
      zip.cerrar();
    }
  }

  return {
    temporales,

    async preparar() {
      await mkdir(temporales, { recursive: true });
      await limpiar();
    },

    async analizar(archivo, usuarioId) {
      const zip = await abrirZip(archivo);
      try {
        const exportable = await leerExportable(zip);
        const existentes = await catalogo.existentes('dafont');
        const { manifiesto } = exportable;
        const imp = {
          id: randomUUID(),
          usuarioId,
          archivo,
          estado: 'analizada',
          cancelada: false,
          actualizada: Date.now(),
          procesadas: 0,
          total: exportable.fuentes.length,
          error: null,
          resultado: null,
          analisis: {
            version: exportable.version,
            generado: exportable.generado,
            fuentes: exportable.fuentes.length,
            yaExistentes: exportable.fuentes.filter((f) => existentes.has(f.datos.origenId)).length,
            sinZip: resumir(exportable.sinZip),
            conError: resumir(exportable.conError),
            manifiesto: {
              ...manifiesto,
              faltantes: resumir(manifiesto.faltantes),
              sobrantes: resumir(manifiesto.sobrantes),
              tamanoDistinto: resumir(manifiesto.tamanoDistinto),
            },
          },
        };
        importaciones.set(imp.id, imp);
        return serializar(imp);
      } finally {
        zip.cerrar();
      }
    },

    confirmar(id, usuarioId, { existentes, aceptarDiferencias }, contexto) {
      const imp = obtener(id, usuarioId);
      if (imp.estado !== 'analizada') throw new ErrorFuentes('ESTADO_INVALIDO', 'La importación ya fue confirmada', 409);
      if (!EXISTENTES.includes(existentes)) {
        throw new ErrorFuentes('PARAMETRO_INVALIDO', `"existentes" es requerido: ${EXISTENTES.join(' o ')}`);
      }
      if (!imp.analisis.manifiesto.coincide && aceptarDiferencias !== true) {
        throw new ErrorFuentes('DIFERENCIAS_SIN_ACEPTAR', 'El contenido no coincide con el manifiesto: hay que aceptar las diferencias', 409);
      }
      imp.estado = 'en_cola';
      imp.resultado = { importadas: [], reemplazadas: [], omitidas: [], fallidas: [] };
      // De a una por vez: comparten disco y base.
      cola = cola.then(async () => {
        try {
          await ejecutar(imp, existentes, contexto);
        } catch (error) {
          logger.error(`[fuentes] Falló la importación ${imp.id}:`, error);
          imp.estado = 'fallida';
          imp.error = error instanceof ErrorFuentes ? error.message : 'Error interno durante la importación';
        }
        imp.actualizada = Date.now();
        await borrarZip(imp).catch((error) => logger.error('[fuentes] No se pudo borrar el temporal:', error));
      });
      return serializar(imp);
    },

    consultar: (id, usuarioId) => serializar(obtener(id, usuarioId)),

    /** Detiene una importación en curso (lo ya importado queda) o descarta una sin confirmar. */
    async cancelar(id, usuarioId) {
      const imp = obtener(id, usuarioId);
      if (imp.estado === 'analizada') {
        importaciones.delete(id);
        await borrarZip(imp);
      } else if (imp.estado === 'en_cola' || imp.estado === 'importando') {
        imp.cancelada = true;
        if (imp.estado === 'en_cola') imp.estado = 'cancelada';
      }
      return serializar(imp);
    },

    /** Espera a que terminen las importaciones confirmadas. */
    esperar: () => cola,
  };
}
