// Directorio de migraciones OPT-IN del SSO (tablas `profile`, `user`, `user_tokens`).
// No se ejecuta nada automáticamente: el proyecto lo agrega a su lista de directorios de knex.
//
//   import { SSO_MIGRATIONS_DIR } from '@greenborn/express-greenborn-sso-back/migrations';
//   migrations: { directory: ['./migrations', SSO_MIGRATIONS_DIR] }
import { fileURLToPath } from 'node:url';

export const SSO_MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/sso', import.meta.url));
