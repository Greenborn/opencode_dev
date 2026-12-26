/** Comprobante en PDF de un pago: nombre del archivo privado (ver `src/pagos/comprobantes.js`). */
export async function up(knex) {
  await knex.schema.alterTable('tienda_pagos', (t) => {
    t.string('comprobante_archivo', 64).nullable();
  });
}

export async function down(knex) {
  if (process.env.TIENDA_CONFIRM_DROP !== 'si-borrar-datos') {
    console.warn('[tienda] down omitido (tienda_pagos.comprobante_archivo): definir TIENDA_CONFIRM_DROP=si-borrar-datos para borrar (destructivo).');
    return;
  }
  await knex.schema.alterTable('tienda_pagos', (t) => {
    t.dropColumn('comprobante_archivo');
  });
}
