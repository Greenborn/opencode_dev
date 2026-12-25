import express from 'express';
import { getBearerToken, filterSensitive, hasSsoEmail, pickSsoUser, isSessionGone } from './utils.js';
import { ssoUserErrorResponse } from './ssoErrors.js';
import { createPreferencesService } from './preferences.js';
import { getClientIp } from './rateLimit.js';

export function createRouter(ctx, service, middleware) {
  const router = express.Router();
  const { sensitiveFields, rbac, localLogin, ssoClient, logger, rateLimiter, loginAlerter, rateLimitTrustProxy } = ctx;
  const { verifySsoToken, syncSsoUser, findLocalUserByToken, normalizeUniqueId, resolveUserRoles, resolveUserPermissions, localLoginUser, deactivateToken, findUserBySsoId, cachedSsoUser, invalidateSsoSession } = service;
  const { authMiddleware } = middleware;
  const log = logger && typeof logger.error === 'function' ? logger : console;

  // POST /login — Login local (usuario/contraseña). Solo si localLogin está activo.
  if (localLogin) {
    router.post(localLogin.endpoint, rateLimiter.loginMiddleware, async (req, res) => {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Usuario y contraseña requeridos' });
      }
      try {
        const result = await localLoginUser(username, password);
        if (!result) {
          loginAlerter.notify({
            usuario_intentado: username,
            ip: getClientIp(req, rateLimitTrustProxy),
            user_agent: req.get('user-agent'),
            motivo: 'CREDENCIALES_INVALIDAS',
            endpoint: req.originalUrl,
            ocurrido_en: new Date().toISOString(),
          });
          return res.status(401).json({ success: false, message: 'Credenciales inválidas' });
        }
        return res.status(200).json({
          success: true,
          data: {
            token: result.token,
            user: filterSensitive(result.user, sensitiveFields),
          },
        });
      } catch (error) {
        if (error?.code === 'ACCOUNT_SUSPENDED') {
          return res.status(403).json({ success: false, ...error.payload });
        }
        (ctx.logger?.error || console.error)('[Login] Error:', error);
        return res.status(500).json({ success: false, message: 'Error interno del servidor' });
      }
    });
  }

  // GET /me — Devuelve el usuario autenticado (requiere authMiddleware)
  router.get('/me', authMiddleware, async (req, res) => {
    try {
      let user = req.user;
      if (rbac && user) {
        const userId = user[rbac.userPk] ?? user.id;
        const [roles, permisos] = await Promise.all([
          resolveUserRoles(userId),
          resolveUserPermissions(userId),
        ]);
        user = {
          ...user,
          roles: roles.map((r) => r[rbac.roleNameCol] ?? r.nombre),
          permisos: permisos.map((p) => p[rbac.permissionNameCol] ?? p.nombre),
        };
      }
      res.json({ success: true, user: filterSensitive(user, sensitiveFields) });
    } catch (error) {
      (ctx.logger?.error || console.error)(`[Me] Error: ${error.message}`);
      res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }
  });

  // POST /logout — Cierra sesión. Revoca tokens de Google en el SSO si la
  // sesión es SSO (se detecta por req.authSource) y desactiva el token local.
  router.post('/logout', authMiddleware, async (req, res) => {
    const token = getBearerToken(req);
    const uniqueId = req.query?.unique_id;
    const results = { local: false, sso: false };

    try {
      if (req.authSource === 'sso') {
        if (!uniqueId) {
          return res.status(400).json({ success: false, message: 'unique_id requerido en query param' });
        }
        try {
          await ssoClient.logout(token, uniqueId);
          results.sso = true;
        } catch (ssoErr) {
          const ssoStatus = ssoErr.response?.status;
          const ssoBody = ssoErr.response?.data;
          if (ssoStatus === 400 && ssoBody?.error === 'MISSING_UNIQUE_ID') {
            return res.status(400).json({ success: false, message: 'unique_id requerido' });
          }
          if (ssoStatus === 401 && ssoBody?.error === 'UNIQUE_ID_MISMATCH') {
            return res.status(401).json({ success: false, message: 'unique_id no coincide con la sesión activa' });
          }
          log.error(`[Logout] Error al revocar en SSO (${ssoStatus}): ${JSON.stringify(ssoBody)}`);
        }
      }

      // Que un token cerrado no siga aceptándose desde la caché
      invalidateSsoSession(token);

      const affected = await deactivateToken(token);
      results.local = affected > 0;

      // Corta solo los sockets abiertos con este token; las otras sesiones siguen
      ctx.socketRegistry?.disconnectToken(token, { code: 'LOGGED_OUT', message: 'Sesión cerrada' });

      return res.json({ success: true, message: 'Sesión cerrada exitosamente', data: results });
    } catch (err) {
      log.error(`[Logout] Error inesperado: ${err.message}`);
      return res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }
  });

  // GET /sso-profile — Busca usuario local por email del SSO sin crearlo
  router.get('/sso-profile', rateLimiter.tokenMiddleware, async (req, res) => {
    const token = getBearerToken(req);
    const uniqueId = req.query?.unique_id;

    if (!token) {
      return res.status(401).json({ success: false, message: 'Token requerido' });
    }
    if (!uniqueId) {
      return res.status(400).json({ success: false, message: 'unique_id requerido' });
    }

    try {
      const response = await verifySsoToken(token, uniqueId);

      if (!response.data?.success || !response.data?.data?.valid) {
        return res.status(401).json({ success: false, message: 'Token SSO inválido' });
      }

      const ssoUser = pickSsoUser(response.data.data.user, cachedSsoUser(token, normalizeUniqueId(uniqueId)));
      // Sin email se busca por id del SSO (requiere ssoIdLink); nunca where({ email: undefined })
      const localUser = hasSsoEmail(ssoUser)
        ? await ctx.knex(ctx.tables.user).where({ email: ssoUser.email }).first()
        : await findUserBySsoId(ssoUser);

      if (!localUser) {
        return res.json({ success: true, exists: false, user: null });
      }

      let user = localUser;
      if (rbac) {
        const userId = localUser[rbac.userPk] ?? localUser.id;
        const [roles, permisos] = await Promise.all([
          resolveUserRoles(userId),
          resolveUserPermissions(userId),
        ]);
        user = {
          ...localUser,
          roles: roles.map((r) => r[rbac.roleNameCol] ?? r.nombre),
          permisos: permisos.map((p) => p[rbac.permissionNameCol] ?? p.nombre),
        };
      }

      return res.json({ success: true, exists: true, user: filterSensitive(user, sensitiveFields) });
    } catch (error) {
      const failure = ssoUserErrorResponse(error);
      if (failure) {
        res.ssoValidSession = true;
        return res.status(failure.status).json(failure.body);
      }
      const ssoBody = error.response?.data;
      const ssoStatus = error.response?.status;
      (ctx.logger?.error || console.error)(`[SSO-Profile] Error: ${JSON.stringify(ssoBody) || error.message}`);
      if (ssoStatus === 401 || ssoStatus === 403) {
        const body = { success: false, message: 'Token SSO inválido' };
        if (isSessionGone(ssoBody?.error)) {
          invalidateSsoSession(token);
          Object.assign(body, { error: ssoBody.error, require_reauth: true });
        }
        return res.status(401).json(body);
      }
      return res.status(500).json({ success: false, message: 'Error al verificar SSO' });
    }
  });

  // POST /register — Registro SSO. Exige siempre token SSO válido y unique_id.
  // La identidad (email, id) sale del usuario verificado por el SSO, nunca del body.
  if (ctx.register !== false) router.post('/register', rateLimiter.tokenMiddleware, async (req, res) => {
    const { email: bodyEmail, username, name, unique_id: bodyUniqueId } = req.body || {};
    const uniqueId = bodyUniqueId ?? req.query?.unique_id;

    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ success: false, message: 'Token SSO requerido' });
    }
    if (!uniqueId) {
      return res.status(400).json({ success: false, message: 'unique_id requerido para registro SSO' });
    }

    try {
      let verified;
      try {
        const verifyRes = await verifySsoToken(token, uniqueId);
        if (!verifyRes.data?.success || !verifyRes.data?.data?.valid) {
          return res.status(401).json({ success: false, message: 'Token SSO inválido' });
        }
        verified = pickSsoUser(verifyRes.data.data.user, cachedSsoUser(token, normalizeUniqueId(uniqueId)));
      } catch (ssoErr) {
        const ssoBody = ssoErr.response?.data;
        (ctx.logger?.error || console.error)(`[Register] Error SSO: ${JSON.stringify(ssoBody) || ssoErr.message}`);
        const body = { success: false, message: 'Token SSO inválido' };
        if (isSessionGone(ssoBody?.error)) {
          invalidateSsoSession(token);
          Object.assign(body, { error: ssoBody.error, require_reauth: true });
        }
        return res.status(401).json(body);
      }

      const sameEmail = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
      if (hasSsoEmail(verified) && bodyEmail !== undefined && bodyEmail !== null && bodyEmail !== ''
        && !sameEmail(bodyEmail, verified.email)) {
        return res.status(403).json({
          success: false,
          message: 'El email no coincide con el de la sesión SSO',
          error: 'EMAIL_MISMATCH',
        });
      }

      // Sin email (id_only) se busca por id del SSO (requiere ssoIdLink); nunca where({ email: undefined })
      const existing = hasSsoEmail(verified)
        ? await ctx.knex(ctx.tables.user).where({ email: verified.email }).first()
        : await findUserBySsoId(verified);
      if (existing) {
        return res.status(409).json({ success: false, message: 'El email ya está registrado' });
      }

      // Del body solo se toma el nombre visible
      const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '');
      const displayName = texto(name) || texto(username) || verified.name;
      const user = await syncSsoUser({ ...verified, name: displayName });

      (ctx.logger?.log || console.log)(`[Register] registro SSO — ${hasSsoEmail(verified) ? verified.email : `id ${verified.id}`}`);
      return res.status(201).json({
        success: true,
        message: 'Usuario registrado exitosamente',
        user: filterSensitive(user, sensitiveFields),
      });
    } catch (error) {
      const failure = ssoUserErrorResponse(error);
      if (failure) {
        return res.status(failure.status).json(failure.body);
      }
      (ctx.logger?.error || console.error)('[Register] Error:', error);
      return res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }
  });

  // Preferencias de usuario (clave/valor). Requiere authMiddleware.
  const preferencias = createPreferencesService(ctx);
  const userIdOf = (user) => {
    const id = user?.[ctx.tables.userPkField];
    if (id === undefined || id === null) {
      throw new Error('preferencias: el usuario autenticado no tiene id');
    }
    return id;
  };

  // GET /preferencias — Devuelve todas las preferencias del usuario como { clave: valor }.
  router.get('/preferencias', authMiddleware, async (req, res) => {
    try {
      const data = await preferencias.obtenerTodas(userIdOf(req.user));
      res.json({ success: true, data });
    } catch (error) {
      log.error('[Preferencias] Error al listar:', error);
      res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }
  });

  // PUT /preferencias/:clave — Guarda el valor. Body: { valor }.
  router.put('/preferencias/:clave', authMiddleware, async (req, res) => {
    if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'valor')) {
      return res.status(400).json({ success: false, message: 'El campo "valor" es obligatorio' });
    }
    try {
      const valor = await preferencias.guardar(userIdOf(req.user), req.params.clave, req.body.valor);
      res.json({ success: true, data: { clave: req.params.clave, valor } });
    } catch (error) {
      if (error?.message?.startsWith('preferencias:')) {
        return res.status(400).json({ success: false, message: error.message });
      }
      log.error('[Preferencias] Error al guardar:', error);
      res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }
  });

  // DELETE /preferencias/:clave — Elimina una preferencia.
  router.delete('/preferencias/:clave', authMiddleware, async (req, res) => {
    try {
      const eliminada = await preferencias.eliminar(userIdOf(req.user), req.params.clave);
      res.json({ success: true, data: { clave: req.params.clave, eliminada } });
    } catch (error) {
      if (error?.message?.startsWith('preferencias:')) {
        return res.status(400).json({ success: false, message: error.message });
      }
      log.error('[Preferencias] Error al eliminar:', error);
      res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }
  });

  return router;
}
