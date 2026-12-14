// Opt-in del SSO. Crea `user` solo si no existe. Columnas tomadas del código del paquete:
// id (userPkField), email (defaultSyncSsoUser / resolución SSO), username (usernameField y login local),
// password_hash (localLogin.passwordField), access_token (fallback legacy), profile_id, role_id (modo legacy),
// status y created_at (defaultSyncSsoUser).
// Columnas OPCIONALES que el proyecto agrega solo si usa esa feature: suspended_at (suspension), sso_id (ssoIdLink).
// NO altera tablas existentes.
const TABLE = 'user';

export async function up(knex) {
  if (await knex.schema.hasTable(TABLE)) return;
  await knex.schema.createTable(TABLE, (t) => {
    t.increments('id').primary();
    t.string('email', 191).nullable().unique();
    t.string('username', 191).nullable().index();
    t.string('password_hash', 255).nullable();
    t.string('access_token', 191).nullable().index();
    t.integer('profile_id').unsigned().nullable().references('id').inTable('profile');
    t.integer('role_id').unsigned().nullable();
    t.tinyint('status').notNullable().defaultTo(1);
    t.timestamp('created_at').nullable().defaultTo(knex.fn.now());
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
