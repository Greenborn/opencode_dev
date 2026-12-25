/** Solicitudes ARCO y de arrepentimiento, y aceptación de la política de privacidad (3.23). */
const COLUMNAS = {
  tienda_solicitudes: ['derecho', 'pedido_id', 'verificada_en', 'vence_en', 'cerrada_en', 'respuesta_resumen', 'version_politica', 'verificacion_emitida_en', 'verificacion_intentos'],
  tienda_clientes: ['version_politica', 'aceptado_en'],
  tienda_pedidos: ['version_politica', 'aceptado_en'],
};

const aceptacion = (t) => {
  t.string('version_politica', 16).nullable();
  t.string('aceptado_en', 32).nullable();
};

export async function up(knex) {
  await knex.schema.alterTable('tienda_solicitudes', (t) => {
    t.string('derecho', 24).nullable();
    t.integer('pedido_id').nullable(); // solo si el email coincide con el del pedido
    t.string('verificada_en', 32).nullable();
    t.string('vence_en', 32).nullable();
    t.string('cerrada_en', 32).nullable();
    t.string('respuesta_resumen', 1000).nullable();
    t.string('version_politica', 16).nullable();
    t.string('verificacion_emitida_en', 32).nullable();
    t.integer('verificacion_intentos').notNullable().defaultTo(0);
    t.index(['estado', 'vence_en']);
  });
  await knex.schema.alterTable('tienda_clientes', aceptacion);
  await knex.schema.alterTable('tienda_pedidos', aceptacion);

  // Las filas anteriores se conservan: no tenían verificación por código ni plazo.
  await knex('tienda_solicitudes').update({ derecho: knex.ref('tipo'), verificada_en: knex.ref('creado_en') });
  await knex('tienda_solicitudes').where({ estado: 'nueva' }).update({ estado: 'recibida' });
  await knex('tienda_solicitudes').where({ estado: 'resuelta' }).update({ estado: 'respondida' });
  await knex('tienda_solicitudes').whereIn('estado', ['respondida', 'rechazada']).update({ cerrada_en: knex.ref('actualizado_en') });
}

export async function down(knex) {
  if (process.env.TIENDA_CONFIRM_DROP !== 'si-borrar-datos') {
    console.warn('[tienda] down de legal omitido: definir TIENDA_CONFIRM_DROP=si-borrar-datos para borrar (destructivo).');
    return;
  }
  await knex.schema.alterTable('tienda_solicitudes', (t) => t.dropIndex(['estado', 'vence_en']));
  for (const [tabla, columnas] of Object.entries(COLUMNAS)) {
    await knex.schema.alterTable(tabla, (t) => t.dropColumns(...columnas));
  }
}
