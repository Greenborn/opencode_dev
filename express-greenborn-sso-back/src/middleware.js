import { getBearerToken, tokenPreview, isSessionGone } from './utils.js';
import { ssoUserErrorResponse } from './ssoErrors.js';
import { getClientIp } from './rateLimit.js';
import { createActivityLogger } from './activityLog.js';

export function createMiddleware(ctx, service) {
  const { cache, logger, sendReauthHeader, rbac, activityLog, rateLimiter, loginAlerter, rateLimitTrustProxy, cacheStaleMaxMs } = ctx;
  const { verifySsoToken, findLocalUserByToken, tryExtendSsoSession, resolveSsoSession, invalidateSsoSession, normalizeUniqueId } = service;
  const tokenRateLimit = rateLimiter?.tokenMiddleware;

  const log = {
    error: (a) => (logger?.error ? logger.error(a) : console.error(a)),
    warn: (a) => (logger?.warn ? logger.warn(a) : console.warn(a)),
  };

  const activity = activityLog ? createActivityLogger(ctx) : null;

  function registerActivityLog(req, res) {
    if (!activity) return;
    res.on('finish', () => {
      if (req.user) activity.logActivity(req, req.user);
    });
  }

  // Alerta de token SSO rechazado de forma definitiva (no sesiones expiradas, que son normales).
  function reportarTokenRechazado(req, normalizedId) {
    if (!loginAlerter?.enabled) return;
    loginAlerter.notify({
      usuario_intentado: normalizedId,
      ip: getClientIp(req, rateLimitTrustProxy),
      user_agent: req.get('user-agent'),
      motivo: 'TOKEN_SSO_INVALIDO',
      endpoint: req.originalUrl,
      ocurrido_en: new Date().toISOString(),
    });
  }

  // Resuelve el usuario local de una sesión válida y lo deja en req.
  async function authenticate(req, res, session) {
    try {
      req.user = await resolveSsoSession(session);
    } catch (error) {
      const failure = ssoUserErrorResponse(error);
      if (!failure) throw error;
      // El token es válido: no cuenta como intento fallido en el rate limit
      res.ssoValidSession = true;
      log.warn(`[SSO] ${error.code} — ${tokenPreview(session.token)} — ruta: ${req.originalUrl || req.url}`);
      return { ok: false, ...failure };
    }
    req.authSource = 'sso';
    if (sendReauthHeader && session.token !== session.previousToken && session.previousToken) {
      res.setHeader('X-New-Token', session.token);
    }
    return { ok: true };
  }

  // Con cacheStaleMaxMs, los datos cacheados sin validación real reciente no sirven.
  // Una entrada sin validatedAt se considera vencida.
  function cacheStale(entry) {
    if (cacheStaleMaxMs === null) return false;
    return !(Date.now() - entry.validatedAt <= cacheStaleMaxMs);
  }

  // 401 que obliga a volver a iniciar sesión.
  function reauth(token, errorCode) {
    // Un unique_id ajeno no debe borrar la sesión cacheada del dueño del token
    if (errorCode !== 'UNIQUE_ID_MISMATCH') invalidateSsoSession(token);
    const body = { success: false, message: 'Sesión expirada', require_reauth: true };
    if (isSessionGone(errorCode)) body.error = errorCode;
    return { ok: false, status: 401, body };
  }

  async function extendOrReauth(req, res, token, uniqueId, errorCode) {
    const extension = await tryExtendSsoSession(token, uniqueId);
    if (!extension.data) return reauth(token, extension.error || errorCode);
    return authenticate(req, res, {
      token: extension.data.bearer_token,
      previousToken: token,
      uniqueId,
      ssoUser: extension.data.user,
    });
  }

  async function handleSsoToken(req, res, token, uniqueId, optional) {
    const ruta = req.originalUrl || req.url;
    const normalizedId = normalizeUniqueId(uniqueId);

    if (!normalizedId) {
      if (optional) return { ok: false, next: true };
      log.warn(`[SSO] unique_id ausente para token SSO — ${tokenPreview(token)} — ruta: ${ruta}`);
      return { ok: false, status: 400, body: { success: false, message: 'unique_id requerido en query param' } };
    }

    // La caché solo vale para el mismo unique_id y se revalida extendiendo la sesión
    const cached = cache?.get(token);
    if (cached && cached.uniqueId === normalizedId) {
      const extension = await tryExtendSsoSession(token, normalizedId);
      if (extension.rejected) return reauth(token, extension.error);
      if (extension.data) {
        return authenticate(req, res, {
          token: extension.data.bearer_token,
          previousToken: token,
          uniqueId: normalizedId,
          ssoUser: extension.data.user,
        });
      }
      // Ante una falla transitoria del SSO se sigue con los datos cacheados.
      // Vencido el plazo se cae a la verificación normal contra el SSO, sin cerrar la sesión.
      if (!cacheStale(cached)) {
        return authenticate(req, res, {
          token,
          previousToken: token,
          uniqueId: normalizedId,
          ssoUser: cached.user,
          validatedAt: cached.validatedAt,
        });
      }
    }

    let response;
    try {
      response = await verifySsoToken(token, normalizedId);
    } catch (ssoErr) {
      const ssoBody = ssoErr.response?.data;
      const ssoStatus = ssoErr.response?.status;
      log.error(`[SSO] Error al consultar SSO (${ssoStatus}): ${JSON.stringify(ssoBody)} — token: ${tokenPreview(token)} — ruta: ${ruta}`);

      if (isSessionGone(ssoBody?.error)) return reauth(token, ssoBody.error);

      if (ssoBody?.require_reauth || ssoBody?.error === 'TOKEN_EXPIRED' || ssoBody?.error === 'INVALID_TOKEN' || ssoStatus === 401) {
        return extendOrReauth(req, res, token, normalizedId, ssoBody?.error);
      }
      return { ok: false, status: 500, body: { success: false, message: 'Error de autenticación', error: 'Servicio de autenticación no disponible' } };
    }

    if (response.data?.success && response.data?.data?.valid) {
      return authenticate(req, res, { token, uniqueId: normalizedId, ssoUser: response.data.data.user });
    }

    log.warn(`[SSO] SSO rechazó token: ${JSON.stringify(response.data)} — unique_id: ${normalizedId} — ruta: ${ruta}`);

    if (isSessionGone(response.data?.error)) return reauth(token, response.data.error);

    if (response.data?.require_reauth) {
      return extendOrReauth(req, res, token, normalizedId, response.data.error);
    }

    invalidateSsoSession(token);
    reportarTokenRechazado(req, normalizedId);
    return { ok: false, status: 401, body: { success: false, message: 'Token inválido' } };
  }

  async function runAuthMiddleware(req, res, next) {
    registerActivityLog(req, res);
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ success: false, message: 'Token de autenticación requerido' });
    }

    try {
      const localUser = await findLocalUserByToken(token);
      if (localUser) {
        const suspended = await service.getSuspension(localUser);
        if (suspended) return res.status(403).json({ success: false, ...suspended });
        req.user = localUser;
        req.authSource = 'local';
        return next();
      }

      const result = await handleSsoToken(req, res, token, req.query?.unique_id, false);
      if (result.ok) {
        const suspended = await service.getSuspension(req.user);
        if (suspended) {
          req.user = undefined;
          return res.status(403).json({ success: false, ...suspended });
        }
        return next();
      }
      return res.status(result.status).json(result.body);
    } catch (error) {
      log.error(`[SSO] Error inesperado: ${error.message}`);
      return res.status(500).json({ success: false, message: 'Error de autenticación' });
    }
  }

  async function runAuthMiddlewareOptional(req, res, next) {
    registerActivityLog(req, res);
    const token = getBearerToken(req);
    if (!token) return next();

    try {
      const localUser = await findLocalUserByToken(token);
      if (localUser) {
        // Un usuario suspendido se trata como anónimo en rutas opcionales
        if (await service.getSuspension(localUser)) return next();
        req.user = localUser;
        req.authSource = 'local';
        return next();
      }

      const result = await handleSsoToken(req, res, token, req.query?.unique_id, true);
      if (result.ok) {
        if (await service.getSuspension(req.user)) req.user = undefined;
        return next();
      }
      if (result.next) return next();
      return next();
    } catch (error) {
      log.error(`[SSO] Error inesperado (opcional): ${error.message}`);
      return next();
    }
  }

  async function authMiddleware(req, res, next) {
    if (!tokenRateLimit) return runAuthMiddleware(req, res, next);
    return tokenRateLimit(req, res, () => runAuthMiddleware(req, res, next));
  }

  async function authMiddlewareOptional(req, res, next) {
    if (!tokenRateLimit) return runAuthMiddlewareOptional(req, res, next);
    return tokenRateLimit(req, res, () => runAuthMiddlewareOptional(req, res, next));
  }

  function requireRole(...roles) {
    return async (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Token de autenticación requerido' });
      }

      let userRoles;
      if (rbac) {
        try {
          const userId = req.user[rbac.userPk] ?? req.user.id;
          const rows = await service.resolveUserRoles(userId);
          userRoles = rows.map((r) => r[rbac.roleNameCol] ?? r.nombre);
        } catch (error) {
          log.error(`[SSO] Error al consultar roles: ${error.message}`);
          return res.status(500).json({ success: false, message: 'Error de autorización' });
        }
      } else {
        userRoles = req.user?.role_id != null ? [String(req.user.role_id)] : [];
      }

      const tiene = roles.some((r) => userRoles.includes(String(r)));
      if (!tiene) {
        return res.status(403).json({ success: false, message: 'Acceso denegado: rol insuficiente' });
      }
      next();
    };
  }

  function requirePermission(...permisos) {
    return async (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Token de autenticación requerido' });
      }

      if (permisos.length === 0) return next();

      let userPermisos;
      if (rbac) {
        try {
          const userId = req.user[rbac.userPk] ?? req.user.id;
          const rows = await service.resolveUserPermissions(userId);
          userPermisos = rows.map((p) => p[rbac.permissionNameCol] ?? p.nombre);
        } catch (error) {
          log.error(`[SSO] Error al consultar permisos: ${error.message}`);
          return res.status(500).json({ success: false, message: 'Error de autorización' });
        }
      } else {
        userPermisos = req.user?.role_id != null ? [String(req.user.role_id)] : [];
      }

      const tiene = permisos.every((p) => userPermisos.includes(p));
      if (!tiene) {
        return res.status(403).json({ success: false, message: 'Acceso denegado: permisos insuficientes' });
      }
      next();
    };
  }

  return { authMiddleware, authMiddlewareOptional, requirePermission, requireRole };
}
