import express from 'express';
import { createHash } from 'node:crypto';
import { verificarFirma } from './firma.js';

export const TABLA_NOTIFICACIONES = 'mp_notificaciones';

const OPCIONES_POR_DEFECTO = {
  maxIntentos: 8,
  esperaBaseMs: 30000,
  esperaMaximaMs: 3600000,
  intervaloMs: 15000,
  bloqueoMs: 300000,
};

/**
 * Receptor de notificaciones de Mercado Pago con bandeja persistente.
 *
 * Verifica la firma, guarda en `mp_notificaciones`, responde 200 y procesa
 * aparte con reintentos de espera exponencial. La entrega es "al menos una
 * vez": `procesar` debe ser idempotente y consultar el recurso en la API de MP
 * (el cuerpo del aviso no está cubierto por la firma).
 */
export function crearReceptorNotificaciones(opciones = {}) {
  const { knex, secreto, procesar, logger, toleranciaMs } = opciones;
  if (!knex) throw new Error('crearReceptorNotificaciones requiere knex');
  if (typeof secreto !== 'string' || secreto === '') {
    throw new Error('crearReceptorNotificaciones requiere secreto');
  }
  if (typeof procesar !== 'function') throw new Error('crearReceptorNotificaciones requiere procesar');
  for (const nivel of ['info', 'warn', 'error']) {
    if (typeof logger?.[nivel] !== 'function') {
      throw new Error(`crearReceptorNotificaciones requiere logger.${nivel}`);
    }
  }
  if (toleranciaMs !== undefined && !(Number.isFinite(toleranciaMs) && toleranciaMs > 0)) {
    throw new Error('crearReceptorNotificaciones: toleranciaMs debe ser un número positivo');
  }
  const ajustes = {};
  for (const [nombre, porDefecto] of Object.entries(OPCIONES_POR_DEFECTO)) {
    const valor = opciones[nombre] === undefined ? porDefecto : opciones[nombre];
    if (!Number.isFinite(valor) || valor < 0) {
      throw new Error(`crearReceptorNotificaciones: ${nombre} debe ser un número >= 0`);
    }
    ajustes[nombre] = valor;
  }

  const enCurso = new Set();
  let temporizador = null;
  let barrido = null;

  function seguir(promesa) {
    const seguida = promesa
      .catch((error) => logger.error('Error procesando notificaciones de MP', { error: mensaje(error) }))
      .finally(() => enCurso.delete(seguida));
    enCurso.add(seguida);
    return seguida;
  }

  async function procesarUna(id) {
    const ahora = Date.now();
    // Toma atómica: solo un proceso la obtiene. Si cae a mitad, se libera al vencer el bloqueo.
    const tomada = await knex(TABLA_NOTIFICACIONES)
      .where({ id, estado: 'pendiente' })
      .andWhere('proximo_intento_en', '<=', ahora)
      .update({ proximo_intento_en: ahora + ajustes.bloqueoMs, intentos: knex.raw('intentos + 1') });
    if (tomada !== 1) return false;

    const fila = await knex(TABLA_NOTIFICACIONES).where({ id }).first();
    try {
      await procesar({
        id: fila.id,
        tipo: fila.tipo,
        accion: fila.accion,
        recursoId: fila.recurso_id,
        requestId: fila.request_id,
        cuerpo: JSON.parse(fila.cuerpo_json),
        intentos: fila.intentos,
      });
    } catch (error) {
      const agotada = fila.intentos >= ajustes.maxIntentos;
      const espera = Math.min(ajustes.esperaBaseMs * 2 ** (fila.intentos - 1), ajustes.esperaMaximaMs);
      logger.error(agotada ? 'Notificación de MP marcada como fallida' : 'Notificación de MP fallida, se reintentará', {
        id, recursoId: fila.recurso_id, intentos: fila.intentos, error: mensaje(error),
      });
      await knex(TABLA_NOTIFICACIONES).where({ id }).update({
        estado: agotada ? 'fallida' : 'pendiente',
        proximo_intento_en: agotada ? null : Date.now() + espera,
        ultimo_error: mensaje(error).slice(0, 1000),
      });
      return true;
    }
    await knex(TABLA_NOTIFICACIONES).where({ id }).update({
      estado: 'procesada', procesada_en: Date.now(), proximo_intento_en: null, ultimo_error: null,
    });
    return true;
  }

  async function procesarPendientes() {
    await Promise.all([...enCurso]);
    const filas = await knex(TABLA_NOTIFICACIONES)
      .select('id')
      .where({ estado: 'pendiente' })
      .andWhere('proximo_intento_en', '<=', Date.now())
      .orderBy('id')
      .limit(50);
    let procesadas = 0;
    for (const { id } of filas) {
      if (await procesarUna(id)) procesadas += 1;
    }
    return procesadas;
  }

  async function guardar({ tipo, recursoId, requestId, cuerpo }) {
    const clave = claveDe({ tipo, recursoId, requestId, cuerpo });
    const existente = await knex(TABLA_NOTIFICACIONES).where({ clave }).first();
    if (existente) {
      // Un reenvío de MP revive una notificación que había agotado sus intentos.
      if (existente.estado !== 'fallida') return { id: existente.id, duplicada: true };
      await knex(TABLA_NOTIFICACIONES).where({ id: existente.id, estado: 'fallida' })
        .update({ estado: 'pendiente', intentos: 0, proximo_intento_en: Date.now() });
      return { id: existente.id, duplicada: false };
    }
    const ahora = Date.now();
    await knex(TABLA_NOTIFICACIONES)
      .insert({
        clave,
        tipo,
        accion: typeof cuerpo.action === 'string' ? cuerpo.action : null,
        recurso_id: recursoId,
        request_id: requestId === '' ? null : requestId,
        cuerpo_json: JSON.stringify(cuerpo),
        estado: 'pendiente',
        intentos: 0,
        proximo_intento_en: ahora,
        recibida_en: ahora,
      })
      .onConflict('clave')
      .ignore();
    const fila = await knex(TABLA_NOTIFICACIONES).where({ clave }).first();
    return { id: fila.id, duplicada: false };
  }

  async function handler(req, res) {
    try {
      const recursoId = parametro(req.query?.['data.id']);
      const tipo = parametro(req.query?.type);
      const requestId = parametro(req.headers?.['x-request-id']);
      const firma = verificarFirma({
        xSignature: req.headers?.['x-signature'],
        xRequestId: requestId,
        dataId: recursoId,
        secreto,
        toleranciaMs,
      });
      if (!firma.valida) {
        logger.warn('Notificación de MP rechazada', { motivo: firma.motivo, requestId, tipo });
        return res.status(401).json({ error: 'Firma inválida' });
      }
      if (recursoId === '' || tipo === '') {
        logger.warn('Notificación de MP sin data.id o type', { requestId });
        return res.status(400).json({ error: 'Faltan data.id o type' });
      }
      const esObjeto = req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body);
      const { id, duplicada } = await guardar({ tipo, recursoId, requestId, cuerpo: esObjeto ? req.body : {} });
      res.status(200).json({ recibida: true, duplicada });
      if (!duplicada) setImmediate(() => seguir(procesarUna(id)));
      return undefined;
    } catch (error) {
      logger.error('Error guardando notificación de MP', { error: mensaje(error) });
      return res.status(500).json({ error: 'No se pudo registrar la notificación' });
    }
  }

  const router = express.Router();
  router.post('/', express.json(), handler);

  function iniciar() {
    if (temporizador !== null) return;
    temporizador = setInterval(() => {
      if (barrido !== null) return;
      barrido = procesarPendientes()
        .catch((error) => logger.error('Error en el barrido de notificaciones de MP', { error: mensaje(error) }))
        .finally(() => { barrido = null; });
    }, ajustes.intervaloMs);
    temporizador.unref();
  }

  async function detener() {
    if (temporizador !== null) clearInterval(temporizador);
    temporizador = null;
    // Deja correr los setImmediate pendientes antes de esperar lo que está en curso.
    await new Promise((resolver) => setImmediate(resolver));
    await barrido;
    await Promise.all([...enCurso]);
  }

  return { router, handler, procesarPendientes, iniciar, detener };
}

/**
 * Clave de deduplicación: identifica un aviso concreto, no el recurso, para que
 * `created` y `updated` (o dos `updated` sucesivos) se procesen ambos. Un reenvío
 * repite el cuerpo; si este no trae id ni fecha, se distingue por x-request-id.
 */
function claveDe({ tipo, recursoId, requestId, cuerpo }) {
  const { attempts, ...estable } = cuerpo;
  const distinguible = cuerpo.id !== undefined || cuerpo.date_created !== undefined;
  return createHash('sha256')
    .update(JSON.stringify([tipo, recursoId, ordenar(estable), distinguible ? null : requestId]))
    .digest('hex');
}

function ordenar(valor) {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor === null || typeof valor !== 'object') return valor;
  return Object.fromEntries(Object.keys(valor).sort().map((k) => [k, ordenar(valor[k])]));
}

function parametro(valor) {
  const crudo = Array.isArray(valor) ? valor[0] : valor;
  return typeof crudo === 'string' ? crudo.trim() : '';
}

function mensaje(error) {
  return error instanceof Error ? error.message : String(error);
}
