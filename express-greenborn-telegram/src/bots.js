import { crearClienteTelegram, normalizarApiBase, TelegramApiError } from './api.js';
import { parsearChatIds, normalizarChatIds } from './texto.js';

/** Error por datos inválidos enviados por el usuario (el router responde 400). */
export class ErrorValidacionBot extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ErrorValidacionBot';
  }
}

const COLUMNAS_BASE = ['nombre', 'bot_token', 'chat_ids', 'api_base', 'activo', 'creado_el', 'modificado_el'];
const NOMBRE_CAMPO_VALIDO = /^[a-z][a-z0-9_]*$/;

/**
 * Valida la lista de campos booleanos propios del proyecto (por ejemplo
 * `notificar_jugadas`). Cada campo es una columna boolean de la tabla de bots.
 * @param {Array<{name: string, default?: boolean}>} camposExtra
 * @returns {Array<{name: string, default: boolean}>}
 */
export function validarCamposExtra(camposExtra = []) {
  if (!Array.isArray(camposExtra)) {
    throw new Error('camposExtra debe ser un array de { name, default? }');
  }
  const vistos = new Set();
  return camposExtra.map((campo) => {
    if (!campo || typeof campo.name !== 'string' || !NOMBRE_CAMPO_VALIDO.test(campo.name)) {
      throw new Error(`camposExtra: nombre inválido ${JSON.stringify(campo?.name)} (usar snake_case)`);
    }
    if (COLUMNAS_BASE.includes(campo.name) || campo.name === 'id') {
      throw new Error(`camposExtra: "${campo.name}" es una columna reservada`);
    }
    if (vistos.has(campo.name)) {
      throw new Error(`camposExtra: "${campo.name}" está repetido`);
    }
    vistos.add(campo.name);
    if (campo.default !== undefined && typeof campo.default !== 'boolean') {
      throw new Error(`camposExtra: el default de "${campo.name}" debe ser boolean`);
    }
    return { name: campo.name, default: campo.default === true };
  });
}

/**
 * Crea el servicio de bots de Telegram sobre una tabla Knex.
 *
 * Los envíos son best-effort: `enviar` y `probarEnvio` nunca lanzan; devuelven
 * false/error y registran el problema en el logger (sin el token).
 *
 * @param {Object} opciones
 * @param {Object} opciones.knex - instancia de Knex del proyecto (requerida)
 * @param {string} [opciones.tabla='telegram_bot'] - nombre de la tabla
 * @param {string} [opciones.columnaId='id'] - nombre de la columna PK en la tabla
 * @param {Array<{name: string, default?: boolean}>} [opciones.camposExtra=[]] - flags propios del proyecto
 * @param {Object} [opciones.logger=console] - { info, warn, error }
 * @param {Function} [opciones.fetchImpl] - fetch inyectable (tests, proxies)
 * @param {number} [opciones.intentos=3] - intentos por mensaje
 * @param {number} [opciones.baseDelayMs=500] - backoff base
 * @param {number} [opciones.timeoutMs=10000] - timeout por llamada HTTP
 */
export function crearServicioBots({
  knex,
  tabla = 'telegram_bot',
  columnaId = 'id',
  camposExtra = [],
  logger = console,
  fetchImpl,
  intentos,
  baseDelayMs,
  timeoutMs,
} = {}) {
  if (!knex) throw new Error('crearServicioBots: la opción knex es requerida');
  if (typeof tabla !== 'string' || !tabla.trim()) throw new Error('crearServicioBots: tabla inválida');
  if (typeof columnaId !== 'string' || !columnaId.trim()) throw new Error('crearServicioBots: columnaId inválida');

  const extras = validarCamposExtra(camposExtra);
  const cliente = crearClienteTelegram({ fetchImpl, logger, intentos, baseDelayMs, timeoutMs });

  /** Convierte una fila de la tabla en la forma pública (sin token). */
  function aPublico(fila) {
    if (!fila) return null;
    const chatIds = fila.chat_ids || '';
    const publico = {
      id: fila[columnaId],
      nombre: fila.nombre,
      hasToken: Boolean(String(fila.bot_token || '').trim()),
      chatIds,
      chatIdsCount: parsearChatIds(chatIds).length,
      apiBase: fila.api_base,
      activo: !!fila.activo,
    };
    for (const campo of extras) {
      publico[campo.name] = !!fila[campo.name];
    }
    return publico;
  }

  /** Valores de los campos extra tomados de `datos` (solo los presentes). */
  function extrasDe(datos, { conDefault }) {
    const valores = {};
    for (const campo of extras) {
      if (datos[campo.name] !== undefined) {
        valores[campo.name] = !!datos[campo.name];
      } else if (conDefault) {
        valores[campo.name] = campo.default;
      }
    }
    return valores;
  }

  const servicio = {
    /** Nombre de la tabla y columna PK, para que el proyecto haga sus propias consultas. */
    tabla,
    columnaId,

    /** Lista todos los bots (forma pública). */
    async listar() {
      const filas = await knex(tabla).select('*').orderBy('creado_el', 'asc');
      return filas.map(aPublico);
    },

    /** Fila cruda (incluye bot_token) o null. Para uso interno del proyecto. */
    async obtenerPorId(id) {
      const fila = await knex(tabla).where(columnaId, id).first();
      return fila ?? null;
    },

    /** Forma pública de un bot por id o null. */
    async obtenerPublico(id) {
      return aPublico(await servicio.obtenerPorId(id));
    },

    /**
     * Crea un bot. Requiere nombre y token; el resto toma valores por defecto
     * (activo=true, api_base de Telegram, flags extra con su default).
     */
    async crear(datos = {}) {
      if (!datos.nombre || !String(datos.nombre).trim()) {
        throw new ErrorValidacionBot('El nombre del bot es obligatorio');
      }
      if (!datos.bot_token || !String(datos.bot_token).trim()) {
        throw new ErrorValidacionBot('El token del bot es obligatorio');
      }
      const ahora = knex.fn.now();
      const registro = {
        nombre: String(datos.nombre).trim(),
        bot_token: String(datos.bot_token).trim(),
        chat_ids: normalizarChatIds(datos.chat_ids),
        api_base: normalizarApiBase(datos.api_base),
        activo: datos.activo !== undefined ? !!datos.activo : true,
        creado_el: ahora,
        modificado_el: ahora,
        ...extrasDe(datos, { conDefault: true }),
      };
      const insertados = await knex(tabla).insert(registro);
      const idNuevo = Array.isArray(insertados) ? insertados[0] : insertados;
      if (idNuevo === undefined || idNuevo === null) {
        // El driver no devolvió el id (p. ej. PostgreSQL sin RETURNING): no se adivina.
        throw new Error('No se pudo obtener el id del bot creado');
      }
      return servicio.obtenerPublico(idNuevo);
    },

    /**
     * Actualiza los campos presentes en `cambios`. El token solo se reemplaza
     * si llega un valor no vacío (la UI nunca muestra el token completo).
     * Devuelve la forma pública o null si el bot no existe.
     */
    async actualizar(id, cambios = {}) {
      const existente = await this.obtenerPorId(id);
      if (!existente) return null;

      const actualizacion = { modificado_el: knex.fn.now() };
      if (cambios.nombre !== undefined) {
        const nombre = String(cambios.nombre).trim();
        if (!nombre) throw new ErrorValidacionBot('El nombre del bot no puede estar vacío');
        actualizacion.nombre = nombre;
      }
      if (cambios.bot_token !== undefined && String(cambios.bot_token).trim() !== '') {
        actualizacion.bot_token = String(cambios.bot_token).trim();
      }
      if (cambios.chat_ids !== undefined) actualizacion.chat_ids = normalizarChatIds(cambios.chat_ids);
      if (cambios.api_base !== undefined) actualizacion.api_base = normalizarApiBase(cambios.api_base);
      if (cambios.activo !== undefined) actualizacion.activo = !!cambios.activo;
      Object.assign(actualizacion, extrasDe(cambios, { conDefault: false }));

      await knex(tabla).where(columnaId, id).update(actualizacion);
      return servicio.obtenerPublico(id);
    },

    /** Elimina un bot. Devuelve true si existía. */
    async eliminar(id) {
      const total = await knex(tabla).where(columnaId, id).del();
      return total > 0;
    },

    /** Valida un token con getMe. Lanza error con el motivo si no es válido. */
    async verificarToken(token, apiBase) {
      if (!token || !String(token).trim()) {
        throw new ErrorValidacionBot('No se especificó token de bot para validar');
      }
      return cliente.obtenerInfoBot(String(token).trim(), apiBase);
    },

    /** Lista los chats que interactuaron con un bot (para descubrir chat_ids). */
    async listarChats(token, apiBase) {
      if (!token || !String(token).trim()) {
        throw new ErrorValidacionBot('No se especificó token de bot');
      }
      return cliente.listarChats(String(token).trim(), apiBase);
    },

    /**
     * Envía un texto a todos los chats del bot. Acepta la fila cruda (con
     * bot_token) o un id. Best-effort: devuelve true si llegó a al menos un chat.
     * @param {Object|number|string} bot - fila de la tabla o su id
     * @param {string} texto
     * @param {Object} [opciones]
     * @param {'HTML'|'MarkdownV2'|null} [opciones.parseMode]
     * @returns {Promise<boolean>}
     */
    async enviar(bot, texto, { parseMode = null } = {}) {
      const fila = typeof bot === 'object' && bot !== null ? bot : await servicio.obtenerPorId(bot);
      if (!fila) return false;

      const token = String(fila.bot_token || '').trim();
      if (!token) {
        logger.warn(`Telegram [${fila.nombre}]: el bot no tiene token configurado`);
        return false;
      }
      const chats = parsearChatIds(fila.chat_ids);
      if (chats.length === 0) {
        logger.warn(`Telegram [${fila.nombre}]: el bot no tiene chat IDs configurados`);
        return false;
      }

      let algunoEnviado = false;
      for (const chatId of chats) {
        try {
          await cliente.enviarMensaje({ token, apiBase: fila.api_base, chatId, texto, parseMode });
          algunoEnviado = true;
        } catch (error) {
          logger.error(`Telegram [${fila.nombre}]: error al enviar mensaje`, {
            chatId,
            status: error instanceof TelegramApiError ? error.status : null,
            error: error.message,
          });
        }
      }
      return algunoEnviado;
    },

    /**
     * Envía un mensaje de prueba. Devuelve { sent, error } con el motivo en español
     * si no se pudo enviar. Nunca lanza.
     */
    async probarEnvio(id, texto) {
      const resultado = { sent: false, error: null };
      try {
        const fila = await servicio.obtenerPorId(id);
        if (!fila) {
          resultado.error = 'Bot no encontrado';
          return resultado;
        }
        if (!fila.activo) {
          resultado.error = `El bot "${fila.nombre}" está deshabilitado`;
          return resultado;
        }
        if (parsearChatIds(fila.chat_ids).length === 0) {
          resultado.error = `El bot "${fila.nombre}" no tiene chat IDs configurados`;
          return resultado;
        }
        const mensaje =
          texto ?? `✅ Notificación de prueba del bot "${fila.nombre}"\nEl bot está configurado correctamente.`;
        resultado.sent = await servicio.enviar(fila, mensaje);
        if (!resultado.sent) {
          resultado.error = 'No se pudo enviar a ningún chat. Revisá los logs.';
        }
        return resultado;
      } catch (error) {
        logger.error('Telegram: error en mensaje de prueba', { error: error.message });
        resultado.error = error.message;
        return resultado;
      }
    },
  };

  return servicio;
}
