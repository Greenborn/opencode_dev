// Opt-in del SSO (no se ejecuta salvo que el proyecto incluya migrations/sso).
// Crea `profile` solo si no existe. Columnas tomadas de src/service.js (defaultSyncSsoUser).
// `fotoclub_id` viene del esquema legacy de GFC-Back: se mantiene nullable porque el paquete lo inserta.
// NO altera tablas existentes.
const TABLE = 'profile';

export async function up(knex) {
  if (await knex.schema.hasTable(TABLE)) return;
  await knex.schema.createTable(TABLE, (t) => {
    t.increments('id').primary();
    t.string('name', 191).nullable();
    t.string('last_name', 191).nullable();
    t.integer('fotoclub_id').unsigned().nullable();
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
