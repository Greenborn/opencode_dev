import MemoryCache from '@greenborn/greenborn-memory-cache';
import { createSsoClient } from './ssoClient.js';
import { createService } from './service.js';
import { createMiddleware } from './middleware.js';
import { createRouter } from './router.js';
import { createPreferencesService } from './preferences.js';
import { createSsoSocket } from './socket.js';
import { createSocketRegistry } from './socketRegistry.js';
import { normalizeRbacConfig } from './rbac.js';
import { createUserManagement } from './userManagement.js';
import { normalizeUniqueId, parseSsoRoleMap } from './utils.js';
import { ensureActivityTable, DEFAULT_ACTIVITY_TABLE } from './activityLog.js';
import { createRateLimiter, normalizeRateLimitConfig } from './rateLimit.js';
import { createSecurityMiddleware } from './security.js';
import { normalizeLoginAlertsConfig, createLoginAlerter } from './loginAlerts.js';

const DEFAULT_TABLES = {
  user: 'user',
  userTokens: 'user_tokens',
  profile: 'profile',
  userPkField: 'id',
  usernameField: 'username',
  accessTokenField: 'access_token',
  activeTokensField: 'is_active',
  lastUsedAtField: 'last_used_at',
  tokenField: 'token',
  expiresAtField: 'expires_at',
};

const DEFAULT_LOCAL_LOGIN = {
  endpoint: '/login',
  passwordField: 'password_hash',
};

const DEFAULT_SENSITIVE_FIELDS = [
  'password_hash',
  'access_token',
  'password_reset_token',
  'sign_up_verif_code',
  'sign_up_verif_token',
  'updated_at',
];

export function createSsoAuth(options = {}) {
  if (!options.knex) {
    throw new Error('createSsoAuth: la opción "knex" es obligatoria');
  }

  const ssoBaseUrl = options.ssoBaseUrl || process.env.URL_AUTH_SERVICE || 'https://auth.greenborn.com.ar';
  const ssoTimeoutMs = options.ssoTimeoutMs || 5000;
  const defaultRoleId = options.defaultRoleId || 3;
  const sendReauthHeader = options.sendReauthHeader !== false;
  const sensitiveFields = options.sensitiveFields || DEFAULT_SENSITIVE_FIELDS;
  const tables = { ...DEFAULT_TABLES, ...(options.tables || {}) };
  const logger = options.logger || console;

  let ssoRoleMap = options.ssoRoleMap;
  if (ssoRoleMap == null) {
    ssoRoleMap = parseSsoRoleMap(process.env.SSO_ROLE_MAP) || {};
  }

  const cacheTtlMs = options.cacheTtlMs || 12 * 60 * 60 * 1000;
  // Plazo máximo para usar datos cacheados sin validar contra el SSO. Sin la opción no hay plazo.
  let cacheStaleMaxMs = null;
  if (options.cacheStaleMaxMs !== undefined) {
    if (!Number.isFinite(options.cacheStaleMaxMs) || options.cacheStaleMaxMs < 0) {
      throw new Error('createSsoAuth: "cacheStaleMaxMs" debe ser un número >= 0');
    }
    cacheStaleMaxMs = options.cacheStaleMaxMs;
  }

  let roleSync = 'always';
  if (options.roleSync !== undefined) {
    if (options.roleSync !== 'always' && options.roleSync !== 'on-create') {
      throw new Error('createSsoAuth: "roleSync" debe ser "always" u "on-create"');
    }
    roleSync = options.roleSync;
  }

  let autoProvision = true;
  if (options.autoProvision !== undefined) {
    if (typeof options.autoProvision !== 'boolean') {
      throw new Error('createSsoAuth: "autoProvision" debe ser true o false');
    }
    autoProvision = options.autoProvision;
  }

  const cache = options.cache !== undefined
    ? options.cache
    : new MemoryCache({ ttlMs: cacheTtlMs, cleanupIntervalMs: 60 * 60 * 1000 });

  const rbac = normalizeRbacConfig(options.rbac);
  const adminRoles = Array.isArray(options.adminRoles) ? options.adminRoles : [];
  const isUserAdmin = typeof options.isUserAdmin === 'function' ? options.isUserAdmin : undefined;

  let activityLog = options.activityLog;
  if (activityLog && typeof activityLog === 'object') {
    activityLog = { table: DEFAULT_ACTIVITY_TABLE, ...activityLog };
  }
  if (activityLog) {
    ensureActivityTable(options.knex, activityLog.table || DEFAULT_ACTIVITY_TABLE)
      .catch((err) => {
        (logger?.error || console.error)(`[ActivityLog] Error al asegurar la tabla: ${err.message}`);
      });
  }

  const rateLimitConfig = normalizeRateLimitConfig(options.rateLimit === undefined ? true : options.rateLimit);
  const rateLimiter = createRateLimiter(options.rateLimit === undefined ? true : options.rateLimit);

  // Alertas de login inválido hacia el Sistema de Gestión Interno (desactivadas por defecto)
  const loginAlertsConfig = normalizeLoginAlertsConfig(options.loginAlerts);
  const loginAlerter = createLoginAlerter(loginAlertsConfig, { logger, httpClient: options.loginAlertsHttpClient });

  let localLogin = options.localLogin;
  if (localLogin && localLogin !== true) {
    localLogin = { ...DEFAULT_LOCAL_LOGIN, ...(typeof localLogin === 'object' ? localLogin : {}) };
  } else if (localLogin === true) {
    localLogin = { ...DEFAULT_LOCAL_LOGIN };
  } else {
    localLogin = null;
  }

  // Suspensión de cuentas: { field, onSuspended?(user, ctx) } -> { ...datos extra para el cliente }
  let suspension = options.suspension || null;
  if (suspension === true) suspension = {};
  if (suspension) suspension = { field: 'suspended_at', ...suspension };

  // Vínculo por id del SSO para respuestas sin email (apps id_only). Desactivado por defecto.
  let ssoIdLink = options.ssoIdLink || null;
  if (ssoIdLink) {
    ssoIdLink = { field: 'sso_id', ...(typeof ssoIdLink === 'object' ? ssoIdLink : {}) };
    const localPks = [tables.userPkField, 'id', rbac?.userPk];
    if (typeof ssoIdLink.findUser !== 'function' && localPks.includes(ssoIdLink.field)) {
      throw new Error('createSsoAuth: "ssoIdLink.field" no puede ser la clave primaria local (el id del SSO no es el id local)');
    }
  }

  const ctx = {
    knex: options.knex,
    ssoBaseUrl,
    ssoTimeoutMs,
    ssoRoleMap,
    defaultRoleId,
    sendReauthHeader,
    sensitiveFields,
    tables,
    rbac,
    localLogin,
    suspension,
    ssoIdLink,
    register: options.register,
    logger,
    cache,
    cacheStaleMaxMs,
    roleSync,
    autoProvision,
    activityLog,
    rateLimiter,
    rateLimitTrustProxy: rateLimitConfig.trustProxy,
    loginAlerter,
    preferencesTable: options.preferencesTable,
    findLocalUserByToken: options.findLocalUserByToken,
    createUserFromSso: options.createUserFromSso,
    adminRoles,
    isUserAdmin,
  };

  const ssoClient = options.ssoClient || createSsoClient({ ssoBaseUrl, timeoutMs: ssoTimeoutMs, logger });
  ctx.ssoClient = ssoClient;

  const service = createService(ctx);
  const socketRegistry = createSocketRegistry({
    knex: options.knex,
    tables,
    getSuspension: service.getSuspension,
    findLocalUserByToken: service.findLocalUserByToken,
    logger,
  });
  ctx.socketRegistry = socketRegistry;
  const middleware = createMiddleware(ctx, service);
  const router = createRouter(ctx, service, middleware);
  const userManagement = createUserManagement(ctx);
  const preferencias = createPreferencesService(ctx);

  function attachSocket(httpServer, socketOptions = {}) {
    return createSsoSocket({ sso: api, httpServer, ...socketOptions });
  }

  const api = {
    authMiddleware: middleware.authMiddleware,
    authMiddlewareOptional: middleware.authMiddlewareOptional,
    requirePermission: middleware.requirePermission,
    requireRole: middleware.requireRole,
    loginRateLimit: rateLimiter.loginMiddleware,
    tokenRateLimit: rateLimiter.tokenMiddleware,
    rateLimiter,
    router,
    securityMiddleware: createSecurityMiddleware(options.security),
    syncSsoUser: service.syncSsoUser,
    findLocalUserByToken: service.findLocalUserByToken,
    resolveSsoRole: service.resolveSsoRoleFor,
    resolveUserRoles: service.resolveUserRoles,
    resolveUserPermissions: service.resolveUserPermissions,
    verifySsoToken: service.verifySsoToken,
    extendSsoSession: service.extendSsoSession,
    resolveSsoSession: service.resolveSsoSession,
    invalidateSsoSession: service.invalidateSsoSession,
    deactivateToken: service.deactivateToken,
    localLoginUser: service.localLoginUser,
    deleteUser: userManagement.deleteUser,
    updateUser: userManagement.updateUser,
    suspendUser: userManagement.suspendUser,
    reactivateUser: userManagement.reactivateUser,
    getSuspension: service.getSuspension,
    disconnectUser: socketRegistry.disconnectUser,
    disconnectToken: socketRegistry.disconnectToken,
    socketRegistry,
    suspensionEnabled: Boolean(suspension),
    preferencias: {
      obtenerTodas: preferencias.obtenerTodas,
      leer: preferencias.leer,
      guardar: preferencias.guardar,
      eliminar: preferencias.eliminar,
    },
    normalizeUniqueId,
    rbac,
    localLogin,
    activityLog,
    attachSocket,
    logger,
  };

  return api;
}

export default createSsoAuth;
