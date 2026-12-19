import { tokenPreview } from './utils.js';

/**
 * Registro de los managers de socket (uno por attachSocket) de una instancia de
 * createSsoAuth. Permite cortar conexiones desde userManagement, el logout o el
 * proyecto consumidor sin tener una referencia al manager. Sin sockets adjuntos
 * no hace nada.
 */
export function createSocketRegistry({ knex, tables, getSuspension, findLocalUserByToken, logger }) {
  const log = logger || console;
  const managers = new Set();

  /** Identificador del usuario como string (PK configurada, o `id` como alternativa). */
  function userKey(user) {
    if (!user) return null;
    const value = user[tables.userPkField] ?? user.id;
    return value == null ? null : String(value);
  }

  function register(manager) {
    managers.add(manager);
  }

  function unregister(manager) {
    managers.delete(manager);
  }

  function disconnectUser(userId, reason) {
    let count = 0;
    for (const m of managers) count += m.disconnectUser(userId, reason);
    return count;
  }

  function disconnectToken(token, reason) {
    let count = 0;
    for (const m of managers) count += m.disconnectToken(token, reason);
    return count;
  }

  /**
   * Comprueba contra la base LOCAL (nunca el SSO) que la sesión de un socket siga
   * vigente. Devuelve null si sigue vigente o { code, message, ... } si hay que cortarla.
   */
  async function checkSession({ user, token, source }) {
    let current;
    if (source === 'local') {
      current = await findLocalUserByToken(token);
      if (!current) return { code: 'SESSION_REVOKED', message: 'La sesión ya no es válida' };
    } else {
      const key = userKey(user);
      if (key == null) return { code: 'SESSION_REVOKED', message: 'La sesión ya no es válida' };
      current = await knex(tables.user).where({ [tables.userPkField]: user[tables.userPkField] ?? user.id }).first();
      if (!current) return { code: 'ACCOUNT_DELETED', message: 'La cuenta ya no existe' };
    }
    return getSuspension(current);
  }

  return { userKey, register, unregister, disconnectUser, disconnectToken, checkSession, tokenPreview, log };
}
