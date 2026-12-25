/** Conexión SQLite y migraciones (sso-back, avisos de Mercado Pago, tienda y push). */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import knexLib from 'knex';
import { MIGRACIONES_NOTIFICACIONES } from '@greenborn/express-greenborn-mercado-pago';
import { SSO_MIGRATIONS_DIR } from '@greenborn/express-greenborn-sso-back/migrations';
import { TIENDA_MIGRATIONS_DIR } from '@greenborn/express-greenborn-tienda';

export function crearKnex(archivo) {
  mkdirSync(dirname(archivo), { recursive: true });
  return knexLib({
    client: 'better-sqlite3',
    connection: { filename: archivo },
    useNullAsDefault: true,
    pool: {
      min: 1,
      max: 1,
      afterCreate(conexion, listo) {
        conexion.pragma('foreign_keys = ON');
        conexion.pragma('busy_timeout = 5000');
        conexion.pragma('journal_mode = WAL');
        listo(null, conexion);
      },
    },
  });
}

export const migrar = (knex) => knex.migrate.latest({
  directory: [SSO_MIGRATIONS_DIR, MIGRACIONES_NOTIFICACIONES, TIENDA_MIGRATIONS_DIR, fileURLToPath(new URL('../migraciones', import.meta.url))],
  loadExtensions: ['.js'],
});
