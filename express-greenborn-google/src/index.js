import { createAuth, DEFAULT_SCOPES } from './auth.js';
import { createCipherBox } from './crypto.js';
import { createStorage } from './storage.js';
import { createServices, defaultApis } from './services.js';
import { createAuthRouter } from './router.js';

/** Punto de entrada del paquete. Ver README para el contrato completo. */
export function createGoogle(options = {}) {
  const {
    encryptionKey, mode, knex, sqlitePath, tablePrefix, clientJson,
    scopes = DEFAULT_SCOPES, logger = console, apis = defaultApis, createOAuthClient,
  } = options;
  if (mode !== 'multi' && mode !== 'single') throw new Error("mode es obligatorio: 'multi' o 'single'");

  const storage = createStorage({ knex, sqlitePath, tablePrefix, box: createCipherBox(encryptionKey) });
  const auth = createAuth({ storage, mode, scopes, clientJson, logger, createOAuthClient });

  return {
    importClient: auth.importClient,
    getAuthUrl: auth.getAuthUrl,
    handleCallback: auth.handleCallback,
    getStatus: auth.getStatus,
    logout: auth.logout,
    forUser: (userId) => createServices({ auth, apis, userId }),
    createRouter: (routerOptions) => createAuthRouter({ auth, mode, logger }, routerOptions),
    close: storage.close,
  };
}

export { DEFAULT_SCOPES, parseClientJson } from './auth.js';
export { createGoogleMigration } from './storage.js';
export { GoogleError } from './errors.js';
export default createGoogle;
