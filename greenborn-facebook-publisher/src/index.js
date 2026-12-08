import { FacebookApiError } from './errors.js';

export { FacebookApiError };

const DEFAULT_API_VERSION = 'v21.0';
const GRAPH_HOST = 'https://graph.facebook.com';
const MIN_SCHEDULE_SECONDS = 10 * 60; // Meta: mínimo 10 minutos a futuro
const MAX_SCHEDULE_SECONDS = 75 * 24 * 60 * 60; // Meta: máximo 75 días a futuro

function requireString(value, name) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`[greenborn-facebook-publisher] "${name}" es requerido (string no vacío)`);
  }
  return value;
}

function requireFunction(value, name) {
  if (typeof value !== 'function') {
    throw new TypeError(`[greenborn-facebook-publisher] "${name}" debe ser una función`);
  }
  return value;
}

/**
 * Crea un publicador para una página de Facebook.
 *
 * @param {object} options
 * @param {string} options.pageId       ID de la página (requerido).
 * @param {string} options.accessToken  Page Access Token de la página (requerido). Usar un token de larga duración
 *                                      con permisos `pages_manage_posts` y `pages_read_engagement`.
 * @param {string} [options.apiVersion] Versión de la Graph API. Por defecto `v21.0`.
 * @param {Function} [options.fetch]    Implementación de fetch (inyectable para tests). Requerida si no hay fetch global.
 * @param {object} [options.logger]     Objeto con `info` y `error` (por defecto console).
 */
export function createFacebookPublisher(options) {
  if (options === null || typeof options !== 'object') {
    throw new TypeError('[greenborn-facebook-publisher] las opciones son requeridas');
  }
  const pageId = requireString(options.pageId, 'pageId');
  const accessToken = requireString(options.accessToken, 'accessToken');
  const apiVersion = options.apiVersion === undefined ? DEFAULT_API_VERSION : requireString(options.apiVersion, 'apiVersion');
  const fetchImpl = requireFunction(options.fetch === undefined ? globalThis.fetch : options.fetch, 'fetch');
  const logger = options.logger === undefined ? console : options.logger;
  const baseUrl = `${GRAPH_HOST}/${apiVersion}`;

  async function graphRequest(method, path, { form, query } = {}) {
    const url = new URL(`${baseUrl}${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        url.searchParams.set(key, String(value));
      }
    }

    let body;
    if (form !== undefined) {
      body = form instanceof FormData ? form : new URLSearchParams(
        Object.entries(form).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
      );
    }

    const headers = { Authorization: `Bearer ${accessToken}` };

    let response;
    let payload;
    try {
      response = await fetchImpl(url, { method, headers, body });
      payload = await response.json();
    } catch (error) {
      logger.error('[greenborn-facebook-publisher] fallo de red o respuesta no JSON', error);
      throw error;
    }

    if (!response.ok || payload.error) {
      const err = payload.error ?? {};
      const apiError = new FacebookApiError({
        message: err.message ?? `Graph API respondió HTTP ${response.status}`,
        status: response.status,
        code: err.code,
        subcode: err.error_subcode,
        type: err.type,
        body: payload,
      });
      logger.error(`[greenborn-facebook-publisher] ${method} ${path} falló`, apiError.message, { code: apiError.code });
      throw apiError;
    }

    return payload;
  }

  function scheduleFields(scheduledAt) {
    if (scheduledAt === undefined) {
      return { published: true };
    }
    if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
      throw new TypeError('[greenborn-facebook-publisher] "scheduledAt" debe ser un Date válido');
    }
    const seconds = Math.floor(scheduledAt.getTime() / 1000);
    const now = Math.floor(Date.now() / 1000);
    if (seconds - now < MIN_SCHEDULE_SECONDS || seconds - now > MAX_SCHEDULE_SECONDS) {
      throw new RangeError('[greenborn-facebook-publisher] "scheduledAt" debe estar entre 10 minutos y 75 días en el futuro');
    }
    return { published: false, scheduled_publish_time: seconds };
  }

  return {
    pageId,

    /**
     * Publica texto (y opcionalmente un enlace) en el feed de la página.
     * Si se pasa `scheduledAt`, la publicación queda programada en Meta.
     * @returns {Promise<{ id: string }>} ID de la publicación (formato `pageId_postId`).
     */
    async publishPost({ message, link, scheduledAt } = {}) {
      requireString(message, 'message');
      const result = await graphRequest('POST', `/${pageId}/feed`, {
        form: { message, link, ...scheduleFields(scheduledAt) },
      });
      logger.info(`[greenborn-facebook-publisher] publicación creada ${result.id}`);
      return result;
    },

    /**
     * Publica una foto desde una URL pública accesible por Meta.
     * @returns {Promise<{ id: string, post_id?: string }>}
     */
    async publishPhotoFromUrl({ url, caption, scheduledAt } = {}) {
      requireString(url, 'url');
      const result = await graphRequest('POST', `/${pageId}/photos`, {
        form: { url, caption, ...scheduleFields(scheduledAt) },
      });
      logger.info(`[greenborn-facebook-publisher] foto creada ${result.id}`);
      return result;
    },

    /**
     * Publica una foto subida desde un Blob/Buffer (multipart).
     * @param {object} params
     * @param {Blob|Uint8Array} params.file  Contenido de la imagen.
     * @param {string} params.filename       Nombre del archivo (ej. `foto.jpg`).
     * @param {string} [params.caption]
     */
    async publishPhotoFile({ file, filename, caption, scheduledAt } = {}) {
      requireString(filename, 'filename');
      if (!(file instanceof Blob) && !(file instanceof Uint8Array)) {
        throw new TypeError('[greenborn-facebook-publisher] "file" debe ser un Blob o Uint8Array');
      }
      const blob = file instanceof Blob ? file : new Blob([file]);
      const form = new FormData();
      form.append('source', blob, filename);
      if (caption !== undefined) form.append('caption', caption);
      for (const [k, v] of Object.entries(scheduleFields(scheduledAt))) {
        form.append(k, String(v));
      }
      const result = await graphRequest('POST', `/${pageId}/photos`, { form });
      logger.info(`[greenborn-facebook-publisher] foto subida ${result.id}`);
      return result;
    },

    /** Elimina una publicación de la página. @returns {Promise<{ success: boolean }>} */
    async deletePost(postId) {
      requireString(postId, 'postId');
      return graphRequest('DELETE', `/${postId}`);
    },

    /** Lee metadatos básicos de una publicación. */
    async getPost(postId, fields = 'id,message,created_time,permalink_url') {
      requireString(postId, 'postId');
      requireString(fields, 'fields');
      return graphRequest('GET', `/${postId}`, { query: { fields } });
    },
  };
}

export default createFacebookPublisher;
