import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import knexLib from 'knex';

export function createGoogleMigration({ tablePrefix = 'google_' } = {}) {
  const store = `${tablePrefix}store`;
  return {
    async up(knex) {
      if (await knex.schema.hasTable(store)) return;
      await knex.schema.createTable(store, (t) => {
        t.string('key', 255).primary();
        t.text('value').notNullable();
        t.bigInteger('expires_at').nullable();
      });
    },
    async down(knex) {
      await knex.schema.dropTableIfExists(store);
    },
  };
}

export function createStorage({ knex, sqlitePath = './data/google.db', tablePrefix = 'google_', box }) {
  const propia = !knex;
  let db = knex;
  if (propia) {
    const filename = resolve(sqlitePath);
    mkdirSync(dirname(filename), { recursive: true });
    db = knexLib({ client: 'better-sqlite3', connection: { filename }, useNullAsDefault: true });
  }
  const table = `${tablePrefix}store`;
  let lista = null;

  function ready() {
    if (!lista) {
      lista = createGoogleMigration({ tablePrefix }).up(db).catch((error) => {
        lista = null;
        throw error;
      });
    }
    return lista;
  }

  return {
    async get(key) {
      await ready();
      const row = await db(table).where({ key }).first();
      if (!row) return null;
      if (row.expires_at !== null && Number(row.expires_at) < Date.now()) return null;
      return box.decrypt(row.value, key);
    },
    async set(key, value, expiresAt = null) {
      await ready();
      const row = { key, value: box.encrypt(value, key), expires_at: expiresAt };
      await db(table).insert(row).onConflict('key').merge();
    },
    /** Devuelve true solo a quien efectivamente borró la fila (sirve para consumo único). */
    async del(key) {
      await ready();
      return (await db(table).where({ key }).del()) > 0;
    },
    async purgeExpired() {
      await ready();
      await db(table).where('expires_at', '<', Date.now()).del();
    },
    async close() {
      if (propia) await db.destroy();
    },
  };
}
