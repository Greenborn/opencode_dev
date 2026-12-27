// Punto de entrada del motor: valida opciones explícitas, arma servicio, router y migración.
import { crearCatalogoAgentes } from './agentes.js';
import { crearEmisorProgreso } from './eventos.js';
import { migrarFlujos } from './migraciones.js';
import { crearRouter } from './router.js';
import { crearServicio } from './servicio.js';
import { TIPOS_NODO } from './validador.js';

const DEFAULTS = {
  timeoutPasoMs: 600000,
  maxSalidaBytes: 65536,
  intervaloSalidaMs: 250,
  maxEjecucionesConcurrentes: 2,
};

function exigirEntero(valor, nombre) {
  if (!Number.isInteger(valor) || valor < 1) {
    throw new Error(`${nombre} debe ser un entero mayor a 0`);
  }
}

/**
 * Crea el motor de flujos.
 * @param {object} opciones
 * @param {import('knex').Knex} opciones.db instancia knex
 * @param {string} opciones.tabla tabla de definiciones de flujos (la posee el host)
 * @param {string} opciones.recurso prefijo de permisos (`<recurso>.listar`, etc.)
 * @param {Function} opciones.requirePermission middleware factory del SSO
 * @param {{ emitToRoom: (sala: string, evento: string, payload: object) => void } | null} opciones.socket null = sin progreso en vivo
 * @param {string} [opciones.salaProgreso='perm:flujos.ver'] sala de permiso que recibe el progreso
 * @param {string[] | null} [opciones.comandosPermitidos=null] null = sin lista blanca
 * @param {string} [opciones.prefijo='flujos'] prefijo de las tablas de ejecuciones
 * @param {number} [opciones.timeoutPasoMs]
 * @param {number} [opciones.maxSalidaBytes]
 * @param {number} [opciones.intervaloSalidaMs]
 * @param {number} [opciones.maxEjecucionesConcurrentes]
 * @param {object} [opciones.nodosPersonalizados] tipos de nodo del host: { tipo: { validar?(datos): string[], disparador?, ejecutar(datos, { signal, interpolar }): Promise<{ valor, salida? }> } }
 * @param {object} [opciones.logger=console]
 */
export function crearMotorFlujos(opciones) {
  if (!opciones || typeof opciones !== 'object') throw new Error('crearMotorFlujos requiere opciones');
  const { db, tabla, recurso, requirePermission, socket } = opciones;
  if (!db || typeof db.schema !== 'object') throw new Error('db (instancia knex) es requerida');
  if (typeof tabla !== 'string' || !tabla.trim()) throw new Error('tabla es requerida');
  if (typeof recurso !== 'string' || !recurso.trim()) throw new Error('recurso es requerido');
  if (typeof requirePermission !== 'function') throw new Error('requirePermission es requerido');
  if (socket !== null && (typeof socket !== 'object' || typeof socket.emitToRoom !== 'function')) {
    throw new Error('socket debe ser null o un objeto con emitToRoom(sala, evento, payload)');
  }
  const comandosPermitidos = opciones.comandosPermitidos ?? null;
  if (comandosPermitidos !== null && (!Array.isArray(comandosPermitidos) || comandosPermitidos.some((c) => typeof c !== 'string'))) {
    throw new Error('comandosPermitidos debe ser null o una lista de textos');
  }
  const nodosPersonalizados = opciones.nodosPersonalizados ?? {};
  for (const [tipo, definicion] of Object.entries(nodosPersonalizados)) {
    if (TIPOS_NODO.includes(tipo)) throw new Error(`El tipo de nodo "${tipo}" ya existe en el motor`);
    if (tipo.length > 30) throw new Error(`El tipo de nodo "${tipo}" supera los 30 caracteres`);
    if (!definicion?.disparador && typeof definicion?.ejecutar !== 'function') throw new Error(`El nodo "${tipo}" necesita la función ejecutar`);
  }
  const prefijo = opciones.prefijo ?? 'flujos';
  const config = {
    timeoutPasoMs: opciones.timeoutPasoMs ?? DEFAULTS.timeoutPasoMs,
    maxSalidaBytes: opciones.maxSalidaBytes ?? DEFAULTS.maxSalidaBytes,
    intervaloSalidaMs: opciones.intervaloSalidaMs ?? DEFAULTS.intervaloSalidaMs,
    maxEjecucionesConcurrentes: opciones.maxEjecucionesConcurrentes ?? DEFAULTS.maxEjecucionesConcurrentes,
  };
  exigirEntero(config.timeoutPasoMs, 'timeoutPasoMs');
  exigirEntero(config.maxSalidaBytes, 'maxSalidaBytes');
  exigirEntero(config.intervaloSalidaMs, 'intervaloSalidaMs');
  exigirEntero(config.maxEjecucionesConcurrentes, 'maxEjecucionesConcurrentes');
  const logger = opciones.logger ?? console;
  const sala = opciones.salaProgreso ?? 'perm:flujos.ver';

  const emisor = crearEmisorProgreso({ socket, intervaloSalidaMs: config.intervaloSalidaMs, sala });
  const nombres = { ejecuciones: `${prefijo}_ejecuciones`, pasos: `${prefijo}_ejecucion_pasos` };
  const servicio = crearServicio({
    db,
    tabla,
    nombres,
    opciones: { ...config, comandosPermitidos, nodosPersonalizados },
    emisor,
    logger,
  });
  const agentes = crearCatalogoAgentes();
  const router = crearRouter({ servicio, requirePermission, recurso, logger, agentes });

  /**
   * Migra las tablas de ejecuciones y marca como error las ejecuciones que quedaron en curso.
   * Debe esperarse antes de atender requests.
   */
  async function iniciar() {
    await migrarFlujos(db, { prefijo });
    const huerfanas = await servicio.recuperarHuerfanas();
    if (huerfanas > 0) logger.warn(`[flujos] ${huerfanas} ejecución(es) marcadas como interrumpidas por reinicio`);
  }

  return { router, iniciar, servicio };
}
