import { borrarTablas, sellos } from '../src/util/migracion.js';

export async function up(knex) {
  await knex.schema.createTable('tienda_carritos', (t) => {
    t.increments('id');
    t.string('token_hash', 64).nullable().unique();
    t.integer('usuario_id').nullable();
    t.string('estado', 16).notNullable().defaultTo('activo'); // activo | convertido | abandonado
    t.string('cupon_codigo', 40).nullable();
    t.string('codigo_postal', 10).nullable();
    t.integer('version').notNullable().defaultTo(1);
    t.string('vence_en', 32).notNullable();
    sellos(t);
    t.index(['usuario_id']);
    t.index(['estado', 'vence_en']);
  });
  await knex.raw("CREATE UNIQUE INDEX tienda_carritos_usuario_activo ON tienda_carritos (usuario_id) WHERE estado = 'activo' AND usuario_id IS NOT NULL");
  await knex.schema.createTable('tienda_carrito_items', (t) => {
    t.increments('id');
    t.integer('carrito_id').notNullable().references('id').inTable('tienda_carritos').onDelete('CASCADE');
    t.integer('variante_id').notNullable().references('id').inTable('tienda_variantes').onDelete('CASCADE');
    t.integer('cantidad').notNullable();
    t.integer('precio_visto_cent').nullable();
    sellos(t);
    t.unique(['carrito_id', 'variante_id']);
    t.check('?? > 0', ['cantidad'], 'tienda_carrito_items_cantidad');
  });
}

export async function down(knex) {
  await borrarTablas(knex, ['tienda_carrito_items', 'tienda_carritos']);
}
