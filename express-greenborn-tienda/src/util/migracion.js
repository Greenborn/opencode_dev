/** Ayudas compartidas por las migraciones. */
export const sellos = (t) => {
  t.string('creado_en', 32).notNullable();
  t.string('actualizado_en', 32).notNullable();
};

/** Por seguridad el `down` no borra datos sin confirmación explícita. */
export async function borrarTablas(knex, tablas) {
  if (process.env.TIENDA_CONFIRM_DROP !== 'si-borrar-datos') {
    console.warn(`[tienda] down omitido (${tablas.join(', ')}): definir TIENDA_CONFIRM_DROP=si-borrar-datos para borrar (destructivo).`);
    return;
  }
  for (const tabla of tablas) await knex.schema.dropTableIfExists(tabla);
}
