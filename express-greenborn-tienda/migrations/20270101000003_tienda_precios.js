import { borrarTablas, sellos } from '../src/util/migracion.js';

export async function up(knex) {
  await knex.schema.createTable('tienda_listas_precios', (t) => {
    t.increments('id');
    t.string('codigo', 60).notNullable().unique();
    t.string('nombre', 100).notNullable();
    t.boolean('es_predeterminada').notNullable().defaultTo(false);
    t.boolean('activa').notNullable().defaultTo(true);
    sellos(t);
  });
  // Índice único parcial (Knex no tiene una forma portable): una sola lista predeterminada.
  await knex.raw('CREATE UNIQUE INDEX tienda_listas_predeterminada ON tienda_listas_precios (es_predeterminada) WHERE es_predeterminada = 1');
  const ahora = new Date().toISOString();
  await knex('tienda_listas_precios').insert({ codigo: 'general', nombre: 'General', es_predeterminada: true, activa: true, creado_en: ahora, actualizado_en: ahora });

  await knex.schema.createTable('tienda_precios', (t) => {
    t.increments('id');
    t.integer('lista_id').notNullable().references('id').inTable('tienda_listas_precios').onDelete('CASCADE');
    t.integer('variante_id').notNullable().references('id').inTable('tienda_variantes').onDelete('CASCADE');
    t.integer('precio_cent').notNullable();
    t.integer('precio_tachado_cent').nullable();
    sellos(t);
    t.unique(['lista_id', 'variante_id']);
    t.check('?? >= 0', ['precio_cent'], 'tienda_precios_positivo');
  });
  await knex.schema.createTable('tienda_precios_historial', (t) => {
    t.increments('id');
    t.integer('lista_id').notNullable();
    t.integer('variante_id').notNullable();
    t.integer('anterior_cent').nullable();
    t.integer('nuevo_cent').nullable();
    t.string('origen', 32).notNullable();
    t.string('lote_id', 64).nullable();
    t.integer('usuario_id').nullable();
    t.string('creado_en', 32).notNullable();
    t.index(['variante_id', 'creado_en']);
    t.index(['lote_id']);
  });
  await knex.schema.createTable('tienda_promociones', (t) => {
    t.increments('id');
    t.string('nombre', 150).notNullable();
    t.string('tipo', 16).notNullable(); // porcentaje | monto | cantidad
    t.integer('valor').notNullable();
    t.integer('cantidad_minima').notNullable().defaultTo(1);
    t.integer('prioridad').notNullable().defaultTo(0);
    t.string('desde', 32).nullable();
    t.string('hasta', 32).nullable();
    t.boolean('activa').notNullable().defaultTo(true);
    sellos(t);
    t.index(['activa', 'desde', 'hasta']);
  });
  await knex.schema.createTable('tienda_promocion_alcances', (t) => {
    t.increments('id');
    t.integer('promocion_id').notNullable().references('id').inTable('tienda_promociones').onDelete('CASCADE');
    t.string('tipo', 16).notNullable(); // todo | producto | categoria | marca
    t.integer('referencia_id').nullable();
    t.index(['promocion_id']);
  });
  await knex.schema.createTable('tienda_cupones', (t) => {
    t.increments('id');
    t.string('codigo', 40).notNullable().unique(); // se guarda normalizado (mayúsculas, sin espacios)
    t.string('tipo', 16).notNullable(); // porcentaje | monto | envio_gratis
    t.integer('valor').notNullable().defaultTo(0);
    t.integer('minimo_cent').notNullable().defaultTo(0);
    t.integer('tope_cent').nullable();
    t.integer('usos_maximos').nullable();
    t.integer('usos_por_cliente').nullable();
    t.integer('usos').notNullable().defaultTo(0);
    t.string('desde', 32).nullable();
    t.string('hasta', 32).nullable();
    t.boolean('activo').notNullable().defaultTo(true);
    sellos(t);
    t.check('?? >= 0', ['usos'], 'tienda_cupones_usos');
  });
  await knex.schema.createTable('tienda_cupon_usos', (t) => {
    t.increments('id');
    t.integer('cupon_id').notNullable().references('id').inTable('tienda_cupones').onDelete('RESTRICT');
    t.integer('pedido_id').notNullable();
    t.integer('usuario_id').nullable();
    t.string('email_normalizado', 191).notNullable();
    t.string('estado', 16).notNullable(); // reservado | usado | liberado
    sellos(t);
    t.unique(['cupon_id', 'pedido_id']);
    t.index(['usuario_id']);
    t.index(['cupon_id', 'email_normalizado']);
    t.index(['pedido_id']);
  });
}

export async function down(knex) {
  await borrarTablas(knex, [
    'tienda_cupon_usos', 'tienda_cupones', 'tienda_promocion_alcances', 'tienda_promociones',
    'tienda_precios_historial', 'tienda_precios', 'tienda_listas_precios',
  ]);
}
