// Directorio de migraciones de la tienda. El proyecto lo suma a su lista de Knex.
import { fileURLToPath } from 'node:url';

export const TIENDA_MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));
