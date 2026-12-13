import { crearCatalogo } from './catalogo.js';
import { crearImportaciones } from './importaciones.js';
import { TABLAS } from './migracion.js';
import { crearRouter } from './router.js';

const MB = 1024 * 1024;

export const LIMITES = {
  archivo: 30 * MB, // cada TTF/OTF/WOFF, o ZIP subido a mano
  archivosPorSubida: 20,
  variantes: 200, // archivos tipográficos dentro de un ZIP
  zipFuente: 200 * MB, // cada fuentes/<id>.zip del exportable
  exportable: 4096 * MB, // ZIP contenedor
};

/**
 * Biblioteca de fuentes. Ver README para el contrato completo.
 *
 * @param {object} opciones
 * @param {import('knex').Knex} opciones.knex
 * @param {{ requirePermission: Function }} opciones.sso - objeto de createSsoAuth
 * @param {string} opciones.directorio - carpeta de los archivos (no debe servirse como estática)
 * @param {string} [opciones.recurso='fuentes'] - base de los permisos `<recurso>.<accion>`
 * @param {object} [opciones.tablas] - { fuentes, variantes }
 * @param {object} [opciones.limites] - ver LIMITES
 * @param {number} [opciones.retencionMs=3600000] - cuánto se conserva una importación sin confirmar
 * @param {Function} [opciones.activityLog] - (req, { accion, recurso, id })
 * @param {object} [opciones.logger=console] - { warn, error }
 */
export function createFuentes({
  knex, sso, directorio, recurso = 'fuentes', tablas = {}, limites = {}, retencionMs = 3_600_000, activityLog, logger = console,
} = {}) {
  if (typeof directorio !== 'string' || directorio === '') {
    throw new TypeError('createFuentes: "directorio" es requerido');
  }
  for (const clave of Object.keys(limites)) {
    if (!(clave in LIMITES)) throw new TypeError(`createFuentes: límite desconocido "${clave}"`);
  }
  const limitesFinales = { ...LIMITES, ...limites };
  const tablasFinales = { ...TABLAS, ...tablas };
  const catalogo = crearCatalogo({ knex, tablas: tablasFinales, directorio, logger });
  const importaciones = crearImportaciones({
    catalogo, limites: limitesFinales, retencionMs, logger,
    alTerminar: async (imp, req) => {
      if (!activityLog) return;
      try {
        await activityLog(req, { accion: 'importar', recurso, id: imp.id });
      } catch (error) {
        // La importación ya se hizo: un fallo del registro no la invalida.
        logger.error(`[fuentes] activityLog falló: ${error.message}`);
      }
    },
  });
  const router = crearRouter({
    knex, sso, recurso, tablas: tablasFinales, catalogo, importaciones, limites: limitesFinales, activityLog, logger,
  });

  return {
    router,
    /** Detalle de una fuente con sus variantes. */
    obtener: catalogo.obtener,
    /** { ruta, variante }: archivo en disco, para usar la fuente desde el servidor. */
    rutaVariante: catalogo.rutaVariante,
    /** Promesa que se cumple cuando no quedan importaciones en curso. */
    esperarImportaciones: importaciones.esperar,
  };
}

export { ErrorFuentes } from './errores.js';
export { leerFuente } from './leerFuente.js';
export { createFuentesMigration, permisosDe } from './migracion.js';
export default createFuentes;
