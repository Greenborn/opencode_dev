/**
 * Cliente HTTP del panel de bots de Telegram. Sin dependencias de Vue, para
 * poder probarlo con node:test. Las llamadas van con `credentials: 'include'`
 * (sesión SSO por cookie), igual que el resto de los proyectos Greenborn.
 */

/**
 * @param {Object} opciones
 * @param {string} opciones.apiBase - prefijo del router en el backend (ej. '/api/telegram'). Requerido.
 * @param {Function} [opciones.fetchImpl] - fetch inyectable (default: global)
 * @param {Object} [opciones.logger] - { error } (default: console)
 */
export function crearClienteTelegram({ apiBase, fetchImpl = globalThis.fetch, logger = console } = {}) {
  if (typeof apiBase !== 'string' || apiBase.trim() === '') {
    throw new Error('crearClienteTelegram: apiBase es requerido (ej. "/api/telegram")');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('crearClienteTelegram: no hay fetch disponible');
  }
  const base = apiBase.replace(/\/+$/, '');

  /** Llamada JSON. Devuelve `data` o lanza Error con el mensaje del servidor. */
  async function llamar(metodo, ruta, cuerpo) {
    const init = { method: metodo, credentials: 'include', headers: {} };
    if (cuerpo !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(cuerpo);
    }
    let resp;
    try {
      resp = await fetchImpl(`${base}${ruta}`, init);
    } catch (error) {
      logger.error('Telegram: error de red', { ruta, error: error.message });
      throw new Error('No se pudo contactar al servidor');
    }
    let json = null;
    try {
      json = await resp.json();
    } catch (error) {
      logger.error('Telegram: respuesta no JSON', { ruta, status: resp.status, error: error.message });
    }
    if (!resp.ok || json?.status !== true) {
      const mensaje = json?.error || `Error HTTP ${resp.status}`;
      throw new Error(mensaje);
    }
    return json.data;
  }

  return {
    listar: () => llamar('GET', '/bots'),
    crear: (datos) => llamar('POST', '/bots', datos),
    actualizar: (id, cambios) => llamar('PUT', `/bots/${encodeURIComponent(id)}`, cambios),
    eliminar: (id) => llamar('DELETE', `/bots/${encodeURIComponent(id)}`),
    probar: (id) => llamar('POST', `/bots/${encodeURIComponent(id)}/test`),
    verificarToken: (botToken, apiBaseBot) => llamar('POST', '/verify', { bot_token: botToken, api_base: apiBaseBot }),
    listarChats: (botToken, apiBaseBot) => llamar('POST', '/chats', { bot_token: botToken, api_base: apiBaseBot }),
  };
}
