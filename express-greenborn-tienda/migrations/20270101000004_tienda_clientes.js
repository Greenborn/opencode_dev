import { borrarTablas, sellos } from '../src/util/migracion.js';

export async function up(knex) {
  await knex.schema.createTable('tienda_clientes', (t) => {
    t.increments('id');
    t.integer('usuario_id').notNullable().unique();
    t.string('nombre', 100).nullable();
    t.string('apellido', 100).nullable();
    t.string('telefono', 40).nullable();
    t.integer('lista_precio_id').nullable().references('id').inTable('tienda_listas_precios').onDelete('SET NULL');
    t.string('email_verificado_en', 32).nullable();
    t.string('acepta_novedades_en', 32).nullable();
    t.text('notas_internas').nullable();
    t.string('anonimizado_en', 32).nullable();
    sellos(t);
  });
  await knex.schema.createTable('tienda_domicilios', (t) => {
    t.increments('id');
    t.integer('cliente_id').notNullable().references('id').inTable('tienda_clientes').onDelete('CASCADE');
    t.string('alias', 60).nullable();
    t.string('destinatario', 150).notNullable();
    t.string('telefono', 40).nullable();
    t.string('calle', 150).notNullable();
    t.string('numero', 20).notNullable();
    t.string('piso', 20).nullable();
    t.string('depto', 20).nullable();
    t.string('codigo_postal', 10).notNullable();
    t.string('localidad', 100).notNullable();
    t.string('provincia', 100).notNullable();
    t.string('referencias', 255).nullable();
    t.boolean('predeterminado').notNullable().defaultTo(false);
    sellos(t);
    t.index(['cliente_id']);
  });
  await knex.schema.createTable('tienda_perfiles_facturacion', (t) => {
    t.increments('id');
    t.integer('cliente_id').notNullable().references('id').inTable('tienda_clientes').onDelete('CASCADE');
    t.string('alias', 60).nullable();
    t.string('tipo_persona', 16).notNullable(); // fisica | juridica
    t.string('razon_social', 200).notNullable();
    t.string('tipo_documento', 8).notNullable(); // DNI | CUIT | CUIL
    t.string('numero_documento', 16).notNullable();
    t.string('condicion_iva', 32).notNullable();
    t.string('domicilio_fiscal', 255).nullable();
    t.string('codigo_postal', 10).nullable();
    t.string('localidad', 100).nullable();
    t.string('provincia', 100).nullable();
    t.string('email', 191).nullable();
    t.boolean('predeterminado').notNullable().defaultTo(false);
    sellos(t);
    t.index(['cliente_id']);
  });
  await knex.schema.createTable('tienda_tokens_cuenta', (t) => {
    t.increments('id');
    t.integer('usuario_id').notNullable();
    t.string('tipo', 16).notNullable(); // verificar | recuperar
    t.string('token_hash', 64).notNullable().unique();
    t.string('vence_en', 32).notNullable();
    t.string('usado_en', 32).nullable();
    t.string('creado_en', 32).notNullable();
    t.index(['usuario_id']);
  });
}

export async function down(knex) {
  await borrarTablas(knex, ['tienda_tokens_cuenta', 'tienda_perfiles_facturacion', 'tienda_domicilios', 'tienda_clientes']);
}
