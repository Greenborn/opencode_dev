import { randomBytes } from 'node:crypto';
import { normalizeUniqueId, resolveSsoRole, hasSsoEmail, pickSsoUser, isSessionGone } from './utils.js';
import {
  attachRolesPermissions,
  ensureUserRole,
  resolveUserRoles,
  resolveUserPermissions,
} from './rbac.js';

function ssoUserError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function createService(ctx) {
  const { knex, tables, rbac, createUserFromSso, ssoClient, defaultRoleId, logger, localLogin, suspension, ssoIdLink, cache, roleSync, autoProvision } = ctx;

  const log = logger && typeof logger.error === 'function'
    ? logger
    : { error: (...a) => console.error(...a), warn: (...a) => console.warn(...a) };

  function resolveSsoRoleFor(email) {
    return resolveSsoRole(email, ctx.ssoRoleMap, defaultRoleId);
  }

  // Con autoProvision: false nunca se da de alta un usuario local.
  function assertProvisionAllowed() {
    if (!autoProvision) {
      throw ssoUserError('SSO_USER_NOT_LINKED', 'No existe un usuario local para esta cuenta');
    }
  }

  // Sin email no se sincroniza por email (ni se llama a createUserFromSso):
  // solo se puede vincular por id del SSO si la app lo habilitó con ssoIdLink.
  async function syncSsoUser(ssoUser) {
    if (!hasSsoEmail(ssoUser)) {
      const linked = await findUserBySsoId(ssoUser);
      if (linked) return attachRbac(linked);
      assertProvisionAllowed();
      if (typeof ssoIdLink.createUser !== 'function') {
        throw ssoUserError('SSO_USER_NOT_LINKED', 'El usuario del SSO no está vinculado a un usuario local');
      }
      return attachRbac(await ssoIdLink.createUser(ssoUser, ctx));
    }
    if (typeof createUserFromSso === 'function') {
      // El hook puede crear usuarios: sin autoProvision solo se llama si el email ya existe
      if (!autoProvision && !(await knex(tables.user).where({ email: ssoUser.email }).first())) {
        assertProvisionAllowed();
      }
      return createUserFromSso(ssoUser, ctx);
    }
    return defaultSyncSsoUser(ssoUser);
  }

  // Busca el usuario local por el id del SSO (que NO es el id local). No crea usuarios.
  async function findUserBySsoId(ssoUser) {
    if (!ssoIdLink || ssoUser?.id == null || ssoUser.id === '') {
      throw ssoUserError('SSO_USER_DATA_MISSING', 'El SSO no entregó los datos del usuario necesarios');
    }
    if (typeof ssoIdLink.findUser === 'function') {
      return ssoIdLink.findUser(ssoUser.id, ssoUser, ctx);
    }
    return knex(tables.user).where({ [ssoIdLink.field]: ssoUser.id }).first();
  }

  // Datos cacheados de un token, solo si corresponden al mismo unique_id.
  function cachedSsoUser(token, uniqueId) {
    const entry = cache?.get(token);
    return entry && entry.uniqueId === uniqueId ? entry.user : null;
  }

  // Resuelve el usuario local de una sesión SSO ya validada y actualiza la caché.
  // previousToken: token anterior cuando el SSO devolvió uno nuevo al extender.
  // validatedAt: última validación real contra el SSO; al usar datos cacheados se conserva la anterior.
  async function resolveSsoSession({ token, uniqueId, ssoUser, previousToken = token, validatedAt = Date.now() }) {
    const effective = pickSsoUser(ssoUser, cachedSsoUser(previousToken, uniqueId));
    const user = await syncSsoUser(effective);
    if (cache) {
      if (previousToken !== token) cache.delete(previousToken);
      // No degradar una entrada completa a una sin email
      if (hasSsoEmail(effective) || !hasSsoEmail(cache.get(token)?.user)) {
        cache.set(token, { user: effective, uniqueId, validatedAt });
      }
    }
    return user;
  }

  function invalidateSsoSession(token) {
    cache?.delete(token);
  }

  async function attachRbac(user) {
    if (!rbac || !user) return user;
    return attachRolesPermissions(knex, rbac, user);
  }

  async function defaultSyncSsoUser(ssoUser) {
    const email = ssoUser.email;
    let user = await knex(tables.user).where({ email }).first();

    if (user) {
      if (rbac) {
        // Con roleSync "on-create" los roles de un usuario existente los manda la base
        if (roleSync === 'always') {
          const roleId = resolveSsoRoleFor(ssoUser.email);
          await ensureUserRole(knex, rbac, user[rbac.userPk] ?? user.id, roleId);
        }
        return attachRolesPermissions(knex, rbac, user);
      }
      return user;
    }

    assertProvisionAllowed();

    const name = ssoUser.name || ssoUser.email?.split('@')[0] || 'SSO User';
    const [profileRow] = await knex(tables.profile).insert({
      name,
      last_name: '',
      fotoclub_id: null,
    }).returning('id');
    const profileId = profileRow?.id ?? profileRow;

    const roleId = resolveSsoRoleFor(ssoUser.email);

    const insertData = rbac
      ? {
          username: name,
          email: ssoUser.email,
          profile_id: profileId,
          status: 1,
          created_at: new Date().toISOString(),
        }
      : {
          username: name,
          email: ssoUser.email,
          role_id: roleId,
          profile_id: profileId,
          status: 1,
          created_at: new Date().toISOString(),
        };

    const [userRow] = await knex(tables.user).insert(insertData).returning('id');
    const userId = userRow?.id ?? userRow;

    if (rbac) {
      await ensureUserRole(knex, rbac, userId, roleId);
    }

    const created = await knex(tables.user).where({ id: userId }).first();
    return rbac ? attachRolesPermissions(knex, rbac, created) : created;
  }

  async function findLocalUserByToken(token) {
    if (typeof token !== 'string' || !token.trim()) return null;
    if (typeof ctx.findLocalUserByToken === 'function') {
      return ctx.findLocalUserByToken(token, ctx);
    }
    return defaultFindLocalUserByToken(token);
  }

  // SQLite no tiene NOW(): el vencimiento se compara con un Date, que knex enlaza igual
  // que al guardarlo en issueLocalToken (milisegundos). Solo valen valores numéricos:
  // en SQLite un texto siempre es mayor que un número y el token no vencería nunca.
  // En los demás motores se sigue usando NOW() para no alterar zonas horarias.
  function whereNotExpired(query) {
    const field = tables.expiresAtField;
    if (knex.client?.dialect !== 'sqlite3') {
      return query.whereRaw(`(${field} IS NULL OR ${field} > NOW())`);
    }
    return query.where((vigente) => vigente
      .whereNull(field)
      .orWhere((conFecha) => conFecha
        .whereRaw("typeof(??) IN ('integer', 'real')", [field])
        .andWhere(field, '>', new Date())));
  }

  async function defaultFindLocalUserByToken(token) {
    try {
      const tokenRow = await whereNotExpired(knex(tables.userTokens)
        .where({ [tables.tokenField]: token, [tables.activeTokensField]: true }))
        .first();
      if (tokenRow) {
        const update = {};
        update[tables.lastUsedAtField] = new Date();
        await knex(tables.userTokens).where({ id: tokenRow.id }).update(update);
        return knex(tables.user).where({ id: tokenRow.user_id }).first();
      }
    } catch (err) {
      // El mensaje de knex incluye el SQL con sus valores: se quita el token antes de registrar.
      const detalle = String(err.message).replaceAll(token, '[token]');
      log.error(`[SSO] Error al validar token local, se prueba el campo legacy ${tables.accessTokenField}: ${detalle}`);
      const legacyUser = await knex(tables.user).where({ [tables.accessTokenField]: token }).first();
      if (legacyUser) return legacyUser;
    }
    return null;
  }

  function generateToken() {
    return randomBytes(32).toString('hex');
  }

  async function issueLocalToken(user) {
    const token = generateToken();
    const expiresAt = localLogin.tokenTtlMs
      ? new Date(Date.now() + localLogin.tokenTtlMs)
      : null;
    const now = new Date();
    await knex(tables.userTokens).insert({
      [tables.tokenField]: token,
      user_id: user[tables.userPkField] ?? user.id,
      [tables.activeTokensField]: true,
      [tables.expiresAtField]: expiresAt,
      [tables.lastUsedAtField]: now,
    });
    return token;
  }

  async function defaultLocalLoginHandler(username, password) {
    if (!localLogin.verifyPassword) return null;
    const row = await knex(tables.user)
      .where({ [tables.usernameField]: username })
      .first();
    if (!row) return null;
    const ok = await localLogin.verifyPassword(password, row[localLogin.passwordField]);
    return ok ? row : null;
  }

  // Devuelve null si la cuenta está activa, o { code, message, ...extra } si está suspendida.
  async function getSuspension(user) {
    if (!suspension || !user) return null;
    const value = user[suspension.field];
    if (value == null || value === 0 || value === false) return null;
    const extra = typeof suspension.onSuspended === 'function'
      ? (await suspension.onSuspended(user, ctx)) || {}
      : {};
    return {
      ...extra,
      code: 'ACCOUNT_SUSPENDED',
      message: 'Tu cuenta está suspendida. Contactá al administrador para volver a habilitarla.',
    };
  }

  async function localLoginUser(username, password) {
    const handler = localLogin.handler || defaultLocalLoginHandler;
    const user = await handler(username, password, ctx);
    if (!user) return null;

    // Solo se revela la suspensión si las credenciales son válidas
    const suspended = await getSuspension(user);
    if (suspended) {
      const err = new Error(suspended.message);
      err.code = 'ACCOUNT_SUSPENDED';
      err.payload = suspended;
      throw err;
    }

    let resultUser = user;
    if (rbac) {
      resultUser = await attachRolesPermissions(knex, rbac, user);
    }

    const token = await issueLocalToken(user);
    return { user: resultUser, token };
  }

  async function verifySsoToken(token, uniqueId) {
    const response = await ssoClient.verifyToken(token, uniqueId);
    return response;
  }

  // El SSO rechazó la sesión: código de sesión cerrada, require_reauth o 4xx (salvo 408/429).
  function isExtendRejection(status, body) {
    if (isSessionGone(body?.error) || body?.require_reauth) return true;
    return status >= 400 && status < 500 && status !== 408 && status !== 429;
  }

  // Igual que extendSsoSession pero distingue el rechazo del SSO (success: false,
  // o ver isExtendRejection) de una falla transitoria (red, 408, 429, 5xx).
  async function tryExtendSsoSession(token, uniqueId) {
    const normalizedId = normalizeUniqueId(uniqueId);
    if (!normalizedId) {
      log.warn(`[SSO] extend omitido: unique_id inválido — ${JSON.stringify(uniqueId)}`);
      return { data: null, rejected: false };
    }
    try {
      const response = await ssoClient.extendSession(token, normalizedId);
      if (response.data?.success && response.data?.data?.bearer_token) {
        return { data: response.data.data, rejected: false };
      }
      if (response.data?.success === false) {
        log.error(`[SSO] El SSO rechazó extender la sesión: ${JSON.stringify(response.data)}`);
        return { data: null, rejected: true, error: response.data.error };
      }
      return { data: null, rejected: false };
    } catch (err) {
      const ssoBody = err.response?.data;
      const ssoStatus = err.response?.status;
      log.error(`[SSO] Error al extender sesión (${ssoStatus}): ${JSON.stringify(ssoBody)}`);
      return {
        data: null,
        rejected: isExtendRejection(ssoStatus, ssoBody),
        error: ssoBody?.error,
      };
    }
  }

  async function extendSsoSession(token, uniqueId) {
    const { data } = await tryExtendSsoSession(token, uniqueId);
    return data;
  }

  async function deactivateToken(token) {
    if (typeof token !== 'string' || !token.trim()) return null;
    try {
      const update = { [tables.activeTokensField]: false };
      const affected = await knex(tables.userTokens)
        .where({ [tables.tokenField]: token, [tables.activeTokensField]: true })
        .update(update);
      return affected;
    } catch (err) {
      log.error(`[SSO] Error al desactivar token local: ${err.message}`);
      return null;
    }
  }

  return {
    normalizeUniqueId,
    resolveSsoRoleFor,
    syncSsoUser,
    findLocalUserByToken,
    verifySsoToken,
    extendSsoSession,
    tryExtendSsoSession,
    findUserBySsoId,
    cachedSsoUser,
    resolveSsoSession,
    invalidateSsoSession,
    deactivateToken,
    localLoginUser,
    getSuspension,
    resolveUserRoles: (userId) => rbac ? resolveUserRoles(knex, rbac, userId) : Promise.resolve([]),
    resolveUserPermissions: (userId) => rbac ? resolveUserPermissions(knex, rbac, userId) : Promise.resolve([]),
  };
}
