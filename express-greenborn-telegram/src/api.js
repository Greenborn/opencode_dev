/**
 * Cliente mínimo de la Bot API de Telegram (getMe, getUpdates, sendMessage).
 *
 * - Usa `fetch` nativo de Node (>= 18) o el `fetchImpl` inyectado (tests, proxies).
 * - Reintenta solo errores transitorios: de red, 429 (respetando retry_after) y 5xx.
 *   Un 400/401/403 (chat inexistente, token inválido, bot bloqueado) no se reintenta.
 * - Nunca incluye la URL ni el token en los errores ni en los logs.
 */

export const API_BASE_DEFAULT = 'https://api.telegram.org';

/** Error de la API o de transporte. `reintentable` indica si vale la pena reintentar. */
export class TelegramApiError extends Error {
  constructor(mensaje, { status = null, reintentable = false, retryAfter = null } = {}) {
    super(mensaje);
    this.name = 'TelegramApiError';
    this.status = status;
    this.reintentable = reintentable;
    this.retryAfter = retryAfter;
  }
}

/**
 * Valida y normaliza la base de la API. Sin valor usa API_BASE_DEFAULT.
 * @param {string|null|undefined} apiBase
 * @returns {string} base sin barra final
 */
export function normalizarApiBase(apiBase) {
  const valor =
    apiBase === null || apiBase === undefined || String(apiBase).trim() === ''
      ? API_BASE_DEFAULT
      : String(apiBase).trim();
  let url;
  try {
    url = new URL(valor);
  } catch (error) {
    throw new TelegramApiError(`api_base no es una URL válida: ${valor}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TelegramApiError('api_base debe usar http o https');
  }
  return valor.replace(/\/+$/, '');
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Crea el cliente de la API.
 * @param {Object} [opciones]
 * @param {Function} [opciones.fetchImpl] - implementación de fetch (default: global)
 * @param {Object} [opciones.logger] - { warn, error } (default: console)
 * @param {number} [opciones.intentos=3] - intentos totales por mensaje
 * @param {number} [opciones.baseDelayMs=500] - espera base del backoff exponencial
 * @param {number} [opciones.timeoutMs=10000] - timeout por llamada HTTP
 */
export function crearClienteTelegram({
  fetchImpl = globalThis.fetch,
  logger = console,
  intentos = 3,
  baseDelayMs = 500,
  timeoutMs = 10000,
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('crearClienteTelegram: no hay fetch disponible (Node >= 18 o fetchImpl inyectado)');
  }
  if (!Number.isInteger(intentos) || intentos < 1) {
    throw new Error('crearClienteTelegram: intentos debe ser un entero >= 1');
  }

  /** Una llamada HTTP a un método de la Bot API. Lanza TelegramApiError. */
  async function llamar(token, metodo, { apiBase, body = null, query = null } = {}) {
    const base = normalizarApiBase(apiBase);
    let url = `${base}/bot${token}/${metodo}`;
    if (query) {
      url += `?${new URLSearchParams(query).toString()}`;
    }

    let resp;
    try {
      resp = await fetchImpl(url, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      // Error de red o timeout: no incluir la URL (contiene el token).
      throw new TelegramApiError(`No se pudo conectar con la API de Telegram (${error.name})`, {
        reintentable: true,
      });
    }

    let data = null;
    try {
      data = await resp.json();
    } catch (error) {
      // Respuesta sin JSON válido: se trata como error HTTP según el status.
      logger.warn('Telegram: respuesta sin JSON válido', { metodo, status: resp.status });
    }

    if (!resp.ok || !data?.ok) {
      const status = resp.status;
      const retryAfter = data?.parameters?.retry_after ?? null;
      const reintentable = status === 429 || status >= 500;
      throw new TelegramApiError(data?.description || `Error HTTP ${status} de Telegram`, {
        status,
        reintentable,
        retryAfter,
      });
    }
    return data.result;
  }

  /** Reintenta `fn` ante errores transitorios con backoff exponencial. */
  async function conReintentos(fn, etiqueta) {
    for (let intento = 1; ; intento++) {
      try {
        return await fn();
      } catch (error) {
        const reintentar = error instanceof TelegramApiError && error.reintentable && intento < intentos;
        if (!reintentar) throw error;
        const espera =
          error.retryAfter !== null ? Number(error.retryAfter) * 1000 : baseDelayMs * 2 ** (intento - 1);
        logger.warn(`Telegram: reintento ${intento}/${intentos - 1} para ${etiqueta}`, {
          error: error.message,
          espera,
        });
        await esperar(espera);
      }
    }
  }

  return {
    /**
     * Valida el token con getMe y devuelve la información del bot.
     * @returns {Promise<{id, username, name, canJoinGroups, canReadAllGroupMessages, supportsInlineQueries}>}
     */
    async obtenerInfoBot(token, apiBase) {
      const result = await llamar(token, 'getMe', { apiBase });
      return {
        id: result?.id,
        username: result?.username,
        name: result?.first_name,
        canJoinGroups: !!result?.can_join_groups,
        canReadAllGroupMessages: !!result?.can_read_all_group_messages,
        supportsInlineQueries: !!result?.supports_inline_queries,
      };
    },

    /**
     * Lista los chats que interactuaron con el bot (getUpdates, sin consumir
     * las updates). Sirve para descubrir el chat_id tras enviarle /start.
     * @returns {Promise<Array<{id, type, title, username, first_name, last_name}>>}
     */
    async listarChats(token, apiBase) {
      const updates = await llamar(token, 'getUpdates', {
        apiBase,
        query: { timeout: 0, limit: 100 },
      });
      const lista = Array.isArray(updates) ? updates : [];
      const mapa = new Map();
      for (const update of lista) {
        const chat =
          update.message?.chat ||
          update.edited_message?.chat ||
          update.channel_post?.chat ||
          update.edited_channel_post?.chat ||
          update.my_chat_member?.chat ||
          null;
        if (!chat || chat.id === undefined || mapa.has(chat.id)) continue;
        mapa.set(chat.id, {
          id: chat.id,
          type: chat.type || 'unknown',
          title: chat.title ?? null,
          username: chat.username ?? null,
          first_name: chat.first_name ?? null,
          last_name: chat.last_name ?? null,
        });
      }
      return Array.from(mapa.values());
    },

    /**
     * Envía un mensaje a un chat con reintentos. Lanza TelegramApiError si falla
     * tras agotar los intentos.
     */
    async enviarMensaje({ token, apiBase, chatId, texto, parseMode = null }) {
      const body = { chat_id: chatId, text: texto };
      if (parseMode) body.parse_mode = parseMode;
      await conReintentos(() => llamar(token, 'sendMessage', { apiBase, body }), `chat:${chatId}`);
    },
  };
}
