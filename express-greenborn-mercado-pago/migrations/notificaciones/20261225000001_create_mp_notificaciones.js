/**
 * Bandeja de notificaciones de Mercado Pago (crearReceptorNotificaciones).
 * Las fechas son milisegundos desde epoch, para que se comporten igual en todos los motores.
 */
export async function up(knex) {
  const existe = await knex.schema.hasTable('mp_notificaciones');
  if (existe) return;

  await knex.schema.createTable('mp_notificaciones', (table) => {
    table.increments('id').primary();
    table.string('clave', 64).notNullable().unique();
    table.string('tipo', 60).notNullable();
    table.string('accion', 100).nullable();
    table.string('recurso_id', 100).notNullable();
    table.string('request_id', 100).nullable();
    table.text('cuerpo_json').notNullable();
    table.string('estado', 20).notNullable().defaultTo('pendiente');
    table.integer('intentos').notNullable().defaultTo(0);
    table.bigInteger('proximo_intento_en').nullable();
    table.text('ultimo_error').nullable();
    table.bigInteger('recibida_en').notNullable();
    table.bigInteger('procesada_en').nullable();
    table.index(['estado', 'proximo_intento_en'], 'ix_mp_notificaciones_pendientes');
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('mp_notificaciones');
}
