// Opt-in del SSO. Crea `user_tokens` solo si no existe. Columnas tomadas de src/service.js
// (tokenField, user_id, activeTokensField, expiresAtField, lastUsedAtField).
// user_id con ON DELETE CASCADE para que borrar un usuario no quede bloqueado por sus tokens.
// NO altera tablas existentes.
const TABLE = 'user_tokens';

export async function up(knex) {
  if (await knex.schema.hasTable(TABLE)) return;
  await knex.schema.createTable(TABLE, (t) => {
    t.increments('id').primary();
    t.string('token', 191).notNullable().unique();
    t.integer('user_id').unsigned().notNullable().references('id').inTable('user').onDelete('CASCADE');
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamp('last_used_at').nullable();
    t.timestamp('expires_at').nullable();
    t.index(['user_id']);
  });
}

// Por seguridad NO borra datos: solo elimina la tabla si se define GB_SSO_CONFIRM_DROP=si-borrar-datos.
export async function down(knex) {
  if (process.env.GB_SSO_CONFIRM_DROP !== 'si-borrar-datos') {
    console.warn(`[sso] down de ${TABLE} omitido: definir GB_SSO_CONFIRM_DROP=si-borrar-datos para borrar la tabla (destructivo).`);
    return;
  }
  await knex.schema.dropTableIfExists(TABLE);
}

export default { up, down };
